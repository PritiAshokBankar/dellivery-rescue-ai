export const maskPhone = (p: string) => (p ? '••••••' + p.replace(/\D/g, '').slice(-4) : '');
export const maskAddress = (line1: string) => (line1.length <= 4 ? '••••' : line1.slice(0, 2) + '•••• ' + (line1.split(',').pop() ?? '').trim());

const PHONE = /(?:\+?91[\s-]?|\b0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;
const PIN = /(?<!\d)[1-9]\d{2}\s?\d{3}(?!\d)/g;
const KEYISH = /(Bearer\s+)\S+|\b(?:sk|tms|key)[-_][A-Za-z0-9_-]{8,}/gi;

/** For free text that a person or a log may see: contact numbers, emails and credentials disappear. */
export const redact = (s: string) =>
  s.replace(KEYISH, '$1[KEY]').replace(EMAIL, '[EMAIL]').replace(PHONE, (m) => (m.replace(/\D/g, '').length >= 10 ? '[PHONE]' : m));
/** For text leaving our boundary. Stricter: also removes PINs, long numbers and any value we already know belongs to the customer. */
export function maskForLlm(text: string, known: (string | undefined)[] = []): string {
  let t = redact(text);
  for (const k of known.flatMap((v) => (v ? [v, ...v.split(/[\s,]+/).filter((x) => x.length > 3)] : []))) {
    t = t.replace(new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[REDACTED]');
  }
  return t.replace(PIN, '[PINCODE]').replace(/\d{4,}/g, '[NUMBER]');
}
