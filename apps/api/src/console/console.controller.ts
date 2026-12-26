import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { hashPassword, Me, MinRole, Public, SessionUser } from '../auth/auth';
import { Db, RedisService } from '../common/db';
import { parse } from '../common/http';
import { config } from '../config';
import { DEFAULT_ACTIONS, DEFAULT_LANGS } from '../ndr/ingest.service';
import { TmsClient } from '../tms/tms.client';
import { SettingsService } from './settings.service';

const Source = z.object({ source: z.enum(['live', 'test', 'eval', 'all']).default('live') });
const RESCUE = Prisma.sql`('reattempt','address','prepaid')`;
const n = (v: any) => (v == null ? null : Number(v));

@Controller('api')
export class ConsoleController {
  constructor(private readonly db: Db, private readonly redis: RedisService, private readonly settings: SettingsService, private readonly tms: TmsClient) {}

  @Public() @Get('health') async health() {
    const probe = async (f: () => Promise<unknown>) => { try { await Promise.race([f(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 3000))]); return 'ok'; } catch { return 'down'; } };
    const [database, redis] = await Promise.all([probe(() => this.db.$queryRaw`select 1`), probe(() => this.redis.client.ping())]);
    return { status: database === 'ok' && redis === 'ok' ? 'ok' : 'degraded', database, redis, workers: config().RUN_WORKERS, evalEnabled: config().EVAL_ENABLED, llm: config().LLM_API_KEY ? 'configured' : 'rules-only' };
  }

  @Get('dashboard') async dashboard(@Query() q: unknown) {
    const { source } = parse(Source, q);
    const cs = source === 'all' ? Prisma.sql`true` : Prisma.sql`c.source = ${source}`, ns = source === 'all' ? Prisma.sql`true` : Prisma.sql`n.source = ${source}`;
    const [[ndr], [conv], [re], [cost], tunables, recent] = await Promise.all([
      this.db.$queryRaw<any[]>`select count(*) total, count(*) filter (where status='open') open, count(*) filter (where status='closed') closed from ndr_events n where ${ns}`,
      this.db.$queryRaw<any[]>`select count(*) filter (where contacted_at is not null) contacted, count(*) filter (where first_reply_at is not null) replied,
          count(*) filter (where outcome in ${RESCUE}) rescued, count(*) filter (where resolved_at is not null) resolved, count(*) filter (where status='NEEDS_HUMAN') pending_human, count(*) filter (where status='HUMAN') with_human,
          count(*) filter (where outcome='rto') rto, count(*) filter (where outcome='opt_out') opted_out,
          percentile_cont(0.5) within group (order by extract(epoch from resolved_at - contacted_at)/60) filter (where resolved_at is not null and contacted_at is not null) median_min,
          avg(extract(epoch from resolved_at - contacted_at)/60) filter (where resolved_at is not null and contacted_at is not null) avg_min
        from conversations c where ${cs}`,
      this.db.$queryRaw<any[]>`select count(*) scheduled, count(*) filter (where lower(s.tms_status) = 'delivered') delivered, count(*) filter (where lower(s.tms_status) ~ '^(delivered|rto|returned|undelivered)') final
        from shipment_actions a join shipments s on s.id=a.shipment_id join conversations c on c.id=a.conversation_id where a.type='reattempt' and a.status='SUCCEEDED' and ${cs}`,
      this.db.$queryRaw<any[]>`select coalesce(sum(l.cost_inr),0) llm, count(l.id) calls from llm_calls l join conversations c on c.id=l.conversation_id where ${cs}`,
      this.settings.tunables(),
      this.db.$queryRaw<any[]>`select t.id::text, t.type, t.actor, t.created_at as at, s.awb, n.id as "ndrEventId" from shipment_timeline t join shipments s on s.id=t.shipment_id join lateral (select id, source from ndr_events where shipment_id=s.id order by attempted_at desc limit 1) n on true
        where ${ns} and t.type not in ('AI_RESPONSE_SENT','CUSTOMER_MESSAGE_RECEIVED','NDR_CREATED','NDR_IMPORTED') order by t.id desc limit 12`,
    ]);
    const contacted = Number(conv.contacted), rescued = Number(conv.rescued), llm = Number(cost.llm), channel = contacted * tunables.channelCostInr;
    return {
      source, totalNdr: n(ndr.total), openNdr: n(ndr.open), closedNdr: n(ndr.closed), contacted, replied: n(conv.replied), responseRate: contacted ? Number(conv.replied) / contacted : null, resolved: n(conv.resolved), rescued, rescueRate: contacted ? rescued / contacted : null,
      reattempts: { scheduled: n(re.scheduled), final: n(re.final), delivered: n(re.delivered), successRate: Number(re.final) ? Number(re.delivered) / Number(re.final) : null },
      pendingHuman: n(conv.pending_human), withHuman: n(conv.with_human), rto: n(conv.rto), optedOut: n(conv.opted_out), avgResolutionMin: n(conv.avg_min), medianResolutionMin: n(conv.median_min),
      cost: { llmInr: llm, llmCalls: n(cost.calls), channelInr: channel, channelRateInr: tunables.channelCostInr, perRescueInr: rescued ? (llm + channel) / rescued : null }, freightPerRtoInr: tunables.freightPerRtoInr, estimatedSavingInr: rescued * tunables.freightPerRtoInr,
      lastSync: (await this.settings.get('lastSync')) ?? null, tmsConfigured: !!(await this.settings.tmsKey()), recent,
    };
  }

  @Get('analytics') async analytics(@Query() q: unknown) {
    const { source } = parse(Source, q);
    const cs = source === 'all' ? Prisma.sql`true` : Prisma.sql`c.source = ${source}`, ns = source === 'all' ? Prisma.sql`true` : Prisma.sql`n.source = ${source}`;
    const [reasons, languages, brands, daily, agents, actions, evals] = await Promise.all([
      this.db.$queryRaw<any[]>`select n.reason_code as name, count(distinct n.id)::int as ndr, count(distinct c.id) filter (where c.contacted_at is not null)::int as contacted, count(distinct c.id) filter (where c.outcome in ${RESCUE})::int as rescued from ndr_events n left join conversations c on c.ndr_event_id=n.id and ${cs} where ${ns} group by 1 order by 2 desc`,
      this.db.$queryRaw<any[]>`select coalesce(c.language, s.preferred_language, 'unknown') as name, count(*)::int as ndr from ndr_events n join shipments s on s.id=n.shipment_id left join lateral (select language from conversations c where c.ndr_event_id=n.id and c.first_reply_at is not null order by created_at desc limit 1) c on true where ${ns} group by 1 order by 2 desc`,
      this.db.$queryRaw<any[]>`select b.name, count(distinct n.id)::int as ndr, count(distinct c.id) filter (where c.contacted_at is not null)::int as contacted, count(distinct c.id) filter (where c.outcome in ${RESCUE})::int as rescued, count(distinct c.id) filter (where c.outcome='rto')::int as rto from ndr_events n join shipments s on s.id=n.shipment_id join brands b on b.id=s.brand_id left join conversations c on c.ndr_event_id=n.id and ${cs} where ${ns} group by 1 order by 2 desc`,
      this.db.$queryRaw<any[]>`select to_char(c.resolved_at + interval '330 minutes','YYYY-MM-DD') as day, count(*) filter (where c.outcome in ${RESCUE})::int as rescued, count(*) filter (where c.outcome='rto')::int as rto from conversations c where c.resolved_at is not null and ${cs} group by 1 order by 1 desc limit 30`,
      this.db.$queryRaw<any[]>`select u.name, count(distinct a.conversation_id)::int as handled, count(distinct a.conversation_id) filter (where c.outcome in ${RESCUE})::int as rescued, avg(extract(epoch from a.released_at-a.assigned_at)/60)::float as "avgMin" from agent_assignments a join users u on u.id=a.user_id join conversations c on c.id=a.conversation_id where ${cs} group by 1 order by 2 desc`,
      this.db.$queryRaw<any[]>`select a.type, a.status, count(*)::int as count, count(*) filter (where a.recovered)::int as recovered, count(*) filter (where a.verified)::int as verified from shipment_actions a join conversations c on c.id=a.conversation_id where ${cs} group by 1,2 order by 1,2`,
      this.db.evaluationResult.findMany({ orderBy: { createdAt: 'desc' }, take: 5 }),
    ]);
    return { source, reasons, languages, brands, daily: daily.reverse(), agents, actions, evaluations: evals };
  }

  // ---- Settings -------------------------------------------------------------------------
  @MinRole('SUPERVISOR') @Get('settings') async getSettings() {
    const k = await this.settings.get<{ last4: string }>('tmsKey'), c = config();
    return {
      tunables: await this.settings.tunables(), brands: await this.db.brand.findMany({ orderBy: { name: 'asc' } }), options: { actions: DEFAULT_ACTIONS, languages: DEFAULT_LANGS },
      tms: { baseUrl: c.TMS_BASE_URL, keySource: k ? 'settings' : c.TMS_API_KEY ? 'environment' : null, keyLast4: k?.last4 ?? c.TMS_API_KEY?.slice(-4) ?? null, ratePerMin: c.TMS_RATE_PER_MIN, webhook: (await this.settings.get('webhook')) ?? null, webhookReady: !!(c.PUBLIC_API_URL && c.WEBHOOK_SECRET) },
      ai: { mode: c.LLM_API_KEY ? 'rules + LLM' : 'rules only', model: c.LLM_API_KEY ? c.LLM_MODEL : null }, security: { evalEnabled: c.EVAL_ENABLED, sessionHours: 12 },
    };
  }
  @MinRole('ADMIN') @Put('settings/tunables') async setTunables(@Body() body: unknown, @Me() me: SessionUser) {
    const v = parse(z.object({ autoStart: z.boolean(), reminderAfterMin: z.number().int().min(1).max(1440), handoffAfterMin: z.number().int().min(1).max(1440), channelCostInr: z.number().min(0).max(100), freightPerRtoInr: z.number().min(0).max(2000) }), body);
    await this.settings.set('tunables', v); await this.db.audit(me.id, 'SETTINGS_CHANGED', 'tunables', v); return v;
  }
  @MinRole('ADMIN') @Put('settings/tms-key') @HttpCode(200) async setKey(@Body() body: unknown, @Me() me: SessionUser) {
    const { apiKey } = parse(z.object({ apiKey: z.string().trim().min(4).max(300) }), body);
    await this.tms.get(apiKey, '/v1/ndr?status=open&page=1&per_page=1'); // refuse a key the TMS does not accept
    await this.settings.saveTmsKey(apiKey); await this.db.audit(me.id, 'TMS_KEY_CHANGED'); return { ok: true };
  }
  @MinRole('ADMIN') @Post('settings/webhook') @HttpCode(200) async webhook(@Me() me: SessionUser) {
    const c = config();
    if (!c.PUBLIC_API_URL || !c.WEBHOOK_SECRET) throw new BadRequestException('Set PUBLIC_API_URL and WEBHOOK_SECRET first');
    const r = await this.tms.once(await this.settings.requireTmsKey(), 'POST', '/v1/webhooks', { body: { url: `${c.PUBLIC_API_URL.replace(/\/$/, '')}/api/webhooks/tms/${c.WEBHOOK_SECRET}` }, deadline: Date.now() + 30_000 });
    if (!r.status || r.status >= 300) throw new BadRequestException('The TMS did not accept the webhook. Try again.');
    await this.settings.set('webhook', { registeredAt: new Date().toISOString() }); await this.db.audit(me.id, 'WEBHOOK_REGISTERED'); return { ok: true };
  }
  @MinRole('ADMIN') @Put('brands/:id') async brand(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Me() me: SessionUser) {
    const v = parse(z.object({ tone: z.enum(['friendly', 'formal']), allowedActions: z.array(z.enum(['reattempt', 'address', 'prepaid', 'rto', 'opt_out'])), languages: z.array(z.enum(['en', 'hi', 'hinglish', 'ta'])).min(1) }), body);
    if (!v.allowedActions.includes('opt_out')) v.allowedActions.push('opt_out'); // STOP is law, not a brand option
    if (!v.languages.includes('en')) v.languages.push('en');
    await this.db.audit(me.id, 'BRAND_CHANGED', id, v); return this.db.brand.update({ where: { id }, data: v });
  }
  @MinRole('SUPERVISOR') @Get('users') users() { return this.db.user.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, email: true, roleId: true, active: true } }); }
  @MinRole('ADMIN') @Post('users') async addUser(@Body() body: unknown, @Me() me: SessionUser) {
    const v = parse(z.object({ name: z.string().trim().min(2).max(80), email: z.string().email().transform((s) => s.toLowerCase()), role: z.enum(['ADMIN', 'SUPERVISOR', 'AGENT']), password: z.string().min(10).max(200) }), body);
    if (await this.db.user.findUnique({ where: { email: v.email } })) throw new BadRequestException('This email already has an account');
    const u = await this.db.user.create({ data: { name: v.name, email: v.email, roleId: v.role, passwordHash: await hashPassword(v.password) } });
    await this.db.audit(me.id, 'USER_CREATED', u.id); return { id: u.id };
  }
  @MinRole('ADMIN') @Patch('users/:id') async editUser(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Me() me: SessionUser) {
    const v = parse(z.object({ active: z.boolean().optional(), role: z.enum(['ADMIN', 'SUPERVISOR', 'AGENT']).optional() }), body);
    if (id === me.id) throw new BadRequestException('You cannot change your own access');
    await this.db.user.update({ where: { id }, data: { active: v.active, roleId: v.role } }); await this.db.audit(me.id, 'USER_CHANGED', id, v); return { ok: true };
  }
}
