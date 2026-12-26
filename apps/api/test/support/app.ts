import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client } from 'pg';
import Redis from 'ioredis';
import { resetConfig } from '../../src/config';
import { istDate } from '../../src/common/clock';
import { FakeTms } from './fake-tms';
import { migrate } from '../../scripts/migrate';
import { seed } from '../../scripts/seed';

export const PASSWORD = 'test-password-123';
export async function boot(env: Record<string, string> = {}) {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://rescue:rescue@localhost:5432/rescue_test';
  if (!/test/.test(new URL(url).pathname)) throw new Error('Refusing to wipe a database that is not named *test*');
  Object.assign(process.env, {
    NODE_ENV: 'test', DATABASE_URL: url, REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/9', JWT_SECRET: 'test-secret-test-secret-test', ENCRYPTION_KEY: '0'.repeat(64), TMS_BASE_URL: 'http://127.0.0.1:1',
    CLOCK_OVERRIDE: '2026-12-29T04:30:00Z', EVAL_ENABLED: 'true', RUN_WORKERS: 'false', TMS_API_KEY: 'live-key', TMS_RATE_PER_MIN: '100000', TMS_BACKGROUND_PER_MIN: '100000', TMS_BACKOFF_MS: '5', TMS_TIMEOUT_MS: '3000', LLM_API_KEY: '', WEBHOOK_SECRET: 'hook-secret', ...env,
  });
  resetConfig();
  const log = console.log; console.log = () => undefined;
  const db = new Client({ connectionString: url }); await db.connect();
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public'); await db.end();
  const r = new Redis(process.env.REDIS_URL!); await r.flushdb(); await r.quit();
  await migrate(url); await seed(url, PASSWORD);
  console.log = log;
  const tms = await new FakeTms(() => istDate(0)).start();
  process.env.TMS_BASE_URL = tms.url; resetConfig();
  tms.tenant('live-key');
  const { createApp } = await import('../../src/main');
  const app: NestExpressApplication = await createApp(false); await app.init();
  return { app, tms, http: app.getHttpServer(), stop: async () => { await app.close(); await tms.stop(); } };
}
