# Baaki

**Baaki finds out why a client paid less than the invoice, and collects only the part that is still owed.**

It is a proposed agent for Razorpay Agent Studio, made as a student concept. It is not affiliated with Razorpay. All companies, people and amounts are invented. No real payment, email or tax record is touched.

## The problem in one example

Kaveri Studio bills Nimbus Retail ₹2,36,000. Only ₹1,80,000 arrives. The bank does not say why ₹56,000 is missing.

- **₹20,000 is tax.** The client pays it to the government in Kaveri's name. Asking for it would be a mistake.
- **₹36,000 is GST.** The client is holding it until it can see Kaveri's GST filing. Kaveri should send that proof.

Baaki puts every missing rupee under one of four answers: **Tax credit**, **Yours**, **Your call** or **Unclear**. Then it prepares one next step for the merchant to approve.

## How it works

![Flowchart of the user flow, from a short payment to a closed case](05-submission/user-flow.png)

Claude reads the documents and writes the message. Code does the sums and holds the limits. The merchant decides.

## Try it

1. Download [`prototype.html`](05-submission/prototype.html).
2. Open it in a browser. It needs no install, no account and no internet.

The AI answers in the prototype were recorded from Claude Opus 5.6 and are played back. To run the full version, see the [prototype guide](04-prototype/README.md).

## What is here

| Folder | What is in it |
|---|---|
| [`05-submission`](05-submission) | [Product note](05-submission/product-note.pdf), [pitch deck](05-submission/pitch-deck.pptx), [AI build log](05-submission/ai-build-log.pdf), [prototype](05-submission/prototype.html), [flowchart](05-submission/user-flow.pdf) |
| [`04-prototype`](04-prototype) | The code, the tests and the test results |
| [`03-architecture`](03-architecture) | How it is built, its safety limits, and how the AI was tested |
| [`02-product-strategy`](02-product-strategy) | The problem, the product choices, the business case and the measures |
| [`01-research`](01-research) | The research, with a numbered list of sources |

## Test results

On 120 invented cases, frozen before the first run:

| Approach | Split right | Harmful mistakes |
|---|---|---|
| Arithmetic only | 82 | 23 |
| Arithmetic and keyword rules | 95 | 10 |
| Claude alone | 119 | 0 |
| Baaki: Claude and code | 117 | 2 |

Claude alone did slightly better than Baaki. Code is there to hold limits, not to add accuracy. Both harmful mistakes had one cause. After the fix, 36 of 36 new cases were right. The method and its limits are in the [evaluation plan](03-architecture/evaluation-plan.md).

## How it was made

The code, tests and first drafts were written with Claude Code. The [AI build log](05-submission/ai-build-log.md) says what the AI did and what was decided by a person.
