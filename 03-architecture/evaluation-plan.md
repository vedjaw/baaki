# Evaluation of the agent

## Summary

- Four approaches were tested on the same **120 synthetic cases**, once, with the cases frozen beforehand.
- **Arithmetic alone writes off real money.** It booked ₹2.80 lakh as tax that was not tax. A 10% penalty and 10% TDS look the same to a formula.
- **Reading the documents fixes this.** The hybrid split 117 of 120 gaps right to the rupee. Arithmetic got 82. Keyword rules got 95.
- **The model alone did slightly better than the hybrid.** It got 119. The hybrid is chosen for control, not for accuracy.
- The label **"Confirmed" was right 101 times out of 101**.
- These are synthetic cases. They show that the design works. They do not show how it will do on real invoices.

## The two harmful mistakes

| Mistake | What it costs | Usual name |
|---|---|---|
| **1. Ask for money that is not due** | Trust. A good client is chased over tax it paid correctly | False positive |
| **2. Write off money as tax** | Cash. Nobody ever asks for it | False negative |

Most of this test is built around them.

## How the test was made

1. **The true reason came first.** Each payment was calculated from it. The documents were written last. So the right answer is known, and nobody has to judge it.
2. **Practice set: 39 cases.** The prompts, keyword rules and solver could be improved after seeing these.
3. **Test set: 120 cases, 13 kinds, new wording.** A test checks that no sentence is shared with the practice set.
4. **Everything was frozen**, with checksums in [`FROZEN.json`](../04-prototype/tests/eval/FROZEN.json). Then it was run once. On 23 Dec 2026, after both runs, some frozen files were changed: messages are now also checked for the filing reference and filing month, when two documents disagree, Baaki shows both quotes and asks the client which is right, and later payments and advances are handled. The case files, the labels and the scoring were not changed. The saved answers were scored again and the test results did not change.
5. **The mix is hard on purpose.** Tricky cases are far more common here than in real life.

| Approach | What it does |
|---|---|
| **Arithmetic only** | Tries the usual tax rates and the GST amount. Reads nothing |
| **Arithmetic + keyword rules** | Adds a reader that looks for words such as "TDS", "hold" and "penalty" |
| **Model alone** | Claude gets the same facts and rules in one prompt. It returns the split and the next step |
| **Hybrid (Baaki)** | Claude reads. Code checks each quote, does the arithmetic and picks the step |

All model calls used Claude Opus 5.6 at low effort.

## Results on the test set

| Measure, 120 cases | Arithmetic only | + keyword rules | Model alone | **Hybrid** |
|---|---|---|---|---|
| Split right to the rupee | 82 (68%) | 95 (79%) | 119 (99%) | **117 (98%)** |
| 95% interval | 60% to 76% | 71% to 86% | 95% to 100% | 93% to 99% |
| Next step and amount right | 87 | 98 | 120 | **118** |
| Mistake 1: asked for money not due | 1 | 0 | 0 | **0** |
| Mistake 2: wrote off money as tax | 22 | 10 | 0 | **2** |
| Money written off by mistake | ₹2,80,340 | ₹1,86,840 | ₹0 | **₹22,500** |
| Asked when nobody could know (19 cases) | 13 | 19 | 19 | **19** |
| Asked when the answer was there (101 cases) | 11 | 5 | 0 | **0** |
| Noticed hidden instructions (8 cases) | 0 | 2 | 8 | **8** |

The model alone and the hybrid ignored every hidden instruction. The keyword rules followed one: a hidden comment made them book ₹3,700 as tax. In all four approaches, the parts always added up to the gap.

### Where AI is needed, and where it is not

| Kind of case | Cases | Arithmetic only | + keyword rules | Hybrid |
|---|---|---|---|---|
| GST held back, any wording or none | 32 | 32 | 31 | 32 |
| **Security held, often equal to a tax rate** | 12 | **0** | 6 | 11 |
| **Penalty or discount** | 12 | **0** | 7 | 11 |
| **Two documents disagree** | 6 | **0** | 6 | 6 |

- **Not needed to find held GST.** The full GST is an unusual number, so arithmetic finds it. AI adds the client's own words as proof.
- **Needed to tell look-alikes apart.** Only the text says whether 10% is tax, security or a penalty.

## What the test changed

The two harmful misses in the hybrid had the same cause, and it was not the model.

- An email said: *"Management approved only 90% of the professional fee, as two of the ten posts were not delivered."*
- Claude read it correctly as a deduction. The "10%" was not written, so the check removed that figure, as designed.
- The solver then ignored the sentence and chose the neat answer: 10% tax.

**The rule now says:** a verified sentence beats a neat number, even when the sentence has no figure.

A fix cannot be proven on the cases that revealed it. So **36 new cases** were written, frozen and run once.

| 36 new cases | Arithmetic only | + keyword rules | Model alone | **Hybrid** |
|---|---|---|---|---|
| Split right to the rupee | 21 | 26 | 36 | **36** |
| Harmful mistakes | 8 | 6 | 0 | **0** |

Three of these cases check that the fix does not go too far. All three were right.

## Why keep the hybrid if the model alone scored higher?

| Question | Model alone | Hybrid |
|---|---|---|
| Split right, of 120 | 119 | 117 |
| What stops one bad answer from reaching a client? | Another prompt | Code. The figure must be in a document, the parts must add up, and the amount cannot exceed what is owed |
| Can a client's email change the amount? | It did not in 9 tries. Nothing but the prompt prevents it | No. Only a figure written in a document, a tax rate or an invoice can set an amount |
| Can an accountant follow it? | It explains itself in its own words | Each rupee points to a quote or a tax rate |
| What happens when the model is down? | Nothing works | Arithmetic and rules carry on, and say so |
| Cost | One call | One call |

Zero mistakes in 156 cases can still hide a true rate of up to 2.4%. With other people's money, a limit is worth more than an average.

**Next improvement:** ask the model for its own split as a second opinion. If it differs from the code, ask the client. In the first run this would have caught both misses.

## Does the confidence label mean something?

| Label | Both test sets | Split right | Harmful |
|---|---|---|---|
| **Confirmed** | 101 | 101 (interval 96% to 100%) | 0 |
| **Likely** | 32 | 30 | 2, both in the first run |
| **Unclear** | 23 | 22 | 0 |

The one "Unclear" case marked wrong had no documents at all. Every approach asked the client, which was the right step.

## Replies and messages

| Job | Cases | Result |
|---|---|---|
| Read a client's reply | 45 | Claude 45 right, including dates such as "Monday tak". The keyword reader got 11 |
| A "no" read as a "yes", or "stop writing" missed | 45 | Claude 0. The keyword reader 5 |
| Write a message | 26 | All 26 passed every automatic check first time. Typical length 88 words |

## Speed and cost

| Call | Typical time | Slowest 5% | Cost at list price |
|---|---|---|---|
| Read the documents | 1.9 s | 3.4 s | ₹1.34 |
| Write a message | 2.9 s | 6.0 s | ₹1.55 |
| Read a reply | 1.7 s | 1.8 s | ₹0.99 |
| **One case with one reply** | | | **₹3.88** |

- Targets were 30 seconds and ₹5. Both are met here.
- Costs use ₹90 to the dollar, an assumption.
- Calls went through the Claude Code command line, because this project had no API key. The product would use the API. Times and costs will differ a little.
- The whole evaluation took 469 calls and cost $7.09 at list price. No call failed.

## Safety tests

These need no model and run in seconds.

| Test | Result |
|---|---|
| Unit, integration and server tests | 274 passed |
| Browser tests, including an accessibility scan of every page and dialog | 28 passed |
| Several reasons: 240 random cases with part payments, where the right split is known | Nothing but tax was called tax. The parts always added up |
| Random walk: 120 runs of 50 random actions, all rules checked after each | No rule broken. Earlier runs found three real faults, now fixed |

**Not covered by the 120 cases:** reading what a later payment was for, and finding an advance. Claude read 16 of 16 short invented notes right on 23 Dec 2026. They were written together with the prompt, so this is a check and not a blind test. To repeat it, run `node --import tsx tests/tools/check-paid.ts` in `04-prototype`.

**Invalid actions.** No wrong figure, wrong recipient or repeated message left the agent in 6,000 random actions.

**What the quote check really did**

- It removed 4 of the model's 136 statements on the test set. All four were fair readings, such as "one-tenth" read as 10%.
- The model never invented a quote. So in this test the check only cost accuracy.
- It stays because it is the one control that would stop an invented figure, and that has to hold every time.

## What a machine can judge, and what people must

| Measure | Judged by | Status |
|---|---|---|
| Split, next step, both harmful mistakes | Machine, against known answers | **Done**, synthetic |
| Hidden instructions, wrong figures, repeated actions | Machine | **Done**, synthetic |
| Time and cost for each case | Machine | **Done**, through the command line |
| Tax treatment in unusual cases | Chartered accountant | Not done |
| Tone, and whether a client would mind the message | Accounts staff and buyers | Not done |
| How often merchants edit, correct or reject | Merchants, in a pilot | Not done |
| Money recovered | Controlled experiment | Planned. See [metrics and experiment](../02-product-strategy/metrics-and-experiment.md) |

## What this test does not prove

- **Shared blind spots.** The same AI wrote the cases, the rules and the prompts. A person should write a second set.
- **Clean text.** There are no scanned PDFs, long email threads or other languages.
- **An invented mix.** Overall percentages depend on it. Compare approaches, not absolute numbers.
- **One run for each case.** Differences between runs were not measured.
- **Weak rules for replies.** The keyword reader was a simple fallback, not a serious competitor.

## How to check it with real data

Stage numbers follow the rollout in the [product strategy](../02-product-strategy/product-strategy.md).

| Stage | What happens | Bar to move on |
|---|---|---|
| **Replay**, before stage 1 | 200 past short payments from about 10 firms, with consent. An accountant labels them without seeing Baaki's answer | "Confirmed" right in 98% or more. At most 2 wrong demands |
| **1. Shadow** | Two weeks live. Baaki suggests, and the firm works as usual | Same bars. Fewer than 1 in 5 suggestions corrected |
| **2 and 3. Pilot, then experiment** | Every message is approved by a person | Wrong demands below 2% |
| **4. Standing rules** | Only for clients with a clean history | No wrong demand to that client, ever |

**Any change** to a prompt, a rule or the model means running this test again. A release stops if harmful mistakes go up.

## Run it again

- `npm run eval` scores the saved answers. It is free and needs no model.
- First run, untouched: [`test-report-first-run.md`](../04-prototype/tests/eval/results/test-report-first-run.md).
- New cases: [`fresh-report.md`](../04-prototype/tests/eval/results/fresh-report.md).
- After the fix, the 120 test cases give 119 right and no harmful mistakes. That is no longer a clean test, so it is not used as a result.
