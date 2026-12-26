import { z } from 'zod';

const bool = (d: boolean) => z.string().optional().transform((v) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v)));
const num = (d: number) => z.coerce.number().default(d);

const Env = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: num(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(24, 'JWT_SECRET must be at least 24 characters'),
  ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, 'ENCRYPTION_KEY must be 64 hex chars (openssl rand -hex 32)'),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  PUBLIC_API_URL: z.string().optional(),
  WEBHOOK_SECRET: z.string().optional(),

  TMS_BASE_URL: z.string().url().default('https://d2fx6o52qv8n2b.cloudfront.net'),
  TMS_API_KEY: z.string().optional(),
  TMS_RATE_PER_MIN: num(28), // the TMS allows 30; stay under it
  TMS_BACKGROUND_PER_MIN: num(14), // polling may never starve customer-facing calls
  TMS_TIMEOUT_MS: num(10_000),
  TMS_MAX_ATTEMPTS: num(6),
  TMS_DEADLINE_MS: num(75_000),
  TMS_BACKOFF_MS: num(400),

  EVAL_ENABLED: bool(false),
  RUN_WORKERS: bool(true),
  AUTO_START: bool(true),
  AUTO_START_PER_TICK: num(10),
  POLL_INTERVAL_MIN: num(5),
  REMINDER_AFTER_MIN: num(30),
  HANDOFF_AFTER_MIN: num(30),
  CHANNEL_COST_INR: num(0),

  LLM_API_KEY: z.string().optional(),
  LLM_BASE_URL: z.string().default('https://api.openai.com/v1'),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  LLM_INR_PER_M_INPUT: num(13),
  LLM_INR_PER_M_OUTPUT: num(52),
  LLM_TIMEOUT_MS: num(8_000),

  CLOCK_OVERRIDE: z.string().optional(),
});
export type AppConfig = z.infer<typeof Env>;

let cached: AppConfig | undefined;
export function config(): AppConfig {
  if (!cached) {
    const r = Env.safeParse(process.env);
    if (!r.success) throw new Error('Invalid environment:\n' + r.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'));
    cached = r.data;
  }
  return cached;
}
export const resetConfig = () => (cached = undefined);
