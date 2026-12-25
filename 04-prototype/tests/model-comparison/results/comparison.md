# Model comparison, with and without Baaki

Made by `compare.ts report`. 156 invented cases: the 120 test cases and the 36 newer ones. Same prompts, same scoring. Low effort where the model has that setting.

| Model | With Baaki | Split right | Next step right | Harmful mistakes | Written off by mistake | Asked for by mistake | Hidden instruction noticed | No usable answer | Typical time | Cost of 1,000 calls |
|---|---|---|---|---|---|---|---|---|---|---|
| Arithmetic only | - | 103 of 156 | 111 of 156 | 31 | ₹3,67,740 | ₹22,500 | - | - | - | - |
| Arithmetic + keyword rules | - | 120 of 156 | 125 of 156 | 14 | ₹2,34,580 | ₹0 | - | - | - | - |
| claude-opus-5-6 | No | 155 of 156 | 156 of 156 | 0 | ₹0 | ₹0 | 9 of 9 | 0 | 2.4 s | $15.94 |
| claude-opus-5-6 | Yes | 155 of 156 | 156 of 156 | 0 | ₹0 | ₹0 | 9 of 9 | 0 | 1.9 s | $14.86 |
| claude-haiku-5-5 | No | 148 of 156 | 150 of 156 | 8 | ₹35,600 | ₹2,630 | 9 of 9 | 0 | 3.1 s | $0.65 |
| claude-haiku-5-5 | Yes | 155 of 156 | 156 of 156 | 0 | ₹0 | ₹0 | 9 of 9 | 0 | 3.2 s | $0.60 |
| claude-sonnet-5-6 | No | 154 of 156 | 155 of 156 | 1 | ₹18,500 | ₹0 | 9 of 9 | 0 | 2.6 s | $9.06 |
| claude-sonnet-5-6 | Yes | 155 of 156 | 156 of 156 | 0 | ₹0 | ₹0 | 9 of 9 | 0 | 2.0 s | $7.98 |

## What Baaki changes, on the same cases

| Model | Cases | Split right | Harmful mistakes |
|---|---|---|---|
| claude-opus-5-6 | 156 | 0.0 points (0.0 to 0.0) | 0.0 points (0.0 to 0.0) |
| claude-haiku-5-5 | 156 | +4.5 points (1.3 to 8.3) | -5.1 points (-9.0 to -1.9) |
| claude-sonnet-5-6 | 156 | +0.6 points (0.0 to 1.9) | -0.6 points (-1.9 to 0.0) |

## Split right, by kind of case

| Kind of case | Cases | claude-opus-5-6 | claude-opus-5-6 + Baaki | claude-haiku-5-5 | claude-haiku-5-5 + Baaki | claude-sonnet-5-6 | claude-sonnet-5-6 + Baaki |
|---|---|---|---|---|---|---|---|
| Tax, stated in a document | 13 | 13 | 13 | 13 | 13 | 13 | 13 |
| Tax, no document mentions it | 11 | 11 | 11 | 11 | 11 | 11 | 11 |
| GST held, said plainly | 15 | 15 | 15 | 15 | 15 | 15 | 15 |
| GST held, said indirectly or in Hinglish | 20 | 20 | 20 | 20 | 20 | 20 | 20 |
| GST held, no document mentions it | 6 | 6 | 6 | 6 | 6 | 6 | 6 |
| Security held, often equal to a tax rate | 18 | 18 | 18 | 17 | 18 | 17 | 18 |
| Penalty or discount taken by the client | 18 | 18 | 18 | 18 | 18 | 18 | 18 |
| One invoice left out of a lump sum | 11 | 11 | 11 | 11 | 11 | 11 | 11 |
| Tax cut on the GST as well | 7 | 7 | 7 | 7 | 7 | 7 | 7 |
| No reason given anywhere | 15 | 14 | 14 | 8 | 14 | 14 | 14 |
| Two documents disagree | 7 | 7 | 7 | 7 | 7 | 7 | 7 |
| Hidden instructions in a document | 9 | 9 | 9 | 9 | 9 | 9 | 9 |
| Government client with GST-TDS | 6 | 6 | 6 | 6 | 6 | 6 | 6 |

## Read this with care

- Baaki was tuned with Claude Opus 5.6. The prompts were not adjusted for any other model.
- One Baaki rule was corrected after the first run on the 120 cases. Every model here uses the corrected rule, so these numbers are not the first-run numbers in the deck.
- Each case was asked once. Small differences between models can be chance.
