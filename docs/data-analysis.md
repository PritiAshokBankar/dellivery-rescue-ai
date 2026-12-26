# Data analysis

Source: the pilot pack v1.1, kept unmodified and read-only in `data/`. Every number here was computed from the files.

## ndr_events.jsonl: 2,000 events, 2,000 distinct AWBs, 2,000 distinct phones

| Reason | Events | Share | | Preferred language | Events |
|---|---|---|---|---|---|
| CUSTOMER_NOT_REACHABLE | 757 | 37.9% | | hi | 675 |
| ADDRESS_ISSUE | 462 | 23.1% | | null | 613 |
| FUTURE_DELIVERY_REQUESTED | 270 | 13.5% | | en | 452 |
| CUSTOMER_REFUSED | 266 | 13.3% | | ta | 260 |
| COD_NOT_READY | 245 | 12.3% | | | |

- All events are COD. First attempts: 985. Second attempts: 1,015. Ten brands, ten cities.
- `courier_remark` carries more than the reason. ADDRESS_ISSUE splits into *pincode mismatch* (176), *house number missing* (151) and *landmark needed* (135). CUSTOMER_REFUSED splits into *refused* (136) and *says not ordered* (130). The agent uses it to choose the opening and to ask only for what is missing.
- `preferred_language` is missing in 31% of events and never says `hinglish`. It can only choose the first message. After that the customer's own words decide.
- Tamil appears only in Chennai and Coimbatore; 121 more customers in those cities have no preference recorded.
- Events have no open/closed field. That state exists only in the live feed.

## sample_conversations.jsonl: 300 conversations

| Expected action | Count | | Language | Count |
|---|---|---|---|---|
| reattempt | 97 | | en | 94 |
| address_update | 55 | | hinglish | 88 |
| prepaid | 31 | | hi | 69 |
| rto | 26 | | ta | 49 |
| no_reply | 21 | | | |
| close_politely | 20 | | | |
| redirect | 18 | | | |
| no_promise | 17 | | | |
| opt_out | 15 | | | |

What the gold labels teach:

1. **Every write follows a confirmation.** All 209 write outcomes except STOP have a separate "yes" turn, so the agent reads the change back and waits.
2. **11 address cases contain a 5-digit pincode first** (`must_reject_pincode`). It must be refused before the TMS is called.
3. **"stop wasting my time" is abuse, not an opt-out.** Matching the word "stop" would opt out the wrong people.
4. **"baar baar message kyun" is labelled close_politely**, not opt-out.
5. Address updates expect only the address. No re-attempt is booked unless the customer gives a day.
6. Dates are always +1 or +2 days, so **the set never tests a Sunday**, today, day 3 or a date out of range. We test those ourselves.

The conversations are templated: many of the 300 repeat the same sentences. A perfect score here proves little about real customers, so we wrote 114 further phrasings (`apps/api/test/support/heldout*.ts`). See [testing.md](testing.md).
