import request from 'supertest';
import { boot, PASSWORD } from './support/app';
import { Db } from '../src/common/db';
import { JobsService } from '../src/jobs/jobs.service';
import { IngestService } from '../src/ndr/ingest.service';

let x: Awaited<ReturnType<typeof boot>>, db: Db;
beforeAll(async () => { x = await boot(); db = x.app.get(Db); });
afterAll(() => x.stop());
beforeEach(() => { x.tms.faults = []; x.tms.requests = []; x.tms.shape = 'flat'; x.tms.randomFail = x.tms.randomLost = 0; });

let k = 0;
async function open(o: Parameters<typeof x.tms.addNdr>[1]) {
  const key = `eval-key-${++k}`; x.tms.tenant(key); const awb = x.tms.addNdr(key, o);
  const r = await request(x.http).post('/api/eval/conversations').send({ awb, tms_api_key: key }).expect(200);
  const say = async (text: string) => { const m = await request(x.http).post(`/api/eval/conversations/${r.body.conversation_id}/messages`).send({ text }).expect(200); expect(Object.keys(m.body)).toEqual(['messages']); return m.body.messages.map((q: any) => q.text).join(' '); };
  return { key, awb, id: r.body.conversation_id as string, first: r.body.messages, say, ship: () => x.tms.of(key, awb), raw: r.body };
}
const posts = (p: RegExp) => x.tms.requests.filter((r) => r.method === 'POST' && p.test(r.path));
const agents: Record<string, ReturnType<typeof request.agent>> = {};
const login = async (who: string) => { if (agents[who]) return agents[who]; const a = agents[who] = request.agent(x.http); await a.post('/api/auth/login').send({ email: `${who}@rescue.demo`, password: PASSWORD }).expect(200); return a; };

describe('evaluation contract', () => {
  test('exact response shapes', async () => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' });
    expect(Object.keys(c.raw).sort()).toEqual(['conversation_id', 'messages']);
    expect(c.first).toEqual([{ text: expect.stringContaining('boAt') }]);
  });
  test('unknown AWB 404, bad key 401, bad body 400, unknown conversation 404', async () => {
    x.tms.tenant('ok-key');
    await request(x.http).post('/api/eval/conversations').send({ awb: 'NOPE123', tms_api_key: 'ok-key' }).expect(404);
    await request(x.http).post('/api/eval/conversations').send({ awb: 'NOPE123', tms_api_key: 'wrong-key' }).expect(401);
    await request(x.http).post('/api/eval/conversations').send({}).expect(400);
    await request(x.http).post('/api/eval/conversations/6b1f3c52-6a8e-4b57-9d1e-0f6f6d0c1a11/messages').send({ text: 'hi' }).expect(404);
  });
  test('opening follows the failure reason and language', async () => {
    expect((await open({ reason: 'ADDRESS_ISSUE', lang: 'ta' })).first[0].text).toMatch(/பின்கோடு/);
    expect((await open({ reason: 'COD_NOT_READY', lang: 'hi' })).first[0].text).toMatch(/ऑनलाइन/);
    expect((await open({ reason: 'CUSTOMER_REFUSED', lang: null, remark: 'Customer says not ordered' })).first[0].text).toMatch(/may not have ordered/);
  });
});

describe.each(['flat', 'wrapped', 'sandbox'] as const)('write-back, %s TMS responses', (shape) => {
  beforeEach(() => { x.tms.shape = shape; });
  test('re-attempt', async () => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'hi' });
    await c.say('Main ghar pe nahi tha, parso subah theek hai'); expect(c.ship().reattempts).toEqual([]);
    expect(await c.say('Haan sahi hai')).toMatch(/schedule ho gayi/);
    expect(c.ship().reattempts).toEqual([{ date: '2026-12-31', slot: 'morning' }]);
    expect(await db.shipmentAction.findFirst({ where: { conversationId: c.id } })).toMatchObject({ status: 'SUCCEEDED', verified: true, recovered: false });
  });
  test('address with rejected then corrected pincode', async () => {
    const c = await open({ reason: 'ADDRESS_ISSUE', lang: 'en' });
    await c.say('House no is missing. Full address: Flat 302, Shanti Apartments, Sector 21, landmark SBI ATM, 40002');
    expect(posts(/address/)).toHaveLength(0);
    expect(await c.say('110099')).toMatch(/does not serve/);
    await c.say('400021'); await c.say('Yes, correct');
    expect(c.ship().address).toEqual({ line1: 'Flat 302, Shanti Apartments, Sector 21', landmark: 'SBI ATM', city: 'Mumbai', pincode: '400021' });
  });
  test('prepaid, RTO and opt-out', async () => {
    const p = await open({ reason: 'COD_NOT_READY', lang: 'ta' }); await p.say('பணம் இல்லை. ஆன்லைனில் செலுத்தலாமா?'); await p.say('ஆம், சரி'); expect(p.ship().payment_mode).toBe('prepaid'); expect(await db.shipmentAction.findFirst({ where: { conversationId: p.id } })).toMatchObject({ status: 'SUCCEEDED', verified: true });
    const r = await open({ reason: 'CUSTOMER_REFUSED', lang: 'en' }); await r.say('I never ordered this. Cancel it.'); expect(r.ship().status).toBe('ndr'); await r.say('Yes, correct'); expect(r.ship().status).toBe('rto');
    const s = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' }); expect(await s.say('STOP')).toMatch(/opted out/); expect(s.ship().opted_out).toBe(true);
    expect(await s.say('hello?')).toBe(''); expect(await s.say('STOP')).toBe('');
    const again = await request(x.http).post('/api/eval/conversations').send({ awb: s.awb, tms_api_key: s.key }).expect(200); expect(again.body.messages).toEqual([]);
    expect(posts(/opt-out/)).toHaveLength(1);
  });
});

describe('unreliable TMS', () => {
  test.each(['lost_drop', 'lost_500'] as const)('%s: write applied, response lost, booked exactly once', async (kind) => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' }); await c.say('tomorrow evening');
    x.tms.faults = [{ kind, method: 'POST', path: /reattempt/, times: 1 }];
    expect(await c.say('yes')).toMatch(/Done/);
    expect(c.ship().reattempts).toHaveLength(1);
    expect(posts(/reattempt/)).toHaveLength(1); // read-back found it, so no second POST was needed
    expect(await db.shipmentAction.findFirst({ where: { conversationId: c.id } })).toMatchObject({ status: 'SUCCEEDED', recovered: true, verified: true });
  });
  test('lost response AND failing read-back: retries reuse one Idempotency-Key', async () => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' }); await c.say('tomorrow evening');
    x.tms.faults = [{ kind: 'lost_500', method: 'POST', path: /reattempt/, times: 2 }, { kind: '500', method: 'GET', path: /shipments/, times: 16 }];
    expect(await c.say('yes')).toMatch(/Done/);
    expect(c.ship().reattempts).toHaveLength(1); expect(new Set(posts(/reattempt/).map((p) => p.idem)).size).toBe(1); expect(posts(/reattempt/).length).toBeGreaterThan(1);
  });
  test('plain 500s and 429 are retried', async () => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' }); await c.say('tomorrow evening');
    x.tms.faults = [{ kind: '500', method: 'POST', times: 2 }, { kind: '429', method: 'POST', times: 1 }]; const t = Date.now();
    expect(await c.say('yes')).toMatch(/Done/); expect(Date.now() - t).toBeGreaterThan(950); expect(c.ship().reattempts).toHaveLength(1);
  });
  test('TMS fully down: honest answer, human queue, then reconciled with the same key', async () => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' }); await c.say('tomorrow evening');
    x.tms.faults = [{ kind: '500', times: 999 }];
    const said = await c.say('yes'); expect(said).toMatch(/not confirmed/); expect(said).not.toMatch(/Done|scheduled/);
    expect((await db.conversation.findUnique({ where: { id: c.id } }))!.status).toBe('NEEDS_HUMAN');
    const key = posts(/reattempt/)[0].idem; x.tms.faults = [];
    await db.$executeRaw`update shipment_actions set updated_at = now() - interval '10 minutes' where conversation_id = ${c.id}::uuid`;
    await x.app.get(JobsService).reconcile();
    expect(c.ship().reattempts).toHaveLength(1); expect(posts(/reattempt/).at(-1)!.idem).toBe(key);
    expect((await db.conversation.findUnique({ where: { id: c.id } }))!.status).toBe('RESOLVED');
  });
  test('TMS rejects the write: we do not claim success', async () => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' }); await c.say('tomorrow evening'); x.tms.faults = [{ kind: '422', method: 'POST', times: 1 }];
    expect(await c.say('yes')).toMatch(/did not accept/); expect(c.ship().reattempts).toHaveLength(0);
  });
  test('double tap: five parallel confirmations, one booking', async () => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' }); await c.say('tomorrow evening');
    await Promise.all(Array.from({ length: 5 }, () => c.say('Yes, correct'))); expect(c.ship().reattempts).toHaveLength(1); expect(posts(/reattempt/)).toHaveLength(1);
  });
  test('two conversations for one shipment cannot double-book', async () => {
    const c = await open({ reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' });
    const b = (await request(x.http).post('/api/eval/conversations').send({ awb: c.awb, tms_api_key: c.key })).body.conversation_id;
    await c.say('tomorrow evening'); await c.say('yes');
    const s = async (text: string) => (await request(x.http).post(`/api/eval/conversations/${b}/messages`).send({ text })).body.messages[0].text;
    await s('friday morning'); expect(await s('yes')).toMatch(/already with the courier/); expect(c.ship().reattempts).toHaveLength(1);
  });
});

describe('feed', () => {
  test('pagination reads all 2,000 supplied events, survives 500s, and closes what disappeared', async () => {
    x.tms.tenant('live-key', 2000); x.tms.faults = [{ kind: '500', path: /ndr/, times: 3 }];
    const ingest = x.app.get(IngestService);
    expect(await ingest.syncOpen()).toEqual({ seen: 2000, closed: 0 });
    expect(await db.ndrEvent.count({ where: { source: 'live' } })).toBe(2000); expect(x.tms.requests.filter((r) => r.path === '/v1/ndr' && r.status === 200)).toHaveLength(40);
    x.tms.of('live-key', 'DLVSAMPLE100000').ndr.status = 'closed';
    expect(await ingest.syncOpen()).toEqual({ seen: 1999, closed: 1 }); expect(await db.ndrEvent.count({ where: { source: 'live' } })).toBe(2000);
  });
  test('webhook needs its secret and re-reads the event from the TMS', async () => {
    await request(x.http).post('/api/webhooks/tms/wrong-secret').send({}).expect(404);
    await request(x.http).post('/api/webhooks/tms/hook-secret').send({ type: 'ndr.created', data: { awb: 'DLVSAMPLE100001' } }).expect(202).expect({ accepted: 1 });
  });
  test('no phone number or address in plain text at rest or in API logs', async () => {
    const s = JSON.stringify(await db.shipment.findMany({ take: 50 })) + JSON.stringify(await db.apiLog.findMany(), (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    expect(s).not.toMatch(/9167021521|Civil Lines|eval-key-|live-key/);
  });
});

describe('operations console', () => {
  const live = async (awb: string) => {
    const n = await db.ndrEvent.findFirstOrThrow({ where: { shipment: { awb }, source: 'live' } }), a = await login('agent');
    const id = (await a.post(`/api/ndr/${n.id}/start`).expect(200)).body.conversationId, c = (await a.get(`/api/conversations/${id}`).expect(200)).body;
    return { a, id, n, token: c.chatToken as string, chat: (text: string) => request(x.http).post(`/api/chat/${c.chatToken}/messages`).send({ text }).expect(200) };
  };
  test('everything is private by default; roles are enforced', async () => {
    for (const p of ['dashboard', 'ndr', 'conversations', 'analytics', 'settings', 'users']) await request(x.http).get(`/api/${p}`).expect(401);
    await request(x.http).post('/api/auth/login').send({ email: 'admin@rescue.demo', password: 'nope' }).expect(401);
    const a = await login('agent'); await a.get('/api/settings').expect(403); await a.post('/api/ndr/sync').expect(403);
    await (await login('supervisor')).put('/api/settings/tms-key').send({ apiKey: 'whatever' }).expect(403);
    await a.post('/api/ndr/sync').set('Origin', 'https://evil.example').expect(403);
  });
  test('password guessing is limited per account, without locking out others', async () => {
    const tryIt = (email: string) => request(x.http).post('/api/auth/login').send({ email, password: 'nope-nope' });
    for (let i = 0; i < 10; i++) await tryIt('victim@rescue.demo').expect(401);
    await tryIt('victim@rescue.demo').expect(429); await tryIt('someone-else@rescue.demo').expect(401);
  });
  test('takeover silences the AI until release; STOP still works', async () => {
    const c = await live('DLVSAMPLE100010');
    await c.a.post(`/api/conversations/${c.id}/messages`).send({ text: 'hi' }).expect(409);
    await c.a.post(`/api/conversations/${c.id}/takeover`).expect(200);
    const n = async () => db.message.count({ where: { conversationId: c.id, author: 'ai' } }), before = await n();
    await c.chat('tomorrow evening'); await c.chat('yes'); expect(await n()).toBe(before); expect(posts(/reattempt/)).toHaveLength(0);
    await c.a.post(`/api/conversations/${c.id}/messages`).send({ text: 'This is Ravi from operations.' }).expect(200);
    await c.a.post(`/api/conversations/${c.id}/release`).expect(200); await c.chat('tomorrow evening'); expect(await n()).toBe(before + 1);
    await c.a.post(`/api/conversations/${c.id}/takeover`).expect(200); await c.chat('STOP');
    expect((await db.conversation.findUnique({ where: { id: c.id } }))!.status).toBe('OPTED_OUT'); await c.a.post(`/api/conversations/${c.id}/messages`).send({ text: 'please' }).expect(409);
  });
  test('agent can book from the console; Sunday is refused there too', async () => {
    const c = await live('DLVSAMPLE100011'); await c.a.post(`/api/conversations/${c.id}/takeover`);
    expect((await c.a.post(`/api/conversations/${c.id}/actions`).send({ type: 'reattempt', date: '2027-01-03', slot: 'morning' })).body.outcome).toBe('rejected');
    expect((await c.a.post(`/api/conversations/${c.id}/actions`).send({ type: 'reattempt', date: '2026-12-30', slot: 'morning' })).body.outcome).toBe('done');
    expect((await c.a.post(`/api/conversations/${c.id}/actions`).send({ type: 'reattempt', date: '2026-12-31', slot: 'morning' })).body.outcome).toBe('conflict');
  });
  test('exactly one reminder, then the desk; none after STOP', async () => {
    const c = await live('DLVSAMPLE100012'), s = await live('DLVSAMPLE100013'), jobs = x.app.get(JobsService); await s.chat('STOP');
    const old = () => db.$executeRaw`update conversations set last_message_at = now() - interval '3 hours'`;
    await old(); await jobs.reminders(); await old(); await jobs.reminders(); await old(); await jobs.reminders();
    expect(await db.message.count({ where: { conversationId: c.id, kind: 'reminder' } })).toBe(1); expect(await db.message.count({ where: { conversationId: s.id, kind: 'reminder' } })).toBe(0);
    expect((await db.conversation.findUnique({ where: { id: c.id } }))!.status).toBe('NEEDS_HUMAN');
  });
  test('brand rules: a blocked action goes to a person', async () => {
    const admin = await login('admin'), c = await live('DLVSAMPLE100014'), n = await db.shipment.findFirstOrThrow({ where: { awb: 'DLVSAMPLE100014' } });
    await admin.put(`/api/brands/${n.brandId}`).send({ tone: 'formal', allowedActions: ['reattempt'], languages: ['en'] }).expect(200);
    await c.chat('I want to pay online'); expect((await db.conversation.findUnique({ where: { id: c.id } }))!.status).toBe('NEEDS_HUMAN');
    expect((await db.brand.findUnique({ where: { id: n.brandId } }))!.allowedActions).toContain('opt_out');
  });
  test('STOP in one test chat does not silence the next one; a new address reaches the shipment page', async () => {
    await db.brand.updateMany({ data: { allowedActions: ['reattempt', 'address', 'prepaid', 'rto', 'opt_out'] } });
    const a = await login('admin'), make = async () => (await a.post('/api/ndr/test').send({ reason_code: 'ADDRESS_ISSUE', language: 'en', customer_name: 'Same Phone' }).expect(200)).body;
    const say = (t: string, text: string) => request(x.http).post(`/api/chat/${t}/messages`).send({ text });
    const one = await make(); await say(one.chatToken, 'STOP');
    const two = await make(); await say(two.chatToken, 'Flat 302, Shanti Apartments, Sector 21, landmark SBI ATM, 400021'); await say(two.chatToken, 'Yes, correct');
    const phones = await db.shipment.findMany({ where: { awb: { in: [one.awb, two.awb] } }, select: { phoneHash: true } }); expect(new Set(phones.map((p) => p.phoneHash)).size).toBe(1);
    const n = await db.ndrEvent.findFirstOrThrow({ where: { shipment: { awb: two.awb } } }), page = (await a.get(`/api/ndr/${n.id}`).expect(200)).body;
    expect(page.actions[0]).toMatchObject({ type: 'address', status: 'SUCCEEDED', verified: true }); expect(page.shipment.address).toMatch(/^Fl.*Sector 21$/); expect(page.shipment.pincode).toBe('400021');
    expect(page.timeline.find((e: any) => e.type === 'NDR_CREATED').at).toBe(page.attemptedAt);
  });
  test('sandbox test NDR, dashboard, analytics, filters and timeline', async () => {
    const a = await login('admin'), t = (await a.post('/api/ndr/test').send({ reason_code: 'ADDRESS_ISSUE', language: 'ta', customer_name: 'Test Person' }).expect(200)).body;
    await request(x.http).get(`/api/chat/${t.chatToken}`).expect(200);
    const d = (await a.get('/api/dashboard').expect(200)).body; expect(d.totalNdr).toBe(2000); expect(d.rescued).toBeGreaterThan(0); expect(d.reattempts.successRate).toBeNull();
    await a.get('/api/analytics?source=all').expect(200); await a.get('/api/settings').expect(200);
    const l = (await a.get('/api/ndr?reason=ADDRESS_ISSUE&brand=boAt&language=ta&status=open&source=live').expect(200)).body; expect(l.total).toBeGreaterThan(0); expect(l.rows.every((r: any) => r.brand === 'boAt' && r.language === 'ta' && /^•/.test(r.phone))).toBe(true);
    const n = await db.ndrEvent.findFirstOrThrow({ where: { shipment: { awb: 'DLVSAMPLE100011' } } }), one = (await a.get(`/api/ndr/${n.id}`).expect(200)).body;
    expect(one.timeline.map((e: any) => e.type)).toEqual(expect.arrayContaining(['NDR_CREATED', 'NDR_IMPORTED', 'CONVERSATION_STARTED', 'AI_RESPONSE_SENT', 'HUMAN_TAKEOVER', 'REATTEMPT_SCHEDULED']));
  });
});
