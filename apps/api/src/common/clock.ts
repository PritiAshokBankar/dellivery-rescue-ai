import { config } from '../config';

const IST_MS = 5.5 * 3600_000;
export const SLOTS = ['morning', 'afternoon', 'evening'] as const;
export type Slot = (typeof SLOTS)[number];
const SLOT_END_HOUR: Record<Slot, number> = { morning: 12, afternoon: 17, evening: 21 };
export const MAX_DAYS_AHEAD = 3;

/** CLOCK_OVERRIDE exists for tests and the eval harness. It is ignored in production. */
export function now(): Date {
  const c = config();
  return c.CLOCK_OVERRIDE && c.NODE_ENV !== 'production' ? new Date(c.CLOCK_OVERRIDE) : new Date();
}
/** Calendar date in India, whatever timezone the server runs in. */
export const istDate = (offset = 0, at = now()) => new Date(at.getTime() + IST_MS + offset * 86400_000).toISOString().slice(0, 10);
export const istHour = (at = now()) => new Date(at.getTime() + IST_MS).getUTCHours();
export const weekday = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay();
export const offsetOf = (iso: string, at = now()) => Math.round((Date.parse(iso) - Date.parse(istDate(0, at))) / 86400_000);

export type DateProblem = 'invalid' | 'past' | 'too_far' | 'sunday' | 'slot_passed';
/** The one place that decides whether a re-attempt date is legal. Used when offering, confirming and writing. */
export function dateProblem(iso: string, slot?: Slot, at = now()): DateProblem | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(Date.parse(iso)) || new Date(iso + 'T00:00:00Z').toISOString().slice(0, 10) !== iso) return 'invalid';
  const off = offsetOf(iso, at);
  if (off < 0) return 'past';
  if (off > MAX_DAYS_AHEAD) return 'too_far';
  if (weekday(iso) === 0) return 'sunday';
  if (off === 0 && istHour(at) >= SLOT_END_HOUR[slot ?? 'evening']) return 'slot_passed';
  return null;
}
export const allowedDates = (at = now()) => [0, 1, 2, 3].map((o) => istDate(o, at)).filter((d) => !dateProblem(d, undefined, at));
/** Nearest legal day after `iso`, otherwise the nearest one before it. */
export function nearestAllowed(iso: string, slot?: Slot, at = now()): string | undefined {
  const ok = [0, 1, 2, 3].map((o) => istDate(o, at)).filter((d) => !dateProblem(d, slot, at));
  return ok.find((d) => d > iso) ?? ok.reverse().find((d) => d < iso);
}
