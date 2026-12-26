import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'crypto';
import { config } from '../config';

/** 64 hex characters are used as they are; any other long random string (such as Render's generated base64) is hashed to 32 bytes. */
const key = () => { const k = config().ENCRYPTION_KEY; return /^[0-9a-f]{64}$/i.test(k) ? Buffer.from(k, 'hex') : createHash('sha256').update(k).digest(); };
/** AES-256-GCM. Used for TMS keys and customer addresses at rest. */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function decrypt(enc: string): string {
  const b = Buffer.from(enc, 'base64');
  const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
/** Keyed hash: a 10-digit phone number is trivially brute-forced from a plain hash. */
export const phoneHash = (p: string) => createHmac('sha256', key()).update(p.replace(/\D/g, '').slice(-10)).digest('hex');
export const tenantRefOf = (apiKey: string) => sha('tms:' + apiKey).slice(0, 16);
export const canonical = (v: unknown): string =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? '{' + Object.keys(v as object).sort().map((k) => JSON.stringify(k) + ':' + canonical((v as any)[k])).join(',') + '}'
    : JSON.stringify(v ?? null);
