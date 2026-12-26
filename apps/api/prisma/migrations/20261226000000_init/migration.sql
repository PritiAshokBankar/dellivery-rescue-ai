CREATE TABLE "roles" ("id" TEXT PRIMARY KEY, "label" TEXT NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE "users" (
  "id" UUID PRIMARY KEY, "email" TEXT NOT NULL, "name" TEXT NOT NULL, "password_hash" TEXT NOT NULL,
  "role_id" TEXT NOT NULL REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "brands" (
  "id" UUID PRIMARY KEY, "name" TEXT NOT NULL, "tone" TEXT NOT NULL DEFAULT 'friendly' CHECK ("tone" IN ('friendly','formal')),
  "allowed_actions" TEXT[], "languages" TEXT[],
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "brands_name_key" ON "brands"("name");

CREATE TABLE "shipments" (
  "id" UUID PRIMARY KEY, "tenant_ref" TEXT NOT NULL, "awb" TEXT NOT NULL,
  "brand_id" UUID NOT NULL REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "payment_mode" TEXT NOT NULL, "cod_amount" INTEGER NOT NULL DEFAULT 0,
  "customer_name" TEXT NOT NULL, "phone_masked" TEXT NOT NULL, "phone_hash" TEXT NOT NULL, "address_enc" TEXT NOT NULL,
  "city" TEXT NOT NULL, "pincode" TEXT NOT NULL, "preferred_language" TEXT, "items" JSONB NOT NULL, "tms_status" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "shipments_tenant_ref_awb_key" ON "shipments"("tenant_ref","awb");

CREATE TABLE "ndr_events" (
  "id" UUID PRIMARY KEY, "tenant_ref" TEXT NOT NULL, "ndr_id" TEXT NOT NULL,
  "shipment_id" UUID NOT NULL REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reason_code" TEXT NOT NULL, "courier_remark" TEXT NOT NULL DEFAULT '', "attempt_no" INTEGER NOT NULL DEFAULT 1,
  "attempted_at" TIMESTAMP(3) NOT NULL, "status" TEXT NOT NULL DEFAULT 'open' CHECK ("status" IN ('open','closed')),
  "source" TEXT NOT NULL DEFAULT 'live' CHECK ("source" IN ('live','test','eval')),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "ndr_events_tenant_ref_ndr_id_key" ON "ndr_events"("tenant_ref","ndr_id");
CREATE INDEX "ndr_events_status_attempted_at_idx" ON "ndr_events"("status","attempted_at");
CREATE INDEX "ndr_events_reason_code_idx" ON "ndr_events"("reason_code");

CREATE TABLE "conversations" (
  "id" UUID PRIMARY KEY, "public_token" TEXT NOT NULL,
  "shipment_id" UUID NOT NULL REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "ndr_event_id" UUID NOT NULL REFERENCES "ndr_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "source" TEXT NOT NULL DEFAULT 'live' CHECK ("source" IN ('live','test','eval')),
  "status" TEXT NOT NULL DEFAULT 'AI_ACTIVE' CHECK ("status" IN ('AI_ACTIVE','NEEDS_HUMAN','HUMAN','RESOLVED','CLOSED','OPTED_OUT')),
  "language" TEXT NOT NULL DEFAULT 'en', "state" JSONB NOT NULL DEFAULT '{}', "tms_key_enc" TEXT,
  "assigned_to_id" UUID REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "outcome" TEXT, "close_reason" TEXT, "unread" INTEGER NOT NULL DEFAULT 0,
  "reminders_sent" INTEGER NOT NULL DEFAULT 0 CHECK ("reminders_sent" BETWEEN 0 AND 1), -- "One reminder. We don't spam."
  "contacted_at" TIMESTAMP(3), "first_reply_at" TIMESTAMP(3), "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "conversations_public_token_key" ON "conversations"("public_token");
CREATE INDEX "conversations_status_last_message_at_idx" ON "conversations"("status","last_message_at");
CREATE INDEX "conversations_ndr_event_id_idx" ON "conversations"("ndr_event_id");
-- One outbound conversation per NDR, even if two workers race.
CREATE UNIQUE INDEX "conversations_one_per_ndr" ON "conversations"("ndr_event_id") WHERE "source" <> 'eval';

CREATE TABLE "messages" (
  "id" BIGSERIAL PRIMARY KEY, "conversation_id" UUID NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "author" TEXT NOT NULL CHECK ("author" IN ('customer','ai','agent')), "kind" TEXT NOT NULL DEFAULT 'message',
  "text" TEXT NOT NULL, "user_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "messages_conversation_id_id_idx" ON "messages"("conversation_id","id");

CREATE TABLE "shipment_actions" (
  "id" UUID PRIMARY KEY, "shipment_id" UUID NOT NULL REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "ndr_event_id" UUID NOT NULL REFERENCES "ndr_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "conversation_id" UUID REFERENCES "conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "type" TEXT NOT NULL CHECK ("type" IN ('reattempt','address','prepaid','rto','opt_out')), "payload" JSONB NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','SUCCEEDED','REJECTED','UNCERTAIN')),
  "verified" BOOLEAN NOT NULL DEFAULT false, "recovered" BOOLEAN NOT NULL DEFAULT false, "attempts" INTEGER NOT NULL DEFAULT 0,
  "error" TEXT, "requested_by" TEXT NOT NULL DEFAULT 'ai',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "shipment_actions_idempotency_key_key" ON "shipment_actions"("idempotency_key");
CREATE INDEX "shipment_actions_shipment_id_idx" ON "shipment_actions"("shipment_id");
CREATE INDEX "shipment_actions_status_idx" ON "shipment_actions"("status");
-- The database itself refuses a second live re-attempt for the same NDR.
CREATE UNIQUE INDEX "shipment_actions_one_reattempt_per_ndr" ON "shipment_actions"("ndr_event_id") WHERE "type" = 'reattempt' AND "status" <> 'REJECTED';

CREATE TABLE "shipment_timeline" (
  "id" BIGSERIAL PRIMARY KEY, "shipment_id" UUID NOT NULL REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "conversation_id" UUID, "type" TEXT NOT NULL, "actor" TEXT NOT NULL DEFAULT 'system', "detail" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "shipment_timeline_shipment_id_id_idx" ON "shipment_timeline"("shipment_id","id");

CREATE TABLE "agent_assignments" (
  "id" UUID PRIMARY KEY, "conversation_id" UUID NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "released_at" TIMESTAMP(3)
);
CREATE INDEX "agent_assignments_conversation_id_idx" ON "agent_assignments"("conversation_id");

CREATE TABLE "opt_outs" (
  "id" UUID PRIMARY KEY, "tenant_ref" TEXT NOT NULL, "scope_key" TEXT NOT NULL,
  "shipment_id" UUID NOT NULL REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "opt_outs_tenant_ref_scope_key_key" ON "opt_outs"("tenant_ref","scope_key");

CREATE TABLE "api_logs" (
  "id" BIGSERIAL PRIMARY KEY, "tenant_ref" TEXT NOT NULL, "method" TEXT NOT NULL, "path" TEXT NOT NULL, "status" INTEGER,
  "attempt" INTEGER NOT NULL DEFAULT 1, "duration_ms" INTEGER NOT NULL, "error" TEXT, "idempotency_key" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "api_logs_created_at_idx" ON "api_logs"("created_at");

CREATE TABLE "llm_calls" (
  "id" BIGSERIAL PRIMARY KEY, "conversation_id" UUID NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "model" TEXT NOT NULL, "prompt_tokens" INTEGER NOT NULL, "completion_tokens" INTEGER NOT NULL, "cost_inr" DOUBLE PRECISION NOT NULL,
  "ok" BOOLEAN NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "evaluation_results" (
  "id" UUID PRIMARY KEY, "dataset" TEXT NOT NULL, "summary" JSONB NOT NULL, "failures" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "settings" ("key" TEXT PRIMARY KEY, "value" JSONB NOT NULL, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE "audit_logs" (
  "id" BIGSERIAL PRIMARY KEY, "user_id" UUID, "action" TEXT NOT NULL, "target" TEXT NOT NULL DEFAULT '', "detail" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");
