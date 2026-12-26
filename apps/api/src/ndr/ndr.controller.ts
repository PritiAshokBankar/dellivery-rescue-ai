import { Body, Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Query, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { timingSafeEqual } from 'crypto';
import { z } from 'zod';
import { Me, MinRole, Public, SessionUser } from '../auth/auth';
import { decrypt } from '../common/crypto';
import { Db } from '../common/db';
import { parse } from '../common/http';
import { maskAddress } from '../common/pii';
import { config } from '../config';
import { SettingsService } from '../console/settings.service';
import { Orchestrator } from '../conversations/orchestrator';
import { JobsService } from '../jobs/jobs.service';
import { listOf, TmsClient, TmsError } from '../tms/tms.client';
import { IngestService } from './ingest.service';

const REASONS = ['CUSTOMER_NOT_REACHABLE', 'ADDRESS_ISSUE', 'FUTURE_DELIVERY_REQUESTED', 'CUSTOMER_REFUSED', 'COD_NOT_READY'] as const;

@Controller('api/ndr')
export class NdrController {
  constructor(private readonly db: Db, private readonly ingest: IngestService, private readonly agent: Orchestrator, private readonly tms: TmsClient, private readonly settings: SettingsService, private readonly jobs: JobsService) {}

  @Get() async list(@Query() q: unknown) {
    const f = parse(z.object({
      q: z.string().trim().max(80).optional(), reason: z.string().optional(), status: z.enum(['open', 'closed']).optional(), brand: z.string().optional(), language: z.string().optional(), source: z.enum(['live', 'test', 'eval']).optional(),
      from: z.string().date().optional(), to: z.string().date().optional(), page: z.coerce.number().int().min(1).default(1), perPage: z.coerce.number().int().min(1).max(100).default(25),
    }), q);
    const where: Prisma.NdrEventWhereInput = {
      ...(f.reason ? { reasonCode: f.reason } : {}), ...(f.status ? { status: f.status } : {}), ...(f.source ? { source: f.source } : {}),
      ...(f.from || f.to ? { attemptedAt: { ...(f.from ? { gte: new Date(f.from + 'T00:00:00+05:30') } : {}), ...(f.to ? { lte: new Date(f.to + 'T23:59:59.999+05:30') } : {}) } } : {}),
      shipment: { ...(f.q ? { awb: { contains: f.q, mode: 'insensitive' } } : {}), ...(f.brand ? { brand: { name: f.brand } } : {}), ...(f.language ? { preferredLanguage: f.language === 'unknown' ? null : f.language } : {}) },
    };
    const [total, rows] = await Promise.all([
      this.db.ndrEvent.count({ where }),
      this.db.ndrEvent.findMany({ where, orderBy: [{ attemptedAt: 'desc' }, { id: 'asc' }], skip: (f.page - 1) * f.perPage, take: f.perPage, include: { shipment: { include: { brand: true } }, conversations: { orderBy: { createdAt: 'desc' }, take: 1 } } }),
    ]);
    return { total, page: f.page, perPage: f.perPage, rows: rows.map((n) => ({
      id: n.id, ndrId: n.ndrId, awb: n.shipment.awb, brand: n.shipment.brand.name, reason: n.reasonCode, attemptNo: n.attemptNo, attemptedAt: n.attemptedAt, status: n.status, source: n.source, customer: n.shipment.customerName, phone: n.shipment.phoneMasked,
      city: n.shipment.city, language: n.shipment.preferredLanguage, codAmount: n.shipment.codAmount, conversation: n.conversations[0] ? { id: n.conversations[0].id, status: n.conversations[0].status, outcome: n.conversations[0].outcome } : null,
    })) };
  }
  @Get('meta') async meta() {
    const [brands, sync, key] = await Promise.all([this.db.brand.findMany({ orderBy: { name: 'asc' }, select: { name: true } }), this.settings.get('lastSync'), this.settings.tmsKey()]);
    return { brands: brands.map((b) => b.name), reasons: REASONS, lastSync: sync ?? null, tmsConfigured: !!key };
  }
  @Get(':id') async one(@Param('id', ParseUUIDPipe) id: string) {
    const n = await this.db.ndrEvent.findUnique({ where: { id }, include: { shipment: { include: { brand: true, timeline: { orderBy: { id: 'asc' } }, actions: { orderBy: { createdAt: 'asc' } }, conversations: { orderBy: { createdAt: 'desc' } } } } } });
    if (!n) throw new NotFoundException('NDR not found');
    const s = n.shipment, a = JSON.parse(decrypt(s.addressEnc));
    return {
      id: n.id, ndrId: n.ndrId, reason: n.reasonCode, remark: n.courierRemark, attemptNo: n.attemptNo, attemptedAt: n.attemptedAt, status: n.status, source: n.source,
      shipment: { awb: s.awb, brand: s.brand.name, tmsStatus: s.tmsStatus, paymentMode: s.paymentMode, codAmount: s.codAmount, items: s.items, customer: s.customerName, phone: s.phoneMasked, address: maskAddress(a.line1), city: s.city, pincode: s.pincode, language: s.preferredLanguage },
      conversations: s.conversations.map((c) => ({ id: c.id, status: c.status, outcome: c.outcome, source: c.source, createdAt: c.createdAt })),
      actions: s.actions.map((x) => ({ id: x.id, type: x.type, status: x.status, verified: x.verified, recovered: x.recovered, attempts: x.attempts, error: x.error, at: x.createdAt, detail: x.type === 'address' ? { pincode: (x.payload as any).pincode } : x.payload })),
      timeline: s.timeline.map((t) => ({ id: String(t.id), type: t.type, actor: t.actor, detail: t.detail, at: t.createdAt })),
    };
  }
  @Post(':id/start') @HttpCode(200) async start(@Param('id', ParseUUIDPipe) id: string) {
    const n = await this.db.ndrEvent.findUniqueOrThrow({ where: { id } });
    const { conversation } = await this.agent.start(id, { source: n.source === 'test' ? 'test' : 'live' });
    return { conversationId: conversation.id };
  }
  @MinRole('SUPERVISOR') @Post('sync') @HttpCode(202) async sync() { await this.settings.requireTmsKey(); await this.jobs.syncNow(); return { queued: true }; }

  /** Creates a real NDR in the TMS sandbox and opens the chat. Marked "test" everywhere and kept out of live metrics. */
  @Post('test') @HttpCode(200) async test(@Body() body: unknown, @Me() me: SessionUser) {
    const b = parse(z.object({ reason_code: z.enum(REASONS), language: z.enum(['en', 'hi', 'ta']), customer_name: z.string().trim().min(2).max(60) }), body);
    const key = await this.settings.requireTmsKey();
    const r = await this.tms.once(key, 'POST', '/v1/sandbox/ndr', { body: b, deadline: Date.now() + 40_000, idempotencyKey: `test-${me.id}-${Date.now()}` });
    if (!r.status || r.status >= 300) throw r.status ? new TmsError(r.status, 'sandbox refused', r.body) : new ServiceUnavailableException('The TMS is not responding. Please try again.');
    const awb = r.body?.awb ?? (Object.values(r.body ?? {}).find((v: any) => v?.awb) as any)?.awb ?? listOf(r.body)[0]?.awb;
    const ndr = awb && (await this.ingest.importAwb(awb, key, 'test'));
    if (!ndr) throw new ServiceUnavailableException('The sandbox created the NDR but it is not readable yet. Use Sync in a minute.');
    const { conversation } = await this.agent.start(ndr.id, { source: 'test' });
    return { conversationId: conversation.id, chatToken: conversation.publicToken, awb };
  }
}

@Public() @Controller('api/webhooks')
export class WebhookController {
  constructor(private readonly jobs: JobsService) {}
  /**
   * The docs define no signature, so the URL carries a secret and the body is only a hint: we take the AWB and fetch the
   * event from the TMS ourselves. A forged call can at worst cause one extra read.
   */
  @Post('tms/:secret') @HttpCode(202) async receive(@Param('secret') secret: string, @Body() body: any) {
    const want = Buffer.from(config().WEBHOOK_SECRET ?? ''), got = Buffer.from(secret);
    if (!want.length || want.length !== got.length || !timingSafeEqual(want, got)) throw new NotFoundException();
    const awbs = new Set<string>();
    const walk = (v: any, d = 0) => { if (v && typeof v === 'object' && d < 5) { if (typeof v.awb === 'string' && /^[A-Za-z0-9_-]{3,64}$/.test(v.awb)) awbs.add(v.awb); Object.values(v).forEach((x) => walk(x, d + 1)); } };
    walk(body);
    for (const awb of [...awbs].slice(0, 50)) await this.jobs.importLater(awb);
    return { accepted: awbs.size };
  }
}
