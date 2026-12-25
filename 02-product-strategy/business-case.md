# Business case

> **This is an illustrative model.** No merchant has used this product. No figure here is a Razorpay result or forecast. Facts carry a source. Everything else is an assumption that can be changed in [business-case-model.xlsx](business-case-model.xlsx).

## Summary

- In the base case, a firm billing ₹6 crore a year gains about **₹1.08 lakh a year** and pays ₹11,988. That is 9 times the price.
- If every assumption is at its low end, the product **does not pay for itself**. Value falls to ₹5,872.
- One number matters most: how often clients hold GST. No public source measures it.
- For Razorpay this is a small revenue line at first. It needs about **606 paying merchants** to cover a two-person team.
- The stronger reason to build it is strategic. It opens Agent Studio to B2B services and brings invoice collections onto Razorpay.

## 1. Value for one merchant

**Base inputs:** ₹6 crore of yearly fees, 300 invoices, average fee ₹2,00,000, GST at 18%.

| Line | Cautious | **Base** | Hopeful |
|---|---|---|---|
| Recoverable money short-paid in a year | ₹2,10,000 | **₹12,60,000** | ₹49,20,000 |
| As a share of yearly fees | 0.7% | **2.1%** | 4.1% |
| A. Money no longer lost | ₹2,625 | **₹75,600** | ₹7,38,000 |
| B. Interest saved by getting paid sooner | ₹997 | **₹15,900** | ₹1,15,249 |
| C. Value of 67 hours saved (base) | ₹2,250 | **₹16,625** | ₹70,000 |
| **Total** | ₹5,872 | **₹1,08,125** | ₹9,23,249 |
| Price for a year at ₹999 a month | ₹11,988 | ₹11,988 | ₹11,988 |
| **Value for each rupee paid** | 0.5x | **9.0x** | 77.0x |

*Cautious uses every low input at once. Hopeful uses every high input at once. Neither is likely. They mark the edges.*

**Cash the merchant can use.** On an average day, ₹2.07 lakh is stuck today and ₹0.86 lakh with Baaki. That frees about ₹1.21 lakh of working capital. This is a timing gain, so it is not added to the total.

### Formulas

| Line | Formula |
|---|---|
| Recoverable money | Invoices × (GST-hold share × average GST + other share × average size) |
| A | Recoverable money × share never collected today × share of that loss prevented |
| B | Money collected × cost of capital × days saved ÷ 365 |
| C | (Short payments × minutes to explain + recoveries × minutes to recover) ÷ 60 × staff cost |

## 2. Which assumption matters most

One input changes at a time. The rest stay at base.

| Input | Value at low end | Value at high end | Swing |
|---|---|---|---|
| Share of invoices with GST held | ₹48,850 | ₹1,92,804 | ₹1,43,954 |
| Yearly fee billing, before GST | ₹68,911 | ₹1,86,554 | ₹1,17,643 |
| Recoverable money never collected today | ₹64,617 | ₹1,57,849 | ₹93,231 |
| Share of that loss Baaki prevents | ₹69,818 | ₹1,46,433 | ₹76,615 |
| Share of invoices with another recoverable shortfall | ₹1,00,339 | ₹1,23,697 | ₹23,357 |
| Cost of accounts staff | ₹1,01,475 | ₹1,18,100 | ₹16,625 |

- At a GST-hold share of 3%, the value is still ₹48,850, about 4 times the price.
- If no client held GST at all, the base value would be ₹23,446, about twice the price. Other shortfalls and saved hours carry it.
- Hours saved alone are worth ₹16,625, just above the price. That is too thin to rely on.
- **So the product must recover money, not only explain gaps.**

## 3. Value for Razorpay

| Line | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Merchants that fit | 21,523 | 21,523 | 21,523 |
| Merchants using it at year end | 430 | 1,076 | 2,152 |
| Revenue per merchant | ₹13,765 | ₹13,765 | ₹13,765 |
| Yearly revenue at year-end rate | ₹0.59 crore | ₹1.48 crore | ₹2.96 crore |
| After AI, support and team cost | −₹0.21 crore | ₹0.56 crore | ₹1.84 crore |

**Where the inputs come from**

| Input | Value | Basis |
|---|---|---|
| Transacting online merchants | 4,30,470 | Fact [1, p.311] |
| Share that are B2B service firms of this size | 5% | Assumption. Razorpay does not publish it |
| Adoption | 2%, 5%, 10% | Assumption. Agent Studio had more than 340 merchants in total [1, p.197] |
| Price | ₹999 a month | Proposal |
| Fee on recovered money | 0.25% on 60% of it | Assumption. The Smart Collect list price is 1% [13] |
| AI cost per merchant | ₹430 a year | Measured token use at list price. See [evaluation plan](../03-architecture/evaluation-plan.md) |

**Honest reading**

- Year 1 does not cover the team. 606 merchants would. 774 would also pay back the build over three years.
- Even year 3 is small next to first-half FY27 gross profit of ₹923 crore [1, p.312].

**Why it can still be worth building**

| Reason | Fact or inference |
|---|---|
| Agents are described as a new and recurring revenue layer [1, p.323–324]. This is an agent a merchant can value in rupees | Inference |
| Mid-market firms need structured billing and collections [1, p.331] | Fact |
| Baaki needs the expected amount, so it gives firms a reason to collect through Smart Collect | Inference |
| Reasons for short payment are data that no public product appears to hold | Inference |

None of these four is in the model.

## 4. Price options

| Option | Good | Bad | View |
|---|---|---|---|
| **₹999 a month** | Simple. Easy to compare with value | Paid even in a quiet month | **Start here** |
| Share of money recovered | Aligned with outcome | Rewards chasing. Disputes over what counted | Reject |
| Free with Smart Collect | Fast adoption | No proof that merchants value it | Consider for the pilot only |

A share of recovery sounds fair but pushes the agent towards asking for more. That conflicts with the main guardrail.

## 5. What would change the decision

| Finding | Decision |
|---|---|
| Under 3% of invoices have a recoverable shortfall | Do not build a separate agent. Add the explanation to the Receivables Agent |
| Proof does not beat a plain reminder | Keep detection. Drop the evidence step |
| Owners reject more than half of drafts | Ship as "explain only" |

## References

All links accessed 22 Dec 2026.

- [1] Razorpay, Updated Draft Red Herring Prospectus-I (UDRHP-I). 2 Dec 2026. <https://razorpay.com/investor-relations/documents/Razorpay_UDRHP_I.pdf>
- [13] Razorpay pricing page. undated. <https://razorpay.com/pricing>
