import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { dateProblem } from '../common/clock';
import { canonical, encrypt, sha } from '../common/crypto';
import { Db, RedisService } from '../common/db';
import { redact } from '../common/pii';
import { config } from '../config';
import { ENDPOINT, showsAction, TmsAction } from './evidence';
import { backoff, shipmentStatus, TmsClient } from './tms.client';

export type WriteOutcome = 'done' | 'duplicate' | 'conflict' | 'rejected' | 'uncertain';
export interface WriteResult { outcome: WriteOutcome; recovered?: boolean; verified?: boolean; error?: string }
export interface WriteContext {
  apiKey: string; tenantRef: string; shipmentId: string; awb: string; ndrEventId: string; ndrId: string;
  conversationId?: string | null; requestedBy?: string;
}
const TIMELINE: Record<string, string> = { reattempt: 'REATTEMPT_SCHEDULED', address: 'ADDRESS_UPDATED', prepaid: 'PAYMENT_MODE_UPDATED', rto: 'RTO_CONFIRMED', opt_out: 'CUSTOMER_OPTED_OUT' };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The only code in the system that writes to the TMS. Guarantees:
 *  1. Same intent -> same Idempotency-Key, derived from content, so it survives retries, restarts and other processes.
 *  2. The intent is saved BEFORE the first request. A crash mid-write leaves a PENDING row that the reconciler finishes.
 *  3. A lost response is "unknown", never "failed": read the shipment, then retry with the same key only if it is not there.
 *  4. One re-attempt per NDR, enforced here and by a partial unique index.
 */
@Injectable()
export class TmsWriter {
  private readonly log = new Logger('TmsWriter');
  constructor(private readonly db: Db, private readonly tms: TmsClient, private readonly redis: RedisService) {}

  static keyFor(ctx: Pick<WriteContext, 'tenantRef' | 'awb' | 'ndrId'>, a: TmsAction) {
    return 'dr-' + sha([ctx.tenantRef, ctx.awb, ctx.ndrId, a.type, canonical(a.payload)].join('|')).slice(0, 40);
  }

  async execute(ctx: WriteContext, action: TmsAction): Promise<WriteResult> {
    return this.redis.withLock(`shipment:${ctx.shipmentId}`, async () => {
      if (action.type === 'reattempt') {
        const problem = dateProblem(action.payload.date, action.payload.slot); // last gate before the wire
        if (problem) return { outcome: 'rejected' as const, error: problem };
      }
      const idempotencyKey = TmsWriter.keyFor(ctx, action);
      const prior = await this.db.shipmentAction.findFirst({ where: { ndrEventId: ctx.ndrEventId, type: action.type, status: { not: 'REJECTED' } }, orderBy: { createdAt: 'desc' } });
      if (prior?.status === 'SUCCEEDED' && prior.idempotencyKey === idempotencyKey) return { outcome: 'duplicate' as const, verified: prior.verified };
      if (prior && prior.idempotencyKey !== idempotencyKey && action.type !== 'address') return { outcome: 'conflict' as const };

      const row = await this.db.shipmentAction.upsert({
        where: { idempotencyKey },
        create: {
          idempotencyKey, shipmentId: ctx.shipmentId, ndrEventId: ctx.ndrEventId, conversationId: ctx.conversationId,
          type: action.type, payload: action.payload as Prisma.InputJsonValue, requestedBy: ctx.requestedBy ?? 'ai',
        },
        update: { status: 'PENDING' },
      });
      return this.push(ctx, action, idempotencyKey, row.id, row.attempts);
    });
  }

  private async push(ctx: WriteContext, action: TmsAction, idempotencyKey: string, actionId: string, prevAttempts: number): Promise<WriteResult> {
    const c = config(), deadline = Date.now() + c.TMS_DEADLINE_MS;
    const path = `/v1/shipments/${encodeURIComponent(ctx.awb)}/${ENDPOINT[action.type]}`;
    let attempts = prevAttempts, lost = prevAttempts > 0, accepted = false, error = '';

    for (let n = 1; n <= c.TMS_MAX_ATTEMPTS && Date.now() < deadline; n++) {
      attempts++;
      let r;
      try {
        r = await this.tms.once(ctx.apiKey, 'POST', path, { body: action.payload, idempotencyKey, attempt: n, deadline });
      } catch (e: any) { error = e.message; attempts--; break; } // our own rate budget ran out: nothing was sent
      if (r.status && r.status < 300) { accepted = true; break; }
      if (r.status === 429) { error = 'rate limited'; continue; } // refused before processing; limiter waits for Retry-After
      if (r.status && r.status < 500) {
        // After a lost response a 4xx such as "already scheduled" can be the echo of our own success.
        if ((lost || r.status === 409) && showsAction(await this.read(ctx), action)) { accepted = lost = true; break; }
        error = redact(typeof r.body?.error === 'string' ? r.body.error : JSON.stringify(r.body)).slice(0, 300);
        await this.db.shipmentAction.update({ where: { id: actionId }, data: { status: 'REJECTED', attempts, error } });
        await this.db.event(ctx.shipmentId, 'TMS_API_FAILURE', { action: action.type, status: r.status, error }, ctx.conversationId);
        return { outcome: 'rejected', error };
      }
      // 5xx, timeout or dropped connection: the write may have been applied.
      lost = true;
      error = r.error ?? `TMS answered ${r.status}`;
      await this.db.event(ctx.shipmentId, 'TMS_API_FAILURE', { action: action.type, attempt: n, error, note: 'result unknown, checking shipment' }, ctx.conversationId);
      if (showsAction(await this.read(ctx), action)) { accepted = true; break; }
      await sleep(backoff(n));
      if (n < c.TMS_MAX_ATTEMPTS) await this.db.event(ctx.shipmentId, 'RETRY_ATTEMPT', { action: action.type, attempt: n + 1, sameIdempotencyKey: true }, ctx.conversationId);
    }

    if (!accepted) {
      await this.db.shipmentAction.update({ where: { id: actionId }, data: { status: 'UNCERTAIN', attempts, error } });
      this.log.warn(`${action.type} on ${ctx.awb} is uncertain after ${attempts} attempts`);
      return { outcome: 'uncertain', error };
    }
    const after = await this.read(ctx);
    const verified = showsAction(after, action);
    await this.db.$transaction([
      this.db.shipmentAction.update({ where: { id: actionId }, data: { status: 'SUCCEEDED', attempts, verified, recovered: lost, error: null } }),
      this.db.shipment.update({
        where: { id: ctx.shipmentId },
        data: { tmsStatus: shipmentStatus(after), ...(action.type === 'prepaid' ? { paymentMode: 'PREPAID' } : {}), ...(action.type === 'address' ? { pincode: action.payload.pincode, city: action.payload.city, addressEnc: encrypt(JSON.stringify(action.payload)) } : {}) },
      }),
      this.db.timelineEvent.create({
        data: {
          shipmentId: ctx.shipmentId, conversationId: ctx.conversationId, type: TIMELINE[action.type], actor: ctx.requestedBy ?? 'ai',
          detail: { ...(action.type === 'address' ? { pincode: action.payload.pincode, landmark: !!action.payload.landmark } : action.payload), verified, recoveredFromLostResponse: lost, attempts },
        },
      }),
    ]);
    return { outcome: 'done', recovered: lost, verified };
  }

  private async read(ctx: WriteContext) {
    try { return await this.tms.shipment(ctx.apiKey, ctx.awb); } catch { return null; }
  }
}
