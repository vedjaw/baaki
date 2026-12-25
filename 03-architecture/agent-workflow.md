# Agent workflow

## Summary

- The agent handles one short payment as one **case**. A case can stay open for weeks.
- Steps are fixed. The model has four jobs inside them: read documents, write a message, read a reply, and read what a payment was for.
- What makes it an agent and not a script: it waits, reads replies, changes its mind when new evidence arrives, and remembers.

## The 12 steps

| # | Step | What happens | Who does it |
|---|---|---|---|
| 1 | **Trigger** | A payment lands below the expected amount | Razorpay event |
| 2 | **Input** | Invoice, payment, linked emails and orders, filing status | Adapters |
| 3 | **Context** | What this client did before, what was already asked, today's date, our own GST filing | Client memory, case history |
| 4 | **Reasoning** | Find splits that add up. Read the documents. Keep the split that both support | Code and AI |
| 5 | **Decision logic** | Give each part one of four answers. Pick one next step | Code |
| 6 | **Tools** | Create a link, send an email, record tax, read filing status | Adapters, least access |
| 7 | **Output** | Explanation, quoted evidence, draft message | AI draft, code check |
| 8 | **Merchant control** | Approve, take back an approval, edit, snooze, correct the reason, accept or contest a deduction, close, pause | Merchant |
| 9 | **Execution** | Check the policy again. Run once | Code |
| 10 | **Outcome** | Watch for the payment, a reply or a date | Events |
| 11 | **Learning** | Save what this client did. Suggest a standing rule after two matches | Code, merchant switches on |
| 12 | **Failure** | Fall back, retry safely, or stop and say why | Code |

## Case states

```mermaid
stateDiagram-v2
  [*] --> Reading: payment is short
  Reading --> Ready: message to approve
  Reading --> Decide: client cut money for a reason
  Reading --> FixOurs: our filing is wrong
  Reading --> Waiting: a date has to pass
  Reading --> Closed: only tax, confirmed
  Decide --> Ready: contest it
  Decide --> Closed: accept it
  FixOurs --> Waiting: filing corrected
  Waiting --> Ready: date passed, still short
  Ready --> Sent: approved and checked
  Ready --> Closed: money arrived first
  Sent --> Waiting: client promises a date
  Sent --> Decide: client disputes
  Sent --> Reading: client gives a new reason
  Sent --> Closed: exact amount arrives
  Closed --> Reading: merchant reopens it
  Closed --> [*]
```

An approved message can also wait inside **Ready** until working hours start. The approval can be taken back until it leaves.

## Main path: Nimbus Retail

```mermaid
sequenceDiagram
  participant R as Razorpay
  participant A as Agent
  participant M as Claude
  participant U as Merchant
  participant C as Client
  R->>A: 11 Dec. ₹1,80,000 received, ₹2,36,000 expected
  A->>A: Gap ₹56,000. Fits 10% TDS + full GST
  A->>M: Read payment advice and purchase order
  M-->>A: Two claims, each with a quote
  A->>A: Quotes found in source. Figures match
  A->>A: Filed 10 Dec. Visible 14 Dec. Wait
  A->>M: 14 Dec. Draft the message
  M-->>A: Draft
  A->>A: Every figure matches approved facts
  A->>U: ₹20,000 is tax. ₹36,000 is yours. Review
  U->>A: 16 Dec. Approve
  A->>A: Policy check passes
  A->>R: Create link for ₹36,000
  A->>C: Send message with filing proof
  C-->>A: "Will release in Friday's run"
  A->>M: Read reply
  M-->>A: Promise, 18 Dec
  R->>A: 18 Dec. ₹36,000 received
  A->>U: Closed. Suggest a rule for next time
```

## Failure path: approval arrives too late

```mermaid
sequenceDiagram
  participant U as Merchant
  participant A as Agent
  participant R as Razorpay
  Note over A: Message ready, not yet approved
  R->>A: ₹36,000 received
  A->>A: Case closed. Draft is now out of date
  U->>A: Approve (from an old screen)
  A->>A: Case changed since the draft
  A-->>U: Not sent. This was paid at 11:42
```

## Failure path: email fails halfway

```mermaid
sequenceDiagram
  participant A as Agent
  participant R as Razorpay
  participant E as Email
  participant U as Merchant
  A->>R: Create link (key: case, step, version)
  R-->>A: Link 1
  A->>E: Send
  E-->>A: Error
  A->>U: Link ready. Email failed. Try again
  U->>A: Try again
  A->>R: Create link (same key)
  R-->>A: Link 1 again
  A->>E: Send
  E-->>A: Sent
```

## How a split is chosen

1. **List what could explain the gap:** standard tax rates on the fee, the same rates wrongly applied to the total, the full GST amount, a missed invoice, and any amount or percentage found in the documents.
2. **Keep combinations that add up** to the gap, within one rupee for each invoice.
3. **Prefer documents over arithmetic.** Numbers can fit by luck. A guess that contradicts a verified statement is never shown, even if it fits perfectly. This also holds when the statement gives no figure, such as "we reduced your fee because two posts were missing".
4. **Then prefer what the client did before.** Then prefer fewer parts.
5. **Set the confidence.**

| Confidence | Rule |
|---|---|
| **Confirmed** | Adds up, and a document or past behaviour supports every part |
| **Likely** | Adds up, but at least one part rests on arithmetic alone |
| **Unclear** | Something is left over, or two documents support different answers |

A tax that matches no standard rate is always shown to the merchant first. So is a deduction that a document names without an amount.

## How the next step is chosen

| Situation | Next step |
|---|---|
| Only tax, confirmed | Record it automatically, if the owner allows |
| Only tax, likely | Ask the user to confirm once |
| GST held, filing correct and visible | Send proof with an exact-amount link |
| GST held, not visible yet | Wait until the 14th |
| GST held, our filing is wrong or late | Fix our side first. A wrong GSTIN can only be corrected in a later return [70], so the agent waits for that date |
| Invoice missed, or tax cut on GST | Send a specific request |
| Security held until a date | Wait until that date |
| Quality or penalty deduction | Stop. The merchant accepts it, contests it, or records an agreed part |
| Something unclear | Ask the client one question. Read the answer as new evidence |
| Client offers part of the money | Stop. The agent never bargains |
| Two or more deductions | Stop. The merchant decides on each one separately |
| Client says it paid part in advance | Ask the merchant to check their records. It counts as received only after they say yes |
| Several amounts are due | One message that names each amount, with one link |

**When only part of the money comes in**, it is counted in this order:

1. What the client says it is for. The quote must be in their note or reply.
2. An open amount that matches exactly.
3. What was due first. The screen says that the client did not explain it.

Money with a known reason, such as a deposit, is never called tax.

## What the agent learns

| Outcome | What is saved | What changes next time |
|---|---|---|
| Tax part confirmed | "Nimbus cuts 10% on the fee" | The next 10% gap is confirmed without asking |
| GST released after proof | "Nimbus holds GST until it shows in GSTR-2B" | After two times, suggests sending proof early |
| Merchant changes the reason | What the agent said, and what the merchant changed it to | If the agent makes the same guess for that client, it says that it was corrected before |
| Client says "this was tax" | The question is logged, and counts towards the false-chase measure | The case is explained again with the client's reply as evidence |

- Learning stays inside one merchant account.
- Nothing is learned from a message until the outcome is known.
- The model itself is not retrained.

## References

All links accessed 22 Dec 2026.

- [70] GST portal, FAQs on GSTR-1A, question 11. undated. <https://tutorial.gst.gov.in/userguide/returns/FAQs_Creation_of_Outward_Supplies_Return_in_GSTR-1A.htm>
