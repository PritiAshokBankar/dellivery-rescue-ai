# Dellivery Rescue AI

Rescues failed cash-on-delivery parcels. When a delivery attempt fails, the agent chats with the customer in Hindi, Hinglish, Tamil or English, agrees a fix, writes it to the transport management system (TMS) exactly once, and passes the hard cases to the operations desk.

**Live link:** https://dellivery-rescue-ai-rho.vercel.app · **Docs:** [Architecture](ARCHITECTURE.md) · [Discovery](docs/discovery.md) · [Data analysis](docs/data-analysis.md) · [API](docs/api-documentation.md) · [Database](docs/database-schema.md) · [Security](docs/security.md) · [Testing](docs/testing.md) · [Deployment](docs/deployment.md)

## Test logins
| Email | Role |
|---|---|
| admin@rescue.demo | Admin |
| supervisor@rescue.demo | Supervisor |
| agent@rescue.demo | Operations agent |

The password is not published here, because this repository is public.

To play a customer: Dashboard → **Try a conversation**.

## What works
| | Feature | Status |
|---|---|---|
| M2 | TMS client: retry with backoff and jitter, shared rate limit, `Retry-After`, pagination, idempotent writes with read-back | Done* |
| M3 | Opening per failure reason, reply in the customer's language, slot, address, pincode check, landmark, prepaid, return, read-back, one reminder, polite close | Done |
| M4 | Verified write-back and full shipment timeline | Done* |
| M5 | Live inbox with filters, takeover and release, assignment, metrics | Done |
| M6 | Masking, no promises, STOP | Done |
| G1 | Harness on all 300 conversations, ₹ per rescue | Done |
| G2 | Tone, allowed actions and languages per brand | Done |
| Bonus | Pincode serviceability, Hindi and Tamil script | Done |
| Bonus | Voice call | Not built |

\* The contract is checked against the real sandbox with `npm run tms:probe` (14 of 14 on 26 December 2026; with `--app`, 5 of 5 through the live link on 27 December 2026). Failure cases are tested against a local double. Details in [testing](docs/testing.md).

## Stack
Next.js 15, React 19, TypeScript, Tailwind, shadcn/ui-style components on Radix, Lucide, Recharts · NestJS 11 · PostgreSQL with Prisma 6 · Redis with BullMQ · Jest, Supertest, Playwright · Docker, Render, Vercel.

## Run it locally
Needs Node 20+, PostgreSQL and Redis. Or use Docker: `docker compose up --build`.
```bash
npm install
cp apps/api/.env.example apps/api/.env      # fill in the required values
cp apps/web/.env.example apps/web/.env.local
npm run generate -w apps/api                # Prisma client
npm run tms:probe                           # checks the sandbox and prints a key for TMS_API_KEY
npm run db:migrate && npm run db:seed
npm run dev:api                             # :4000
npm run dev:web                             # :3000
```
No internet? `npm run tms:fake` starts a stand-in TMS on :4100. Set `TMS_BASE_URL=http://localhost:4100` and `TMS_API_KEY=local-dev-key`.

## Commands
| Command | Does |
|---|---|
| `npm test` | Unit and integration tests. Wipes the `rescue_test` database |
| `npm run eval` | Plays the 300 conversations through the evaluation endpoints |
| `npm run e2e` | Browser tests against a running stack |
| `npm run tms:probe -- --app <url>` | End-to-end check of a deployment against the real TMS |
| `npm run build` | Production build of both apps |

## Evaluation endpoints
Enabled with `EVAL_ENABLED=true`, served from the web origin.
```
POST /api/eval/conversations                 {"awb","tms_api_key"}  -> {"conversation_id","messages":[{"text"}]}
POST /api/eval/conversations/{id}/messages   {"text"}               -> {"messages":[{"text"}]}
```

## AI usage log
| What | Tool | Used for |
|---|---|---|
| Requirements, design, code, tests, documents | Claude (Anthropic) | Wrote the first version of the code, tests and docs in this repository from the project brief |
| Planning and the project brief | ChatGPT | Wrote the master prompt that the build started from |
| Setup and checks | Done by hand, with Claude's step-by-step guidance | Ran the sandbox probe and the live-link probe, created the GitHub repository, set up Render and Vercel |

At run time the app uses built-in rules. An LLM is optional (`LLM_API_KEY`), sees masked text only, and only labels messages.
