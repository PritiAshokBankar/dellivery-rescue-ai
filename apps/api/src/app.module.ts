import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Llm } from './agent/llm';
import { AuthController, AuthGuard } from './auth/auth';
import { Db, RedisService } from './common/db';
import { Errors } from './common/http';
import { ConsoleController } from './console/console.controller';
import { SettingsService } from './console/settings.service';
import { ChatController, ConversationsController } from './conversations/conversations.controller';
import { EvalController, EvalEnabled } from './conversations/eval.controller';
import { Orchestrator } from './conversations/orchestrator';
import { JobsService } from './jobs/jobs.service';
import { IngestService } from './ndr/ingest.service';
import { NdrController, WebhookController } from './ndr/ndr.controller';
import { RateLimiter } from './tms/rate-limiter';
import { TmsClient } from './tms/tms.client';
import { TmsWriter } from './tms/tms.writer';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }])],
  controllers: [AuthController, ConsoleController, NdrController, WebhookController, ConversationsController, ChatController, EvalController],
  providers: [
    Db, RedisService, RateLimiter, TmsClient, TmsWriter, Llm, SettingsService, IngestService, Orchestrator, JobsService, EvalEnabled,
    { provide: APP_FILTER, useClass: Errors }, { provide: APP_GUARD, useClass: ThrottlerGuard }, { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
