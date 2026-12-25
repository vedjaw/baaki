# Evidence ledger

## How to read this

- Every claim that shapes the product is listed here with its source.
- Reference numbers are the same across all documents in this folder.
- **Confidence.** High: primary source, read directly. Medium: credible secondary source, or primary but indirect. Low: practitioner opinion, vendor claim or an assumption.
- All links were opened on 22 December 2026 unless noted.

## 1. Ledger

| ID | Claim | Evidence | Source | Source date | Confidence | How it affects the product |
|---|---|---|---|---|---|---|
| E1 | Buyers may hold GST until the supplier's filing is visible | 7 of 21 public purchase terms allow it | [25]–[31], [study](buyer-terms-study.md) | 2021–2026 | High that it exists. Low on how common | Core insight. Send proof, not reminders |
| E2 | A buyer's tax credit depends on the supplier reporting the invoice | Section 16(2)(aa) | [18] | In force since 1 Jan 2022 | High | Explains *why* GST is held |
| E3 | GSTR-2B is generated on the 14th. Monthly filings made by the 11th are included | GST portal FAQ | [16] | Undated | High | Sets the exact day to ask for release |
| E4 | GST on services is due on the invoice, not on payment | Section 13(2) | [17] | As amended | High | The firm pays tax on money it has not received |
| E5 | A buyer must reverse credit if it has not paid within 180 days | Rule 37 | [19] | Dec 2022 | High | A firm deadline to mention later. Not a threat to open with |
| E6 | TDS is not charged on GST shown separately | CBDT Circular 23/2017 | [20] | Jul 2017 | High | Lets code detect over-deduction |
| E7 | TDS rates and limits did not change under the 2025 Act | Tax department FAQ | [21] | 2026 | High | Old rates still apply. Section names change |
| E8 | Professional fees: 10% above ₹50,000 a year. Contracts: 1% or 2% | Finance Bill 2025, rate chart | [22][23] | 2025 | Medium | Rate table in the solver |
| E9 | The same agency can face 2% from one client and 10% from another | Practitioner guide | [50] | Sep 2026 | Low | A single fixed rate per merchant fails |
| E10 | Excess TDS is not lost once deposited. It returns through the tax return | Practitioner guide | [54] | 2026 | Medium | Do not promise cash recovery on over-deduction |
| E11 | Razorpay fires an event when an invoice is part-paid | API docs | [9][10] | Undated | High | Trigger for the agent |
| E12 | Smart Collect stores the expected and the paid amount | API docs | [11] | Undated | High | Second trigger |
| E13 | The Receivables Agent follows up on unpaid invoices | Newsroom, blog, Sprint 26 | [5][6][7] | 2026 | High | Marks the boundary. No overlap |
| E14 | No public Razorpay product was found that diagnoses a short payment | Search of docs and product pages | [2]–[11], [72] | 2026 | Medium | Differentiation. Stated as "not found" |
| E15 | Agent Studio lists no B2B services vertical | Product page | [2] | Undated | High | New vertical for Razorpay |
| E16 | Agent Studio had more than 340 merchants and 25 agents | Filing | [1] p.196–197 | 30 Sep 2026 | High | Early stage. Room for a new wedge |
| E17 | Approval gates, action classes and pause are part of the terms | Agent Studio terms | [4] cl. 3.13–3.15 | Jul 2026 | High | Control design follows these rules |
| E18 | Customers delay payment when tax credit is unconfirmed, and ageing reports hide it | Vendor article | [52] | Jul 2026 | Low. Vendor interest | Supports E1 |
| E19 | Accounts teams sometimes log real TDS as a short payment | Vendor article | [51] | Mar 2026 | Low. Vendor interest | Supports the "false chase" metric |
| E20 | A merchant asked how to treat ₹3,000 cut from ₹30,000 | Forum post | [59] | Apr 2026 | Low. One post | Shows the confusion in a real user's words |
| E21 | Terra Insight explains short payments by arithmetic | Vendor guide | [53] | Oct 2026 | High on what it says | Diagnosis alone is not a differentiator |
| E22 | HighRadius sells AI deduction recovery to enterprises | Product page | [66] | Undated | High on positioning | The problem is worth paying for |
| E23 | 98% of Indian firms say relationships influence tolerance of late payment | Survey | [47] | 2026 | Medium | Tone and approval matter |
| E24 | India has no bad-debt relief for GST | Practitioner article | [58] | Jun 2026 | Low. Needs a tax adviser to confirm | Raises the cost of giving up |
| E25 | About 10% of invoices have GST held | None found | Assumption | – | **Unknown** | Largest risk in the business case |
| E26 | The Agentic Dashboard matches bank statements to settlements and helps recover failed payments | Razorpay blog | [72] | Mar 2026 | High on what it says | Nearest overlap. Its examples do not cover a short-paid invoice |

## 2. Where sources disagree

| Topic | Source A | Source B | Resolution |
|---|---|---|---|
| GSTR-2B cut-off for monthly filers | GST portal: the 11th [16] | Some guides: the 13th | Use the GST portal. The 13th applies to quarterly filers |
| Is a GST hold legal? | One guide says buyers may add a clause [57] | Another says there is no universal right [55][56] | The product never calls a hold illegal. It sends proof and asks |
| Agent Studio usage | Over 3 million jobs in total [1] | About 5 lakh runs a month [69] | Different measures. The filing is used |
| Who owns Return Prime | First assumed to be Razorpay | GoKwik says it acquired it in 2024 [62] | Corrected. This removed H2 from the lead |

## 3. Claims left out on purpose

- How often B2B invoices are paid short. No public figure exists.
- Average write-off per merchant.
- Any Razorpay internal number beyond the filing.
- That competitors *cannot* do this. This work only reports what was not found.

## References

All links accessed 22 Dec 2026.

| No. | Tier | Source | Published |
|---|---|---|---|
| [1] | 1 | [Razorpay, Updated Draft Red Herring Prospectus-I (UDRHP-I)](https://razorpay.com/investor-relations/documents/Razorpay_UDRHP_I.pdf) | 2 Dec 2026 |
| [2] | 1 | [Razorpay, Agent Studio product page](https://razorpay.com/agent-studio/) | undated |
| [3] | 1 | [Razorpay blog, Agent Studio principles, guardrails and merchant control](https://razorpay.com/blog/razorpay-agent-studio-principles-guardrails-and-merchant-control/) | 30 Mar 2026 |
| [4] | 1 | [Razorpay, Agent Studio terms](https://razorpay.com/tnc/agent-studio/) | effective 1 Jul 2026 |
| [5] | 1 | [Razorpay newsroom, RazorpayX banking agents](https://razorpay.com/newsroom/for-the-first-time-in-india-businesses-on-razorpayx-can-now-bank-with-ai-agents-that-work-while-they-sleep/) | 1 Jun 2026 |
| [6] | 1 | [RazorpayX blog, agentic business banking (archived copy)](https://web.archive.org/web/20260420164229/https://razorpay.com/blog/business-banking/introducing-the-agentic-business-banking-experience-by-razorpayx/) | captured 20 Apr 2026 |
| [7] | 1 | [Razorpay Sprint 26 announcements](https://razorpay.com/sprint/26) | 2026 |
| [8] | 1 | [Razorpay docs, Payment Links partial payments](https://razorpay.com/docs/payments/payment-links/partial-payments.md) | undated |
| [9] | 1 | [Razorpay docs, Payment Links webhooks](https://razorpay.com/docs/payments/payment-links/subscribe-to-webhooks.md) | undated |
| [10] | 1 | [Razorpay docs, Invoices webhooks](https://razorpay.com/docs/payments/invoices/subscribe-to-webhooks.md) | undated |
| [11] | 1 | [Razorpay docs, Smart Collect 2.0 entity](https://razorpay.com/docs/api/payments/smart-collect-2/entity) | undated |
| [12] | 1 | [Razorpay docs, validate and test webhooks](https://razorpay.com/docs/webhooks/validate-test.md) | undated |
| [13] | 1 | [Razorpay pricing page](https://razorpay.com/pricing) | undated |
| [14] | 1 | [Razorpay docs, late authorisation](https://razorpay.com/docs/payments/payments/late-authorisation/handle.md) | undated |
| [15] | 1 | [Razorpay blog, the true cost of COD returns](https://razorpay.com/blog/business-banking/the-true-cost-of-cod-returns-for-indian-d2c-brands/) | 22 Oct 2026 |
| [16] | 1 | [GST portal (GSTN), GSTR-2B FAQ](https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm) | undated |
| [17] | 1 | [CBIC, CGST Act section 13 (time of supply of services)](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter4/section13_v1.00.html) | as amended |
| [18] | 1 | [CBIC, CGST Act section 16 (input tax credit)](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter5/section16_v1.00.html) | as amended |
| [19] | 1 | [CBIC, CGST Rules rule 37 (180-day reversal)](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter5/rule37_v1.00.html) | as amended 26 Dec 2022 |
| [20] | 1 | [CBDT Circular 23/2017 (no TDS on separately shown GST), hosted copy](https://itatonline.org/info/wp-content/uploads/2017/07/CBDT-Circular-23-TDS-GST.pdf) | 19 Jul 2017 |
| [21] | 1 | [Income Tax Department e-filing portal, TDS compliance FAQ](https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/tds-compliance) | 2026 |
| [22] | 2 | [TaxGuru, Finance Bill 2025 and the section 194J threshold](https://taxguru.in/income-tax/budget-2025-section-194j-tds-threshold-professional-fees-increased.html) | 2 Feb 2025 |
| [23] | 2 | [RSM India, TDS rate chart](https://www.rsm.global/india/insights/tax-insights/tds-rate-chart) | updated 21 Aug 2025 |
| [24] | 1 | [Newsonair (Prasar Bharati), RBI draft on frozen accounts](https://newsonair.gov.in/rbi-proposes-framework-to-freeze-only-disputed-transaction-amount-in-suspected-cyber-fraud-cases/) | 14 Sep 2026 |
| [25] | 1 | [BPCL, General Purchase Conditions](https://www.bharatpetroleum.in/images/files/general-purchase-conditions.pdf) | updated 4 Dec 2026 |
| [26] | 1 | [EY India, purchase order terms](https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-india-purchase-order-terms-conditions-v2.pdf) | file dated Feb 2023 |
| [27] | 1 | [Biocon, purchase order terms](https://www.biocon.com/docs/PO_terms_and_conditions.pdf) | file dated Apr 2023 |
| [28] | 1 | [BHEL, tender conditions](https://tenders.bhel.com/sites/default/files/TC-2026-09-17-01:08:50.pdf) | 17 Sep 2026 |
| [29] | 1 | [Magna, India purchase order terms](https://www.magna.com/docs/default-source/suppliers---asia/india/revised-purchase-order-terms-and-conditions-for-india---effective-1st-september-2022.pdf?sfvrsn=6000fa9_14) | effective 1 Sep 2022 |
| [30] | 1 | [Indorama Ventures (IVL Dhunseri), purchase terms](https://www.indoramaventures.com/storage/downloads/terms/IN_IVLDPIK/Purchase.pdf) | file dated Feb 2025 |
| [31] | 1 | [Greatship (India), purchase terms](https://greatship.com/upload/StandardTerms-and-Condition-for-Purchase-and-Supply-GSL180122021.pdf) | file dated Jan 2021 |
| [32] | 1 | [GE Vernova Grid Solutions, India purchase terms](https://www.gevernova.com/electrification/sites/default/files/2025-04/GE%20Vernova%20Grid%20Solutions%20Terms%20of%20Purchase-India.pdf) | file dated Jun 2024 |
| [33] | 1 | [Oil India, General Purchase Conditions](https://www.oil-india.com/files/document_tender/GTC-FOR-PO-March-2021_2.pdf) | Mar 2021 |
| [34] | 1 | [Wabtec, India purchase terms](https://www.wabteccorp.com/supplier-terms-and-conditions-INDIA) | file dated Jun 2023 |
| [35] | 1 | [EY GDS India, purchase order terms](https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-gds-india-purchase-order-terms-conditions-english-v3.pdf) | Mar 2025 |
| [36] | 1 | [Credgenics, terms of purchase](https://credgenics.com/terms-and-conditions-of-purchase) | undated |
| [37] | 1 | [Jay Jay Mills, purchase order terms](https://jayjaymills.com/wp-content/uploads/2026/08/TERMS-CONDITIONS-FOR-THE-PURCHASE-ORDER.pdf) | file dated Jan 2025 |
| [38] | 1 | [Vantive India, purchase order terms](https://www.vantive.asia/sites/corpapac/files/resources/2025-01/India-English.pdf) | Sep 2024 |
| [39] | 1 | [Goodyear, India purchase order addendum](https://supplier.goodyear.com/docs/resources/apac_gtc_goodyear_india.pdf) | undated |
| [40] | 1 | [Unisys, India purchase order terms](https://www.unisys.com/information-for-unisys-suppliers/purchase-order-terms-and-conditions/india/) | undated |
| [41] | 1 | [Eli Lilly Services India, purchase order terms](https://assets.ctfassets.net/srys4ukjcerm/4HiYb1ppteNhIrTg5BWe7v/ff5b71d2968880c7a453155062893325/Eli_Lilly_Services_India_Private_Ltd_PO_Terms_and_Conditions.pdf) | file dated Jul 2021 |
| [42] | 1 | [BMC Software India, purchase order terms](https://www.bmc.com/content/dam/bmc/corporate/PO_TC_India.pdf) | file dated Dec 2017 |
| [43] | 1 | [Boeing India, purchase order terms](https://www.boeingsuppliers.com/content/dam/boeing/boeingsuppliers/boeing-suppliers/becoming/terms/BIPL_PO_TermsandConditions-Fixed_Price.pdf) | file dated Apr 2019 |
| [44] | 1 | [Bristol Myers Squibb, India purchase order terms](https://supplierlink.bms.com/assets/supplierlink/a-pac-en-(au-in-nz-sg)/IN_Terms.pdf) | file dated 2017 |
| [45] | 1 | [Divgi-TTS, purchase order terms](https://divgi-tts.com/wp-content/uploads/2022/09/Divgi-TTS-PO-Terms-and-Conditions.pdf) | file dated Aug 2021 |
| [46] | 2 | [Atradius, Payment Practices Barometer India 2026 (301 firms)](https://group.atradius.com/knowledge-and-research/reports/b2b-payment-practices-trends-in-india-2026) | 2026 (survey Q2 2026) |
| [47] | 2 | [Coface, APAC Payment Survey 2026, India findings](https://www.coface.co.in/news-economy-and-insights/coface-apac-payment-survey-2026-india-s-growth-story-faces-a-payment-risk-reality-check) | 2026 |
| [48] | 2 | [Recordent receivables report, via FintechBizNews](https://www.fintechbiznews.com/fintech-information-technology/risk-to-receivables-how-indian-smes-are-struggling) | 1 Sep 2026 |
| [49] | 2 | [KNN India, Economic Survey 2025-26 on delayed payments](https://knnindia.co.in/news/newsdetails/msme/economic-survey-flags-delayed-payments-lack-of-access-to-formal-credit-as-key-challenges-for-msmes) | 29 Jan 2026 |
| [50] | 3 | [Ancor, GST and TDS for Indian agencies](https://getancor.com/guides/gst-and-tds-for-indian-agencies) | 16 Sep 2026 |
| [51] | 3 | [Mynd Solution, handling customer payment disputes](https://www.myndsolution.com/best-practices/handling-customer-payment-disputes-in-accounts-receivables-ar-order-to-cash-o2c-process-in-india/) | 4 Mar 2026 |
| [52] | 3 | [Kapittx, accounts receivable automation in India](https://kapittx.com/blog/accounts-receivable-automation-in-india) | 7 Jul 2026 |
| [53] | 3 | [Terra Insight, customer paid less than my invoice](https://www.terra-insight.com/insights/my-customer-paid-less-than-my-invoice-how-do-i-know-if-the-difference-is-tds/) | 14 Oct 2026 |
| [54] | 3 | [Terra Insight, customer deducted excess TDS](https://www.terra-insight.com/insights/my-customer-deducted-more-tds-than-needed-can-i-get-the-extra-back/) | 2026 |
| [55] | 3 | [TaxGuru, invoice not in GSTR-2B: steps for buyers](https://taxguru.in/goods-and-service-tax/invoice-reflecting-gstr-2b-steps-buyers-protect-itc.html) | 18 Jun 2026 |
| [56] | 3 | [CAclubindia, invoice missing in GSTR-2B](https://www.caclubindia.com/articles/invoice-not-reflecting-in-gstr-2b-what-action-should-the-buyer-take-to-protect-itc--55759.asp) | 19 Jun 2026 |
| [57] | 3 | [GSTReconcile, vendor has not filed GSTR-1](https://gstreconcile.in/blog/vendor-not-filed-gstr-1-itc-loss) | updated 16 Dec 2026 |
| [58] | 3 | [BillTrio, tracking overdue invoices](https://billtrio.com/blog/how-to-track-overdue-invoices) | 14 Jun 2026 |
| [59] | 3 | [Frappe forum, "TDS cut by customer" (user post)](https://discuss.frappe.io/t/tds-cut-by-customer/161918) | 8 Apr 2026 |
| [60] | 3 | [Invoice Data Extraction, payment advice and deductions](https://invoicedataextraction.com/blog/india-supplier-payment-advice-deduction-reconciliation) | 16 Jun 2026 |
| [61] | 3 | [Bhavya Sharma & Associates, payment terms checklist](https://www.bhavyasharmaandassociates.com/customer-payment-terms-checklist-indian-startups-invoices-gst-tds-milestones-collection-risk-2026/) | 25 Jul 2026 |
| [62] | 1 | [GoKwik, information page](https://www.gokwik.co/ai-info) | undated |
| [63] | 2 | [MediaNews4U, GoKwik launches Kwik Ads](https://www.medianews4u.com/gokwik-launches-an-agentic-ai-platform-kwik-ads-for-d2c-performance-marketing/) | 15 Apr 2026 |
| [64] | 2 | [Inc42, AI agents for merchants](https://inc42.com/features/the-latest-payments-battle-point-ai-agents-for-merchants/) | 16 Sep 2026 |
| [65] | 2 | [Inc42, Razorpay strategy feature](https://inc42.com/features/razorpays-biggest-bet-from-payments-to-becoming-the-ai-brain-for-indias-small-businesses/) | 20 Mar 2026 |
| [66] | 1 | [HighRadius, deductions management](https://www.highradius.com/product/deductions-management-automation-software/) | undated |
| [67] | 1 | [Zoho Billing help, income tax TDS](https://zoho.com/in/billing/help/settings/compliance/income-tds.html) | undated |
| [68] | 3 | [ClickPost, D2C acquisition cost in India](https://www.clickpost.ai/blog/d2c-customer-acquisition-cost-india) | updated 26 Nov 2026 |
| [69] | 2 | [Elets eGov, Agent Studio expansion](https://egov.eletsonline.com/2026/11/razorpay-expands-agent-studio-ai-platform-beyond-core-payments/) | 18 Nov 2026 |
| [70] | 1 | [GST portal, FAQs on GSTR-1A, question 11](https://tutorial.gst.gov.in/userguide/returns/FAQs_Creation_of_Outward_Supplies_Return_in_GSTR-1A.htm) | undated |
| [71] | 1 | [Razorpay docs, cancel a Payment Link](https://razorpay.com/docs/payments/payment-links/cancel) | undated |
| [72] | 1 | [Razorpay blog, Razorpay Agentic Platform](https://razorpay.com/blog/razorpay-agentic-platform/) | 12 Mar 2026 |

*Tier 1: primary (company, government, contract). Tier 2: established research or press. Tier 3: practitioner, vendor or user post.*
