# Discovery note: NDR rescue pilot

**Client:** Dellivery. **Sources:** client brief, kick-off call, 2,000 NDR events, 300 sample conversations.

## Users
| Who | Needs |
|---|---|
| Customer (Hindi, Hinglish, Tamil or English) | Fix a missed delivery in two messages, in their own language, and not be spammed |
| NDR desk, 40 people in Gurugram (Fatima) | See every chat, step in at once, handle only the hard ones |
| Head of last-mile operations (Ritu) | Rescue rate, time to resolve, cost per rescue |
| TMS team (Karan) | No double bookings, no more than 30 calls a minute |
| Legal and the brands | STOP honoured, no phone or address in AI logs, no promises of money |

## Today's process
A courier marks an NDR. The desk calls from a spreadsheet and reaches about 35%, usually after the parcel is already marked for return. Outcomes are typed back by hand. Each return costs the brand ₹150 to ₹200, and brands are leaving over it.

## The problem
The desk is late, in the wrong channel and often in the wrong language. In the event data, 86.7% of failures are not refusals: unreachable 37.9%, address 23.1%, later date 13.5%, cash not ready 12.3%. These have a fix that a short chat can agree.

## Success metrics
| Metric | Today | Target (4 weeks) | How we measure it |
|---|---|---|---|
| RTO rate, pilot brands | 31% | below 24% | TMS final status, pilot brands against a hold-out group |
| Re-attempt success | not measured | above 70% | delivered ÷ completed re-attempts we booked |
| Median time to resolve | not measured | under 2 hours | first message to verified TMS write |
| Contacted within 30 minutes | no baseline | 90% | failed attempt to first message |
| Cost per rescued shipment | not measured | below ₹10 | (AI + channel cost) ÷ rescued |
| Double bookings, messages after STOP | one known incident | 0 | audit of actions and messages |

"Rescued" means a re-attempt, address fix or prepaid switch that was **confirmed by the customer and verified in the TMS**. It is a leading indicator. Only the delivery itself proves the saving.

## Scope of the pilot
NDR intake by polling and webhook; one conversation per NDR in four languages; new slot, address with pincode check, prepaid, return, opt-out; one reminder, then the desk; write-back that is safe to retry; a shipment timeline; a console with takeover and metrics; rules per brand; an evaluation harness.

## Not in scope
Real WhatsApp delivery (the web chat stands in for it), voice calls, taking payments (the TMS sends the link), rebooking after the courier has the slot, changing phone numbers, predicting RTO, and integration with brand order systems.

## Risks
| Risk | What we do |
|---|---|
| The TMS applies a write but loses the response | Intent saved first, one stable idempotency key, read-back before retry, database rule of one re-attempt per NDR |
| "Kal" on a Saturday means Sunday | Refuse, offer the nearest allowed day, wait for a yes |
| The agent misreads a message | Read back before every write; unclear three times goes to a person |
| Someone else at home placed the order | One gentle check, then accept the return ("Don't fight") |
| Webhook drops events | Polling is the source of truth |
| 30 calls a minute cannot refresh 2,000 events quickly | A full pass takes about 3 minutes; live customers get priority over polling |
| Customers distrust an unknown sender | The message names the brand and item and never asks for an OTP or PIN |

## Assumptions to confirm with Dellivery
1. STOP covers all of a customer's parcels, not just this one.
2. After the courier has a slot, only the desk may change it.
3. An address fix alone does not book a re-attempt.
4. Slots end at 12:00, 17:00 and 21:00 IST.
5. The TMS can tell us when a re-attempt is delivered. The sandbox docs do not show such a status.
