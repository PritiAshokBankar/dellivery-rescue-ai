import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { Me, MinRole, Public, SessionUser } from '../auth/auth';
import { allowedDates, SLOTS } from '../common/clock';
import { Db, RedisService } from '../common/db';
import { parse } from '../common/http';
import { redact } from '../common/pii';
import { TmsAction } from '../tms/evidence';
import { Orchestrator } from './orchestrator';

/** The customer's side: a random 24-character link is the credential, as in a WhatsApp deep link. */
@Public() @Controller('api/chat')
export class ChatController {
  constructor(private readonly db: Db, private readonly agent: Orchestrator) {}
  private async byToken(token: string) {
    const c = await this.db.conversation.findUnique({ where: { publicToken: token }, include: { messages: { orderBy: { id: 'asc' } }, shipment: { include: { brand: true } } } });
    if (!c) throw new NotFoundException('This chat link is not valid');
    return c;
  }
  private view(c: Awaited<ReturnType<ChatController['byToken']>>) {
    return {
      brand: c.shipment.brand.name, item: (c.shipment.items as any[])?.[0]?.name ?? 'Order', awbEnding: c.shipment.awb.slice(-4), language: c.language,
      optedOut: c.status === 'OPTED_OUT', withHuman: c.status === 'HUMAN',
      messages: c.messages.map((m) => ({ id: String(m.id), from: m.author === 'customer' ? 'me' : m.author, text: m.text, at: m.createdAt })),
    };
  }
  @Get(':token') async get(@Param('token') token: string) { return this.view(await this.byToken(token)); }
  @Throttle({ default: { limit: 20, ttl: 60_000 } }) @Post(':token/messages') @HttpCode(200)
  async send(@Param('token') token: string, @Body() body: unknown) {
    const { text } = parse(z.object({ text: z.string().trim().min(1).max(1000) }), body);
    const c = await this.byToken(token);
    await this.agent.receive(c.id, text);
    return this.view(await this.byToken(token));
  }
}

const OPEN = ['AI_ACTIVE', 'NEEDS_HUMAN', 'HUMAN'];
@Controller('api/conversations')
export class ConversationsController {
  constructor(private readonly db: Db, private readonly redis: RedisService, private readonly agent: Orchestrator) {}

  @Get() async list(@Query() q: unknown) {
    const f = parse(z.object({
      status: z.string().optional(), language: z.string().optional(), brand: z.string().optional(), reason: z.string().optional(), source: z.enum(['live', 'test', 'eval']).optional(),
      mine: z.string().optional(), assignee: z.string().uuid().optional(), q: z.string().trim().max(80).optional(), page: z.coerce.number().int().min(1).default(1), perPage: z.coerce.number().int().min(1).max(100).default(30),
    }), q);
    const where: Prisma.ConversationWhereInput = {
      ...(f.status === 'open' ? { status: { in: OPEN } } : f.status ? { status: f.status } : {}), ...(f.language ? { language: f.language } : {}), ...(f.source ? { source: f.source } : {}),
      ...(f.assignee ? { assignedToId: f.assignee } : {}), ...(f.reason ? { ndrEvent: { reasonCode: f.reason } } : {}),
      shipment: { ...(f.brand ? { brand: { name: f.brand } } : {}), ...(f.q ? { OR: [{ awb: { contains: f.q, mode: 'insensitive' } }, { customerName: { contains: f.q, mode: 'insensitive' } }] } : {}) },
    };
    const [total, rows] = await Promise.all([
      this.db.conversation.count({ where }),
      this.db.conversation.findMany({ where, orderBy: { lastMessageAt: 'desc' }, skip: (f.page - 1) * f.perPage, take: f.perPage, include: { shipment: { include: { brand: true } }, ndrEvent: true, assignedTo: true, messages: { orderBy: { id: 'desc' }, take: 1 } } }),
    ]);
    return { total, page: f.page, perPage: f.perPage, rows: rows.map((c) => ({
      id: c.id, awb: c.shipment.awb, customer: c.shipment.customerName, brand: c.shipment.brand.name, reason: c.ndrEvent.reasonCode, language: c.language, status: c.status, source: c.source,
      outcome: c.outcome, closeReason: c.closeReason, unread: c.unread, assignedTo: c.assignedTo?.name ?? null, lastMessageAt: c.lastMessageAt, last: c.messages[0] ? { from: c.messages[0].author, text: redact(c.messages[0].text).slice(0, 120) } : null,
    })) };
  }

  @Get(':id') async one(@Param('id', ParseUUIDPipe) id: string) {
    const c = await this.db.conversation.findUnique({ where: { id }, include: { shipment: { include: { brand: true } }, ndrEvent: true, assignedTo: true, messages: { orderBy: { id: 'asc' } }, actions: { orderBy: { createdAt: 'asc' } } } });
    if (!c) throw new NotFoundException('Conversation not found');
    return {
      id: c.id, chatToken: c.publicToken, status: c.status, source: c.source, language: c.language, outcome: c.outcome, closeReason: c.closeReason, remindersSent: c.remindersSent,
      assignedTo: c.assignedTo && { id: c.assignedTo.id, name: c.assignedTo.name }, allowedDates: allowedDates(),
      shipment: { ndrEventId: c.ndrEventId, awb: c.shipment.awb, brand: c.shipment.brand.name, customer: c.shipment.customerName, phone: c.shipment.phoneMasked, city: c.shipment.city, pincode: c.shipment.pincode, paymentMode: c.shipment.paymentMode, codAmount: c.shipment.codAmount, items: c.shipment.items, reason: c.ndrEvent.reasonCode, remark: c.ndrEvent.courierRemark, attemptNo: c.ndrEvent.attemptNo, tmsStatus: c.shipment.tmsStatus },
      messages: c.messages.map((m) => ({ id: String(m.id), from: m.author, kind: m.kind, text: redact(m.text), at: m.createdAt })),
      actions: c.actions.map((a) => ({ type: a.type, status: a.status, verified: a.verified, recovered: a.recovered, attempts: a.attempts, error: a.error, at: a.createdAt })),
    };
  }
  @Post(':id/read') @HttpCode(204) async read(@Param('id', ParseUUIDPipe) id: string) { await this.db.conversation.updateMany({ where: { id }, data: { unread: 0 } }); }

  @Post(':id/takeover') @HttpCode(200)
  takeover(@Param('id', ParseUUIDPipe) id: string, @Me() me: SessionUser) { return this.assign(id, me.id, me); }

  @MinRole('SUPERVISOR') @Post(':id/assign') @HttpCode(200)
  async assignTo(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Me() me: SessionUser) {
    const { userId } = parse(z.object({ userId: z.string().uuid() }), body);
    if (!(await this.db.user.findFirst({ where: { id: userId, active: true } }))) throw new NotFoundException('User not found');
    return this.assign(id, userId, me);
  }
  /** Shares the conversation lock with the agent, so a takeover can never interleave with an AI reply in progress. */
  private assign(id: string, userId: string, me: SessionUser) {
    return this.redis.withLock(`conversation:${id}`, async () => {
      const c = await this.load(id);
      if (c.status === 'OPTED_OUT') throw new ConflictException('This customer opted out and cannot be messaged');
      if (c.status === 'HUMAN' && c.assignedToId !== userId && c.assignedToId && me.role === 'AGENT') throw new ConflictException('Another agent is already handling this chat');
      await this.db.$transaction([
        this.db.agentAssignment.updateMany({ where: { conversationId: id, releasedAt: null }, data: { releasedAt: new Date() } }),
        this.db.agentAssignment.create({ data: { conversationId: id, userId } }),
        this.db.conversation.update({ where: { id }, data: { status: 'HUMAN', assignedToId: userId, unread: 0, state: { ...(c.state as object), pending: null } } }),
        this.db.timelineEvent.create({ data: { shipmentId: c.shipmentId, conversationId: id, type: 'HUMAN_TAKEOVER', actor: me.name, detail: { assignedTo: userId } } }),
      ]);
      await this.db.audit(me.id, 'TAKEOVER', id);
      return { ok: true };
    });
  }
  @Post(':id/release') @HttpCode(200) async release(@Param('id', ParseUUIDPipe) id: string, @Me() me: SessionUser) {
    return this.redis.withLock(`conversation:${id}`, async () => {
      const c = await this.owned(id, me);
      const hasOutcome = ['reattempt', 'address', 'prepaid', 'rto'].includes(c.outcome ?? '');
      await this.db.$transaction([
        this.db.agentAssignment.updateMany({ where: { conversationId: id, releasedAt: null }, data: { releasedAt: new Date() } }),
        this.db.conversation.update({ where: { id }, data: { status: hasOutcome ? 'RESOLVED' : 'AI_ACTIVE', assignedToId: null, closeReason: null } }),
        this.db.timelineEvent.create({ data: { shipmentId: c.shipmentId, conversationId: id, type: 'AGENT_RELEASED', actor: me.name } }),
      ]);
      await this.db.audit(me.id, 'RELEASE', id);
      return { ok: true };
    });
  }
  @Post(':id/close') @HttpCode(200) async close(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Me() me: SessionUser) {
    const { note } = parse(z.object({ note: z.string().max(300).default('') }), body);
    return this.redis.withLock(`conversation:${id}`, async () => {
      const c = await this.load(id);
      if (c.status === 'OPTED_OUT') throw new ConflictException('Already closed by opt-out');
      if (c.status === 'HUMAN') await this.owned(id, me);
      await this.db.$transaction([
        this.db.agentAssignment.updateMany({ where: { conversationId: id, releasedAt: null }, data: { releasedAt: new Date() } }),
        this.db.conversation.update({ where: { id }, data: { status: 'CLOSED', closeReason: note || 'Closed by agent', outcome: c.outcome ?? 'closed_by_agent', resolvedAt: c.resolvedAt ?? new Date(), unread: 0 } }),
        this.db.timelineEvent.create({ data: { shipmentId: c.shipmentId, conversationId: id, type: 'CONVERSATION_CLOSED', actor: me.name, detail: { note } } }),
      ]);
      return { ok: true };
    });
  }
  @Post(':id/messages') @HttpCode(200) async send(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Me() me: SessionUser) {
    const { text } = parse(z.object({ text: z.string().trim().min(1).max(1000) }), body);
    return this.redis.withLock(`conversation:${id}`, async () => {
      const c = await this.owned(id, me);
      await this.db.message.create({ data: { conversationId: id, author: 'agent', text, userId: me.id } });
      await this.db.conversation.update({ where: { id }, data: { lastMessageAt: new Date(), unread: 0 } });
      await this.db.event(c.shipmentId, 'AGENT_MESSAGE_SENT', {}, id, me.name);
      return { ok: true };
    });
  }
  /** Lets the desk finish the job without opening the TMS. */
  @Post(':id/actions') @HttpCode(200) async act(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Me() me: SessionUser) {
    const a = parse(z.discriminatedUnion('type', [
      z.object({ type: z.literal('reattempt'), date: z.string(), slot: z.enum(SLOTS) }), z.object({ type: z.literal('prepaid') }), z.object({ type: z.literal('rto'), reason: z.string().max(200).default('Confirmed by agent') }),
    ]), body);
    await this.owned(id, me);
    const action: TmsAction = a.type === 'reattempt' ? { type: a.type, payload: { date: a.date, slot: a.slot, note: 'Scheduled by operations desk.' } } : a.type === 'prepaid' ? { type: a.type, payload: { mode: 'prepaid' } } : { type: a.type, payload: { reason: a.reason } };
    await this.db.audit(me.id, 'TMS_ACTION', id, { type: a.type });
    return this.agent.agentAction(id, action, me.id);
  }

  private async load(id: string) { const c = await this.db.conversation.findUnique({ where: { id } }); if (!c) throw new NotFoundException('Conversation not found'); return c; }
  private async owned(id: string, me: SessionUser) {
    const c = await this.load(id);
    if (c.status === 'OPTED_OUT') throw new ConflictException('This customer opted out and cannot be messaged');
    if (c.status !== 'HUMAN' || (c.assignedToId !== me.id && me.role === 'AGENT')) throw new ConflictException('Take over the conversation first');
    return c;
  }
}
