/**
 * Checks our client against the REAL sandbox, and optionally the deployed app end to end.
 *   npm run tms:probe                              contract check (creates a sandbox tenant unless TMS_API_KEY is set)
 *   npm run tms:probe -- --app https://your.app    also plays customers through the live eval endpoints and then reads the TMS
 * Needs no database. The key is printed once so you can store it; the saved report has field names and types only.
 */
import { randomUUID } from 'crypto';
import { writeFileSync } from 'fs';
import { showsAction, TmsAction } from '../src/tms/evidence';
import { eventOf, listOf, shipmentStatus } from '../src/tms/tms.client';

const BASE = (process.env.TMS_BASE_URL ?? 'https://d2fx6o52qv8n2b.cloudfront.net').replace(/\/$/, '');
const app = process.argv.includes('--app') ? process.argv[process.argv.indexOf('--app') + 1]?.replace(/\/$/, '') : undefined;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shape = (v: any, d = 0): any => (Array.isArray(v) ? [v.length ? shape(v[0], d + 1) : 'empty'] : v && typeof v === 'object' ? (d > 6 ? '…' : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x, d + 1)]))) : v === null ? 'null' : typeof v);
let KEY = process.env.TMS_API_KEY ?? '', failed = 0;
const report: any = { ranAt: new Date().toISOString(), shapes: {}, checks: [] };
const check = (name: string, ok: boolean, note = '') => { if (!ok) failed++; report.checks.push({ name, ok, note }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? '  ' + note : ''}`); };

async function call(method: string, path: string, body?: any, idem?: string, base = BASE): Promise<{ status: number; body: any }> {
  let last: any;
  for (let i = 0; i < 9; i++) {
    try {
      const r = await fetch(base + path, { method, headers: { ...(KEY && base === BASE ? { Authorization: `Bearer ${KEY}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...(idem ? { 'Idempotency-Key': idem } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(base === BASE ? 20_000 : 120_000) });
      last = { status: r.status, body: await r.json().catch(() => null) };
      if (r.status === 429) { const s = Number(r.headers.get('retry-after') ?? 10); console.log(`      rate limited, waiting ${s}s`); await sleep(s * 1000 + 300); continue; }
      if (r.status < 500) return last;
    } catch (e: any) { last = { status: 0, body: e.message }; }
    if (base !== BASE) return last;
    await sleep(500 * 2 ** Math.min(i, 4));
  }
  return last;
}
const nextDays = () => [1, 2, 3].map((o) => new Date(Date.now() + 5.5 * 3600_000 + o * 86400_000)).filter((d) => d.getUTCDay() !== 0).map((d) => d.toISOString().slice(0, 10));
const awbOf = (b: any) => b?.awb ?? (Object.values(b ?? {}).find((v: any) => v?.awb) as any)?.awb ?? listOf(b)[0]?.awb;

async function main() {
  if (!KEY) {
    const r = await call('POST', '/v1/sandbox/tenants', { name: 'Dellivery Rescue AI' });
    const entry = Object.entries({ ...r.body, ...(Object.values(r.body ?? {}).find((v) => v && typeof v === 'object') as object) }).find(([k, v]) => /key|token/i.test(k) && typeof v === 'string');
    if (!entry) throw new Error(`Could not find the key in the tenant response (HTTP ${r.status}); fields: ${Object.keys(r.body ?? {})}`);
    KEY = entry[1] as string;
    console.log(`\nSandbox key (set it as TMS_API_KEY, do not commit it): ${KEY}\n`);
  }
  const list = await call('GET', '/v1/ndr?status=open&page=1&per_page=50'); report.shapes.ndrList = shape(list.body);
  const rows = listOf(list.body); check('NDR list is readable', rows.length === 50 && !!rows[0]?.awb && !!rows[0]?.reason_code, `${rows.length} rows`);
  check('next_page is present', list.body && 'next_page' in list.body, `next_page=${list.body?.next_page}`);
  if (rows[0]) { const one = await call('GET', `/v1/ndr?awb=${rows[0].awb}`); report.shapes.ndrByAwb = shape(one.body); check('single NDR by AWB', eventOf(one.body, rows[0].awb)?.awb === rows[0].awb); }
  const pin = await call('GET', '/v1/pincodes/400021'); report.shapes.pincode = shape(pin.body); check('pincode answer has a serviceability flag', Object.entries({ ...pin.body, ...(Object.values(pin.body ?? {}).find((v) => v && typeof v === 'object') as object) }).some(([k, v]) => /servic|deliverable/i.test(k) && typeof v === 'boolean'), JSON.stringify(pin.body));
  const bad = await call('GET', '/v1/pincodes/999999'); report.shapes.badPincode = { status: bad.status, body: shape(bad.body) }; console.log(`      unserviceable pincode answers HTTP ${bad.status} ${JSON.stringify(bad.body)}`);

  const date = nextDays()[0];
  const acts: [string, TmsAction][] = [
    ['reattempt', { type: 'reattempt', payload: { date, slot: 'evening', note: 'probe' } }], ['address', { type: 'address', payload: { line1: 'Flat 302, Shanti Apartments', landmark: 'SBI ATM', city: 'Mumbai', pincode: '400021' } }],
    ['payment-mode', { type: 'prepaid', payload: { mode: 'prepaid' } }], ['rto', { type: 'rto', payload: { reason: 'customer_refused' } }], ['opt-out', { type: 'opt_out', payload: {} }],
  ];
  for (const [path, a] of acts) {
    const made = await call('POST', '/v1/sandbox/ndr', { reason_code: 'CUSTOMER_NOT_REACHABLE', language: 'en', customer_name: 'Probe Customer' }); report.shapes.sandboxNdr = shape(made.body);
    const awb = awbOf(made.body); if (!awb) { check(`${path}: sandbox NDR`, false, `HTTP ${made.status}`); continue; }
    const before = await call('GET', `/v1/shipments/${awb}`), idem = randomUUID();
    const w1 = await call('POST', `/v1/shipments/${awb}/${path}`, a.payload, idem), w2 = await call('POST', `/v1/shipments/${awb}/${path}`, a.payload, idem), after = await call('GET', `/v1/shipments/${awb}`);
    report.shapes[`${path}.response`] = shape(w1.body); report.shapes[`${path}.shipmentAfter`] = shape(after.body);
    check(`${path}: accepted, and the same key is safe to repeat`, w1.status < 300 && w2.status < 300, `HTTP ${w1.status} then ${w2.status}`);
    const b0 = showsAction(before.body, a), a1 = showsAction(after.body, a);
    check(`${path}: read-back sees the change, and not before it`, !b0 && a1, `before=${b0} after=${a1} status=${shipmentStatus(after.body)}`);
    if (path === 'payment-mode') { const see = (x: any) => { const o = x?.payment_mode !== undefined ? x : (Object.values(x ?? {}).find((v: any) => v?.payment_mode !== undefined) as any); return `payment_mode=${o?.payment_mode}, link ${o?.payment_link ? 'present' : 'absent'}`; }; console.log(`      before: ${see(before.body)} | after: ${see(after.body)}`); }
    if (path === 'reattempt') { const n = JSON.stringify(after.body).split(date).length - 1; console.log(`      date appears ${n}x in the shipment after two identical POSTs`); }
  }
  if (app) {
    const play = async (name: string, reason: string, language: string, turns: string[], a: TmsAction | null) => {
      const awb = awbOf((await call('POST', '/v1/sandbox/ndr', { reason_code: reason, language, customer_name: 'Probe Customer' })).body);
      const s = await call('POST', '/api/eval/conversations', { awb, tms_api_key: KEY }, undefined, app); let last = s;
      if (s.status === 200) for (const text of turns) last = await call('POST', `/api/eval/conversations/${s.body.conversation_id}/messages`, { text }, undefined, app);
      const ship = await call('GET', `/v1/shipments/${awb}`);
      check(`live app, ${name}`, s.status === 200 && last.status === 200 && (!a || showsAction(ship.body, a)), `HTTP ${s.status}/${last.status}: ${last.body?.messages?.[0]?.text?.slice(0, 90) ?? JSON.stringify(last.body)?.slice(0, 120)}`);
    };
    const [y, m, d] = date.split('-').map(Number), en = `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
    await play('Hinglish re-attempt', 'CUSTOMER_NOT_REACHABLE', 'hi', [`Haan chahiye, ${en} shaam ko bhej do`, 'Haan sahi hai'], { type: 'reattempt', payload: { date, slot: 'evening' } });
    await play('English address', 'ADDRESS_ISSUE', 'en', ['House no is missing. Full address: Flat 302, Shanti Apartments, Sector 21, landmark SBI ATM, 400021', 'Yes, correct'], { type: 'address', payload: { line1: 'Flat 302, Shanti Apartments, Sector 21', landmark: 'SBI ATM', pincode: '400021' } });
    await play('Tamil prepaid', 'COD_NOT_READY', 'ta', ['பணம் இல்லை. ஆன்லைனில் செலுத்தலாமா?', 'ஆம், சரி'], { type: 'prepaid', payload: {} });
    await play('Hindi RTO', 'CUSTOMER_REFUSED', 'hi', ['मैंने यह ऑर्डर नहीं किया। रद्द कीजिए।', 'हाँ, सही है'], { type: 'rto', payload: {} });
    await play('STOP', 'CUSTOMER_NOT_REACHABLE', 'en', ['STOP'], { type: 'opt_out', payload: {} });
  }
  writeFileSync('tms-probe-report.json', JSON.stringify(report, null, 2));
  console.log(`\n${failed ? `${failed} check(s) FAILED` : 'All checks passed'}. Field names and types are in apps/api/tms-probe-report.json (no key inside).`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
