# Company research: Razorpay

## Summary

- Razorpay earns mainly from payment volume. Its filing calls gross profit its key financial measure and names volume and margin as the levers [1].
- Agents are the stated next revenue layer. Agent Studio launched in March 2026 and had 25 agents by 30 September 2026 [1, p.196].
- Reach is still small. More than 340 merchants are live on Agent Studio [1, p.197], against 430,470 annual transacting online merchants [1, p.311]. That is under 0.1%.
- The public agent line-up covers e-commerce, lending, investments and insurance [2]. **B2B services is missing.**
- The gap nearest to this project: the Receivables Agent follows up on *unpaid* invoices [5]. No public evidence was found that any Razorpay product explains or resolves invoices that were *paid short*.

> **How to read this document.** *Fact* means a source states it. *Inference* means a conclusion drawn from facts. *Assumption* means it needs testing.

## 1. How Razorpay makes money

| Measure | FY26 | H1 FY27 | Source |
|---|---|---|---|
| Revenue from operations | ₹4,401 crore | ₹2,408 crore | [1] p.310–312 |
| Gross profit | ₹1,533 crore | ₹923 crore | [1] p.310–312 |
| India B2B gross profit | ₹1,498 crore | – | [1] p.310–312 |
| Online payments volume | ₹10.80 lakh crore | ₹6.19 lakh crore | [1] p.310–312 |
| B2B payouts volume | ₹3.80 lakh crore | – | [1] p.302 |

- **Fact.** Most revenue is linked to payment volume, usually as a percentage fee [1, p.308–309].
- **Fact.** The filing names small merchants, cross-sell and cross-border payments as ways to improve margin [1, p.310].
- **Inference.** A new agent matters to Razorpay if it does at least one of three things: brings volume onto Razorpay rails, earns a fee of its own, or makes a merchant use a second product.

## 2. Who the merchants are

| Segment | What the filing says | Implication |
|---|---|---|
| Small and micro businesses | About 90–91 million exist. Many rely on manual collections and reconciliation [1, p.249] | Large base, little finance staff |
| Mid-market | About 35,000–40,000 firms. They need structured billing and automated collections [1, p.249, 331] | Already a sales target |
| Transacting online merchants | 430,470 a year. About 11,650 new ones a month in H1 FY27 [1, p.308–311] | The realistic base for any agent |

## 3. What Razorpay's agents do today

| Product | What it does | Scale stated | Source |
|---|---|---|---|
| Agent Studio | Marketplace of agents: cart recovery, COD confirmation, feedback, disputes, lending and more | 25 agents, more than 340 merchants, over 3 million jobs | [1] p.196–197, 323, [2] |
| Agentic Dashboard | The merchant asks, or uploads a file. It matches a bank statement to Razorpay records, finds a failed payment, and can repeat a fix as a rule | Not stated | [7][72] |
| RAY | Account manager on WhatsApp | More than 10,000 businesses | [1] p.325 |
| ACE | Commerce agent | More than 500 brands | [1] p.325 |
| Vulcan | Payments foundation model | About 10% success-rate improvement | [1] p.325 |
| RazorpayX agents | Receivables, payouts, cash-flow insight | Some in beta at launch | [5] |

**Rules every agent follows.** These shape the design in this project.

- Agents start in review-first mode, and actions can need approval [3].
- The terms define action classes: read, communications and transactional actions among them [4, cl. 3.13].
- Merchants can require approval by class or by threshold [4, cl. 3.14], and can pause agents [4, cl. 3.15].
- The merchant stays the data fiduciary. Razorpay is the processor [4, cl. 6.8].
- Tally, QuickBooks and messaging connectors are listed as available [3].

## 4. Where a short-paid invoice falls today

| Razorpay product | What it handles | Where it stops |
|---|---|---|
| Receivables Agent [5][6] | Unpaid invoices: reminders, payment links, escalation, calls [7] | Starts from "unpaid". No public evidence that it diagnoses a shortfall |
| Agentic Dashboard [72] | Matches a bank statement to settlements and flags differences. Helps recover failed payments | Its public examples do not compare a payment with the client's invoice |
| Smart Collect 2.0 [11] | Records `amount_expected` and `amount_paid` for a customer | Shows *that* less arrived, not *why* |
| Payment Links [8][9] | Allows part payment and fires `payment_link.partially_paid` | No reason is captured |
| Invoices [10] | Fires `invoice.partially_paid` | No reason is captured |
| Dispute Responder [2] | Chargebacks | Not B2B invoice deductions |

**Inference.** Razorpay already emits the trigger event. Nothing public picks it up and turns it into recovered cash.

## 5. Strategic opportunities

| Opportunity | Why it fits | Risk |
|---|---|---|
| Open Agent Studio to B2B services | New vertical. Same agent rules and connectors | Lower payment volume per merchant than e-commerce |
| Turn "partially paid" into an action | The event exists and is unused | Needs invoice data from accounting tools |
| Bring B2B collections onto Smart Collect | List price is 1% per transaction [13] | Bank transfers are free to the payer today |

## 6. Conflicting or unclear facts

| Topic | Source A | Source B | How it is treated |
|---|---|---|---|
| Agent Studio usage | More than 340 merchants, over 3 million jobs in total [1] | About 5 lakh runs a month, 350 brands [69] | Both can be true. One is cumulative, one is monthly. The filing is used here |
| Agent availability | "Live" in marketing pages [2] | "Early access" in press [64] | Described here as "live with a limited set of merchants" |

## 7. What could not be verified

- How many Razorpay merchants are B2B service firms.
- How often a Razorpay invoice ends as `partially_paid`.
- Whether an internal roadmap already covers short payments.

## References

All links accessed 22 Dec 2026.

- [1] Razorpay, Updated Draft Red Herring Prospectus-I (UDRHP-I). 2 Dec 2026. <https://razorpay.com/investor-relations/documents/Razorpay_UDRHP_I.pdf>
- [2] Razorpay, Agent Studio product page. undated. <https://razorpay.com/agent-studio/>
- [3] Razorpay blog, Agent Studio principles, guardrails and merchant control. 30 Mar 2026. <https://razorpay.com/blog/razorpay-agent-studio-principles-guardrails-and-merchant-control/>
- [4] Razorpay, Agent Studio terms. effective 1 Jul 2026. <https://razorpay.com/tnc/agent-studio/>
- [5] Razorpay newsroom, RazorpayX banking agents. 1 Jun 2026. <https://razorpay.com/newsroom/for-the-first-time-in-india-businesses-on-razorpayx-can-now-bank-with-ai-agents-that-work-while-they-sleep/>
- [6] RazorpayX blog, agentic business banking (archived copy). captured 20 Apr 2026. <https://web.archive.org/web/20260420164229/https://razorpay.com/blog/business-banking/introducing-the-agentic-business-banking-experience-by-razorpayx/>
- [7] Razorpay Sprint 26 announcements. 2026. <https://razorpay.com/sprint/26>
- [8] Razorpay docs, Payment Links partial payments. undated. <https://razorpay.com/docs/payments/payment-links/partial-payments.md>
- [9] Razorpay docs, Payment Links webhooks. undated. <https://razorpay.com/docs/payments/payment-links/subscribe-to-webhooks.md>
- [10] Razorpay docs, Invoices webhooks. undated. <https://razorpay.com/docs/payments/invoices/subscribe-to-webhooks.md>
- [11] Razorpay docs, Smart Collect 2.0 entity. undated. <https://razorpay.com/docs/api/payments/smart-collect-2/entity>
- [13] Razorpay pricing page. undated. <https://razorpay.com/pricing>
- [64] Inc42, AI agents for merchants. 16 Sep 2026. <https://inc42.com/features/the-latest-payments-battle-point-ai-agents-for-merchants/>
- [69] Elets eGov, Agent Studio expansion. 18 Nov 2026. <https://egov.eletsonline.com/2026/11/razorpay-expands-agent-studio-ai-platform-beyond-core-payments/>
- [72] Razorpay blog, Razorpay Agentic Platform. 12 Mar 2026. <https://razorpay.com/blog/razorpay-agentic-platform/>
