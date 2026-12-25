# Opportunity matrix and selection

## Summary

- 14 opportunities were compared: 12 for Track 1 and 2 for Track 2.
- **Selected:** H1, B2B invoices that are paid short. **Track 1, Recover and Grow with AI.**
- H1 leads under all four weightings once three gates are applied.
- Without the gates, H4 (cash-on-delivery) beats H1 when impact is weighted most. It was rejected because Razorpay already ships that agent.
- Scores are judgement. They organise the argument. They do not prove it.

## 1. The 14 hypotheses

| ID | Merchant and trigger | How they cope today | Pain and root cause | Signal | What AI could do | Evidence |
|---|---|---|---|---|---|---|
| **H1** Paid short | B2B service firm. A client pays less than billed | Guess the rate, search email, send a vague note, give up | Tax and owed money look the same. The reason sits in another system | Billed against received, filing status, messages | Split the gap, prove it, ask for the owed part | Strong on mechanism. No public frequency data [25]–[31] |
| **H2** Refund to exchange | D2C fashion. Buyer asks for a refund | Refund by default | Revenue lost to size or fit issues | Return request, stock | Offer the right exchange | 25–35% fashion returns [15] |
| **H3** Recurring order | D2C consumables. Buyer reorders by hand | Discount messages | No easy way to repeat | Order gaps | Offer a mandate at the right time | Hypothesis |
| **H4** COD to prepaid | D2C. COD order placed | Confirmation calls | Failed deliveries cost both ways | Address, history | Nudge to prepaid | COD is 35–40% of e-commerce orders [1, p.256] |
| **H5** Paid but no order | Online shop. Payment confirms late | Support tickets | Status arrives after the session ends | Late authorisation event | Match and restore the order | Under 0.5% of payments [14] |
| **H6** Frozen account | Small merchant. Bank places a hold | Visits the bank, asks a lawyer | Cyber-fraud lien on a payment | Failed payouts | Prepare the response pack | RBI draft limits holds to the disputed amount [24] |
| **H7** Cancelled mandate | Subscription. Customer cancels autopay | Generic win-back | Reason is never captured | Mandate event | Ask why, offer pause or downgrade | No public share data |
| **H8** Ads on orders that stick | D2C. Ad reports count unreturned orders | Spreadsheets | Ad tools ignore returns | Orders, returns, spend | Move spend by net revenue | GoKwik launched this [63] |
| **H9** Before it is a dispute | Merchant. Buyer complains | Waits for the chargeback | Slow reply turns into a dispute | Complaint, delivery status | Resolve or refund early | Hypothesis |
| **H10** Fee instalments | School. Parent misses a due date | Calls from the office | Cash-flow mismatch at home | Due dates, part payments | Offer a plan within rules | Hypothesis |
| **H11** Card declines | Exporter. Foreign card fails | Ask for a wire | Issuer rules | Decline codes | Suggest the next best method | Hypothesis |
| **H12** TDS never credited | B2B firm. Client cut tax but did not file | CA finds it at year end | Client's filing gap | Tax statement | Match and chase the client | Practitioner reports [50] |
| **H13** Quote to booking *(Track 2)* | Service firm on site | Paper quote, later invoice | Delay between visit and payment | Site notes, price list | Voice to quote and link | Hypothesis |
| **H14** Daily close *(Track 2)* | Shop at closing time | Notebook | Cash and UPI do not tie | Sales, settlements | Explain the difference | Hypothesis |

## 2. Gates

An idea must pass all three before its score counts.

| Gate | Why | Who fails |
|---|---|---|
| Razorpay does not already ship it | The brief asks for a meaningful improvement or a new use case | **H4** |
| The merchant can act on it | The brief asks for an action the merchant controls | **H6**. The bank and police decide |
| Razorpay can get the signal | No signal, no product | **H12**. Needs tax-portal data |

## 3. Scores

Scale: 1 is weak, 5 is strong. *Trust*: 5 means low risk. *No overlap*: 5 means Razorpay has nothing similar.

Points for one criterion = score ÷ 5 × weight. The points add up to a score out of 100.

| Criterion | What it asks |
|---|---|
| Freq | Does it happen often? |
| Sev | Does it hurt when it happens? |
| Merch | Do many merchants face it? |
| Impact | Is a lot of money at stake? |
| Urgency | Must it be fixed soon? |
| Signal | Can Razorpay detect it? |
| Action | Is there a clear next step? |
| AI edge | Does AI really help? |
| Feasible | Can we build it? |
| Trust | Is it low risk? |
| No overlap | Is it new for Razorpay? |
| Differ | Does it stand out from rivals? |

| ID | Freq | Sev | Merch | Impact | Urgency | Signal | Action | AI edge | Feasible | Trust | No overlap | Differ | **Score** | Gate |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| H1 | 4 | 4 | 3 | 4 | 4 | 4 | 5 | 5 | 4 | 4 | 4 | 4 | **83.2** | pass |
| H4 | 5 | 5 | 4 | 5 | 5 | 4 | 5 | 3 | 4 | 3 | 1 | 1 | **79.6** | fail: live Razorpay agent |
| H2 | 4 | 4 | 3 | 4 | 3 | 4 | 5 | 3 | 4 | 3 | 4 | 2 | **74.0** | pass |
| H9 | 2 | 4 | 3 | 3 | 4 | 4 | 4 | 4 | 4 | 3 | 2 | 3 | **69.0** | pass |
| H10 | 3 | 4 | 3 | 4 | 3 | 4 | 4 | 3 | 4 | 2 | 3 | 2 | **67.8** | pass |
| H3 | 3 | 3 | 3 | 4 | 2 | 4 | 4 | 3 | 4 | 3 | 3 | 3 | **66.8** | pass |
| H13 | 4 | 3 | 4 | 3 | 4 | 2 | 4 | 3 | 4 | 4 | 2 | 2 | **65.6** | pass |
| H8 | 4 | 4 | 3 | 4 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 1 | **63.6** | pass |
| H7 | 3 | 3 | 2 | 3 | 3 | 4 | 3 | 4 | 4 | 2 | 3 | 3 | **63.2** | pass |
| H6 | 1 | 5 | 2 | 4 | 5 | 3 | 2 | 4 | 2 | 2 | 4 | 4 | **62.8** | fail: action sits with bank and police |
| H5 | 1 | 3 | 3 | 2 | 4 | 5 | 4 | 2 | 5 | 4 | 2 | 2 | **62.4** | pass |
| H14 | 5 | 3 | 5 | 2 | 3 | 3 | 3 | 2 | 4 | 4 | 2 | 1 | **61.8** | pass |
| H12 | 3 | 3 | 4 | 3 | 2 | 2 | 3 | 2 | 3 | 3 | 4 | 2 | **56.0** | fail: needs tax-portal data Razorpay lacks |
| H11 | 2 | 3 | 2 | 3 | 3 | 4 | 2 | 2 | 3 | 4 | 2 | 2 | **53.2** | pass |
| *Weight* | 8 | 10 | 8 | 10 | 6 | 10 | 12 | 12 | 8 | 6 | 5 | 5 | *100* | |

### Does the ranking depend on the weights?

| Weighting | 1st | 2nd | 3rd | 4th |
|---|---|---|---|---|
| Base | H1 (83.2) | H2 (74.0) | H9 (69.0) | H10 (67.8) |
| Equal | H1 (81.7) | H2 (71.7) | H9 (66.7) | H3 (65.0) |
| Impact-heavy | H1 (80.8) | H2 (74.4) | H10 (68.8) | H8 (66.8) |
| AI and action-heavy | H1 (86.6) | H2 (75.0) | H9 (72.0) | H10 (68.4) |

H1 stays first in every case. Second place is always H2. Third place changes, so the shortlist is firm at two and open at three.

## 4. Top three compared

| | **H1 Paid short** | **H2 Refund to exchange** | **H9 Before it is a dispute** |
|---|---|---|---|
| Merchant | B2B service firm | D2C fashion brand | Online merchant |
| Money at stake | GST held, missed invoices, wrong deductions | Refunded order value | Chargeback value and fees |
| Best signal | Billed against received | Return request | Complaint or late delivery |
| Why AI | The same number can have different causes. The words decide | Mostly size and stock rules | Reading complaints |
| Already solved? | By enterprise suites, not for small firms | GoKwik owns Return Prime [62] | Razorpay has a Dispute Responder [2] |
| Main doubt | How often it happens | Little room to be different | Low volume. The fix is often a refund, which is not revenue |
| Verdict | **Build** | Reject | Reject |

## 5. Selection memo

**Decision.** Build for B2B service firms that are paid short.

**Why this one**

1. **It sits in a real gap.** Razorpay's Receivables Agent works on unpaid invoices [5]. The Dispute Responder works on chargebacks [2]. A part-paid invoice falls between them.
2. **The event already exists.** `invoice.partially_paid` fires today with no reason attached [10].
3. **AI is needed for a clear reason.** A 10% shortfall can be tax or contract retention. The arithmetic is identical. Only the client's words tell them apart.
4. **The action is concrete.** Send the filing proof and a link for the exact amount.
5. **The outcome is countable.** Owed money either arrives or it does not.

**Why not H2.** The pain is real. GoKwik, a direct rival, owns the returns tool Return Prime [62]. Stock and size rules do most of the work, so AI adds little.

**Why not H9.** It overlaps an existing agent. Disputes are rare for most merchants, and the best action is often a refund.

**Why not H4, the strongest on raw impact.** Razorpay sells a COD Confirmation agent [2]. Building it again would be a recreation.

**Why not Track 2.** RAY already gives merchants a phone-first account manager on WhatsApp [1, p.325]. H13 and H14 scored 65.6 and 61.8. More important, the hardest part of H1 is comparing evidence side by side. That suits a desk, not a two-minute phone task. Approval on the phone is a sensible later step.

**What could prove this wrong.** If fewer than 3% of invoices carry a recoverable shortfall, the idea is too small to lead with. Razorpay can check this from its own data in days.

## References

All links accessed 22 Dec 2026.

- [1] Razorpay, Updated Draft Red Herring Prospectus-I (UDRHP-I). 2 Dec 2026. <https://razorpay.com/investor-relations/documents/Razorpay_UDRHP_I.pdf>
- [2] Razorpay, Agent Studio product page. undated. <https://razorpay.com/agent-studio/>
- [5] Razorpay newsroom, RazorpayX banking agents. 1 Jun 2026. <https://razorpay.com/newsroom/for-the-first-time-in-india-businesses-on-razorpayx-can-now-bank-with-ai-agents-that-work-while-they-sleep/>
- [10] Razorpay docs, Invoices webhooks. undated. <https://razorpay.com/docs/payments/invoices/subscribe-to-webhooks.md>
- [14] Razorpay docs, late authorisation. undated. <https://razorpay.com/docs/payments/payments/late-authorisation/handle.md>
- [15] Razorpay blog, the true cost of COD returns. 22 Oct 2026. <https://razorpay.com/blog/business-banking/the-true-cost-of-cod-returns-for-indian-d2c-brands/>
- [24] Newsonair (Prasar Bharati), RBI draft on frozen accounts. 14 Sep 2026. <https://newsonair.gov.in/rbi-proposes-framework-to-freeze-only-disputed-transaction-amount-in-suspected-cyber-fraud-cases/>
- [25] BPCL, General Purchase Conditions. updated 4 Dec 2026. <https://www.bharatpetroleum.in/images/files/general-purchase-conditions.pdf>
- [26] EY India, purchase order terms. file dated Feb 2023. <https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-india-purchase-order-terms-conditions-v2.pdf>
- [27] Biocon, purchase order terms. file dated Apr 2023. <https://www.biocon.com/docs/PO_terms_and_conditions.pdf>
- [28] BHEL, tender conditions. 17 Sep 2026. <https://tenders.bhel.com/sites/default/files/TC-2026-09-17-01:08:50.pdf>
- [29] Magna, India purchase order terms. effective 1 Sep 2022. <https://www.magna.com/docs/default-source/suppliers---asia/india/revised-purchase-order-terms-and-conditions-for-india---effective-1st-september-2022.pdf?sfvrsn=6000fa9_14>
- [30] Indorama Ventures (IVL Dhunseri), purchase terms. file dated Feb 2025. <https://www.indoramaventures.com/storage/downloads/terms/IN_IVLDPIK/Purchase.pdf>
- [31] Greatship (India), purchase terms. file dated Jan 2021. <https://greatship.com/upload/StandardTerms-and-Condition-for-Purchase-and-Supply-GSL180122021.pdf>
- [50] Ancor, GST and TDS for Indian agencies. 16 Sep 2026. <https://getancor.com/guides/gst-and-tds-for-indian-agencies>
- [62] GoKwik, information page. undated. <https://www.gokwik.co/ai-info>
- [63] MediaNews4U, GoKwik launches Kwik Ads. 15 Apr 2026. <https://www.medianews4u.com/gokwik-launches-an-agentic-ai-platform-kwik-ads-for-d2c-performance-marketing/>
