# Database schema

PostgreSQL. Source of truth: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations`.

```mermaid
erDiagram
  roles ||--o{ users : has
  brands ||--o{ shipments : owns
  shipments ||--o{ ndr_events : has
  shipments ||--o{ shipment_timeline : logs
  ndr_events ||--o{ conversations : opens
  ndr_events ||--o{ shipment_actions : leads_to
  conversations ||--o{ messages : contains
  conversations ||--o{ agent_assignments : has
  conversations ||--o{ llm_calls : costs
  users ||--o{ agent_assignments : takes
  shipments ||--o{ opt_outs : records
```

| Table | Purpose | Rules worth knowing |
|---|---|---|
| shipments | Parcel and customer | Unique (tenant_ref, awb). Phone stored as keyed hash + last 4 digits. Address encrypted |
| ndr_events | Failed attempts | Unique (tenant_ref, ndr_id), so poll and webhook cannot duplicate |
| conversations | Chat and agent state | One per NDR outside evaluation (partial unique index). reminders_sent is 0 or 1 (CHECK) |
| messages | Chat text | Ordered by id |
| shipment_actions | Every TMS write | Unique idempotency_key. **One re-attempt per NDR** (partial unique index). Status, attempts, verified, recovered |
| shipment_timeline | Audit trail per parcel | Append only |
| agent_assignments | Who held which chat, when | Released time is empty while held |
| opt_outs | STOP | Unique (tenant_ref, scope_key) |
| api_logs | TMS calls | No key, body or phone |
| llm_calls | Tokens and ₹ cost | Feeds cost per rescue |
| evaluation_results | Recorded harness runs | |
| settings, audit_logs, roles, users, brands | Console | The TMS key in settings is encrypted |

Migrations run with `npm run db:migrate`. The runner applies `prisma/migrations` in a transaction each, under an advisory lock, and records them in Prisma's own `_prisma_migrations` table.
