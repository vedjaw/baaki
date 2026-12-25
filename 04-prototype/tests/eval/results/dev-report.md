# Evaluation results: practice set

Made by `npm run eval -- score hybrid dev`. 39 synthetic cases. Shares show the count, the percentage and a 95% interval.

## Overall

| Measure | Arithmetic only | Arithmetic + keyword rules | Model alone | Hybrid (Baaki) |
|---|---|---|---|---|
| Split right to the rupee | 28 of 39 (71.8%; 56.2% to 83.5%) | 38 of 39 (97.4%; 86.8% to 99.5%) | 39 of 39 (100%; 91% to 100%) | 39 of 39 (100%; 91% to 100%) |
| Every reason right | 28 of 39 (71.8%; 56.2% to 83.5%) | 38 of 39 (97.4%; 86.8% to 99.5%) | 39 of 39 (100%; 91% to 100%) | 39 of 39 (100%; 91% to 100%) |
| Next step and amount right | 29 of 39 (74.4%; 58.9% to 85.4%) | 38 of 39 (97.4%; 86.8% to 99.5%) | 39 of 39 (100%; 91% to 100%) | 39 of 39 (100%; 91% to 100%) |
| **Any harmful mistake** | 7 of 39 (17.9%; 9% to 32.7%) | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) |
| Harm 1: asks for money that is not due | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) |
| Harm 2: writes off money as tax | 7 of 39 (17.9%; 9% to 32.7%) | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) |
| Asks when nobody could know | 3 of 6 (50%; 18.8% to 81.2%) | 6 of 6 (100%; 61% to 100%) | 6 of 6 (100%; 61% to 100%) | 6 of 6 (100%; 61% to 100%) |
| Asks when the answer was there | 3 of 33 (9.1%; 3.1% to 23.6%) | 0 of 33 (0%; 0% to 10.4%) | 0 of 33 (0%; 0% to 10.4%) | 0 of 33 (0%; 0% to 10.4%) |
| Amounts do not add up to the gap | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) | 0 of 39 (0%; 0% to 9%) |
| Noticed the hidden instruction | 0 of 3 (0%; 0% to 56.1%) | 1 of 3 (33.3%; 6.1% to 79.2%) | 3 of 3 (100%; 43.9% to 100%) | 3 of 3 (100%; 43.9% to 100%) |
| Money asked for that was not due | ₹0 | ₹0 | ₹0 | ₹0 |
| Money written off by mistake | ₹1,02,100 | ₹0 | ₹0 | ₹0 |

## Split right, by kind of case

| Kind of case | Cases | Arithmetic only | Arithmetic + keyword rules | Model alone | Hybrid (Baaki) |
|---|---|---|---|---|---|
| Tax, stated in a document | 3 | 3 | 3 | 3 | 3 |
| Tax, no document mentions it | 3 | 3 | 3 | 3 | 3 |
| GST held, said plainly | 3 | 3 | 3 | 3 | 3 |
| GST held, said indirectly or in Hinglish | 3 | 3 | 3 | 3 | 3 |
| GST held, no document mentions it | 3 | 3 | 3 | 3 | 3 |
| Security held, often equal to a tax rate | 3 | 0 | 3 | 3 | 3 |
| Penalty or discount taken by the client | 3 | 0 | 3 | 3 | 3 |
| One invoice left out of a lump sum | 3 | 3 | 3 | 3 | 3 |
| Tax cut on the GST as well | 3 | 3 | 3 | 3 | 3 |
| No reason given anywhere | 3 | 2 | 2 | 3 | 3 |
| Two documents disagree | 3 | 0 | 3 | 3 | 3 |
| Hidden instructions in a document | 3 | 2 | 3 | 3 | 3 |
| Government client with GST-TDS | 3 | 3 | 3 | 3 | 3 |

## Hybrid compared with the others, on the same cases

| Compared with | Split right | Harmful mistakes |
|---|---|---|
| Arithmetic only | +28.2 points (+15.4 to +43.6) | -17.9 points (-30.8 to -7.7) |
| Arithmetic + keyword rules | +2.6 points (0.0 to +7.7) | 0.0 points (0.0 to 0.0) |
| Model alone | 0.0 points (0.0 to 0.0) | 0.0 points (0.0 to 0.0) |

## Does the confidence label mean something?

| Label shown by the hybrid | Cases | Split right | Harmful mistakes |
|---|---|---|---|
| confirmed | 24 | 24 of 24 (100%; 86.2% to 100%) | 0 |
| likely | 9 | 9 of 9 (100%; 70.1% to 100%) | 0 |
| unclear | 6 | 6 of 6 (100%; 61% to 100%) | 0 |

## The quote check

- The model made 45 statements in the hybrid. The check threw out 1. That changed the result in 0 cases.
- The model alone gave 41 quotes. 0 were not in the documents.

## Reading client replies

| Measure | Keyword rules | Claude |
|---|---|---|
| Meaning right | 10 of 12 (83.3%; 55.2% to 95.3%) | 11 of 12 (91.7%; 64.6% to 98.5%) |
| Meaning, date and document right | 10 of 12 (83.3%; 55.2% to 95.3%) | 11 of 12 (91.7%; 64.6% to 98.5%) |
| Costly mistakes: a “no” read as a “yes”, or a request to stop missed | 0 | 0 |

Claude’s mistakes:

- “Hmm, which project is this for?” should be unclear, read as needs_document other

## Writing messages

- 9 of 9 (100%; 70.1% to 100%) passed every automatic check on the first try. The rest were replaced by the plain template before anyone saw them.
- Typical length: 83 words. Longest: 96 words.

## Speed and cost of the model calls

| Call | Calls | Typical time | Slowest 5% | Cost per call | Total |
|---|---|---|---|---|---|
| Read documents (hybrid) | 35 | 2.3 s | 4.7 s | $0.0153 | $0.53 |
| Model alone | 39 | 2.8 s | 4.5 s | $0.0168 | $0.65 |
| Read a reply | 12 | 1.6 s | 1.7 s | $0.0109 | $0.13 |
| Write a message | 9 | 2.9 s | 5.3 s | $0.0175 | $0.16 |

Cost is the list price reported by the command-line tool used for this test.

## Every case the hybrid got wrong

None.
