# System architecture

## Summary

- **Code decides. AI reads and writes.** The model never calculates an amount, picks a recipient or sends anything.
- One agent with fixed steps. No team of agents and no open-ended planning.
- Every outside system sits behind an adapter. The prototype uses mock adapters. The core logic does not know the difference.
- The same agent code runs in the browser demo, the server and the tests.

## The whole system

```mermaid
flowchart TB
  subgraph Outside
    RZP[Razorpay<br/>payment events, links]
    MAIL[Email]
    BOOKS[Tally or Zoho<br/>invoices, filing status]
    LLM[Claude<br/>reads and writes text]
  end
  subgraph Agent service
    IN[Event intake<br/>signature and duplicate check]
    SOLVE[Gap solver<br/>arithmetic and tax rules]
    READ[Evidence reader<br/>AI plus quote check]
    EXPLAIN[Explainer<br/>four answers, confidence]
    PLAN[Planner<br/>one next step]
    GATE[Policy gate]
    RUN[Executor<br/>runs each step once]
    WATCH[Watcher<br/>replies, payments, dates]
    MEM[Client memory]
  end
  subgraph Store
    DB[(Cases, controls,<br/>client memory)]
    LOG[(Append-only log)]
  end
  UI[Merchant screen<br/>review, edit, approve, stop]

  RZP --> IN --> SOLVE --> EXPLAIN
  BOOKS --> SOLVE
  MAIL --> READ --> EXPLAIN
  LLM <--> READ
  EXPLAIN --> PLAN --> UI --> GATE --> RUN
  RUN --> RZP
  RUN --> MAIL
  RZP --> WATCH
  MAIL --> WATCH
  WATCH --> EXPLAIN
  WATCH --> MEM --> EXPLAIN
  EXPLAIN --> DB
  RUN --> LOG
  GATE --> LOG
```

## Components

| Component | Job | Type | Code |
|---|---|---|---|
| Event intake | Check the signature. Drop repeated events | Deterministic | `server/razorpay-events.ts` |
| Gap solver | Find splits that add up to the gap | Deterministic | `core/solver.ts` |
| Tax rules | Rates and limits, each with a source | Configuration | `core/tax.ts` |
| Evidence reader | Pull statements and quotes from documents | AI | `agent/jobs.ts`, `adapters/llm-*.ts` |
| Quote check | Drop any statement whose quote is not in the source. Drop any figure that is not written there | Deterministic | `core/evidence.ts` |
| Explainer | Give each part one of four answers | Deterministic | `core/explain.ts` |
| Planner | Choose one next step | Deterministic | `core/planner.ts` |
| Drafter | Write the message | AI, with a template fallback | `agent/jobs.ts`, `core/drafts.ts` |
| Reply reader | Say what a client's reply means | AI, with a rules fallback | `agent/jobs.ts` |
| Draft check | Match every figure to approved facts | Deterministic | `core/drafts.ts` |
| Policy gate | Allow, ask, schedule or block | Deterministic | `core/policy.ts` |
| Executor | Run an approved step exactly once | Deterministic | `agent/service.ts` |
| Merchant commands | The only list of things a person can tell the agent. Each is checked for shape and role | Deterministic | `agent/commands.ts` |
| Standing | One place that says where every rupee of the gap is now | Deterministic | `core/standing.ts` |
| Client memory | Remember confirmed habits | Deterministic | `core/memory.ts` |
| Log | Record every step in a tamper-evident chain | Deterministic | `core/audit.ts` |

## Where conventional machine learning fits

It is **not used at launch**, on purpose.

| Possible use | Why not now | When |
|---|---|---|
| Classify the cause of a gap | No labelled history. Arithmetic and text do better | After about 5,000 confirmed outcomes |
| Predict when a client will pay | Too few payments per client | After pooled, consented data exists |
| Rank which case to open first | Amount and age are enough | If a merchant has more than 50 open cases |

## Prototype and production compared

| Area | Prototype | Production |
|---|---|---|
| Payment events | The demo sends mock payments. The webhook endpoint is real: it checks the signature on Razorpay's documented event shape | Razorpay webhooks [9][10][12] and Smart Collect `amount_paid` [11] |
| Payment link | Mock adapter returns a fake link | Payment Links API with a unique reference [8] |
| Invoices | Synthetic file | Tally or Zoho connector |
| Filing status | Synthetic file | Accounting tool, or the merchant uploads the acknowledgement |
| Email | Stays inside the demo. Nothing is sent | Merchant's own mailbox, with consent. A mailbox has no key against double sending, so the agent marks a message "sending" first and checks the sent folder before a retry |
| AI | Recorded Claude output by default. Live mode is optional | Claude API with retention terms agreed |
| Database | Memory in the browser. SQLite on the server | PostgreSQL, one tenant key per merchant |
| Sign-in | Demo roles | Razorpay dashboard sign-in |
| Schedule | Demo clock | Job queue |
| Doing one thing at a time | A lock inside one process | A database lock per case, and a unique key on every link and message |

**No live Razorpay API is called anywhere in this prototype.**

## Data the agent stores

| Data | Why | Kept for |
|---|---|---|
| Case, parts, quotes | Explain the answer later | Life of the invoice record |
| Source documents | Not copied. Only the quote and a pointer are kept | – |
| Client memory | Better answers next time | Until the merchant deletes it |
| Log | Audit | As long as the merchant's books |
| Prompts and model output | Debugging | 30 days, with contact and bank details masked |

*Retention periods are proposals. They need legal review.*

## Failure design

The payment itself never depends on this agent. If everything here stops, money still arrives.

| Failure | What happens |
|---|---|
| Same event arrives twice | Second copy is ignored by its event ID |
| Events arrive out of order | Each event is applied to the current state, not to an assumed one |
| AI model is down or slow | Rules and templates take over. The case says so. Confidence drops |
| AI returns malformed output | Output is discarded. One retry, then rules |
| AI returns a figure that is not in the document | The figure is dropped. The words are kept if they are real |
| Email fails after the link is created | The case keeps the link before the email goes out. A retry reuses it. If the case closes instead, the link is cancelled |
| The client pays another way while a link is open | The link is cancelled [71], so nobody can pay twice |
| Accounting tool is unavailable | The filing check returns "unknown". No proof is claimed |
| Two people approve at once | One succeeds. The other sees "already sent" |

## Technology choices

| Layer | Choice | Reason |
|---|---|---|
| Language | TypeScript everywhere | One agent codebase for browser, server and tests |
| Money | Whole paise, never decimals | No rounding drift |
| Server | Hono on Node | Small and easy to test |
| Storage | SQLite in the prototype | No setup for a reviewer |
| Screen | React | Common, accessible |
| AI | Claude Opus 5.6 through the official SDK, structured output | Schema-checked output. Effort set to low for speed |

Claude Opus 5.6 needs 30-day data retention at the provider. That must be acceptable to the merchant, or a different model must be used.

## References

All links accessed 22 Dec 2026.

- [8] Razorpay docs, Payment Links partial payments. undated. <https://razorpay.com/docs/payments/payment-links/partial-payments.md>
- [9] Razorpay docs, Payment Links webhooks. undated. <https://razorpay.com/docs/payments/payment-links/subscribe-to-webhooks.md>
- [10] Razorpay docs, Invoices webhooks. undated. <https://razorpay.com/docs/payments/invoices/subscribe-to-webhooks.md>
- [11] Razorpay docs, Smart Collect 2.0 entity. undated. <https://razorpay.com/docs/api/payments/smart-collect-2/entity>
- [12] Razorpay docs, validate and test webhooks. undated. <https://razorpay.com/docs/webhooks/validate-test.md>
- [71] Razorpay docs, cancel a Payment Link. undated. <https://razorpay.com/docs/payments/payment-links/cancel>
