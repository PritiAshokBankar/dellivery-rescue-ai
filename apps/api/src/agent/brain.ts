import { allowedDates, dateProblem, nearestAllowed, Slot } from '../common/clock';
import { ActionType, TmsAction } from '../tms/evidence';
import { hasHouseNumber } from './address';
import { P, ReplyKey } from './replies';
import { Asked, Understanding } from './types';

export interface ConvState {
  asked: Asked;
  draft: { date?: string; slot?: Slot; line1?: string; landmark?: string; noLandmark?: boolean; pincode?: string; pinOk?: boolean; city?: string };
  pending: TmsAction[] | null;
  done: ActionType[];
  unclear: number;
  pinFails: number;
  callBefore?: boolean;
}
export const newState = (): ConvState => ({ asked: 'opening', draft: {}, pending: null, done: [], unclear: 0, pinFails: 0 });

export interface BrainCtx {
  reason: string; remark: string; paymentMode: string; allowed: ActionType[];
  current: { line1: string; landmark?: string; city: string; pincode: string };
}
export type Say = [ReplyKey, P?];
export interface Step {
  say: Say[];
  do?:
    | { kind: 'execute'; actions: TmsAction[] }
    | { kind: 'check_pincode'; pincode: string }
    | { kind: 'opt_out' }
    | { kind: 'handoff'; reason: string }
    | { kind: 'close'; reason: string };
}


/**
 * The conversation policy. Pure: (understanding, state) in, sentences and at most one effect out; no I/O.
 * A write can only come from one place, the "customer confirmed what we read back" branch.
 */
export function decide(u: Understanding, st: ConvState, ctx: BrainCtx): Step {
  const has = (i: Parameters<typeof u.intents.has>[0]) => u.intents.has(i);
  if (has('opt_out')) return { say: [], do: { kind: 'opt_out' } };

  const when = !!(u.date || u.slot || u.anySlot || u.dateAmbiguous);
  const addrData = !!(u.line1 || u.landmark || u.pincode || u.noLandmark);
  const actionable = when || addrData || has('rto') || has('prepaid');
  if (u.callBefore) st.callBefore = true;

  if (has('already_paid') || has('already_received') || has('wrong_person')) {
    st.pending = null;
    return { say: [['handoff']], do: { kind: 'handoff', reason: has('already_paid') ? 'Customer says they already paid' : has('already_received') ? 'Customer says they already received it' : 'Wrong person or number' } };
  }
  if (has('human') && !actionable) { st.pending = null; return { say: [['handoff']], do: { kind: 'handoff', reason: 'Customer asked for a person' } }; }
  if (has('abuse') && !actionable && !(has('affirm') && st.pending)) { st.pending = null; return { say: [['close_politely']], do: { kind: 'close', reason: 'abuse' } }; }

  // --- The customer answers our read-back -------------------------------------------------
  if (st.pending) {
    const p = st.pending, re = p.find((a) => a.type === 'reattempt')?.payload, ad = p.find((a) => a.type === 'address')?.payload;
    const newWhen = (u.date && u.date !== re?.date) || (u.slot && u.slot !== re?.slot) || u.dateAmbiguous;
    const newAddr = (u.line1 && u.line1 !== ad?.line1) || (u.landmark && u.landmark !== ad?.landmark) || (u.pincode && u.pincode !== ad?.pincode);
    const isRto = p[0].type === 'rto';
    const switches = (has('rto') && !isRto) || (has('prepaid') && !p.some((a) => a.type === 'prepaid')) || (isRto && (has('want') || newWhen || newAddr));
    const repeats = (isRto && has('rto')) || (p[0].type === 'prepaid' && has('prepaid'));
    if (!newWhen && !newAddr && !switches && !has('promise') && ((has('affirm') && !has('deny')) || repeats)) {
      return { say: [], do: { kind: 'execute', actions: p } };
    }
    if (!actionable && has('deny')) {
      st.pending = null;
      st.asked = isRto ? 'when' : 'change';
      return { say: [isRto ? ['kept', { dates: allowedDates() }] : ['ask_change']] };
    }
  }

  const say: Say[] = [];
  if (has('promise')) {
    if (!has('rto') && !when && !addrData && !has('prepaid')) { st.asked = 'choice'; st.pending = null; return { say: [['no_promise']] }; }
    say.push(['no_promise']);
  }

  // --- New or changed requests ------------------------------------------------------------
  if (has('rto')) {
    st.draft = {};
    return propose(st, ctx, [{ type: 'rto', payload: { reason: u.neverOrdered ? 'customer_did_not_order' : 'customer_refused' } }], [[u.neverOrdered && !say.length ? 'confirm_rto_not_ordered' : 'confirm_rto']], say.length ? [] : say);
  }
  if (when) {
    const stop = takeWhen(u, st);
    if (stop && !addrData && !has('prepaid')) return { say: st.done.includes('reattempt') ? [] : stop, ...(st.done.includes('reattempt') ? booked(st) : {}) };
  }
  if (addrData) return address(u, st, ctx, say);
  if (has('address') && !when) {
    if (st.done.includes('address')) return booked(st);
    st.asked = 'address';
    return { say: [...say, ['ask_address']] };
  }
  if (has('prepaid')) {
    if (st.done.includes('prepaid')) return { say: [['already_done']] };
    if (/prepaid/i.test(ctx.paymentMode)) { st.asked = 'when'; return { say: [['already_prepaid', { dates: allowedDates() }]] }; }
    const actions: TmsAction[] = [{ type: 'prepaid', payload: { mode: 'prepaid' } }];
    if (st.draft.date && st.draft.slot && when) actions.push(reattempt(st));
    return propose(st, ctx, actions, [[actions.length > 1 ? 'confirm_prepaid_reattempt' : 'confirm_prepaid', st.draft]], say);
  }
  if (when) return schedule(st, ctx, say);

  // --- Nothing concrete yet ---------------------------------------------------------------
  if (st.done.length && (has('affirm') || has('thanks') || has('greeting') || has('deny'))) return { say: [[has('thanks') ? 'thanks' : 'already_done']] };
  if (has('off_topic') || has('injection')) return { say: [['redirect'], ...nextQuestion(st, ctx)] };
  if (has('want') || has('affirm') || has('greeting')) { st.unclear = 0; return { say: nextQuestion(st, ctx) }; }
  if (has('deny')) { st.asked = 'choice'; return { say: [['ask_choice']] }; }
  if (has('thanks')) return { say: [['thanks'], ...(st.done.length ? [] : nextQuestion(st, ctx))] };

  st.unclear++;
  if (st.unclear >= 3) return { say: [['handoff']], do: { kind: 'handoff', reason: 'Agent could not understand the customer' } };
  return { say: [['redirect'], ...(st.done.length ? [] : nextQuestion(st, ctx))] };
}

/** Repeats the open question instead of starting over. */
function nextQuestion(st: ConvState, ctx: BrainCtx): Say[] {
  if (st.pending) return confirmLine(st, ctx);
  const d = st.draft;
  if (st.asked === 'line1') return [['ask_line1']];
  if (st.asked === 'landmark') return [['ask_landmark']];
  if (st.asked === 'pincode') return [['ask_pincode']];
  if (d.date && !d.slot) { st.asked = 'slot'; return [['ask_slot', d]]; }
  if (d.slot && !d.date) { st.asked = 'date'; return [['ask_date', { ...d, dates: allowedDates() }]]; }
  if (ctx.reason === 'ADDRESS_ISSUE' && !st.done.includes('address') && st.asked !== 'choice') { st.asked = 'address'; return [['ask_address']]; }
  if (ctx.reason === 'COD_NOT_READY' && !st.done.includes('prepaid') && st.asked === 'opening') { return [['ask_cod_choice']]; }
  st.asked = 'when';
  return [['ask_when', { dates: allowedDates() }]];
}

/** Merges day and slot into the draft. Returns sentences when the customer has to choose again. */
function takeWhen(u: Understanding, st: ConvState): Say[] | null {
  const d = st.draft, dates = allowedDates();
  if (u.slot) d.slot = u.slot;
  if (u.anySlot && !d.slot) d.slot = 'afternoon';
  if (u.dateAmbiguous) { d.date = undefined; st.pending = null; st.asked = 'date'; return [['which_day', { dates }]]; }
  if (u.date) d.date = u.date;
  if (!d.date) return null;
  const problem = dateProblem(d.date, d.slot);
  if (!problem) return null;
  st.pending = null;
  if (problem === 'sunday' || problem === 'slot_passed') {
    const alt = nearestAllowed(d.date, d.slot);
    d.date = alt;
    if (alt && d.slot) { st.pending = [reattempt(st)]; st.asked = 'confirm'; return [[problem], ['confirm_reattempt', { ...d }]]; }
    st.asked = 'slot';
    return [[problem], ['ask_slot', { ...d }]];
  }
  d.date = undefined;
  st.asked = 'date';
  return [[problem === 'past' ? 'past' : 'too_far', { dates }]];
}
const reattempt = (st: ConvState): TmsAction => ({
  type: 'reattempt', payload: { date: st.draft.date, slot: st.draft.slot, note: st.callBefore ? 'Customer confirmed on chat. Please call before arriving.' : 'Customer confirmed on chat.' },
});

function schedule(st: ConvState, ctx: BrainCtx, say: Say[]): Step {
  const d = st.draft;
  if (st.done.includes('reattempt') || st.done.includes('rto')) return booked(st);
  st.pending = null;
  if (!d.slot) { st.asked = 'slot'; return { say: [...say, ['ask_slot', { ...d }]] }; }
  if (!d.date) { st.asked = 'date'; return { say: [...say, ['ask_date', { ...d, dates: allowedDates() }]] }; }
  // Mid-address, keep the slot and finish the address first; otherwise book the slot alone.
  return propose(st, ctx, [reattempt(st)], [['confirm_reattempt', { ...d }]], say);
}

function address(u: Understanding, st: ConvState, ctx: BrainCtx, say: Say[]): Step {
  const d = st.draft;
  if (st.done.includes('address') || st.done.includes('rto')) return booked(st);
  st.pending = null;
  if (u.line1) d.line1 = u.line1;
  if (u.landmark) { d.landmark = u.landmark; d.noLandmark = false; }
  if (u.noLandmark) d.noLandmark = true;
  if (u.pincode) { d.pincode = u.pincode; d.pinOk = false; }

  if (d.pincode && !/^[1-9]\d{5}$/.test(d.pincode)) {
    const bad = d.pincode;
    d.pincode = undefined;
    st.asked = 'pincode';
    return pinFailed(st, ['bad_pincode', { pincode: bad }], say);
  }
  if (d.pincode && !d.pinOk) return { say, do: { kind: 'check_pincode', pincode: d.pincode } };
  return finishAddress(st, ctx, say);
}
function pinFailed(st: ConvState, line: Say, say: Say[]): Step {
  st.pinFails++;
  if (st.pinFails >= 3) return { say: [...say, line, ['handoff']], do: { kind: 'handoff', reason: 'Pincode rejected three times' } };
  return { say: [...say, line] };
}
/** Continues after the TMS answered the serviceability question. */
export function afterPincode(st: ConvState, ctx: BrainCtx, r: { serviceable: boolean; city?: string } | null): Step {
  if (!r) return { say: [['handoff']], do: { kind: 'handoff', reason: 'Pincode service unavailable, address not written' } };
  const pincode = st.draft.pincode!;
  if (!r.serviceable) { st.draft.pincode = undefined; st.asked = 'pincode'; return pinFailed(st, ['unserviceable', { pincode }], []); }
  st.draft.pinOk = true;
  st.draft.city = r.city;
  return finishAddress(st, ctx, []);
}
function finishAddress(st: ConvState, ctx: BrainCtx, say: Say[]): Step {
  const d = st.draft;
  if (!d.line1) {
    // "Only the pincode was wrong": keep the line we have, provided it has a house number and that was not the complaint.
    if (/house number/i.test(ctx.remark) || !hasHouseNumber(ctx.current.line1)) { st.asked = 'line1'; return { say: [...say, ['ask_line1']] }; }
    if (!d.pincode && /pincode/i.test(ctx.remark)) { st.asked = 'pincode'; return { say: [...say, ['ask_pincode']] }; }
  } else if (!hasHouseNumber(d.line1)) { d.line1 = undefined; st.asked = 'line1'; return { say: [...say, ['ask_line1']] }; }
  if (!d.landmark && !d.noLandmark && !ctx.current.landmark) { st.asked = 'landmark'; return { say: [...say, ['ask_landmark']] }; }
  if (d.line1 && !d.pincode) { st.asked = 'pincode'; return { say: [...say, ['ask_pincode']] }; }

  const payload = { line1: d.line1 ?? ctx.current.line1, landmark: d.landmark ?? ctx.current.landmark ?? '', city: d.city ?? ctx.current.city, pincode: d.pincode ?? ctx.current.pincode };
  const actions: TmsAction[] = [{ type: 'address', payload }];
  if (d.date && d.slot && !dateProblem(d.date, d.slot) && !st.done.includes('reattempt')) actions.push(reattempt(st));
  return propose(st, ctx, actions, [[actions.length > 1 ? 'confirm_address_reattempt' : 'confirm_address', { ...payload, date: d.date, slot: d.slot }]], say);
}

function propose(st: ConvState, ctx: BrainCtx, actions: TmsAction[], line: Say[], say: Say[]): Step {
  if (st.done.includes('rto') || actions.some((a) => st.done.includes(a.type)) || (actions[0].type === 'rto' && st.done.includes('reattempt'))) return booked(st);
  const blocked = actions.find((a) => !ctx.allowed.includes(a.type));
  if (blocked) { st.pending = null; return { say: [...say, ['handoff']], do: { kind: 'handoff', reason: `Brand does not allow the agent to do: ${blocked.type}` } }; }
  st.pending = actions;
  st.asked = 'confirm';
  st.unclear = 0;
  return { say: [...say, ...line] };
}
function booked(st: ConvState): Step {
  st.pending = null;
  return { say: [['already_booked']], do: { kind: 'handoff', reason: 'Customer wants to change something already sent to the courier' } };
}
function confirmLine(st: ConvState, _ctx: BrainCtx): Say[] {
  const p = st.pending!, r = p.find((a) => a.type === 'reattempt')?.payload, a = p.find((x) => x.type === 'address')?.payload;
  if (p[0].type === 'rto') return [['confirm_rto']];
  if (p[0].type === 'prepaid') return [[r ? 'confirm_prepaid_reattempt' : 'confirm_prepaid', { ...r }]];
  if (a) return [[r ? 'confirm_address_reattempt' : 'confirm_address', { ...a, ...r }]];
  return [['confirm_reattempt', { ...r }]];
}
