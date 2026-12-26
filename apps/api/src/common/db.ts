import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';
import { config } from '../config';

@Injectable()
export class Db extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: config().DATABASE_URL, max: 10 }) });
  }
  async onModuleDestroy() { await this.$disconnect(); }

  event(shipmentId: string, type: string, detail: object = {}, conversationId?: string | null, actor = 'system') {
    return this.timelineEvent.create({ data: { shipmentId, type, detail, conversationId, actor } });
  }
  audit(userId: string | null, action: string, target = '', detail: object = {}) {
    return this.auditLog.create({ data: { userId, action, target, detail } });
  }
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client = new Redis(config().REDIS_URL, { maxRetriesPerRequest: null });
  constructor() { this.client.on('error', (e) => console.error('[redis]', e.message)); }
  async onModuleDestroy() { await this.client.quit().catch(() => undefined); }

  /** Serialises work on one conversation or shipment across every API and worker process. */
  async withLock<T>(name: string, fn: () => Promise<T>, waitMs = 90_000): Promise<T> {
    const key = `lock:${name}`, token = randomUUID(), ttl = 120_000, until = Date.now() + waitMs;
    while (!(await this.client.set(key, token, 'PX', ttl, 'NX'))) {
      if (Date.now() > until) throw new Error(`Timed out waiting for lock ${name}`);
      await new Promise((r) => setTimeout(r, 60 + Math.random() * 90));
    }
    const own = (cmd: string) => `if redis.call('get',KEYS[1])==ARGV[1] then return ${cmd} else return 0 end`;
    const beat = setInterval(() => void this.client.eval(own(`redis.call('pexpire',KEYS[1],${ttl})`), 1, key, token).catch(() => undefined), ttl / 3);
    try {
      return await fn();
    } finally {
      clearInterval(beat);
      await this.client.eval(own(`redis.call('del',KEYS[1])`), 1, key, token);
    }
  }
}
