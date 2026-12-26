'use client';
import { ACTION, day, EVENT, LANG, REASON, when } from '@/lib/format';
import { cn } from './ui';

function describe(t: string, d: any): string {
  const s: string[] = [];
  if (d.reason) s.push(REASON[d.reason] ?? String(d.reason).replaceAll('_', ' '));
  if (d.remark) s.push(d.remark);
  if (d.date) s.push(`${day(d.date)}, ${d.slot}`);
  if (d.actions) s.push(d.actions.map((a: string) => ACTION[a] ?? a).join(' and '));
  if (d.action) s.push(ACTION[d.action] ?? d.action);
  if (d.pincode) s.push(`Pincode ${d.pincode}${d.serviceable === false ? ' is not served' : d.serviceable === true ? ' is served' : ''}`);
  if (d.error) s.push(d.error);
  if (d.note && t === 'TMS_API_FAILURE') s.push(d.note);
  if (d.language) s.push(LANG[d.language] ?? d.language);
  if (d.recoveredFromLostResponse) s.push('The TMS lost its response; confirmed by reading the shipment');
  if (d.verified === true) s.push('Verified by read-back'); else if (d.verified === false) s.push('Accepted, not visible in read-back');
  if (d.suppressed) s.push('Customer had opted out, no message sent');
  return s.join(' · ');
}
const RED = ['TMS_API_FAILURE'], AMBER = ['HUMAN_ESCALATION', 'RETRY_ATTEMPT'], GREEN = ['REATTEMPT_SCHEDULED', 'ADDRESS_UPDATED', 'PAYMENT_MODE_UPDATED', 'RTO_CONFIRMED', 'CUSTOMER_OPTED_OUT'];
export const Timeline = ({ events }: { events: any[] }) => (
  <ol className="px-5 py-4">{events.map((e, i) => <li key={e.id} className="relative flex gap-4 pb-4 last:pb-0">
    {i < events.length - 1 && <span className="absolute left-[4px] top-4 h-full w-px bg-line" />}
    <span className={cn('relative mt-1.5 h-[9px] w-[9px] shrink-0 rounded-full', RED.includes(e.type) ? 'bg-red-600' : AMBER.includes(e.type) ? 'bg-amber-500' : GREEN.includes(e.type) ? 'bg-emerald-600' : 'bg-slate-300')} />
    <div className="min-w-0 flex-1 text-sm"><div className="flex flex-wrap items-baseline justify-between gap-x-4"><p className="font-medium">{EVENT[e.type] ?? e.type}</p><time className="text-xs text-ink-soft">{when(e.at)}</time></div>
      <p className="break-words text-[13px] text-ink-soft">{[describe(e.type, e.detail), !['system', 'ai', 'customer', 'courier'].includes(e.actor) && `by ${e.actor.startsWith('agent:') ? 'agent' : e.actor}`].filter(Boolean).join(' · ')}</p></div>
  </li>)}</ol>
);
