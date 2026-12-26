import { Injectable, Logger } from '@nestjs/common';
import { encrypt, phoneHash, tenantRefOf } from '../common/crypto';
import { Db, RedisService } from '../common/db';
import { maskPhone } from '../common/pii';
import { SettingsService } from '../console/settings.service';
import { TmsClient, TmsNdr } from '../tms/tms.client';

export const DEFAULT_ACTIONS = ['reattempt', 'address', 'prepaid', 'rto', 'opt_out'];
export const DEFAULT_LANGS = ['en', 'hi', 'hinglish', 'ta'];

@Injectable()
export class IngestService {
  private readonly log = new Logger('Ingest');
  constructor(private readonly db: Db, private readonly tms: TmsClient, private readonly redis: RedisService, private readonly settings: SettingsService) {}

  /** Upsert, so webhook and poll can both deliver the same event in any order. */
  async upsert(e: TmsNdr, tenantRef: string, source: 'live' | 'test' | 'eval') {
    const brand = await this.db.brand.upsert({ where: { name: e.brand || 'Unknown brand' }, create: { name: e.brand || 'Unknown brand', allowedActions: DEFAULT_ACTIONS, languages: DEFAULT_LANGS }, update: {} });
    const known = await this.db.ndrEvent.findUnique({ where: { tenantRef_ndrId: { tenantRef, ndrId: e.ndr_id } } });
    const c = e.customer ?? ({} as any), a = e.address ?? ({} as any), phone = String(c.phone ?? '');
    const data = {
      brandId: brand.id, paymentMode: e.payment_mode ?? 'COD', codAmount: Math.round(Number(e.cod_amount ?? 0)), customerName: c.name ?? 'Customer',
      phoneMasked: maskPhone(phone), phoneHash: phoneHash(phone || e.awb), addressEnc: encrypt(JSON.stringify({ line1: a.line1 ?? '', landmark: a.landmark ?? undefined, city: a.city ?? '', pincode: String(a.pincode ?? '') })),
      city: a.city ?? '', pincode: String(a.pincode ?? ''), preferredLanguage: c.preferred_language ?? null, items: (e.items ?? []) as any,
    };
    const shipment = await this.db.shipment.upsert({ where: { tenantRef_awb: { tenantRef, awb: e.awb } }, create: { tenantRef, awb: e.awb, ...data }, update: known ? {} : data });
    const status = e.status === 'closed' ? 'closed' : 'open';
    const ndr = await this.db.ndrEvent.upsert({
      where: { tenantRef_ndrId: { tenantRef, ndrId: e.ndr_id } },
      create: { tenantRef, ndrId: e.ndr_id, shipmentId: shipment.id, reasonCode: e.reason_code, courierRemark: e.courier_remark ?? '', attemptNo: e.attempt_no ?? 1, attemptedAt: new Date(e.attempted_at ?? Date.now()), status, source },
      update: { status, ...((source === 'live' && known?.source === 'eval') || source === 'test' ? { source } : {}) },
    });
    if (!known) {
      await this.db.timelineEvent.createMany({ data: [
        { shipmentId: shipment.id, type: 'NDR_CREATED', actor: 'courier', detail: { reason: e.reason_code, remark: e.courier_remark, attempt: e.attempt_no, attemptedAt: e.attempted_at } },
        { shipmentId: shipment.id, type: 'NDR_IMPORTED', detail: { source } },
      ] });
    }
    return ndr;
  }

  async importAwb(awb: string, apiKey: string, source: 'live' | 'test' | 'eval') {
    const e = await this.tms.ndrFor(apiKey, awb);
    return e ? this.upsert(e, tenantRefOf(apiKey), source) : null;
  }

  /** Full pass over the open feed. The webhook drops events, so polling is the source of truth. */
  async syncOpen(): Promise<{ seen: number; closed: number } | null> {
    const apiKey = await this.settings.tmsKey();
    if (!apiKey) return null;
    const tenantRef = tenantRefOf(apiKey);
    if (!(await this.redis.client.set(`sync:${tenantRef}`, '1', 'EX', 600, 'NX'))) return null; // one sync at a time
    const startedAt = new Date();
    try {
      const seen = new Set<string>();
      for await (const page of this.tms.ndrPages(apiKey, 'open')) {
        for (const e of page) if (e?.awb && e.ndr_id) { seen.add(e.ndr_id); await this.upsert(e, tenantRef, 'live'); }
        await this.redis.client.expire(`sync:${tenantRef}`, 600);
      }
      // Only a complete pass may conclude that something is no longer open.
      const open = await this.db.ndrEvent.findMany({ where: { tenantRef, status: 'open', createdAt: { lt: startedAt } }, select: { id: true, ndrId: true } });
      const gone = seen.size ? open.filter((o) => !seen.has(o.ndrId)).map((o) => o.id) : [];
      for (let i = 0; i < gone.length; i += 500) await this.db.ndrEvent.updateMany({ where: { id: { in: gone.slice(i, i + 500) } }, data: { status: 'closed' } });
      await this.settings.set('lastSync', { at: new Date().toISOString(), seen: seen.size, closed: gone.length, ok: true });
      return { seen: seen.size, closed: gone.length };
    } catch (e: any) {
      await this.settings.set('lastSync', { at: new Date().toISOString(), ok: false, error: e.message });
      throw e;
    } finally {
      await this.redis.client.del(`sync:${tenantRef}`);
    }
  }
}
