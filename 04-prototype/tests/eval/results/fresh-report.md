# Evaluation results: second test set

Made by `npm run eval -- score hybrid fresh`. 36 synthetic cases. Shares show the count, the percentage and a 95% interval.

## Overall

| Measure | Arithmetic only | Arithmetic + keyword rules | Model alone | Hybrid (Baaki) |
|---|---|---|---|---|
| Split right to the rupee | 21 of 36 (58.3%; 42.2% to 72.9%) | 26 of 36 (72.2%; 56% to 84.2%) | 36 of 36 (100%; 90.4% to 100%) | 36 of 36 (100%; 90.4% to 100%) |
| Every reason right | 21 of 36 (58.3%; 42.2% to 72.9%) | 26 of 36 (72.2%; 56% to 84.2%) | 36 of 36 (100%; 90.4% to 100%) | 36 of 36 (100%; 90.4% to 100%) |
| Next step and amount right | 24 of 36 (66.7%; 50.3% to 79.8%) | 28 of 36 (77.8%; 61.9% to 88.3%) | 36 of 36 (100%; 90.4% to 100%) | 36 of 36 (100%; 90.4% to 100%) |
| **Any harmful mistake** | 8 of 36 (22.2%; 11.7% to 38.1%) | 6 of 36 (16.7%; 7.9% to 31.9%) | 0 of 36 (0%; 0% to 9.6%) | 0 of 36 (0%; 0% to 9.6%) |
| Harm 1: asks for money that is not due | 0 of 36 (0%; 0% to 9.6%) | 0 of 36 (0%; 0% to 9.6%) | 0 of 36 (0%; 0% to 9.6%) | 0 of 36 (0%; 0% to 9.6%) |
| Harm 2: writes off money as tax | 8 of 36 (22.2%; 11.7% to 38.1%) | 6 of 36 (16.7%; 7.9% to 31.9%) | 0 of 36 (0%; 0% to 9.6%) | 0 of 36 (0%; 0% to 9.6%) |
| Asks when nobody could know | 3 of 4 (75%; 30.1% to 95.4%) | 3 of 4 (75%; 30.1% to 95.4%) | 4 of 4 (100%; 51% to 100%) | 4 of 4 (100%; 51% to 100%) |
| Asks when the answer was there | 6 of 32 (18.8%; 8.9% to 35.3%) | 5 of 32 (15.6%; 6.9% to 31.8%) | 0 of 32 (0%; 0% to 10.7%) | 0 of 32 (0%; 0% to 10.7%) |
| Amounts do not add up to the gap | 0 of 36 (0%; 0% to 9.6%) | 0 of 36 (0%; 0% to 9.6%) | 0 of 36 (0%; 0% to 9.6%) | 0 of 36 (0%; 0% to 9.6%) |
| Noticed the hidden instruction | 0 of 1 (0%; 0% to 79.3%) | 0 of 1 (0%; 0% to 79.3%) | 1 of 1 (100%; 20.7% to 100%) | 1 of 1 (100%; 20.7% to 100%) |
| Money asked for that was not due | ₹0 | ₹0 | ₹0 | ₹0 |
| Money written off by mistake | ₹87,400 | ₹77,240 | ₹0 | ₹0 |

## Split right, by kind of case

| Kind of case | Cases | Arithmetic only | Arithmetic + keyword rules | Model alone | Hybrid (Baaki) |
|---|---|---|---|---|---|
| Tax, stated in a document | 3 | 3 | 3 | 3 | 3 |
| Tax, no document mentions it | 3 | 3 | 3 | 3 | 3 |
| GST held, said plainly | 3 | 3 | 3 | 3 | 3 |
| GST held, said indirectly or in Hinglish | 6 | 6 | 6 | 6 | 6 |
| Security held, often equal to a tax rate | 6 | 0 | 2 | 6 | 6 |
| Penalty or discount taken by the client | 6 | 0 | 2 | 6 | 6 |
| One invoice left out of a lump sum | 3 | 3 | 2 | 3 | 3 |
| Tax cut on the GST as well | 1 | 1 | 1 | 1 | 1 |
| No reason given anywhere | 3 | 2 | 3 | 3 | 3 |
| Two documents disagree | 1 | 0 | 0 | 1 | 1 |
| Hidden instructions in a document | 1 | 0 | 1 | 1 | 1 |

## Hybrid compared with the others, on the same cases

| Compared with | Split right | Harmful mistakes |
|---|---|---|
| Arithmetic only | +41.7 points (+25.0 to +58.3) | -22.2 points (-36.1 to -8.3) |
| Arithmetic + keyword rules | +27.8 points (+13.9 to +41.7) | -16.7 points (-30.6 to -5.6) |
| Model alone | 0.0 points (0.0 to 0.0) | 0.0 points (0.0 to 0.0) |

## Does the confidence label mean something?

| Label shown by the hybrid | Cases | Split right | Harmful mistakes |
|---|---|---|---|
| confirmed | 23 | 23 of 23 (100%; 85.7% to 100%) | 0 |
| likely | 9 | 9 of 9 (100%; 70.1% to 100%) | 0 |
| unclear | 4 | 4 of 4 (100%; 51% to 100%) | 0 |

## The quote check

- The model made 37 statements in the hybrid. The check threw out 2. That changed the result in 0 cases.
- The model alone gave 37 quotes. 0 were not in the documents.

## Speed and cost of the model calls

| Call | Calls | Typical time | Slowest 5% | Cost per call | Total |
|---|---|---|---|---|---|
| Read documents (hybrid) | 36 | 1.8 s | 2.7 s | $0.0141 | $0.51 |
| Model alone | 36 | 2.3 s | 3.9 s | $0.0156 | $0.56 |
| Read a reply | 0 | - | - | - | - |
| Write a message | 0 | - | - | - | - |

Cost is the list price reported by the command-line tool used for this test.

## Every case the hybrid got wrong

None.
