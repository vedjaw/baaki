# Product strategy

## The product

| | |
|---|---|
| **Name** | Baaki (बाकी, "what is still due"). Working name. No trademark check done |
| **One line** | The payment arrived. The full amount didn't. Baaki finds out why and gets back what is yours |
| **Track** | Track 1: Recover and Grow with AI |
| **Merchant** | B2B service firm, roughly ₹2–25 crore revenue, corporate clients |
| **User** | The accounts person. The founder approves sensitive steps |
| **Problem** | Tax and owed money look the same in a short payment |
| **Job to be done** | Close every invoice to the rupee without embarrassing the firm in front of a client |
| **Value** | Money back sooner, fewer wrong chases, less manual checking |
| **What is different** | It sends proof, not reminders |

## The insight

**A buyer who holds GST has not forgotten to pay. The buyer is waiting for evidence.**

- Buyers may hold GST until the supplier's filing is visible. 7 of 21 public purchase terms say so [25]–[31].
- The supplier already has that evidence: its own GSTR-1 filing.
- The credit becomes visible on the 14th of the next month [16]. After that, the reason to hold has gone.

So the useful action is not "please pay". It is "here is the filing, here is the date it became visible, here is a link for the exact amount".

## How it works

```mermaid
flowchart LR
  A[Payment is short] --> B[Split the gap<br/>arithmetic]
  B --> C[Read the evidence<br/>AI]
  C --> D{Four answers}
  D -->|Tax credit| E[Record it]
  D -->|Yours| F[Send proof and exact link]
  D -->|Your call| G[Merchant decides]
  D -->|Unclear| H[Ask one question]
  F --> I[Merchant approves]
  H --> I
  I --> J[Watch replies and payments]
  J --> K[Close and remember]
```

Every rupee of the gap gets one of four answers:

| Answer | Meaning | What Baaki does |
|---|---|---|
| **Tax credit** | The client paid this as tax in your name | Records it. Never chases it |
| **Yours** | Still owed to you | Prepares proof, a message and an exact-amount link |
| **Your call** | The client cut money for a reason, such as late delivery | Shows the reason and stops. You decide |
| **Unclear** | Nothing explains it | Drafts one precise question |

## Where it fits in Razorpay

| Point | Type | Source |
|---|---|---|
| Agents are described as a new and recurring revenue layer | Fact | [1, p.323–324] |
| Agent Studio lists no agent for B2B services | Fact, as of the page read | [2] |
| The Receivables Agent follows up on unpaid invoices | Fact | [5] |
| The Agentic Dashboard matches bank statements to settlements and helps with failed payments | Fact | [72] |
| Razorpay fires an event when an invoice is part-paid | Fact | [10] |
| Nothing public picks that event up and explains it | Inference from public pages | [2]–[11], [72] |
| A short-payment agent would extend the Receivables Agent, not compete with it | Recommendation | – |

**Where the merchant would meet it.** This is a recommendation. The prototype shows Baaki's own pages, not the dashboard card.

| Razorpay product | Role |
|---|---|
| **Agent Studio** | Runs Baaki. Holds its permissions, approval rules and pause |
| **Agentic Dashboard** | Shows one card, such as "3 payments came in short". If the merchant asks why a client paid less, the answer opens the case |
| **Receivables Agent** | Keeps every fully unpaid invoice. Hands an invoice over once it is part-paid |

**Why Razorpay and not an accounting tool.** Razorpay sees the shortfall when the money lands. It can create the exact link. It already has approval gates, action classes and a pause control [4]. An accounting tool learns about the gap days later and cannot collect.

## Four ways to build it

| | Fixed rules | Conventional ML | AI agent, unrestricted | **Chosen: hybrid** |
|---|---|---|---|---|
| How it decides | Match the gap to known tax rates | Classify the gap from past data | One model reads, calculates and acts | Code calculates. AI reads and writes. Code checks |
| Strong at | Arithmetic, speed, cost | Patterns at scale | Messy language. Arithmetic too, in our test | Language and arithmetic, inside limits |
| Fails when | Two causes give the same number | There is no labelled history | One answer is wrong. Only a prompt stands between it and the client | Evidence is missing. It then asks |
| Can show its reason | Yes | Weakly | Sometimes | Yes, with the client's own sentence |
| Right for launch | As a baseline | Later, once outcomes exist | No. Too risky with money | **Yes** |

The split of work:

| Job | Done by | Why |
|---|---|---|
| Add, subtract, match tax rates | Code | Must be exact |
| Read emails, orders and payment notes | AI | Wording varies without limit |
| Check that a quoted sentence exists | Code | Stops invented evidence |
| Decide what is allowed | Code | Policy must be predictable |
| Write the message | AI | Tone and context |
| Check every number in the message | Code | A wrong amount damages trust |
| Decide on a commercial deduction | Merchant | It is a relationship decision |

These approaches were then tested on the same 120 cases. Rules lost money. The model alone did slightly better than the hybrid, 119 against 117, so the hybrid is a choice for control. See the [evaluation](../03-architecture/evaluation-plan.md).

## What was left out, and why

| Left out | Why |
|---|---|
| Reminders for fully unpaid invoices | Razorpay's Receivables Agent does this [5] |
| Legal notices and penalty interest | Harms the relationship. Needs a lawyer |
| Automatic credit notes and write-offs | Tax effect. The accountant must decide |
| Tax advice and filing | Regulated work |
| Loans against the held amount | Hides the problem. Credit risk |
| A chat window | The brief asks for a decision, not a conversation |
| Analytics pages | A list of what to do next is enough |
| Autopilot at launch | Trust has to be earned per client |

## Why a merchant would choose this

| Alternative | What it gives | What is missing |
|---|---|---|
| Do it by hand | Free | Time, consistency, evidence |
| Zoho or Tally | Records the TDS you type in [67] | Finding the reason, getting the rest back |
| Terra Insight | Explains the gap by arithmetic [53] | GST holds are not in its published test. No collection step found |
| HighRadius, Kapittx | Recovery with workflows [52][66] | Built for larger finance teams |

## Rollout

| Stage | What runs | Move on when |
|---|---|---|
| **0. Count** | Measure part-paid invoices in Razorpay data | At least 3% have a recoverable shortfall |
| **1. Shadow** | Agent explains. Nobody sees it. Staff check a sample | False-chase rate under 2% |
| **2. Pilot** | About 30 merchants. Every message approved | Owners approve most drafts without heavy edits |
| **3. Experiment** | About 82 merchants, half held out | Primary metric improves. Guardrails hold |
| **4. Standing rules** | Merchants switch on automation for clients that behave predictably | Per client, never global |

## Main risks

| Risk | How bad | Response |
|---|---|---|
| The problem is rarer than assumed | Fatal | Stage 0 answers this in days, before any build |
| Clients ignore proof as they ignore reminders | High | Compare with a plain reminder in the pilot |
| A wrong chase upsets a client | High | Evidence rule, approval, 2% limit |
| Evidence is in WhatsApp or phone calls | Medium | Let the user add a note. Ask when unsure |
| Few B2B invoices pass through Razorpay | Medium | Start with Smart Collect and RazorpayX users |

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
- [16] GST portal (GSTN), GSTR-2B FAQ. undated. <https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm>
- [25] BPCL, General Purchase Conditions. updated 4 Dec 2026. <https://www.bharatpetroleum.in/images/files/general-purchase-conditions.pdf>
- [26] EY India, purchase order terms. file dated Feb 2023. <https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-india-purchase-order-terms-conditions-v2.pdf>
- [27] Biocon, purchase order terms. file dated Apr 2023. <https://www.biocon.com/docs/PO_terms_and_conditions.pdf>
- [28] BHEL, tender conditions. 17 Sep 2026. <https://tenders.bhel.com/sites/default/files/TC-2026-09-17-01:08:50.pdf>
- [29] Magna, India purchase order terms. effective 1 Sep 2022. <https://www.magna.com/docs/default-source/suppliers---asia/india/revised-purchase-order-terms-and-conditions-for-india---effective-1st-september-2022.pdf?sfvrsn=6000fa9_14>
- [30] Indorama Ventures (IVL Dhunseri), purchase terms. file dated Feb 2025. <https://www.indoramaventures.com/storage/downloads/terms/IN_IVLDPIK/Purchase.pdf>
- [31] Greatship (India), purchase terms. file dated Jan 2021. <https://greatship.com/upload/StandardTerms-and-Condition-for-Purchase-and-Supply-GSL180122021.pdf>
- [52] Kapittx, accounts receivable automation in India. 7 Jul 2026. <https://kapittx.com/blog/accounts-receivable-automation-in-india>
- [53] Terra Insight, customer paid less than my invoice. 14 Oct 2026. <https://www.terra-insight.com/insights/my-customer-paid-less-than-my-invoice-how-do-i-know-if-the-difference-is-tds/>
- [66] HighRadius, deductions management. undated. <https://www.highradius.com/product/deductions-management-automation-software/>
- [67] Zoho Billing help, income tax TDS. undated. <https://zoho.com/in/billing/help/settings/compliance/income-tds.html>
- [72] Razorpay blog, Razorpay Agentic Platform. 12 Mar 2026. <https://razorpay.com/blog/razorpay-agentic-platform/>
