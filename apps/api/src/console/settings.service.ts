import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { decrypt, encrypt } from '../common/crypto';
import { Db } from '../common/db';
import { config } from '../config';

export interface Tunables { autoStart: boolean; reminderAfterMin: number; handoffAfterMin: number; channelCostInr: number; freightPerRtoInr: number }

@Injectable()
export class SettingsService {
  constructor(private readonly db: Db) {}
  async get<T>(key: string): Promise<T | undefined> { return (await this.db.setting.findUnique({ where: { key } }))?.value as T | undefined; }
  set(key: string, value: any) { return this.db.setting.upsert({ where: { key }, create: { key, value }, update: { value } }); }

  async tunables(): Promise<Tunables> {
    const c = config();
    return { autoStart: c.AUTO_START, reminderAfterMin: c.REMINDER_AFTER_MIN, handoffAfterMin: c.HANDOFF_AFTER_MIN, channelCostInr: c.CHANNEL_COST_INR, freightPerRtoInr: 175, ...(await this.get<Partial<Tunables>>('tunables')) };
  }
  /** A key saved in Settings (encrypted) wins over the environment. */
  async tmsKey(): Promise<string | undefined> {
    const s = await this.get<{ enc: string }>('tmsKey');
    return s?.enc ? decrypt(s.enc) : config().TMS_API_KEY || undefined;
  }
  async requireTmsKey() {
    const k = await this.tmsKey();
    if (!k) throw new ServiceUnavailableException('No TMS key configured. Add one in Settings.');
    return k;
  }
  saveTmsKey = (key: string) => this.set('tmsKey', { enc: encrypt(key), last4: key.slice(-4) });
}
