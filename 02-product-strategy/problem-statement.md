# Problem statement

## In one sentence

When a client pays a B2B service firm less than the invoice, the firm cannot tell tax from money it is still owed. So it chases the wrong amount, or gives up on the right one.

## Who has the problem

| | |
|---|---|
| **Merchant** | Indian B2B service firm, roughly ₹2–25 crore revenue. Agency, IT services, staffing, event production |
| **Clients** | Companies that deduct TDS and check GST credit before paying |
| **User** | One accounts person. The founder steps in when a client relationship is at risk |
| **Tools today** | Tally or Zoho, the bank statement, email, a chartered accountant once a month |

## The moment it happens

*Synthetic example. The same one is used in the prototype, the deck and the video.*

| | |
|---|---|
| Kaveri Studio bills Nimbus Retail | ₹2,36,000 (₹2,00,000 fee + ₹36,000 GST) |
| Nimbus pays | ₹1,80,000 |
| **The bank statement says** | **₹1,80,000. Nothing else** |

The missing ₹56,000 is two different things:

| Part | Amount | Whose money | Right response |
|---|---|---|---|
| TDS at 10% of the fee | ₹20,000 | A tax credit for Kaveri | Record it. Do not chase |
| GST held back | ₹36,000 | Kaveri's | Send filing proof and ask for release |

Kaveri owes that ₹36,000 to the government either way. GST is due on the invoice, not on the payment [17].

## Why it stays unsolved

| Root cause | Status | Source |
|---|---|---|
| The payment carries an amount, not a reason | Verified | [9][10][11] |
| The reason sits in an email, a purchase order or the GST portal | Hypothesis, supported by vendor articles | [51][52] |
| Different reasons can produce the same number | Verified by arithmetic | See below |
| Some buyers hold GST by written policy | Verified in 7 of 21 public terms | [25]–[31], [study](../01-research/buyer-terms-study.md) |
| Reminder tools start from "unpaid", so a part-paid invoice slips past | Inference | [5][6] |

**The same number, two meanings.** A client pays ₹25,000 less on a ₹2,50,000 fee. That is exactly 10%.

| Reading | Split | What should happen |
|---|---|---|
| Professional-fee TDS | ₹25,000 tax | Close it |
| Contract TDS plus security deposit | ₹5,000 tax + ₹20,000 held until handover | Collect ₹20,000 on the due date |

A calculator cannot separate these. The client's own words can.

## What it costs

- **Cash.** The firm pays GST on money it has not received.
- **Relationship.** Chasing a tax deduction makes the firm look careless.
- **Loss.** Small balances get marked as "adjusted" and forgotten. *Hypothesis. No public data on how much.*

## What success looks like

> Every short payment is explained to the rupee. Owed money comes back faster. No client is asked for tax.

## What this problem is not

- Not late payment. Those invoices are fully unpaid, and Razorpay already has an agent for them [5].
- Not a chargeback. Razorpay already has an agent for those too [2].
- Not tax filing. The firm's accountant stays responsible.

## What is still unknown

How often this happens. No public source measures it. The base case assumes GST is held on 10% of invoices. If fewer than 3% of invoices have a recoverable shortfall, this should not be built as a separate agent.

## References

All links accessed 22 Dec 2026.

- [2] Razorpay, Agent Studio product page. undated. <https://razorpay.com/agent-studio/>
- [5] Razorpay newsroom, RazorpayX banking agents. 1 Jun 2026. <https://razorpay.com/newsroom/for-the-first-time-in-india-businesses-on-razorpayx-can-now-bank-with-ai-agents-that-work-while-they-sleep/>
- [6] RazorpayX blog, agentic business banking (archived copy). captured 20 Apr 2026. <https://web.archive.org/web/20260420164229/https://razorpay.com/blog/business-banking/introducing-the-agentic-business-banking-experience-by-razorpayx/>
- [9] Razorpay docs, Payment Links webhooks. undated. <https://razorpay.com/docs/payments/payment-links/subscribe-to-webhooks.md>
- [10] Razorpay docs, Invoices webhooks. undated. <https://razorpay.com/docs/payments/invoices/subscribe-to-webhooks.md>
- [11] Razorpay docs, Smart Collect 2.0 entity. undated. <https://razorpay.com/docs/api/payments/smart-collect-2/entity>
- [17] CBIC, CGST Act section 13 (time of supply of services). as amended. <https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter4/section13_v1.00.html>
- [25] BPCL, General Purchase Conditions. updated 4 Dec 2026. <https://www.bharatpetroleum.in/images/files/general-purchase-conditions.pdf>
- [26] EY India, purchase order terms. file dated Feb 2023. <https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-india-purchase-order-terms-conditions-v2.pdf>
- [27] Biocon, purchase order terms. file dated Apr 2023. <https://www.biocon.com/docs/PO_terms_and_conditions.pdf>
- [28] BHEL, tender conditions. 17 Sep 2026. <https://tenders.bhel.com/sites/default/files/TC-2026-09-17-01:08:50.pdf>
- [29] Magna, India purchase order terms. effective 1 Sep 2022. <https://www.magna.com/docs/default-source/suppliers---asia/india/revised-purchase-order-terms-and-conditions-for-india---effective-1st-september-2022.pdf?sfvrsn=6000fa9_14>
- [30] Indorama Ventures (IVL Dhunseri), purchase terms. file dated Feb 2025. <https://www.indoramaventures.com/storage/downloads/terms/IN_IVLDPIK/Purchase.pdf>
- [31] Greatship (India), purchase terms. file dated Jan 2021. <https://greatship.com/upload/StandardTerms-and-Condition-for-Purchase-and-Supply-GSL180122021.pdf>
- [51] Mynd Solution, handling customer payment disputes. 4 Mar 2026. <https://www.myndsolution.com/best-practices/handling-customer-payment-disputes-in-accounts-receivables-ar-order-to-cash-o2c-process-in-india/>
- [52] Kapittx, accounts receivable automation in India. 7 Jul 2026. <https://kapittx.com/blog/accounts-receivable-automation-in-india>
