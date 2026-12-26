# Architecture

```mermaid
flowchart LR
  TMS[(Dellivery TMS)] -- poll every 5 min --> ING[Ingest]
  TMS -. webhook = hint .-> ING
  ING --> PG[(PostgreSQL)]
  JOBS[BullMQ jobs: sync, outreach, reminders, reconcile] --> ORC
  CHAT[Customer web chat] --> ORC[Orchestrator]
  EVAL[POST /api/eval/*] --> ORC
  ORC --> NLU[Rules: language, intent, date, address]
  NLU -. only if unclear, masked .-> LLM[LLM labeller]
  ORC --> BRAIN[Policy: pure function]
  BRAIN -->|customer confirmed| WR[TmsWriter]
  WR -->|idempotent write, read-back| TMS
  WR --> PG
  CONSOLE[Ops console, Next.js] --> API[NestJS API] --> PG
  API --> ORC
```

One NestJS process (modular monolith) plus a Next.js front end. `RUN_WORKERS=false` and `npm run start:worker` split the workers out when needed.

| Module | Path in `apps/api/src` | Job |
|---|---|---|
| TMS client | `tms/tms.client.ts`, `tms/rate-limiter.ts` | HTTP, retry, 429, pagination, shared rate limit |
| Writer | `tms/tms.writer.ts`, `tms/evidence.ts` | The only code that changes a shipment |
| Agent | `agent/nlu.ts`, `dates.ts`, `address.ts`, `lexicon.ts` | Text to structured meaning |
| Policy | `agent/brain.ts` | Meaning + state to reply keys and at most one effect. No I/O |
| Replies | `agent/replies.ts` | Every sentence a customer can receive, in four languages |
| Orchestrator | `conversations/orchestrator.ts` | Locks, state, opt-out, reminder, calls policy and writer |
| Console, jobs | `console/`, `conversations/`, `ndr/`, `jobs/` | API for the desk, schedules |

## Decisions and trade-offs

**1. Rules first, model second.** Dates, slots, pincodes and STOP are parsed by code. If the rules find nothing, an LLM (optional) labels the masked message. Cost per message is zero for everything the rules read, results are repeatable, and the agent keeps working when the model is down. The price: new slang needs a code change or the LLM.

**2. The model never writes to a customer.** Replies are reviewed templates. That is how "never promises a discount" becomes a property of the system instead of a hope. The price: less varied wording.

**3. Nothing is written without a yes.** `decide()` has exactly one branch that returns `execute`, and it needs a pending action that was read back.

**4. A lost response is "unknown", not "failed".** Write path:
   1. Validate again (IST date, slot, no Sunday, one re-attempt per NDR) under a shipment lock.
   2. Save the action as PENDING with `Idempotency-Key = hash(tenant, AWB, NDR, type, payload)`.
   3. POST. On 5xx, timeout or a cut connection: read the shipment. If the change is there, done. If not, back off with jitter and repeat **with the same key**.
   4. Read back and mark verified.
   5. Still unknown after 6 tries: tell the customer honestly, put it in the human queue, and let the reconciler finish with the original key.

   A partial unique index makes the database refuse a second live re-attempt for an NDR even if all of the above had a bug.

**5. Undocumented response shapes.** The TMS docs list request fields only. We find values, not field names: the read-back looks for our date and slot together in one object. If it cannot tell, it answers "not proven", which leads to a safe retry. `npm run tms:probe` checks this against the real sandbox.

**6. Rate limit shared in Redis.** 28 calls a minute per key (the TMS allows 30), at most 14 for polling, so a customer never waits behind a sync. `Retry-After` pauses every process using that key.

**7. Sweeps, not timers.** Reminders come from a query each minute. If Redis is wiped, nothing is lost. `reminders_sent` can only be 0 or 1 (CHECK constraint).

**8. One origin.** Next.js forwards `/api/*` to NestJS, so the evaluation endpoints work on the live link itself and the session cookie stays first-party.

**9. Each TMS key is its own tenant.** Evaluators bring their own keys. Shipments, opt-outs and rate limits are separated by a hash of the key.

## Edge cases handled
"kal" as yesterday or tomorrow · "not tomorrow, Friday" · "tomorrow or Friday" · today's slot already over · Sunday as day +3 (offers Saturday) · changes after the read-back · five parallel "yes" messages · two chats for one parcel · abuse with a real request in it · "bus stop" is not STOP · STOP while an agent holds the chat · phone number that looks like a pincode · address and slot in one message.

## Known limits
- After a slot is booked, only a person can change it. This is deliberate: couriers are penalised for double runs.
- Re-attempt success stays empty until the TMS reports a delivered status.
- The console refreshes by polling (3 to 15 seconds), not websockets.
- In test and evaluation conversations, STOP is stored per AWB, because sandbox customers share one phone. Live customers are suppressed by phone.
- No quiet hours for outreach yet. Needed before real WhatsApp traffic.
