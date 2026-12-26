export type ActionType = 'reattempt' | 'address' | 'prepaid' | 'rto' | 'opt_out';
export interface TmsAction { type: ActionType; payload: Record<string, any> }

export const ENDPOINT: Record<ActionType, string> = { reattempt: 'reattempt', address: 'address', prepaid: 'payment-mode', rto: 'rto', opt_out: 'opt-out' };

function* objects(v: any): Generator<Record<string, any>> {
  if (Array.isArray(v)) for (const x of v) yield* objects(x);
  else if (v && typeof v === 'object') { yield v; for (const x of Object.values(v)) yield* objects(x); }
}
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();

/**
 * Does the shipment read back from the TMS show that this write took effect?
 * The docs do not publish the shipment schema, so we look for the VALUES we wrote, sitting together in one object, not for
 * guessed field names. Anything ambiguous returns false; the caller then retries with the same Idempotency-Key, which is safe.
 */
export function showsAction(shipment: any, a: TmsAction): boolean {
  if (!shipment) return false;
  const p = a.payload;
  for (const o of objects(shipment)) {
    const vals = Object.values(o).filter((v) => typeof v !== 'object').map(norm);
    const label = Object.entries(o).filter(([k, v]) => /^(status|state|type|event|action|code|kind|name)$/i.test(k) && typeof v === 'string').map(([, v]) => norm(v));
    if (a.type === 'reattempt') {
      if (vals.some((v) => v.startsWith(p.date)) && vals.includes(p.slot)) return true;
      if (vals.some((v) => v.includes(p.date) && v.includes(p.slot))) return true; // e.g. a timeline sentence
    } else if (a.type === 'address') {
      // The landmark is part of the proof. When only the landmark changes, the old line and pincode are already there,
      // and matching on those alone would report a failed write as a success.
      const need = [p.line1, p.pincode, p.landmark].map(norm).filter(Boolean);
      if (need.every((x) => vals.includes(x)) || vals.some((v) => need.every((x) => v.includes(x)))) return true;
    } else if (a.type === 'prepaid') {
      // The real sandbox adds a payment_link to the shipment. That link is the proof, whatever wording payment_mode uses.
      if (Object.entries(o).some(([k, v]) => (/^payment_?mode$/i.test(k) && /^prepaid/.test(norm(v))) || (/^payment_?link$/i.test(k) && typeof v === 'string' && !!v.trim()))) return true;
    } else if (a.type === 'rto') {
      if (label.some((v) => /^rto|return[_ -]?to[_ -]?origin/.test(v)) || Object.entries(o).some(([k, v]) => /^rto/i.test(k) && v === true)) return true;
    } else if (a.type === 'opt_out') {
      if (Object.entries(o).some(([k, v]) => /opt(ed)?[_-]?out/i.test(k) && !!v && v !== 'false') || label.some((v) => /opt(ed)?[_ -]?out/.test(v))) return true;
    }
  }
  return false;
}
