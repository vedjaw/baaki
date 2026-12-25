# Decision log

Each row is a choice that shaped the product. Numbers follow the order in which choices were made. The [AI build log](../05-submission/ai-build-log.md) records how AI was used to reach them.

## Product decisions

| # | Decision | Alternatives | Reason for selection | Evidence | Trade-off |
|---|---|---|---|---|---|
| 1 | **Track 1**, recover and grow | Track 2, pocket app | The task needs evidence compared side by side. RAY already covers the phone-first manager | [1, p.325], [matrix](../01-research/opportunity-matrix.md) | Gives up the "wow" of a mobile demo |
| 2 | **B2B invoices paid short** | 13 others, scored on 12 criteria | First under all four weightings after the gates | [matrix](../01-research/opportunity-matrix.md) | Frequency is not publicly known |
| 3 | **Reject cash-on-delivery**, although it scored well on impact | Build a better COD agent | Razorpay already sells one | [2] | Leaves the larger e-commerce base |
| 4 | **Service firms, ₹2–25 crore** | Freelancers, manufacturers, marketplace sellers | TDS on most payments, 18% GST, tiny finance team | [22][23][50] | Smaller ticket than mid-market |
| 5 | **Proof, not reminders** | Smarter reminder timing | Buyers with a GST hold are waiting for evidence, by written policy | [25]–[31] | Useless if the firm filed late. Hence decision 6 |
| 6 | **Check the firm's own filing first** | Ask the client straight away | A hold caused by our own error cannot be chased. A wrong GSTIN can only be corrected in a later return | [16][18][70] | Needs filing data from the accounting tool |
| 7 | **Four answers, not a confidence score** | Show "87% confident" | A percentage looks precise but means little here. A verdict tells the user what to do | Design judgement | Less detail for expert users |
| 8 | **The merchant decides on quality deductions** | Agent suggests accept or contest | It is a relationship decision. The agent lacks the history | [47] | Slower for small amounts |
| 9 | **Flat price, not a share of recoveries** | Success fee | A success fee rewards asking for more | Guardrail metric | Merchant pays in a quiet month |
| 10 | **No chat window** | Ask-me-anything assistant | The brief asks for an action, not a conversation | Brief | Users cannot ask free questions |

## AI and safety decisions

| # | Decision | Alternatives | Reason for selection | Evidence | Trade-off |
|---|---|---|---|---|---|
| 11 | **Hybrid: code calculates, AI reads and writes** | Rules only. Model alone | Rules alone wrote off money as tax in 22 of 120 test cases. The model alone did slightly better than the hybrid, 119 against 117, but only a prompt would limit it | [Evaluation](../03-architecture/evaluation-plan.md) | More parts to maintain, with no gain in accuracy |
| 12 | **A quote must exist word for word, and so must a figure** | Trust the model's summary | The one control that would stop invented evidence | Tested. It removed 4 fair readings and caught no invented one | Costs a little accuracy |
| 13 | **Fixed steps, no open-ended planning** | Model chooses its own tools | The steps are known. Freedom adds risk without value | [4, cl. 3.13] | Less flexible for new case types |
| 14 | **Approve every message by default** | Autopilot from day one | Matches Agent Studio's review-first approach | [3][4, cl. 3.14] | More clicks early on |
| 15 | **Standing rules are suggested, never switched on by the agent** | Automatic after N successes | Consent should be explicit | [4, cl. 3.14] | Slower route to automation |
| 16 | **Learning stays inside one merchant** | Share payer habits across merchants | The merchant is the data fiduciary. Sharing needs legal review | [4, cl. 6.8] | Slower learning. A real advantage is postponed |
| 17 | **When the model fails, use rules and say so** | Stop. Or retry forever | The user still gets the arithmetic | Reliability target | Lower quality during an outage |
| 18 | **Ask when unsure** | Best guess | A wrong chase costs more than one extra question | Guardrail metric | Some cases take longer |
| 22 | **A verified sentence beats a neat number** | Prefer the split that adds up exactly | Both harmful misses in the first test came from choosing a neat 10% over the client's own words | [Evaluation](../03-architecture/evaluation-plan.md) | More cases are "Likely" instead of settled |
| 23 | **The agent never bargains** | Let it answer an offer of part payment | Giving up money is the merchant's right. A person records what was agreed | Decision 8 | One more click for the merchant |
| 24 | **Letting go of more than ₹10,000 on one case needs the owner** | A limit for each decision | Testing showed that small steps got past a limit for each decision | Random-walk test | Owner is asked more often |
| 25 | **One open payment link for each balance** | A new link with each message | Two live links can be paid twice. A test found one left open after a failed email | [71], random-walk test | Links must be tracked and cancelled |

## Prototype decisions

| # | Decision | Alternatives | Reason for selection | Evidence | Trade-off |
|---|---|---|---|---|---|
| 19 | **Opens as one file, no setup** | Hosted link. Install steps | A reviewer can try it in seconds, offline | Reviewer time | Uses recorded model output, clearly labelled |
| 20 | **Same agent code in the browser, server and tests** | A scripted mock-up | The demo cannot drift from the logic | Test suite | More engineering effort |
| 21 | **Mock Razorpay, email, GST and accounting** | Try a sandbox account | The brief rules out merchant credentials | Brief | Real integration is still to be proven |
| 26 | **Colour only for the four answers** | A colour for each status | The eye goes straight to what each rupee is | Design judgement | Everything else must work in ink and grey |
| 27 | **Rank cases by money at stake and certainty** | By age or by amount | A sure ₹36,000 deserves attention before a doubtful ₹50,000 | Design judgement | Doubtful cases sit lower |

## References

All links accessed 22 Dec 2026.

- [1] Razorpay, Updated Draft Red Herring Prospectus-I (UDRHP-I). 2 Dec 2026. <https://razorpay.com/investor-relations/documents/Razorpay_UDRHP_I.pdf>
- [2] Razorpay, Agent Studio product page. undated. <https://razorpay.com/agent-studio/>
- [3] Razorpay blog, Agent Studio principles, guardrails and merchant control. 30 Mar 2026. <https://razorpay.com/blog/razorpay-agent-studio-principles-guardrails-and-merchant-control/>
- [4] Razorpay, Agent Studio terms. effective 1 Jul 2026. <https://razorpay.com/tnc/agent-studio/>
- [16] GST portal (GSTN), GSTR-2B FAQ. undated. <https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm>
- [18] CBIC, CGST Act section 16 (input tax credit). as amended. <https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter5/section16_v1.00.html>
- [22] TaxGuru, Finance Bill 2025 and the section 194J threshold. 2 Feb 2025. <https://taxguru.in/income-tax/budget-2025-section-194j-tds-threshold-professional-fees-increased.html>
- [23] RSM India, TDS rate chart. updated 21 Aug 2025. <https://www.rsm.global/india/insights/tax-insights/tds-rate-chart>
- [25] BPCL, General Purchase Conditions. updated 4 Dec 2026. <https://www.bharatpetroleum.in/images/files/general-purchase-conditions.pdf>
- [26] EY India, purchase order terms. file dated Feb 2023. <https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-india-purchase-order-terms-conditions-v2.pdf>
- [27] Biocon, purchase order terms. file dated Apr 2023. <https://www.biocon.com/docs/PO_terms_and_conditions.pdf>
- [28] BHEL, tender conditions. 17 Sep 2026. <https://tenders.bhel.com/sites/default/files/TC-2026-09-17-01:08:50.pdf>
- [29] Magna, India purchase order terms. effective 1 Sep 2022. <https://www.magna.com/docs/default-source/suppliers---asia/india/revised-purchase-order-terms-and-conditions-for-india---effective-1st-september-2022.pdf?sfvrsn=6000fa9_14>
- [30] Indorama Ventures (IVL Dhunseri), purchase terms. file dated Feb 2025. <https://www.indoramaventures.com/storage/downloads/terms/IN_IVLDPIK/Purchase.pdf>
- [31] Greatship (India), purchase terms. file dated Jan 2021. <https://greatship.com/upload/StandardTerms-and-Condition-for-Purchase-and-Supply-GSL180122021.pdf>
- [47] Coface, APAC Payment Survey 2026, India findings. 2026. <https://www.coface.co.in/news-economy-and-insights/coface-apac-payment-survey-2026-india-s-growth-story-faces-a-payment-risk-reality-check>
- [50] Ancor, GST and TDS for Indian agencies. 16 Sep 2026. <https://getancor.com/guides/gst-and-tds-for-indian-agencies>
- [70] GST portal, FAQs on GSTR-1A, question 11. undated. <https://tutorial.gst.gov.in/userguide/returns/FAQs_Creation_of_Outward_Supplies_Return_in_GSTR-1A.htm>
- [71] Razorpay docs, cancel a Payment Link. undated. <https://razorpay.com/docs/payments/payment-links/cancel>
