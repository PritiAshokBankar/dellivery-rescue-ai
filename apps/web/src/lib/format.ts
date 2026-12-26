export const REASON: Record<string, string> = { CUSTOMER_NOT_REACHABLE: 'Not reachable', ADDRESS_ISSUE: 'Address issue', FUTURE_DELIVERY_REQUESTED: 'Wants later date', CUSTOMER_REFUSED: 'Refused', COD_NOT_READY: 'Cash not ready' };
export const LANG: Record<string, string> = { en: 'English', hi: 'Hindi', hinglish: 'Hinglish', ta: 'Tamil', unknown: 'Not known' };
export const OUTCOME: Record<string, string> = { reattempt: 'Re-attempt booked', address: 'Address corrected', prepaid: 'Switched to prepaid', rto: 'Return confirmed', opt_out: 'Opted out', closed_politely: 'Closed politely', no_reply: 'No reply', closed_by_agent: 'Closed by agent' };
export const ACTION: Record<string, string> = { reattempt: 'Re-attempt', address: 'Address update', prepaid: 'Switch to prepaid', rto: 'Return to origin', opt_out: 'Opt-out' };
export const STATUS: Record<string, { label: string; tone: Tone }> = {
  AI_ACTIVE: { label: 'AI active', tone: 'blue' }, NEEDS_HUMAN: { label: 'Needs a person', tone: 'amber' }, HUMAN: { label: 'With agent', tone: 'violet' }, RESOLVED: { label: 'Resolved', tone: 'green' }, CLOSED: { label: 'Closed', tone: 'gray' }, OPTED_OUT: { label: 'Opted out', tone: 'gray' },
};
export type Tone = 'blue' | 'amber' | 'violet' | 'green' | 'gray' | 'red';
export const EVENT: Record<string, string> = {
  NDR_CREATED: 'Delivery attempt failed', NDR_IMPORTED: 'NDR imported from TMS', CONVERSATION_STARTED: 'Conversation started', CUSTOMER_MESSAGE_RECEIVED: 'Customer message received', AI_RESPONSE_SENT: 'AI reply sent', CUSTOMER_CONFIRMED: 'Customer confirmed',
  PINCODE_CHECKED: 'Pincode checked', ADDRESS_UPDATED: 'Address updated in TMS', REATTEMPT_SCHEDULED: 'Re-attempt scheduled in TMS', PAYMENT_MODE_UPDATED: 'Payment mode changed in TMS', RTO_CONFIRMED: 'Return confirmed in TMS', CUSTOMER_OPTED_OUT: 'Opt-out recorded in TMS', REMINDER_SENT: 'Reminder sent',
  HUMAN_ESCALATION: 'Passed to operations', HUMAN_TAKEOVER: 'Agent took over', AGENT_RELEASED: 'Agent released to AI', AGENT_MESSAGE_SENT: 'Agent message sent', CONVERSATION_CLOSED: 'Conversation closed', TMS_API_FAILURE: 'TMS call failed', RETRY_ATTEMPT: 'Retrying with the same key',
};
export const when = (d: string) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const clock = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const day = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const ago = (d: string) => { const m = Math.max(0, Math.round((Date.now() - +new Date(d)) / 60000)); return m < 1 ? 'now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };
export const since = (d: string) => (ago(d) === 'now' ? 'just now' : `${ago(d)} ago`);
export const num = (n: number | null | undefined) => (n == null ? '–' : n.toLocaleString('en-IN'));
export const pct = (n: number | null | undefined) => (n == null ? '–' : `${(n * 100).toFixed(1)}%`);
export const inr = (n: number | null | undefined, dp = 0) => (n == null ? '–' : `₹${n.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp })}`);
export const mins = (n: number | null | undefined) => (n == null ? '–' : n < 1 ? '< 1 min' : n < 90 ? `${Math.round(n)} min` : `${(n / 60).toFixed(1)} h`);
