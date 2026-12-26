/** Local stand-in for the TMS sandbox, for offline development only. npm run tms:fake  (key: local-dev-key, port 4100) */
import { FakeTms } from './fake-tms';
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const t = new FakeTms(today);
t.tenant('local-dev-key', 2000); t.ratePerMin = Number(process.env.FAKE_RATE ?? 30); t.randomFail = 0.05; t.randomLost = 0.1;
void t.start().then(() => { t.server.close(); t.server.listen(4100, () => console.log('FAKE TMS on :4100, key local-dev-key')); });
