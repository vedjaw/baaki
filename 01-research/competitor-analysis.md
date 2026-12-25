# Competitor analysis: who deals with invoices that are paid short?

## Summary

- Many tools chase **unpaid** invoices. Few deal with invoices that were **paid short**.
- Three groups come close, and each stops early:
  - **Reconciliation tools** explain the gap but do not recover it.
  - **Enterprise receivables suites** recover it, but they sell to firms with finance teams and large ERPs.
  - **Payment-company agents** act on their own rails, but no short-payment agent was found among them.
- **The opening:** go from the payment event to recovered cash, for a firm with one accounts person.
- This is based on public pages only. "Not found" means it was not seen there. It does not prove a product lacks it.

## Comparison

| | Notices a short payment | Explains why | Separates tax credit from money owed | Acts with proof | Fits a small firm |
|---|---|---|---|---|---|
| Razorpay Receivables Agent [5][6] | Not found | Not found | Not found | Reminders and links for unpaid invoices | Yes |
| Razorpay Agentic Dashboard [72] | Differences between bank and settlement | Not found | Not found | Payment links for failed payments | Yes |
| Cashfree Relay [64] | Not found | Not found | Not found | General payment operations | Yes |
| PayU Agent HQ [64] | Not found | Not found | Not found | One agent per job | Yes |
| Zoho [67] | Yes | User enters it by hand | TDS only | No | Yes |
| Terra Insight [53] | Yes | Yes, by arithmetic and payment advice | Yes | Puts exceptions in a queue | Partly. Aimed at finance teams |
| Kapittx [52] | Yes | Logs and categorises deductions | Partly | Routes to an internal owner | No. Aimed at ₹50 crore and above |
| HighRadius [66] | Yes | Yes, AI validation | US-style trade deductions | Files disputes | No. Enterprise |
| **This project** | Yes | Yes, arithmetic plus messages | Yes | Sends proof and an exact-amount link after approval | Yes |

## What each one teaches

**Terra Insight is the closest rival on diagnosis.**
- It published a guide on this exact question in October 2026 [53].
- Its test divides the shortfall by the pre-GST value and looks for 0.1%, 1%, 2% or 10%.
- That list does not include a GST hold, which is the largest recoverable cause.
- Lesson: explaining TDS is not enough to stand out. The product must recover money.

**Kapittx confirms the GST hold is real.**
- It says customers delay payment when they cannot confirm tax credit, and that ordinary ageing reports do not show this [52].
- It sells to firms with roughly ₹50–500 crore revenue.
- Treat this as a vendor claim, not neutral evidence.

**HighRadius shows companies pay for this.**
- It sells AI agents for deduction recovery to large enterprises [66].
- No mention of Indian TDS or GST holds was found on its page.
- Lesson: the problem is proven at the top of the market. The small Indian service firm is not served.

**Cashfree Relay is the strongest pressure on Razorpay.**
- It is live for all merchants and targets lean teams of about five people [64].
- It needs approval before money moves and before a customer is contacted [64].
- Lesson: approval steps are now expected. They are not a differentiator.

## Why Razorpay can win this

| Advantage | Fact or inference | Detail |
|---|---|---|
| It sees the payment first | Fact | Partial-payment events already exist [9][10] |
| It can issue the exact link | Fact | Payment Links support this today [8] |
| It has agent rules in place | Fact | Approval gates, action classes and pause controls [4] |
| It can learn payer habits across merchants | Inference | Needs legal and privacy review before use |

## Where Razorpay is weaker

- It does not hold the merchant's invoice ledger. It needs a Tally or Zoho connector.
- Most B2B payments arrive by bank transfer. Razorpay sees them only through RazorpayX or Smart Collect.
- A tax-software company could add this feature. It would still lack the payment rail.

## References

All links accessed 22 Dec 2026.

- [4] Razorpay, Agent Studio terms. effective 1 Jul 2026. <https://razorpay.com/tnc/agent-studio/>
- [5] Razorpay newsroom, RazorpayX banking agents. 1 Jun 2026. <https://razorpay.com/newsroom/for-the-first-time-in-india-businesses-on-razorpayx-can-now-bank-with-ai-agents-that-work-while-they-sleep/>
- [6] RazorpayX blog, agentic business banking (archived copy). captured 20 Apr 2026. <https://web.archive.org/web/20260420164229/https://razorpay.com/blog/business-banking/introducing-the-agentic-business-banking-experience-by-razorpayx/>
- [8] Razorpay docs, Payment Links partial payments. undated. <https://razorpay.com/docs/payments/payment-links/partial-payments.md>
- [9] Razorpay docs, Payment Links webhooks. undated. <https://razorpay.com/docs/payments/payment-links/subscribe-to-webhooks.md>
- [10] Razorpay docs, Invoices webhooks. undated. <https://razorpay.com/docs/payments/invoices/subscribe-to-webhooks.md>
- [52] Kapittx, accounts receivable automation in India. 7 Jul 2026. <https://kapittx.com/blog/accounts-receivable-automation-in-india>
- [53] Terra Insight, customer paid less than my invoice. 14 Oct 2026. <https://www.terra-insight.com/insights/my-customer-paid-less-than-my-invoice-how-do-i-know-if-the-difference-is-tds/>
- [64] Inc42, AI agents for merchants. 16 Sep 2026. <https://inc42.com/features/the-latest-payments-battle-point-ai-agents-for-merchants/>
- [66] HighRadius, deductions management. undated. <https://www.highradius.com/product/deductions-management-automation-software/>
- [67] Zoho Billing help, income tax TDS. undated. <https://zoho.com/in/billing/help/settings/compliance/income-tds.html>
- [72] Razorpay blog, Razorpay Agentic Platform. 12 Mar 2026. <https://razorpay.com/blog/razorpay-agentic-platform/>
