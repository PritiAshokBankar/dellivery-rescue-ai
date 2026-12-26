import { boot } from './support/app';
import { TmsClient } from '../src/tms/tms.client';
test('the shared limiter keeps bursts under the cap and honours Retry-After', async () => {
  const x = await boot({ TMS_RATE_PER_MIN: '5', TMS_BACKGROUND_PER_MIN: '3' }), c = x.app.get(TmsClient);
  try {
    const deadline = () => Date.now() + 1500;
    const r = await Promise.allSettled(Array.from({ length: 9 }, () => c.once('live-key', 'GET', '/v1/ndr', { deadline: deadline() })));
    expect(r.filter((v) => v.status === 'fulfilled')).toHaveLength(5); expect(x.tms.requests).toHaveLength(5);
    await expect(c.once('live-key', 'GET', '/v1/ndr', { deadline: deadline(), priority: 'background' })).rejects.toThrow('RATE_BUDGET');
    x.tms.tenant('other-key'); x.tms.faults = [{ kind: '429', times: 1 }]; const t = Date.now();
    await c.get('other-key', '/v1/ndr'); expect(Date.now() - t).toBeGreaterThan(950); // waited the 1s the TMS asked for
  } finally { await x.stop(); }
});
