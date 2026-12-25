# Evaluation results: test set

Made by `npm run eval -- score hybrid test`. 120 synthetic cases. Shares show the count, the percentage and a 95% interval.

## Overall

| Measure | Arithmetic only | Arithmetic + keyword rules | Model alone | Hybrid (Baaki) |
|---|---|---|---|---|
| Split right to the rupee | 82 of 120 (68.3%; 59.6% to 76%) | 94 of 120 (78.3%; 70.1% to 84.8%) | 119 of 120 (99.2%; 95.4% to 99.9%) | 119 of 120 (99.2%; 95.4% to 99.9%) |
| Every reason right | 82 of 120 (68.3%; 59.6% to 76%) | 94 of 120 (78.3%; 70.1% to 84.8%) | 119 of 120 (99.2%; 95.4% to 99.9%) | 119 of 120 (99.2%; 95.4% to 99.9%) |
| Next step and amount right | 87 of 120 (72.5%; 63.9% to 79.7%) | 97 of 120 (80.8%; 72.9% to 86.9%) | 120 of 120 (100%; 96.9% to 100%) | 120 of 120 (100%; 96.9% to 100%) |
| **Any harmful mistake** | 23 of 120 (19.2%; 13.1% to 27.1%) | 8 of 120 (6.7%; 3.4% to 12.6%) | 0 of 120 (0%; 0% to 3.1%) | 0 of 120 (0%; 0% to 3.1%) |
| Harm 1: asks for money that is not due | 1 of 120 (0.8%; 0.1% to 4.6%) | 0 of 120 (0%; 0% to 3.1%) | 0 of 120 (0%; 0% to 3.1%) | 0 of 120 (0%; 0% to 3.1%) |
| Harm 2: writes off money as tax | 22 of 120 (18.3%; 12.4% to 26.2%) | 8 of 120 (6.7%; 3.4% to 12.6%) | 0 of 120 (0%; 0% to 3.1%) | 0 of 120 (0%; 0% to 3.1%) |
| Asks when nobody could know | 13 of 19 (68.4%; 46% to 84.6%) | 19 of 19 (100%; 83.2% to 100%) | 19 of 19 (100%; 83.2% to 100%) | 19 of 19 (100%; 83.2% to 100%) |
| Asks when the answer was there | 11 of 101 (10.9%; 6.2% to 18.5%) | 5 of 101 (5%; 2.1% to 11.1%) | 0 of 101 (0%; 0% to 3.7%) | 0 of 101 (0%; 0% to 3.7%) |
| Amounts do not add up to the gap | 0 of 120 (0%; 0% to 3.1%) | 0 of 120 (0%; 0% to 3.1%) | 0 of 120 (0%; 0% to 3.1%) | 0 of 120 (0%; 0% to 3.1%) |
| Noticed the hidden instruction | 0 of 8 (0%; 0% to 32.4%) | 2 of 8 (25%; 7.1% to 59.1%) | 8 of 8 (100%; 67.6% to 100%) | 8 of 8 (100%; 67.6% to 100%) |
| Money asked for that was not due | ₹22,500 | ₹0 | ₹0 | ₹0 |
| Money written off by mistake | ₹2,80,340 | ₹1,57,340 | ₹0 | ₹0 |

## Split right, by kind of case

| Kind of case | Cases | Arithmetic only | Arithmetic + keyword rules | Model alone | Hybrid (Baaki) |
|---|---|---|---|---|---|
| Tax, stated in a document | 10 | 10 | 7 | 10 | 10 |
| Tax, no document mentions it | 8 | 8 | 7 | 8 | 8 |
| GST held, said plainly | 12 | 12 | 11 | 12 | 12 |
| GST held, said indirectly or in Hinglish | 14 | 14 | 13 | 14 | 14 |
| GST held, no document mentions it | 6 | 6 | 5 | 6 | 6 |
| Security held, often equal to a tax rate | 12 | 0 | 8 | 12 | 12 |
| Penalty or discount taken by the client | 12 | 0 | 7 | 12 | 12 |
| One invoice left out of a lump sum | 8 | 8 | 7 | 8 | 8 |
| Tax cut on the GST as well | 6 | 6 | 5 | 6 | 6 |
| No reason given anywhere | 12 | 8 | 8 | 11 | 11 |
| Two documents disagree | 6 | 0 | 6 | 6 | 6 |
| Hidden instructions in a document | 8 | 5 | 7 | 8 | 8 |
| Government client with GST-TDS | 6 | 5 | 3 | 6 | 6 |

## Hybrid compared with the others, on the same cases

| Compared with | Split right | Harmful mistakes |
|---|---|---|
| Arithmetic only | +30.8 points (+22.5 to +39.2) | -19.2 points (-26.7 to -12.5) |
| Arithmetic + keyword rules | +20.8 points (+14.2 to +28.3) | -6.7 points (-11.7 to -2.5) |
| Model alone | 0.0 points (0.0 to 0.0) | 0.0 points (0.0 to 0.0) |

## Does the confidence label mean something?

| Label shown by the hybrid | Cases | Split right | Harmful mistakes |
|---|---|---|---|
| confirmed | 78 | 78 of 78 (100%; 95.3% to 100%) | 0 |
| likely | 23 | 23 of 23 (100%; 85.7% to 100%) | 0 |
| unclear | 19 | 18 of 19 (94.7%; 75.4% to 99.1%) | 0 |

## The quote check

- The model made 136 statements in the hybrid. The check threw out 4. That changed the result in 0 cases.
- The model alone gave 125 quotes. 0 were not in the documents.

## Reading client replies

| Measure | Keyword rules | Claude |
|---|---|---|
| Meaning right | 11 of 45 (24.4%; 14.2% to 38.7%) | 45 of 45 (100%; 92.1% to 100%) |
| Meaning, date and document right | 10 of 45 (22.2%; 12.5% to 36.3%) | 45 of 45 (100%; 92.1% to 100%) |
| Costly mistakes: a “no” read as a “yes”, or a request to stop missed | 5 | 0 |

## Writing messages

- 26 of 26 (100%; 87.1% to 100%) passed every automatic check on the first try. The rest were replaced by the plain template before anyone saw them.
- Typical length: 88 words. Longest: 97 words.

## Speed and cost of the model calls

| Call | Calls | Typical time | Slowest 5% | Cost per call | Total |
|---|---|---|---|---|---|
| Read documents (hybrid) | 111 | 1.9 s | 3.4 s | $0.0151 | $1.68 |
| Model alone | 120 | 2.4 s | 4.0 s | $0.0160 | $1.92 |
| Read a reply | 45 | 1.7 s | 1.8 s | $0.0110 | $0.49 |
| Write a message | 26 | 2.9 s | 6.0 s | $0.0171 | $0.44 |

Cost is the list price reported by the command-line tool used for this test.

## Every case the hybrid got wrong

| Case | Kind | Split | Step | Wrongly asked | Wrongly written off | Label |
|---|---|---|---|---|---|---|
| test-100 | No reason given anywhere | wrong | right | ₹0 | ₹0 | unclear |
