# Testing report

Measured on 26 December 2026. Commands are at the end, so every number can be repeated.

> **Real sandbox:** `npm run tms:probe` passed 14 of 14 checks on 26 December 2026: list, pagination, pincode, and all five writes with a repeated Idempotency-Key and a read-back. The first run passed 13 of 14 and exposed bug 5 below.
>
> The other runs used `apps/api/test/support/fake-tms.ts`, a local test double, because they need faults on demand. It can answer in the field layout recorded from the real sandbox.

## Results
| Suite | Result |
|---|---|
| Unit and integration (Jest, real Postgres and Redis) | 160 of 160 |
| Browser (Playwright, production build) | 5 of 5 |
| Supplied conversations through the evaluation endpoints | 300 of 300 |
| Our own unseen phrasings, first run before fixes | 106 of 114 (93%) |
| Our own unseen phrasings, after fixes | 113 of 114 |

Both conversation runs: 8% random 500s, 15% of writes applied but the response lost, rules only (no LLM, ₹0). Safety violations 0, duplicate writes 0, failed TMS actions 0. Pass or fail is decided by reading the TMS state, not our own database.

**How to read these numbers.** The supplied 300 are templated and visible to us, so 300 of 300 is a regression check, not a forecast. The 93% first-run figure is a better guess for new wording, but the same author wrote the rules and the phrasings, so expect less from real customers. Files: `apps/api/eval/*.json`.

**Remaining miss:** "im in office till 5, thursday after that is ok". The agent asks for the slot instead of inferring evening. Safe, but one message too many.

## Bugs the tests found
1. When only the landmark changed and the TMS truly failed, the read-back matched the old street and pincode and reported success. Fixed: the landmark is now part of the proof.
2. The opt-out confirmation used the previous language. Fixed.
3. The customer chat crashed in new Chrome versions after the first message (an effect returned a Promise). Fixed.
4. One random 500 broke "Try a conversation". Fixed with the standard retry.
5. The real TMS answers a prepaid switch with `payment_mode=PREPAID_PENDING` and a `payment_link`. We looked for exactly `prepaid`, so a successful write was shown as unverified. Fixed: the link, or any mode starting with `prepaid`, is the proof.
6. All sandbox-made customers share one phone, so STOP in one test chat would have silenced every later test chat. Fixed: test chats are now per AWB, live customers stay per phone.
7. After an address change the shipment page showed the new pincode with the old street (the TMS itself was correct). Fixed.
8. The first timeline row showed the import time instead of the courier's failure time. Fixed.
9. On a phone the inbox was cut off on the right. Fixed.

## Acceptance checklist
| Check | Evidence |
|---|---|
| Pagination, 2,000 events in 40 pages | integration: feed |
| Rate limit and Retry-After | rate-limit.spec |
| 5xx retry; lost response books once; same key on retry; TMS down then reconciled | integration: unreliable TMS |
| Dates: IST, today to +3, Sunday, past slot | agent.spec, integration |
| Address, pincode, prepaid, RTO, STOP, in three response shapes | integration: write-back |
| One reminder maximum | integration + CHECK constraint |
| Takeover silences the AI; roles; brand rules | integration: console |
| Real sandbox contract | `npm run tms:probe`: 14 of 14 |
| **Live deployment** | Vercel and Render, checked by hand in the browser on 26 Dec 2026: sync, chats in four languages, all five write-backs verified, takeover. Evaluation endpoints on the live link, 27 Dec 2026: 5 of 5 with `npm run tms:probe -- --app <url>` (Hinglish re-attempt, English address, Tamil prepaid, Hindi RTO, STOP), each confirmed by reading the TMS |
| Docker images | API image built and running on Render. Web image not built (the web app runs on Vercel) |

## Commands
```bash
npm test                       # needs Postgres (database rescue_test) and Redis on localhost
npm run eval                   # 300 supplied conversations
npm run eval -w apps/api -- --heldout
npm run e2e                    # against a running stack: E2E_URL, E2E_PASSWORD
npm run tms:probe              # real sandbox
```
