import { afterPincode, BrainCtx, ConvState, decide, newState, Step } from '../../src/agent/brain';
import { understand } from '../../src/agent/nlu';
import { offsetOf } from '../../src/common/clock';
const REMARK: Record<string, string> = { ADDRESS_ISSUE: 'Address incomplete, house number missing' };
/** Runs policy without HTTP, database or TMS. Used for fast rule tests only. */
export function simulate(reason: string, turns: string[], remark = REMARK[reason] ?? '', paymentMode = 'COD') {
  const st: ConvState = newState();
  const ctx: BrainCtx = { reason, remark, paymentMode, allowed: ['reattempt', 'address', 'prepaid', 'rto', 'opt_out'], current: { line1: '108, Civil Lines', city: 'Mumbai', pincode: '400013' } };
  const writes: string[] = [], says: string[][] = [], effects: string[] = [];
  for (const t of turns) {
    let s: Step = decide(understand(t, { reason, asked: st.asked }), st, ctx);
    const said = s.say.map((x) => x[0]);
    if (s.do?.kind === 'check_pincode') { s = afterPincode(st, ctx, { serviceable: s.do.pincode !== '999999' }); said.push(...s.say.map((x) => x[0])); }
    if (s.do?.kind === 'execute') for (const a of s.do.actions) {
      st.done.push(a.type); st.pending = null;
      const p = a.payload;
      writes.push(a.type === 'reattempt' ? `reattempt|${offsetOf(p.date)}|${p.slot}` : a.type === 'address' ? `address|${p.line1}|${p.landmark}|${p.pincode}` : a.type);
    } else if (s.do) effects.push(s.do.kind);
    if (s.do?.kind === 'opt_out') writes.push('opt_out');
    says.push(said as string[]);
  }
  return { writes, says, effects, st };
}
