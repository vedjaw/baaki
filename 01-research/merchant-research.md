# Merchant research: the B2B service firm that gets paid short

## Summary

- **Merchant:** small B2B service firms with roughly ₹2–25 crore revenue and corporate clients. Think agencies, IT services, staffing and event production.
- **Problem:** the client pays, but less than the invoice. The bank shows an amount, not a reason.
- **Why it hurts:** part of the gap is tax the client had to deduct. Part of it is money still owed. They look the same.
- **Two costly mistakes:** chase the tax and annoy a good client, or write off money that was owed.
- **What makes it urgent:** the firm must pay the GST to government even when the client is holding it.

> The firm described below is a composite, built from public sources. Everything marked *assumption* needs testing with real merchants.

## 1. Why this merchant

| Option | Why it looked attractive | Why it was chosen or rejected |
|---|---|---|
| **B2B service firms, ₹2–25 crore** | TDS applies to most client payments. GST is 18%. Finance is one or two people | **Chosen.** Highest confusion per rupee and least help |
| Freelancers | Same confusion, very common | Small tickets. Many sit under TDS or GST limits |
| Mid-market manufacturers | Large deductions | Need ERP links. Already served by enterprise suites [52][66] |
| Marketplace sellers | Settlement deductions are frequent | A different problem with different data |

**Why services in particular**

- Companies must deduct TDS on contract and professional fees above set limits. Common rates are 1%, 2% and 10% [22][23].
- So for these firms a short payment is **normal**. An alert that says "you were paid less" would fire on almost every invoice.
- The same agency can be treated as a contractor by one client and a professional by another [50]. One gets 2% cut, the other 10%.

## 2. One payment, explained

*Synthetic example used throughout this project. Invoice dated 27 November 2026.*

| Line | Amount |
|---|---|
| Fee | ₹2,00,000 |
| GST at 18% | ₹36,000 |
| **Invoice total** | **₹2,36,000** |
| Money received on Friday 11 December 2026 | ₹1,80,000 |
| **Gap** | **₹56,000** |

The gap has two parts:

| Part | Amount | What it is | Right action |
|---|---|---|---|
| TDS at 10% of the fee | ₹20,000 | Tax credit in the firm's name | Do not chase |
| GST held back | ₹36,000 | Money still owed | Send filing proof and ask for release |

- GST on the invoice becomes payable when the invoice is issued, not when the client pays [17].
- So the firm pays ₹36,000 to government around the 20th [50], while the client still holds it.

## 3. Job to be done

> When a client pays less than I billed, help me see what is tax, what is still mine and what to send, so I can close the invoice without embarrassing myself in front of the client.

| Type | Job |
|---|---|
| Functional | Close each invoice to the rupee |
| Financial | Get owed money back before it is forgotten |
| Emotional | Avoid looking careless or aggressive with a client |

## 4. How it works today

*Steps marked with a source are evidenced. The rest are hypotheses to test.*

| Step | What the accounts person does | Friction | Evidence |
|---|---|---|---|
| 1. Credit arrives | Sees an NEFT line in the bank statement | An amount and a code, no reason | [60] |
| 2. Match | Finds the invoice in Tally or Zoho | One payment may cover several invoices | [52] |
| 3. Guess | Tries 2% and 10% on a calculator | Two causes can overlap | [53] |
| 4. Search | Looks for a payment advice email | Often none exists | Hypothesis |
| 5. Decide | Books it as TDS, or asks the founder | Real TDS is sometimes logged as a short payment | [51] |
| 6. Chase | Sends a generic "balance pending" note | The client's accounts team wants proof, not a reminder | [25]–[31] |
| 7. Forget | Marks the balance as small and moves on | The loss never appears on a report | Hypothesis |

Merchants do ask for help with this. One user posted that a client paid ₹27,000 on a ₹30,000 invoice and asked how to treat the ₹3,000 [59].

## 5. Root causes

1. **The bank credit carries a number, not a reason.**
2. **The reason sits elsewhere:** in an email, a purchase order or the GST portal.
3. **Each reason needs a different response.** Tax needs a record. A GST hold needs proof. A quality complaint needs a conversation.
4. **Buyers hold GST by policy.** 7 of 21 public purchase terms allow it. See [buyer-terms-study.md](buyer-terms-study.md).
5. **Existing tools start from "unpaid".** A part-paid invoice looks almost finished, so nobody looks.

## 6. Two ways to get it wrong

| Mistake | What happens | Who pays |
|---|---|---|
| Chasing tax | The client explains basic tax rules to you. Trust drops | Relationship |
| Writing off held money | You already paid the GST. India has no bad-debt relief for it [58] | Cash |

Relationships matter here. In one survey, 98% of Indian firms said long relationships influence how much late payment they tolerate, against 72% across Asia-Pacific [47].

## 7. Size of the wider problem

| Finding | Source | Limits |
|---|---|---|
| ₹8.1 lakh crore is locked in delayed payments to small firms | Economic Survey, via [49] | Covers late payment, not short payment |
| 94% of Indian firms said customers paid late in the past 12 months | [47] | Survey by a credit insurer |
| 43% of firms have 31–60% of invoices paid late | [46] | 301 firms, larger than this segment |
| Average time to pay is about 73 days | [48] | Reported through the press |

**None of these measure short payment.** They are context only.

## 8. What is known and what is not

| Claim | Status | Basis |
|---|---|---|
| TDS makes most eligible B2B service payments arrive short | **Verified** by law | [21][22][23] |
| Buyers may hold GST until the filing is visible | **Verified** as a practice | [25]–[31] |
| Supplier's filing on time makes the credit visible on the 14th | **Verified** | [16] |
| Sending filing proof speeds up release | **Hypothesis** | Follows from the buyers' own terms |
| About 10% of invoices have GST held | **Assumption** | No public data. Tested in the business case from 3% to 20% |
| Firms write off part of what they are owed | **Assumption** | No public data |
| Owners will let an agent contact clients after approval | **Unknown** | Needs a pilot |

## 9. How to test this in two weeks

**With Razorpay data**
- Count invoices that end as `partially_paid`, and Smart Collect credits below the expected amount.
- Check how many shortfalls equal the GST amount, or a TDS rate plus the GST amount.
- Measure the days until the rest arrives, if it ever does.

**With 12 merchants**
1. Show me the last three payments that came in short.
2. How did you work out the reason? How long did it take?
3. What did you send the client? Who approved it?
4. Has a client ever held your GST? What released it?
5. When did you last give up on a balance? How much was it?
6. What would you never let software send to a client?

**What would change the decision:** if fewer than 3% of invoices have a recoverable shortfall, this problem is too small to lead with.

## References

All links accessed 22 Dec 2026.

- [16] GST portal (GSTN), GSTR-2B FAQ. undated. <https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm>
- [17] CBIC, CGST Act section 13 (time of supply of services). as amended. <https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter4/section13_v1.00.html>
- [21] Income Tax Department e-filing portal, TDS compliance FAQ. 2026. <https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/tds-compliance>
- [22] TaxGuru, Finance Bill 2025 and the section 194J threshold. 2 Feb 2025. <https://taxguru.in/income-tax/budget-2025-section-194j-tds-threshold-professional-fees-increased.html>
- [23] RSM India, TDS rate chart. updated 21 Aug 2025. <https://www.rsm.global/india/insights/tax-insights/tds-rate-chart>
- [25] BPCL, General Purchase Conditions. updated 4 Dec 2026. <https://www.bharatpetroleum.in/images/files/general-purchase-conditions.pdf>
- [26] EY India, purchase order terms. file dated Feb 2023. <https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-india-purchase-order-terms-conditions-v2.pdf>
- [27] Biocon, purchase order terms. file dated Apr 2023. <https://www.biocon.com/docs/PO_terms_and_conditions.pdf>
- [28] BHEL, tender conditions. 17 Sep 2026. <https://tenders.bhel.com/sites/default/files/TC-2026-09-17-01:08:50.pdf>
- [29] Magna, India purchase order terms. effective 1 Sep 2022. <https://www.magna.com/docs/default-source/suppliers---asia/india/revised-purchase-order-terms-and-conditions-for-india---effective-1st-september-2022.pdf?sfvrsn=6000fa9_14>
- [30] Indorama Ventures (IVL Dhunseri), purchase terms. file dated Feb 2025. <https://www.indoramaventures.com/storage/downloads/terms/IN_IVLDPIK/Purchase.pdf>
- [31] Greatship (India), purchase terms. file dated Jan 2021. <https://greatship.com/upload/StandardTerms-and-Condition-for-Purchase-and-Supply-GSL180122021.pdf>
- [46] Atradius, Payment Practices Barometer India 2026 (301 firms). 2026 (survey Q2 2026). <https://group.atradius.com/knowledge-and-research/reports/b2b-payment-practices-trends-in-india-2026>
- [47] Coface, APAC Payment Survey 2026, India findings. 2026. <https://www.coface.co.in/news-economy-and-insights/coface-apac-payment-survey-2026-india-s-growth-story-faces-a-payment-risk-reality-check>
- [48] Recordent receivables report, via FintechBizNews. 1 Sep 2026. <https://www.fintechbiznews.com/fintech-information-technology/risk-to-receivables-how-indian-smes-are-struggling>
- [49] KNN India, Economic Survey 2025-26 on delayed payments. 29 Jan 2026. <https://knnindia.co.in/news/newsdetails/msme/economic-survey-flags-delayed-payments-lack-of-access-to-formal-credit-as-key-challenges-for-msmes>
- [50] Ancor, GST and TDS for Indian agencies. 16 Sep 2026. <https://getancor.com/guides/gst-and-tds-for-indian-agencies>
- [51] Mynd Solution, handling customer payment disputes. 4 Mar 2026. <https://www.myndsolution.com/best-practices/handling-customer-payment-disputes-in-accounts-receivables-ar-order-to-cash-o2c-process-in-india/>
- [52] Kapittx, accounts receivable automation in India. 7 Jul 2026. <https://kapittx.com/blog/accounts-receivable-automation-in-india>
- [53] Terra Insight, customer paid less than my invoice. 14 Oct 2026. <https://www.terra-insight.com/insights/my-customer-paid-less-than-my-invoice-how-do-i-know-if-the-difference-is-tds/>
- [58] BillTrio, tracking overdue invoices. 14 Jun 2026. <https://billtrio.com/blog/how-to-track-overdue-invoices>
- [59] Frappe forum, "TDS cut by customer" (user post). 8 Apr 2026. <https://discuss.frappe.io/t/tds-cut-by-customer/161918>
- [60] Invoice Data Extraction, payment advice and deductions. 16 Jun 2026. <https://invoicedataextraction.com/blog/india-supplier-payment-advice-deduction-reconciliation>
- [66] HighRadius, deductions management. undated. <https://www.highradius.com/product/deductions-management-automation-software/>
