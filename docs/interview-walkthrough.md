# Walkthrough guide

Read the code in this order; it follows one message: `eval.controller.ts` → `orchestrator.receive` → `nlu.ts` → `brain.decide` → `tms.writer.execute` → `evidence.showsAction`.

## Five-minute demo
1. Dashboard → **Try a conversation** → Not reachable, Hindi.
2. Reply "Haan chahiye, kal shaam ko bhej do". On a Saturday the agent refuses Sunday and offers Monday.
3. "Haan sahi hai". The TMS is updated and the chat says so.
4. Inbox: the badge says **Verified**. Take over, send a message, release.
5. Shipment timeline: every step, including any TMS failure and retry.
6. Second chat, Address issue: send pincode `40002`, then the right one.
7. Send STOP. Nobody can message this customer again, including the desk.

## Role-play: explaining a wrong reschedule to Ritu
Lead with the parcel, then the cause, then the fix.

Example with invented facts:

> "Ritu, AWB X went out on Tuesday, but the customer wanted Wednesday. That is our mistake, and the desk has already called her. The timeline shows she wrote 'parso' at 11:58 pm and confirmed after midnight, when the date we had shown was already a day closer. It went once, not twice: one booking, one key. We now show the weekday and date in every confirmation, and I have added this case to the tests. I checked the last seven days for the same pattern and will send you the list today."

Adapt the facts to the case they give you. Do not blame the customer or the model. Say what you do not know yet.

## Questions to expect
- **Why not let the LLM talk?** One invented "10% off" already cost them money. Templates cannot invent.
- **What if the response is lost?** Unknown is not failed. Read, then retry with the same key. Show `TmsWriter.push`.
- **What if the idempotency key fails on their side?** The read-back runs before every retry, and our database allows one re-attempt per NDR.
- **Why is 300 of 300 not impressive?** The set is templated. The first run on unseen phrasing was 93%.
- **What would you do with one more week?** Quiet hours, WhatsApp Business API templates, delivered-status feed, voice for people who do not reply.

## Scoping trade-offs
| Chose | Gave up | Why |
|---|---|---|
| Correct write-back | Voice calls | A double booking costs trust; a missing bonus does not |
| Templates | Free-form wording | Legal and brand risk |
| Desk handles changes after booking | Full self-service | Couriers are penalised for double runs |
| Polling every 5 minutes | Webhook only | The webhook drops events |

## Week 1 of a real rollout
Start with 2 brands and a 10% hold-out. Every day check: contacted within 30 minutes; response rate by language; misunderstood messages (read 50 chats a day); share sent to people and why; unverified writes (must be 0); messages after STOP (must be 0); re-attempts that failed again. RTO rate needs 2 to 3 weeks of finished parcels, so do not claim it in week 1.

## Cost story for finance
Cost per rescue = (AI cost + channel cost) ÷ rescued. In rules-only mode the AI cost is ₹0, so on WhatsApp the channel fee decides it. Example, not a measurement: at ₹1 per conversation and 40% rescued, a rescue costs ₹2.50, against ₹150 to ₹200 for a return. Replace ₹1 with Dellivery's contract rate in Settings.
