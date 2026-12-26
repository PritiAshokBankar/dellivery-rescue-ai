import { forwardRef, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Job, Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { decrypt } from '../common/crypto';
import { Db } from '../common/db';
import { config } from '../config';
import { SettingsService } from '../console/settings.service';
import { Orchestrator } from '../conversations/orchestrator';
import { IngestService } from '../ndr/ingest.service';
import { ActionType } from '../tms/evidence';
import { TmsWriter } from '../tms/tms.writer';

const QUEUE = 'rescue';
/** Schedules are database sweeps, not one timer per chat: a lost Redis loses nothing, the next tick finds the work again. */
@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Jobs');
  private readonly conn = new Redis(config().REDIS_URL, { maxRetriesPerRequest: null });
  private readonly queue = new Queue(QUEUE, { connection: this.conn, defaultJobOptions: { removeOnComplete: 100, removeOnFail: 200 } });
  private worker?: Worker;
  constructor(
    private readonly db: Db, private readonly settings: SettingsService, private readonly ingest: IngestService,
    @Inject(forwardRef(() => Orchestrator)) private readonly agent: Orchestrator, private readonly writer: TmsWriter,
  ) { this.conn.on('error', () => undefined); }

  async onModuleInit() {
    if (!config().RUN_WORKERS) return;
    const every = async (name: string, ms: number) => this.queue.upsertJobScheduler(name, { every: ms }, { name });
    await every('sync', config().POLL_INTERVAL_MIN * 60_000);
    for (const n of ['outreach', 'reminders', 'reconcile']) await every(n, 60_000);
    this.worker = new Worker(QUEUE, (j) => this.run(j), { connection: this.conn.duplicate(), concurrency: 4, lockDuration: 120_000 });
    this.worker.on('failed', (j, e) => this.log.warn(`${j?.name} failed: ${e.message}`));
  }
  async onModuleDestroy() { await this.worker?.close(); await this.queue.close(); this.conn.disconnect(); }

  syncNow = () => this.queue.add('sync', {}, { jobId: `sync-now-${Math.floor(Date.now() / 15_000)}` });
  importLater = (awb: string) => this.queue.add('import', { awb }, { attempts: 6, backoff: { type: 'exponential', delay: 5_000 } });

  private run(job: Job): Promise<unknown> {
    switch (job.name) {
      case 'sync': return this.ingest.syncOpen();
      case 'import': return this.importOne(job.data.awb);
      case 'outreach': return this.outreach();
      case 'reminders': return this.reminders();
      case 'reconcile': return this.reconcile();
      default: return Promise.resolve();
    }
  }
  private async importOne(awb: string) {
    const n = await this.ingest.importAwb(awb, await this.settings.requireTmsKey(), 'live');
    if (!n) throw new Error('NDR not visible in the TMS yet');
    if ((await this.settings.tunables()).autoStart) await this.agent.start(n.id, { source: 'live' });
  }
  /** Newest failures first: the target is contact within 30 minutes of the failed attempt. */
  async outreach() {
    if (!(await this.settings.tunables()).autoStart || !(await this.settings.tmsKey())) return 0;
    const due = await this.db.ndrEvent.findMany({ where: { status: 'open', source: 'live', conversations: { none: { source: { not: 'eval' } } } }, orderBy: { attemptedAt: 'desc' }, take: config().AUTO_START_PER_TICK });
    for (const n of due) await this.agent.start(n.id, { source: 'live' }).catch((e) => this.log.warn(`start ${n.ndrId}: ${e.message}`));
    return due.length;
  }
  /** Silence -> one reminder -> silence -> operations desk. Never a second reminder. */
  async reminders() {
    const t = await this.settings.tunables(), before = (m: number) => new Date(Date.now() - m * 60_000);
    const due = await this.db.conversation.findMany({ where: { status: 'AI_ACTIVE', remindersSent: 0, lastMessageAt: { lt: before(t.reminderAfterMin) } }, select: { id: true }, take: 100 });
    for (const c of due) await this.agent.remind(c.id);
    const silent = await this.db.conversation.findMany({ where: { status: 'AI_ACTIVE', remindersSent: 1, lastMessageAt: { lt: before(t.handoffAfterMin) } }, select: { id: true }, take: 200 });
    for (const c of silent) await this.agent.handoffSilent(c.id);
    return { reminded: due.length, handed: silent.length };
  }
  /** Finishes writes whose result is unknown, with the original Idempotency-Key. Also picks up rows left by a crash. */
  async reconcile() {
    const rows = await this.db.shipmentAction.findMany({
      where: { attempts: { lt: 40 }, OR: [{ status: 'UNCERTAIN', updatedAt: { lt: new Date(Date.now() - 45_000) } }, { status: 'PENDING', updatedAt: { lt: new Date(Date.now() - 5 * 60_000) } }] },
      include: { shipment: true, ndrEvent: true, conversation: true }, take: 10,
    });
    for (const a of rows) {
      const apiKey = a.conversation?.tmsKeyEnc ? decrypt(a.conversation.tmsKeyEnc) : await this.settings.tmsKey();
      if (!apiKey) continue;
      const r = await this.writer.execute(
        { apiKey, tenantRef: a.shipment.tenantRef, shipmentId: a.shipmentId, awb: a.shipment.awb, ndrEventId: a.ndrEventId, ndrId: a.ndrEvent.ndrId, conversationId: a.conversationId, requestedBy: 'reconciler' },
        { type: a.type as ActionType, payload: a.payload as Record<string, any> },
      );
      if (r.outcome === 'done' && a.conversationId && a.type !== 'opt_out') await this.db.conversation.updateMany({ where: { id: a.conversationId, status: 'NEEDS_HUMAN' }, data: { status: 'RESOLVED', outcome: a.type, resolvedAt: new Date(), closeReason: null } });
    }
    return rows.length;
  }
}
