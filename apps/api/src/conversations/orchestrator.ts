import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Brand, Conversation, NdrEvent, Prisma, Shipment } from '@prisma/client';
import { randomBytes } from 'crypto';
import { afterPincode, BrainCtx, ConvState, decide, newState, Step } from '../agent/brain';
import { Llm } from '../agent/llm';
import { isClear, understand } from '../agent/nlu';
import { P, render, ReplyKey } from '../agent/replies';
import { Lang, LANGS, Understanding } from '../agent/types';
import { decrypt, encrypt } from '../common/crypto';
import { Db, RedisService } from '../common/db';
import { SettingsService } from '../console/settings.service';
import { ActionType, TmsAction } from '../tms/evidence';
import { TmsClient } from '../tms/tms.client';
import { TmsWriter, WriteContext } from '../tms/tms.writer';

type Full = Conversation & { shipment: Shipment & { brand: Brand }; ndrEvent: NdrEvent };
const FULL = { shipment: { include: { brand: true } }, ndrEvent: true } as const;
export const RESCUES: ActionType[] = ['reattempt', 'address', 'prepaid'];

@Injectable()
export class Orchestrator {
  private readonly log = new Logger('Agent');
  constructor(
    private readonly db: Db, private readonly redis: RedisService, private readonly tms: TmsClient,
    private readonly writer: TmsWriter, private readonly llm: Llm, private readonly settings: SettingsService,
  ) {}

  /** Opens the conversation for an NDR. Idempotent for live and test traffic: a unique index allows one per NDR. */
  async start(ndrEventId: string, opts: { source: 'live' | 'test' | 'eval'; apiKey?: string }): Promise<{ conversation: Conversation; texts: string[] }> {
    const ndr = await this.db.ndrEvent.findUnique({ where: { id: ndrEventId }, include: { shipment: { include: { brand: true } } } });
    if (!ndr) throw new NotFoundException('NDR not found');
    const { shipment } = ndr;
    if (opts.source !== 'eval') {
      const existing = await this.db.conversation.findFirst({ where: { ndrEventId, source: { not: 'eval' } } });
      if (existing) return { conversation: existing, texts: [] };
    }
    const optedOut = await this.isOptedOut(shipment, opts.source);
    const conv = await this.db.conversation.create({
      data: {
        publicToken: randomBytes(18).toString('base64url'), shipmentId: shipment.id, ndrEventId, source: opts.source,
        language: this.firstLanguage(shipment), state: newState() as unknown as Prisma.InputJsonValue,
        tmsKeyEnc: opts.apiKey ? encrypt(opts.apiKey) : null, status: optedOut ? 'OPTED_OUT' : 'AI_ACTIVE',
        ...(optedOut ? { outcome: 'opt_out', resolvedAt: new Date() } : {}),
      },
    });
    await this.db.event(shipment.id, 'CONVERSATION_STARTED', { reason: ndr.reasonCode, suppressed: optedOut || undefined }, conv.id);
    if (optedOut) return { conversation: conv, texts: [] }; // they said STOP: not even a hello
    const key: ReplyKey = { ADDRESS_ISSUE: 'open_address', FUTURE_DELIVERY_REQUESTED: 'open_future', COD_NOT_READY: 'open_cod', CUSTOMER_REFUSED: /not ordered/i.test(ndr.courierRemark) ? 'open_not_ordered' : 'open_refused' }[ndr.reasonCode] as ReplyKey ?? 'open_unreachable';
    const texts = await this.say({ ...conv, shipment, ndrEvent: ndr }, [[key]]);
    await this.db.conversation.update({ where: { id: conv.id }, data: { contactedAt: new Date() } });
    return { conversation: conv, texts };
  }

  /** One customer message in, the agent's replies out, after any TMS write has been settled. */
  async receive(conversationId: string, text: string): Promise<string[]> {
    const clean = text.normalize('NFC').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 1000);
    if (!clean) throw new BadRequestException('text must not be empty');
    return this.redis.withLock(`conversation:${conversationId}`, async () => {
      const c = await this.db.conversation.findUnique({ where: { id: conversationId }, include: FULL });
      if (!c) throw new NotFoundException('Conversation not found');
      const at = new Date();
      await this.db.message.create({ data: { conversationId, author: 'customer', text: clean } });
      await this.db.conversation.update({ where: { id: c.id }, data: { lastMessageAt: at, firstReplyAt: c.firstReplyAt ?? at, unread: { increment: 1 } } });
      await this.db.event(c.shipmentId, 'CUSTOMER_MESSAGE_RECEIVED', { length: clean.length }, c.id, 'customer');

      const st = { ...newState(), ...(c.state as object) } as ConvState;
      let u = understand(clean, { reason: c.ndrEvent.reasonCode, asked: st.asked });
      // STOP is honoured in every state, including while a human holds the chat. After it, silence.
      if (c.status === 'OPTED_OUT') return [];
      await this.followLanguage(c, u.lang);
      if (u.intents.has('opt_out')) return this.optOut(c);
      if (c.status === 'HUMAN') return [];

      if (!isClear(u)) u = (await this.llmLook(clean, u, st, c)) ?? u;
      if (u.source === 'llm') await this.followLanguage(c, u.lang);
      if (u.intents.has('opt_out')) return this.optOut(c);

      const ctx = this.brainCtx(c);
      let step = decide(u, st, ctx);
      const said: [ReplyKey, P?][] = [...step.say];
      if (step.do?.kind === 'check_pincode') {
        const r = await this.tms.pincode(await this.apiKey(c), step.do.pincode);
        await this.db.event(c.shipmentId, 'PINCODE_CHECKED', { pincode: step.do.pincode, serviceable: r?.serviceable ?? 'unknown' }, c.id, 'ai');
        step = afterPincode(st, ctx, r);
        said.push(...step.say);
      }
      const update: Prisma.ConversationUpdateInput = {};
      if (['CLOSED', 'RESOLVED'].includes(c.status) && st.pending) Object.assign(update, { status: 'AI_ACTIVE', closeReason: null }); // they came back
      await this.effect(c, st, step, said, update);
      await this.db.conversation.update({ where: { id: c.id }, data: { ...update, state: st as unknown as Prisma.InputJsonValue } });
      return this.say(c, said);
    });
  }

  private async effect(c: Full, st: ConvState, step: Step, said: [ReplyKey, P?][], update: Prisma.ConversationUpdateInput) {
    const d = step.do;
    if (!d) return;
    if (d.kind === 'handoff') {
      Object.assign(update, { status: 'NEEDS_HUMAN', closeReason: d.reason });
      await this.db.event(c.shipmentId, 'HUMAN_ESCALATION', { reason: d.reason }, c.id, 'ai');
    } else if (d.kind === 'close') {
      Object.assign(update, { status: 'CLOSED', closeReason: d.reason, outcome: c.outcome ?? 'closed_politely', resolvedAt: c.resolvedAt ?? new Date() });
      await this.db.event(c.shipmentId, 'CONVERSATION_CLOSED', { reason: d.reason }, c.id, 'ai');
    } else if (d.kind === 'execute') {
      await this.db.event(c.shipmentId, 'CUSTOMER_CONFIRMED', { actions: d.actions.map((a) => a.type) }, c.id, 'customer');
      st.pending = null;
      for (const a of d.actions) {
        const r = await this.writer.execute(await this.writeCtx(c), a);
        if (r.outcome === 'done' || r.outcome === 'duplicate') {
          st.done.push(a.type);
          said.push(r.outcome === 'duplicate' ? ['already_done'] : [`done_${a.type}` as ReplyKey, a.payload as P]);
          Object.assign(update, { status: 'RESOLVED', outcome: c.outcome && c.outcome !== 'closed_politely' ? c.outcome : a.type, closeReason: null, resolvedAt: c.resolvedAt ?? new Date() });
          continue;
        }
        const line: ReplyKey = r.outcome === 'uncertain' ? 'uncertain' : r.outcome === 'conflict' ? 'already_booked' : 'rejected';
        said.push([line]);
        if (r.outcome === 'uncertain') st.done.push(a.type); // may have landed: never let a new request create a second one
        Object.assign(update, { status: 'NEEDS_HUMAN', closeReason: `TMS write ${r.outcome}: ${a.type}${r.error ? ` (${r.error.slice(0, 120)})` : ''}` });
        await this.db.event(c.shipmentId, 'HUMAN_ESCALATION', { reason: `TMS write ${r.outcome}`, action: a.type }, c.id);
        break;
      }
      st.asked = null;
      if (st.done.length) st.draft = {};
    }
  }

  private async optOut(c: Full): Promise<string[]> {
    // Local suppression first: even if the TMS is down, we never message them again.
    const scopeKey = this.scopeKey(c.shipment, c.source);
    await this.db.$transaction([
      this.db.optOut.upsert({ where: { tenantRef_scopeKey: { tenantRef: c.shipment.tenantRef, scopeKey } }, create: { tenantRef: c.shipment.tenantRef, scopeKey, shipmentId: c.shipmentId }, update: {} }),
      this.db.conversation.update({ where: { id: c.id }, data: { status: 'OPTED_OUT', outcome: c.outcome ?? 'opt_out', resolvedAt: c.resolvedAt ?? new Date(), closeReason: null } }),
    ]);
    const r = await this.writer.execute(await this.writeCtx(c), { type: 'opt_out', payload: {} });
    if (!['done', 'duplicate'].includes(r.outcome)) {
      await this.db.event(c.shipmentId, 'HUMAN_ESCALATION', { reason: `Opt-out saved here, TMS write ${r.outcome}; it will be retried` }, c.id);
    }
    return this.say(c, [['opted_out']]);
  }

  /** At most one, guaranteed by a conditional update plus a CHECK constraint. */
  async remind(conversationId: string): Promise<boolean> {
    return this.redis.withLock(`conversation:${conversationId}`, async () => {
      const claimed = await this.db.conversation.updateMany({ where: { id: conversationId, remindersSent: 0, status: 'AI_ACTIVE' }, data: { remindersSent: 1 } });
      if (!claimed.count) return false;
      const c = await this.db.conversation.findUniqueOrThrow({ where: { id: conversationId }, include: FULL });
      if (await this.isOptedOut(c.shipment, c.source)) return false;
      await this.say(c, [['reminder']], 'reminder');
      await this.db.event(c.shipmentId, 'REMINDER_SENT', {}, c.id);
      return true;
    });
  }
  async handoffSilent(conversationId: string) {
    const n = await this.db.conversation.updateMany({ where: { id: conversationId, status: 'AI_ACTIVE', remindersSent: 1 }, data: { status: 'NEEDS_HUMAN', closeReason: 'No reply after one reminder', outcome: 'no_reply' } });
    if (n.count) { const c = await this.db.conversation.findUniqueOrThrow({ where: { id: conversationId } }); await this.db.event(c.shipmentId, 'HUMAN_ESCALATION', { reason: 'No reply after one reminder' }, c.id); }
  }

  /** Used by human agents from the console. Same validation, same idempotency, same single write path. */
  async agentAction(conversationId: string, action: TmsAction, userId: string) {
    return this.redis.withLock(`conversation:${conversationId}`, async () => {
      const c = await this.db.conversation.findUniqueOrThrow({ where: { id: conversationId }, include: FULL });
      const r = await this.writer.execute({ ...(await this.writeCtx(c)), requestedBy: `agent:${userId}` }, action);
      if (r.outcome === 'done') {
        const st = { ...newState(), ...(c.state as object) } as ConvState;
        st.done.push(action.type); st.pending = null;
        await this.db.conversation.update({ where: { id: c.id }, data: { state: st as unknown as Prisma.InputJsonValue, outcome: action.type, resolvedAt: c.resolvedAt ?? new Date() } });
      }
      return r;
    });
  }

  async writeCtx(c: Full): Promise<WriteContext> {
    return { apiKey: await this.apiKey(c), tenantRef: c.shipment.tenantRef, shipmentId: c.shipmentId, awb: c.shipment.awb, ndrEventId: c.ndrEventId, ndrId: c.ndrEvent.ndrId, conversationId: c.id };
  }
  private async apiKey(c: Conversation) { return c.tmsKeyEnc ? decrypt(c.tmsKeyEnc) : this.settings.requireTmsKey(); }

  /** Live customers are suppressed by phone across all their parcels. Sandbox-made shipments all share one phone, so test and eval are per AWB. */
  private scopeKey = (s: Shipment, source: string) => (source !== 'live' ? `awb:${s.awb}` : `phone:${s.phoneHash}`);
  isOptedOut = async (s: Shipment, source: string) =>
    !!(await this.db.optOut.findFirst({ where: { tenantRef: s.tenantRef, scopeKey: { in: [...new Set([this.scopeKey(s, source), `awb:${s.awb}`])] } } }));

  private async followLanguage(c: Full, lang: Lang | null) {
    if (!lang || lang === c.language || !c.shipment.brand.languages.includes(lang)) return;
    c.language = lang;
    await this.db.conversation.update({ where: { id: c.id }, data: { language: lang } });
  }
  private firstLanguage(s: Shipment & { brand: Brand }): Lang {
    const p = (s.preferredLanguage ?? 'en').toLowerCase() as Lang;
    return LANGS.includes(p) && s.brand.languages.includes(p) ? p : 'en';
  }
  private brainCtx(c: Full): BrainCtx {
    const a = JSON.parse(decrypt(c.shipment.addressEnc));
    return { reason: c.ndrEvent.reasonCode, remark: c.ndrEvent.courierRemark, paymentMode: c.shipment.paymentMode, allowed: c.shipment.brand.allowedActions as ActionType[], current: a };
  }
  private async llmLook(text: string, u: Understanding, st: ConvState, c: Full): Promise<Understanding | null> {
    // While an address is being collected the text may BE an address: it stays here, whatever the rules made of it.
    if (!this.llm.enabled || ['address', 'line1', 'landmark', 'pincode'].includes(st.asked ?? '') || c.ndrEvent.reasonCode === 'ADDRESS_ISSUE') return null;
    const a = JSON.parse(decrypt(c.shipment.addressEnc));
    const r = await this.llm.understand(text, st.asked, c.ndrEvent.reasonCode, c.id, [c.shipment.customerName, a.line1, a.city, a.landmark]);
    if (r) r.lang = u.lang ?? r.lang;
    return r;
  }

  private async say(c: Full, lines: [ReplyKey, P?][], kind = 'message'): Promise<string[]> {
    if (!lines.length) return [];
    const s = c.shipment, item = (s.items as any[])?.[0]?.name ?? 'order';
    const base: P = { name: s.customerName, brand: s.brand.name, item, amount: s.codAmount, formal: s.brand.tone === 'formal' };
    const seen = new Set<string>();
    const text = lines.map(([k, p]) => render(k, c.language as Lang, { ...base, ...p })).filter((x) => !seen.has(x) && seen.add(x)).join(' ');
    await this.db.message.create({ data: { conversationId: c.id, author: 'ai', kind, text } });
    await this.db.conversation.update({ where: { id: c.id }, data: { lastMessageAt: new Date() } });
    await this.db.event(c.shipmentId, 'AI_RESPONSE_SENT', { keys: lines.map((l) => l[0]), language: c.language }, c.id, 'ai');
    return [text];
  }
}
