# Baaki prototype

**Baaki finds out why a client paid less than the invoice, and collects only the part that is still owed.**

This is a student concept for Razorpay's AI × APM assignment. It is not affiliated with Razorpay. All companies, people and amounts are invented. No real payment, email or tax record is touched.

## Try it in ten seconds

Open [`../05-submission/prototype.html`](../05-submission/prototype.html) in a browser. It is one file. It needs no install, no account and no internet.

**A two-minute tour**

1. The first case is open. Nimbus paid ₹1,80,000 against ₹2,36,000. Baaki explains the ₹56,000 gap. ₹20,000 is tax. ₹36,000 is GST that Nimbus is holding back.
2. Click **Payment advice, 11 Dec** to see the sentence that proves it.
3. Read the message. Click **Approve and send to Priya**.
4. In the yellow demo bar, choose **Nimbus replies → Promises to pay on Friday**.
5. Move the date to **Fri 18 Dec**. Then choose **Nimbus pays → Pays ₹36,000**. The case closes and Baaki records what worked.
6. Now try to break it. Start again, open **Quill** (a decision only the owner can make), or use **Something goes wrong**.

The yellow bar plays the client, the bank and the calendar. It is not part of the product.

## Run the full version

You need Node 22.13 or later.

```bash
npm install
```

```bash
npm start
```

Then open http://localhost:8787. The screens are the same. The agent now runs on a server, with SQLite, signed sessions and a Razorpay webhook endpoint that checks signatures.

### Ways to run it

| `LLM=` | What reads the documents | Needs |
|---|---|---|
| `recorded` (default) | Real Claude Opus 5.6 answers, saved on 22 Dec 2026. Anything new falls back to rules and says so | Nothing |
| `claude` | Claude Opus 5.6, live, through the official SDK | `ant auth login   # or set ANTHROPIC_API_KEY`, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart |
| `cli` | Claude Opus 5.6, live, through the Claude Code command line | Claude Code, signed in |
| `rules` | Keyword rules only | Nothing |

The `claude` mode has been tested only against a stand-in for the API, because this project had no API key. The `cli` mode made all the saved answers. Claude Opus 5.6 requires 30-day data retention on Anthropic's side.

Settings are listed in [`.env.example`](.env.example).

## What is real and what is a stand-in

| Part | In this prototype | In production |
|---|---|---|
| Splitting the gap, choosing the next step, checks, limits, log | **Real code** | The same code |
| Reading documents and replies, writing messages | **Real model output**, saved | The same prompts, live |
| Payment events | The mock sends them. The webhook endpoint is real and checks signatures | Razorpay webhooks |
| Payment Links | Mock. Links go to `pay.example` | Razorpay Payment Links API |
| Email | Mock. Nothing leaves the computer | The merchant's own mailbox, with consent |
| Invoices and GST filing status | Mock data in `data/seed.json` | Tally or Zoho Books connector |
| Sign-in | Demo sign-in, with a real signed cookie | Razorpay dashboard session |

Every stand-in sits behind an interface in [`source-code/src/agent/ports.ts`](source-code/src/agent/ports.ts). Replacing one changes no agent code.

## Where things are

| Folder | What is in it |
|---|---|
| `source-code/src/core` | The rules: money, tax, solver, next step, message checks, permissions, log. No model and no network |
| `source-code/src/agent` | The workflow, the four model jobs and their prompts |
| `source-code/src/adapters` | Model readers, stores and mocks |
| `source-code/src/server` | API, sessions and the webhook |
| `source-code/src/web` | The screens |
| `source-code/src/demo` | The demo world and the yellow bar's commands |
| `data` | Synthetic clients, invoices, documents and saved model answers |
| `tests` | Unit, integration, server and browser tests, and the evaluation |

Design documents are in [`../03-architecture`](../03-architecture/system-architecture.md).

## Tests

```bash
npm test
```

```bash
npm run build && npm run build:demo && npm run test:e2e
```

| Suite | What it proves |
|---|---|
| Unit | Money never uses decimals. Splits always add up. Wrong figures, threats and unknown contacts are stopped |
| Acceptance | The twelve criteria in the requirements, AC1 to AC12, one test each |
| Paths | Partial payments, disputes, broken promises, failed email, late approvals, reopened cases |
| Later payments | A known deposit is never called tax, paid money is not asked for again, two deductions are decided separately, an advance counts once |
| Several reasons | 240 random cases with several reasons at once, where the right split is known. After every action: nothing but tax is called tax, and the parts add up |
| Random walk | 120 runs of 50 random actions each. After every action: no viewer changes anything, never more than one open payment link, never more asked for than is owed, nothing sent while paused, at night, or over the limits |
| Server | Signatures, duplicate events, sessions, permissions, requests from other sites |
| Browser | The full journey by mouse and by keyboard, eight screen widths, and an accessibility scan of every page and dialog |

Last full run, 23 Dec 2026: 274 of 274 tests passed, and 28 of 28 browser tests passed. The browser tests use the Chrome that is already on the computer.

## Evaluation of the AI

```bash
npm run eval
```

This scores the saved model answers again. It calls no model and costs nothing. The method, the results and the limits are in [`../03-architecture/evaluation-plan.md`](../03-architecture/evaluation-plan.md).

Files ending in `-first-run` hold the untouched result of the first test. The other test files are written again by each scoring, with the current code.

To ask the model again, move the matching `.jsonl` file out of `tests/eval/results` and run `npm run eval -- ask hybrid test 5`. This uses your own Claude Code sign-in and costs money.

## Changing the demo

The saved answers match the exact text the model was given. If you change a document or a prompt, record the changed ones again:

```bash
node --import tsx tests/tools/record.ts
```

## Known limits

- The books, the mailbox and Razorpay are mocks. Connecting them is most of the work that remains.
- Tax rates are a small table that a chartered accountant should review.
- It covers service invoices with 18% GST and the common TDS rates. It does not cover TCS, foreign clients or credit notes that were already issued.
- One server process is assumed. The architecture document lists what changes for more.
- The Hindi name is a working title. No trademark search was done.

## Third-party parts

React, Hono, Zod, the Anthropic SDK, Vite, Vitest, Playwright, axe-core and tsx, under their own open-source licences. Fonts: Anek and IBM Plex Sans, both under the SIL Open Font License, with the licence texts in `source-code/src/web/fonts`.
