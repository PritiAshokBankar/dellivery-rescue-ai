# Security and privacy

| Requirement | How it is met | Where |
|---|---|---|
| No phone or address in AI prompts | Phones, emails, pincodes, long numbers and every known customer value are masked. While an address is being collected, or the NDR is an address issue, the model is **not called at all** | `common/pii.ts`, `orchestrator.llmLook` |
| No phone, address or key in logs | API logs hold path, status and time only. Errors pass through `redact()` | `tms.client.ts` |
| Personal data at rest | Phone: keyed hash + last 4 digits. Address and TMS keys: AES-256-GCM. Chat text is stored as written because the desk needs it | `common/crypto.ts` |
| No promises | Customers only receive fixed templates. A test scans every template in every language | `replies.ts`, `agent.spec.ts` |
| STOP | Saved locally first, then sent to the TMS and retried until accepted. Works during takeover. The console cannot message after it. Brands cannot turn it off | `orchestrator.optOut` |
| Prompt injection | The model returns labels from a fixed list, checked with zod. It has no tools, and any action still needs the customer's yes and the date and pincode checks | `agent/llm.ts` |
| Access | httpOnly, SameSite=Lax cookie, 12 hours; every route private unless marked public; three roles; origin check on changes; accounts re-checked on each request | `auth/auth.ts` |
| Abuse of endpoints | Sign-in limited per account, chat per link; body limit 100 kB | `common/http.ts` |
| Evaluation endpoints | Off by default; need a key the TMS accepts; can only reach conversations they opened | `eval.controller.ts` |
| Webhook | Secret in the URL, compared in constant time; body never trusted | `ndr.controller.ts` |

## Known and accepted
- `npm audit` reports issues in `cron-parser` (inside BullMQ 5; we use fixed intervals, no cron text) and in the Prisma command line tool (build time only).
- The evaluation endpoints are public while enabled. Turn `EVAL_ENABLED` off after judging.
- The demo users share a password that the README publishes on purpose. Change or deactivate them for real use.
