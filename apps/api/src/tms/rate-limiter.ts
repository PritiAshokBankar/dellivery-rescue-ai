import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { RedisService } from '../common/db';
import { config } from '../config';

export type Priority = 'interactive' | 'background';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sliding 60s window per TMS key, held in Redis so the API and worker processes share one budget.
 * Background polling has a smaller cap, so a full sync cannot starve a customer who is waiting.
 */
const TAKE = `
local t=redis.call('TIME'); local now=t[1]*1000+math.floor(t[2]/1000)
local pause=tonumber(redis.call('get',KEYS[2]) or '0'); if pause>now then return pause-now end
redis.call('zremrangebyscore',KEYS[1],0,now-60000)
if redis.call('zcard',KEYS[1])>=tonumber(ARGV[1]) then
  local first=redis.call('zrange',KEYS[1],0,0,'WITHSCORES'); return math.max(50,first[2]+60000-now) end
redis.call('zadd',KEYS[1],now,ARGV[2]); redis.call('pexpire',KEYS[1],61000); return 0`;

@Injectable()
export class RateLimiter {
  constructor(private readonly redis: RedisService) {}

  async acquire(tenantRef: string, priority: Priority, deadline: number) {
    const max = priority === 'background' ? config().TMS_BACKGROUND_PER_MIN : config().TMS_RATE_PER_MIN;
    for (;;) {
      const wait = Number(await this.redis.client.eval(TAKE, 2, `rl:${tenantRef}`, `rl:pause:${tenantRef}`, max, randomUUID()));
      if (wait <= 0) return;
      if (Date.now() + wait > deadline) throw new Error('RATE_BUDGET_EXHAUSTED');
      await sleep(wait + 10);
    }
  }
  /** A 429 pauses every process using this key for exactly as long as the TMS asked. */
  async pause(tenantRef: string, ms: number) {
    const [s, us] = await this.redis.client.time();
    await this.redis.client.set(`rl:pause:${tenantRef}`, String(Number(s) * 1000 + Math.floor(Number(us) / 1000) + ms), 'PX', ms + 1000);
  }
}
