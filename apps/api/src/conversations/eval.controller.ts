import { Body, Controller, HttpCode, Injectable, CanActivate, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { z } from 'zod';
import { Public } from '../auth/auth';
import { Db } from '../common/db';
import { parse } from '../common/http';
import { config } from '../config';
import { IngestService } from '../ndr/ingest.service';
import { Orchestrator } from './orchestrator';

@Injectable()
export class EvalEnabled implements CanActivate {
  canActivate() { if (!config().EVAL_ENABLED) throw new NotFoundException(); return true; }
}

/**
 * Automated test hooks. The contract is fixed by the brief: do not rename or add required fields.
 * Protection: off unless EVAL_ENABLED; the caller must hold a TMS key that the TMS accepts; ids are random UUIDs; and only
 * conversations opened here are reachable, so this can never drive a live customer's chat.
 */
@Public() @SkipThrottle() @UseGuards(EvalEnabled)
@Controller('api/eval/conversations')
export class EvalController {
  constructor(private readonly db: Db, private readonly ingest: IngestService, private readonly agent: Orchestrator) {}

  @Post() @HttpCode(200)
  async start(@Body() body: unknown) {
    const { awb, tms_api_key } = parse(z.object({ awb: z.string().trim().regex(/^[A-Za-z0-9_-]{3,64}$/), tms_api_key: z.string().trim().min(4).max(300) }), body);
    const ndr = await this.ingest.importAwb(awb, tms_api_key, 'eval');
    if (!ndr) throw new NotFoundException('No NDR found for this AWB');
    const { conversation, texts } = await this.agent.start(ndr.id, { source: 'eval', apiKey: tms_api_key });
    return { conversation_id: conversation.id, messages: texts.map((text) => ({ text })) };
  }

  @Post(':id/messages') @HttpCode(200)
  async message(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { text } = parse(z.object({ text: z.string().min(1).max(4000) }), body);
    if (!(await this.db.conversation.findFirst({ where: { id, source: 'eval' }, select: { id: true } }))) throw new NotFoundException('Conversation not found');
    return { messages: (await this.agent.receive(id, text)).map((t) => ({ text: t })) };
  }
}
