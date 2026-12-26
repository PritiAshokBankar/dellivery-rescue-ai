/**
 * TEST DOUBLE for the TMS sandbox. It is never imported by product code.
 * Implements the published docs page. Response envelopes are NOT documented, so this server can answer in two different
 * shapes ("flat" and "wrapped"); the client must work with both.
 */
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { readFileSync } from 'fs';
import { join } from 'path';

export interface Fault { kind: 'lost_drop' | 'lost_500' | '500' | '429' | '422'; method?: string; path?: RegExp; times: number }
export class FakeTms {
  server!: Server; url = '';
  /** 'sandbox' copies the field layout that tms:probe recorded from the real sandbox on 26 Dec 2026. */
  shape: 'flat' | 'wrapped' | 'sandbox' = 'flat';
  faults: Fault[] = [];
  randomFail = 0; randomLost = 0; ratePerMin = Infinity;
  requests: { method: string; path: string; key: string; idem?: string; body?: any; at: number; status: number }[] = [];
  tenants = new Map<string, Map<string, any>>();
  private idem = new Map<string, any>();
  private seq = 0; private hits = new Map<string, number[]>();
  readonly unserviceable = new Set(['999999', '110099']);
  constructor(readonly todayIst: () => string) {}

  async start() { this.server = createServer((q, s) => void this.handle(q, s)); await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r)); this.url = `http://127.0.0.1:${(this.server.address() as any).port}`; return this; }
  stop() { this.server.closeAllConnections(); return new Promise((r) => this.server.close(r)); }

  tenant(key: string, seedCount = 0) {
    const m = new Map<string, any>(); this.tenants.set(key, m);
    if (seedCount) readFileSync(join(__dirname, '../../../../data/ndr_events.jsonl'), 'utf8').trim().split('\n').slice(0, seedCount).forEach((l) => { const e = JSON.parse(l); this.put(m, e); });
    return m;
  }
  private put(m: Map<string, any>, e: any) { m.set(e.awb, { ndr: { ...e, status: 'open' }, status: 'ndr', timeline: [{ event: 'ndr', at: e.attempted_at }], reattempts: [] as any[], address: { ...e.address }, payment_mode: e.payment_mode, opted_out: false }); }
  addNdr(key: string, o: { reason: string; lang?: string | null; remark?: string; name?: string; city?: string; brand?: string; address?: any; phone?: string }) {
    const i = ++this.seq, awb = `DLVT${100000 + i}`;
    this.put(this.tenants.get(key) ?? this.tenant(key), {
      ndr_id: `NDRT${i}`, awb, brand: o.brand ?? 'boAt', reason_code: o.reason, courier_remark: o.remark ?? '', attempt_no: 1, attempted_at: new Date().toISOString(), payment_mode: 'COD', cod_amount: 799,
      customer: { name: o.name ?? 'Kavya Sharma', phone: o.phone ?? String(9000000000 + i), preferred_language: o.lang ?? null }, address: o.address ?? { line1: '108, Civil Lines', city: o.city ?? 'Mumbai', pincode: '400013' }, items: [{ sku: 'S1', name: 'Kurta', qty: 1 }],
    });
    return awb;
  }
  of(key: string, awb: string) { return this.tenants.get(key)!.get(awb); }

  private async handle(q: IncomingMessage, s: ServerResponse) {
    let raw = ''; for await (const c of q) raw += c;
    const u = new URL(q.url!, 'http://x'), key = (q.headers.authorization ?? '').replace('Bearer ', ''), idem = q.headers['idempotency-key'] as string | undefined, body = raw ? JSON.parse(raw) : undefined;
    const rec = { method: q.method!, path: u.pathname, key, idem, body, at: Date.now(), status: 0 }; this.requests.push(rec);
    const send = (status: number, b: any, h: Record<string, string> = {}) => { rec.status = status; s.writeHead(status, { 'content-type': 'application/json', ...h }); s.end(JSON.stringify(b)); };
    const m = this.tenants.get(key);
    if (!m) return send(401, { error: 'invalid key' });
    const now = Date.now(), h = (this.hits.get(key) ?? []).filter((t) => t > now - 60_000);
    if (h.length >= this.ratePerMin) return send(429, { error: 'rate limited' }, { 'retry-after': String(Math.ceil((h[0] + 60_000 - now) / 1000)) });
    h.push(now); this.hits.set(key, h);
    const f = this.faults.find((x) => x.times > 0 && (!x.method || x.method === q.method) && (!x.path || x.path.test(u.pathname)));
    let kind = f?.kind; if (f) f.times--;
    if (!kind && Math.random() < this.randomFail) kind = '500';
    if (!kind && q.method === 'POST' && Math.random() < this.randomLost) kind = Math.random() < 0.5 ? 'lost_500' : 'lost_drop';
    if (kind === '500') return send(500, { error: 'internal' });
    if (kind === '422') return send(422, { error: 'not allowed' });
    if (kind === '429') return send(429, { error: 'rate limited' }, { 'retry-after': '1' });
    const [status, out] = this.route(q.method!, u, key, m, body, idem);
    if (kind === 'lost_500') return send(500, { error: 'internal' });
    if (kind === 'lost_drop') { rec.status = -1; return void q.socket.destroy(); }
    send(status, out);
  }
  private wrap = (k: string, v: any) => (this.shape === 'wrapped' ? { [k]: v } : v);
  private route(method: string, u: URL, key: string, m: Map<string, any>, body: any, idem?: string): [number, any] {
    const p = u.pathname.split('/').filter(Boolean);
    if (method === 'GET' && p[1] === 'ndr') {
      const awb = u.searchParams.get('awb'); let rows = [...m.values()].map((x) => x.ndr);
      if (awb) rows = rows.filter((r) => r.awb === awb); else rows = rows.filter((r) => r.status === (u.searchParams.get('status') ?? 'open'));
      const page = +(u.searchParams.get('page') ?? 1), per = +(u.searchParams.get('per_page') ?? 50), part = rows.slice((page - 1) * per, page * per);
      return [200, { [this.shape === 'flat' ? 'events' : 'data']: part, next_page: page * per < rows.length ? page + 1 : null }];
    }
    if (method === 'GET' && p[1] === 'pincodes') { const ok = /^[1-9]\d{5}$/.test(p[2]) && !this.unserviceable.has(p[2]); return [200, this.wrap('pincode_info', { pincode: p[2], serviceable: ok })]; }
    if (method === 'POST' && p[1] === 'sandbox' && p[2] === 'ndr') { const awb = this.addNdr(key, { reason: body.reason_code, lang: body.language, name: body.customer_name, phone: '9000001521' }); return [201, this.wrap('ndr', this.of(key, awb).ndr)]; }
    if (method === 'POST' && p[1] === 'webhooks') return [201, { ok: true }];
    const sh = p[1] === 'shipments' && m.get(p[2]);
    if (!sh) return [404, { error: 'not found' }];
    const view = () => this.shape === 'sandbox' ? {
      awb: p[2], status: sh.status.toUpperCase(), payment_mode: sh.ndr.payment_mode, cod_amount: sh.ndr.cod_amount, address: sh.address, next_attempt: sh.reattempts.at(-1) ?? null, opted_out: sh.opted_out,
      timeline: sh.timeline.map((t: any) => ({ at: t.at ?? '', event: t.event, detail: [t.date, t.slot].filter(Boolean).join(' ') })), ...(sh.payment_mode === 'prepaid' ? { payment_link: 'https://pay.example/test' } : {}),
    } : this.wrap('shipment', { awb: p[2], status: sh.status, payment_mode: sh.payment_mode, address: sh.address, opted_out: sh.opted_out, timeline: sh.timeline });
    if (method === 'GET') return [200, view()];
    const ik = idem && `${key}|${idem}`;
    if (ik && this.idem.has(ik)) return [200, this.idem.get(ik)];
    const act = p[3];
    if (act === 'reattempt') {
      const off = Math.round((Date.parse(body.date) - Date.parse(this.todayIst())) / 86400_000);
      if (!(off >= 0 && off <= 3) || new Date(body.date).getUTCDay() === 0 || !['morning', 'afternoon', 'evening'].includes(body.slot)) return [422, { error: 'invalid date or slot' }];
      sh.reattempts.push({ date: body.date, slot: body.slot }); sh.status = 'reattempt_scheduled'; sh.timeline.push({ event: 'reattempt_scheduled', date: body.date, slot: body.slot });
    } else if (act === 'address') {
      if (!/^[1-9]\d{5}$/.test(body.pincode) || this.unserviceable.has(body.pincode)) return [422, { error: 'pincode not serviceable' }];
      sh.address = body; sh.timeline.push({ event: 'address_updated', pincode: body.pincode });
    } else if (act === 'payment-mode') { sh.payment_mode = 'prepaid'; sh.timeline.push({ event: 'payment_mode_changed' }); }
    else if (act === 'rto') { sh.status = 'rto'; sh.timeline.push({ event: 'rto_confirmed', reason: body.reason }); }
    else if (act === 'opt-out') { sh.opted_out = true; sh.timeline.push({ event: 'opted_out' }); }
    else return [404, { error: 'not found' }];
    const out = view(); if (ik) this.idem.set(ik, out);
    return [200, out];
  }
}
