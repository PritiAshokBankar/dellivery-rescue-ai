import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { tenantRefOf } from '../common/crypto';
import { Db } from '../common/db';
import { redact } from '../common/pii';
import { config } from '../config';
import { Priority, RateLimiter } from './rate-limiter';

export interface TmsNdr {
  ndr_id: string; awb: string; brand: string; reason_code: string; courier_remark: string; attempt_no: number; attempted_at: string;
  payment_mode: string; cod_amount: number;
  customer: { name: string; phone: string; preferred_language: string | null };
  address: { line1: string; landmark?: string; city: string; pincode: string };
  items: { sku: string; name: string; qty: number }[];
  status?: string;
}
export class TmsError extends Error {
  constructor(readonly status: number, message: string, readonly body?: unknown) { super(message); }
}
export interface Attempt { status?: number; body?: any; error?: string }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const backoff = (attempt: number, base = config().TMS_BACKOFF_MS) => Math.round(Math.min(base * 2 ** (attempt - 1), 8000) * (0.5 + Math.random() * 0.5));

/**
 * The published docs name request fields but not response envelopes. Rather than guess a wrapper name, we take the
 * first array of events, and the shipment object itself or the one nested object that carries its AWB.
 */
export function listOf(body: any): any[] {
  if (Array.isArray(body)) return body;
  return (Object.values(body ?? {}).find(Array.isArray) as any[]) ?? [];
}
export function eventOf(body: any, awb: string): TmsNdr | undefined {
  if (body?.awb === awb && body.reason_code) return body;
  const all = listOf(body).filter((e) => e?.awb === awb);
  if (all.length) return all.sort((a, b) => String(b.attempted_at).localeCompare(String(a.attempted_at)))[0];
  return Object.values(body ?? {}).find((v: any) => v?.awb === awb && v.reason_code) as TmsNdr | undefined;
}
export function shipmentStatus(body: any): string | undefined {
  if (typeof body?.status === 'string') return body.status;
  return (Object.values(body ?? {}).find((v: any) => v && !Array.isArray(v) && typeof v.status === 'string') as any)?.status;
}

@Injectable()
export class TmsClient {
  private readonly log = new Logger('TMS');
  constructor(private readonly db: Db, private readonly limiter: RateLimiter) {}

  /** One HTTP request, rate limited and logged. Never throws for HTTP or network failure: the caller decides what they mean. */
  async once(apiKey: string, method: string, path: string, opts: { body?: object; idempotencyKey?: string; priority?: Priority; attempt?: number; deadline: number }): Promise<Attempt> {
    const c = config(), tenantRef = tenantRefOf(apiKey);
    await this.limiter.acquire(tenantRef, opts.priority ?? 'interactive', opts.deadline);
    const t0 = Date.now();
    let out: Attempt;
    try {
      const res = await fetch(c.TMS_BASE_URL.replace(/\/$/, '') + path, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`, Accept: 'application/json',
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
          ...(opts.idempotencyKey ? { 'Idempotency-Key': opts.idempotencyKey } : {}),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(c.TMS_TIMEOUT_MS),
      });
      // Reading the body is inside the try: a connection cut mid-response is a lost response too.
      const text = await res.text();
      let body: any = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 200) }; }
      out = { status: res.status, body };
      if (res.status === 429) {
        const h = res.headers.get('retry-after');
        const secs = h ? (Number.isFinite(Number(h)) ? Number(h) : (Date.parse(h) - Date.now()) / 1000) : 5;
        await this.limiter.pause(tenantRef, Math.min(Math.max(secs, 1), 65) * 1000);
      }
    } catch (e: any) {
      out = { error: e?.name === 'TimeoutError' ? 'timeout' : `network: ${e?.cause?.code ?? e?.message}` };
    }
    const error = out.error ?? (out.status! >= 400 ? redact(JSON.stringify(out.body)).slice(0, 300) : null);
    await this.db.apiLog
      .create({ data: { tenantRef, method, path: path.split('?')[0], status: out.status, attempt: opts.attempt ?? 1, durationMs: Date.now() - t0, error, idempotencyKey: opts.idempotencyKey } })
      .catch((e) => this.log.error(`api log failed: ${e.message}`));
    return out;
  }

  /** Reads are safe to repeat: retry 5xx, network errors and 429 until the deadline. */
  async get<T = any>(apiKey: string, path: string, priority: Priority = 'interactive'): Promise<T> {
    const c = config(), deadline = Date.now() + (priority === 'background' ? 180_000 : c.TMS_DEADLINE_MS);
    let last: Attempt = {};
    for (let attempt = 1; attempt <= c.TMS_MAX_ATTEMPTS + 2 && Date.now() < deadline; attempt++) {
      last = await this.once(apiKey, 'GET', path, { priority, attempt, deadline });
      if (last.status && last.status < 400) return last.body;
      if (last.status === 429) continue; // the limiter now holds us for Retry-After
      if (last.status && last.status < 500) break;
      await sleep(backoff(attempt));
    }
    throw new TmsError(last.status ?? 0, last.error ?? `TMS answered ${last.status}`, last.body);
  }

  /** For helper calls that change no shipment (test NDR, webhook registration). Shipment writes go through TmsWriter only. */
  async post<T = any>(apiKey: string, path: string, body: object): Promise<T> {
    const c = config(), deadline = Date.now() + 60_000, idempotencyKey = 'dr-' + randomUUID();
    let last: Attempt = {};
    for (let attempt = 1; attempt <= c.TMS_MAX_ATTEMPTS && Date.now() < deadline; attempt++) {
      last = await this.once(apiKey, 'POST', path, { body, idempotencyKey, attempt, deadline });
      if (last.status && last.status < 300) return last.body;
      if (last.status === 429) continue;
      if (last.status && last.status < 500) break;
      await sleep(backoff(attempt));
    }
    throw new TmsError(last.status ?? 0, last.error ?? `TMS answered ${last.status}`, last.body);
  }

  async ndrFor(apiKey: string, awb: string): Promise<TmsNdr | undefined> {
    return eventOf(await this.get(apiKey, `/v1/ndr?awb=${encodeURIComponent(awb)}`), awb);
  }
  shipment = (apiKey: string, awb: string) => this.get(apiKey, `/v1/shipments/${encodeURIComponent(awb)}`);

  async *ndrPages(apiKey: string, status: 'open' | 'closed'): AsyncGenerator<TmsNdr[]> {
    const seen = new Set<string>();
    for (let page: any = 1; page != null; ) {
      seen.add(String(page));
      const body: any = await this.get(apiKey, `/v1/ndr?status=${status}&page=${encodeURIComponent(page)}&per_page=50`, 'background');
      yield listOf(body);
      const next = body?.next_page ?? null;
      page = next != null && !seen.has(String(next)) ? next : null; // a repeated cursor must not loop forever
    }
  }

  /** null = the TMS could not answer. We then hand over instead of guessing. */
  async pincode(apiKey: string, pin: string): Promise<{ serviceable: boolean; city?: string } | null> {
    try {
      const body: any = await this.get(apiKey, `/v1/pincodes/${pin}`);
      const flat = { ...body, ...(Object.values(body ?? {}).find((v) => v && typeof v === 'object' && !Array.isArray(v)) as object) } as any;
      const flag = Object.entries(flat).find(([k, v]) => /servic|deliverable/i.test(k) && typeof v === 'boolean');
      return { serviceable: flag ? (flag[1] as boolean) : true, city: typeof flat.city === 'string' ? flat.city : undefined };
    } catch (e) {
      if (e instanceof TmsError && [400, 404, 422].includes(e.status)) return { serviceable: false };
      return null;
    }
  }
}
