# Metrics and experiment

## Summary

- **Primary metric:** share of recoverable short-paid money collected within 30 days.
- **Main guardrail:** share of cases where a client is asked for money that is not owed.
- **Test:** about 82 merchants, half of them held out, for 8 weeks plus 30 days to observe.
- All baselines are assumptions until Razorpay data replaces them.

## Metrics

| Type | Metric | Formula | Baseline | Target |
|---|---|---|---|---|
| **Primary** | Recovered in 30 days | ₹ of recoverable shortfall collected within 30 days ÷ ₹ of recoverable shortfall found | 45% (assumed) | 60% |
| **Guardrail** | False-chase rate | Cases where the client was asked for money not owed ÷ cases where the client was contacted | Unknown | Under 2% |
| Supporting | Time to release | Median days from short payment to balance received | 60 (assumed) | 25 |
| Supporting | Explained to the rupee | Cases with no unclear part ÷ all cases | Unknown | 85% |
| Leading | Approved without major edits | Drafts sent with few or no edits ÷ drafts shown | – | 70% |
| Leading | Time to decision | Median time from "ready" to approve, edit or reject | – | Under 1 working day |
| Business | Paying merchants | Merchants on a paid plan | 0 | 430 by end of year 1 (model) |
| Business | Money collected on Razorpay rails | ₹ recovered through a link or Smart Collect | 0 | 60% of recoveries |
| Experience | Corrections | Cases where the merchant changed the reason ÷ all cases | – | Under 10% |
| Reliability | Rules-only mode | Cases explained without the model ÷ all cases | – | Under 1% |
| Cost | AI cost per case | Model spend ÷ cases | ₹3.88 measured in the [evaluation](../03-architecture/evaluation-plan.md) | Under ₹5 |

**Not used as success metrics:** messages sent, cases opened, time in the product. More of these is not better.

## Experiment

| Item | Design |
|---|---|
| Unit | Merchant, not case. Cases from one merchant are alike |
| Control | Agent explains in the background. The merchant sees only "part-paid", as today |
| Treatment | Full product |
| Why the control is also explained | Both groups need the same definition of "recoverable" |
| Eligible | At least 3 part-paid invoices in the last 90 days, accounting tool connected |
| Split | Random, balanced on invoice volume and share of large clients |
| Length | 8 weeks of enrolment, then 30 days for the last case |
| Size | 173 cases a group for 45% → 60% at 80% power. With 1.5 times for similar cases: 260 a group, about 41 merchants |
| What this size can miss | A real gain of 10 points. The test would miss it about half the time. Showing it needs about 180 merchants |
| Test | Difference in recovered share, with errors grouped by merchant |

Calculation: [business-case-model.xlsx](business-case-model.xlsx), sheet *Experiment size*.

## What could mislead the test

| Risk | Control |
|---|---|
| Money arrives on its own after the 14th, when credit becomes visible | The holdout group shows the natural rate |
| Month-end payment runs | Enrol both groups in the same weeks |
| One large invoice dominates | Report by case count as well as by value |
| Merchants change behaviour because they are watched | Do not tell the control group that cases are explained |
| "Recoverable" is defined by the agent itself | Staff check a random 10% by hand |

**Fairness.** When the test ends, every merchant in the control group gets the full list of money found for them.

## Is it the proof, or just the message?

A second test inside the treatment group separates the two:

| Version | Message |
|---|---|
| A | Polite reminder with the exact amount |
| B | Same message with filing proof and the date credit became visible |

If B does not beat A, the core insight is wrong and the product should be simpler.

## Rules for stopping or shipping

| Result | Action |
|---|---|
| False-chase rate above 5% in any week | Stop sending. Review every case |
| Any message sent without approval | Stop. Treat as an incident |
| Primary metric clearly up (95% level), by at least 10 points, guardrail under 2% | Ship to all eligible merchants |
| Primary metric up less than 5 points | Do not ship. Keep the explanation, drop the outreach |
| In between | Extend by 4 weeks once |
