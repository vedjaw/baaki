# Desk study: what large buyers' contracts say about paying GST

**Question.** When a client pays an invoice but leaves out the GST, is that a mistake, bad behaviour or policy?

**Answer.** It can be written policy. 7 of 21 public purchase terms let the buyer hold GST, or the whole payment, until the supplier's filing is visible on the GST portal.

This is original desk research done for this assignment on 22 December 2026. Claude Code ran the searches and read the documents. It is a small convenience sample. It shows that the practice exists. It does not show how common it is.

## Method

1. The search looked for public purchase-order terms used by large buyers in India.
2. Two kinds of search were run, because search wording can bias a sample:
   - **Targeted:** the query named GST or GSTR-2B.
   - **Neutral:** the query asked only for India purchase-order terms.
3. Each document was opened, and its tax and payment clauses were read.
4. Each buyer was coded once, using the strongest clause found.

| Code | Meaning |
|---|---|
| **HOLD** | Buyer may keep GST or the full payment until the supplier's filing or the credit is visible |
| **CLAW BACK** | Buyer may withhold, recover, adjust or deduct after a GST failure |
| **NONE** | No clause found that links payment to the supplier's GST filing |

## Results

| Sample | Buyers | HOLD | CLAW BACK | NONE |
|---|---|---|---|---|
| Neutral search | 13 | 2 | 6 | 5 |
| Targeted search | 8 | 5 | 3 | 0 |
| **All** | **21** | **7** | **9** | **5** |

- **16 of 21** give the buyer some right to hold, recover or deduct money over the supplier's GST compliance.
- In the neutral sample, **5 of the 13** documents carry no such clause. All five are dated 2021 or earlier.
- The rule behind the holds started on 1 January 2022. Since then a buyer's tax credit depends on the supplier reporting the invoice [18].

## Buyer by buyer

| Buyer | Search | Code | What the clause does (paraphrased) | Document date |
|---|---|---|---|---|
| BPCL [25] | Targeted | HOLD | Pays the base amount on normal terms. Holds GST until it shows in the buyer's GSTR-2B. Applies to vendors with open mismatches | Updated 4 Dec 2026 |
| EY India [26] | Targeted | HOLD | May pay only after the vendor files and the credit shows in GSTR-2B | Feb 2023 |
| Biocon [27] | Targeted | HOLD | May hold the tax portion until the invoice shows in its GSTR-2B | Apr 2023 |
| BHEL [28] | Targeted | HOLD | Releases GST after a list of conditions, including GSTR-2B visibility and proof of return | Sep 2026 |
| Greatship [31] | Targeted | HOLD | May keep the payment until the supply shows in GSTR-2A | Jan 2021 |
| Magna [29] | Neutral | HOLD | Pays GST only once it is paid to government and visible as credit | Sep 2022 |
| Indorama Ventures [30] | Neutral | HOLD | Releases GST after compliance is done and credit shows on the GST site | Feb 2025 |
| GE Vernova [32] | Neutral | CLAW BACK | May withhold the loss amount until the supplier fixes the failure | Jun 2024 |
| Oil India [33] | Neutral | CLAW BACK | May withhold or recover denied credit from pending payments | Mar 2021 |
| Wabtec [34] | Neutral | CLAW BACK | Adjusts denied credit against the next invoice | Jun 2023 |
| EY GDS [35] | Neutral | CLAW BACK | Recovers GST, interest and penalty after a default | Mar 2025 |
| Credgenics [36] | Neutral | CLAW BACK | Supplier reimburses lost credit. Buyer has broad set-off rights | Undated |
| Jay Jay Mills [37] | Neutral | CLAW BACK | Debits interest from the next payment if the return is late | Jan 2025 |
| Vantive [38] | Targeted | CLAW BACK | Adjusts denied credit against the next invoice | Sep 2024 |
| Goodyear [39] | Targeted | CLAW BACK | Recovers losses caused by GST non-compliance | Undated |
| Unisys [40] | Targeted | CLAW BACK | Supplier refunds tax if it is not paid to government on time | Undated |
| Eli Lilly Services [41] | Neutral | NONE | Requires a valid GST invoice and deposit. No payment link found | Jul 2021 |
| BMC Software [42] | Neutral | NONE | Treats lost credit as a breach. No payment hold found | Dec 2017 |
| Boeing India [43] | Neutral | NONE | General tax responsibility only | Apr 2019 |
| Bristol Myers Squibb [44] | Neutral | NONE | General tax wording only | 2017 |
| Divgi-TTS [45] | Neutral | NONE | General set-off right, not GST-specific | Aug 2021 |

## What this means for the product

- **A reminder is the wrong tool for a GST hold.** The buyer has not forgotten. The buyer is waiting for evidence.
- **The hold has an end date.** GSTR-2B is generated on the 14th of the next month [16]. After that date the reason to hold has gone, if the invoice was filed on time.
- **The supplier controls the evidence.** The filing reference comes from the supplier's own GSTR-1.
- **The fix is sometimes on the supplier's side.** If the invoice was filed late or against the wrong GSTIN, chasing the client is a mistake.

## Limits

- Terms are not behaviour. A clause may exist and never be used.
- The buyers are large. Smaller clients may behave differently.
- 8 of the 21 came from searches that favoured GST clauses.
- Three further documents could not be opened (Cargill, Dow, Becton Dickinson) and were left out.
- One earlier result (Parexel) appeared only in a search summary. The file was gone, so it is not counted.

## How to validate with real data

- Take Razorpay invoices with a `partially_paid` status, or Smart Collect credits below the expected amount.
- Measure how often the shortfall equals the GST amount, alone or with a standard TDS rate.
- Check how many of those gaps close after the 14th of the next month.

## References

All links accessed 22 Dec 2026.

- [16] GST portal (GSTN), GSTR-2B FAQ. undated. <https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm>
- [18] CBIC, CGST Act section 16 (input tax credit). as amended. <https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter5/section16_v1.00.html>
- [25] BPCL, General Purchase Conditions. updated 4 Dec 2026. <https://www.bharatpetroleum.in/images/files/general-purchase-conditions.pdf>
- [26] EY India, purchase order terms. file dated Feb 2023. <https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-india-purchase-order-terms-conditions-v2.pdf>
- [27] Biocon, purchase order terms. file dated Apr 2023. <https://www.biocon.com/docs/PO_terms_and_conditions.pdf>
- [28] BHEL, tender conditions. 17 Sep 2026. <https://tenders.bhel.com/sites/default/files/TC-2026-09-17-01:08:50.pdf>
- [29] Magna, India purchase order terms. effective 1 Sep 2022. <https://www.magna.com/docs/default-source/suppliers---asia/india/revised-purchase-order-terms-and-conditions-for-india---effective-1st-september-2022.pdf?sfvrsn=6000fa9_14>
- [30] Indorama Ventures (IVL Dhunseri), purchase terms. file dated Feb 2025. <https://www.indoramaventures.com/storage/downloads/terms/IN_IVLDPIK/Purchase.pdf>
- [31] Greatship (India), purchase terms. file dated Jan 2021. <https://greatship.com/upload/StandardTerms-and-Condition-for-Purchase-and-Supply-GSL180122021.pdf>
- [32] GE Vernova Grid Solutions, India purchase terms. file dated Jun 2024. <https://www.gevernova.com/electrification/sites/default/files/2025-04/GE%20Vernova%20Grid%20Solutions%20Terms%20of%20Purchase-India.pdf>
- [33] Oil India, General Purchase Conditions. Mar 2021. <https://www.oil-india.com/files/document_tender/GTC-FOR-PO-March-2021_2.pdf>
- [34] Wabtec, India purchase terms. file dated Jun 2023. <https://www.wabteccorp.com/supplier-terms-and-conditions-INDIA>
- [35] EY GDS India, purchase order terms. Mar 2025. <https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/legal-privacy/documents/ey-gds-india-purchase-order-terms-conditions-english-v3.pdf>
- [36] Credgenics, terms of purchase. undated. <https://credgenics.com/terms-and-conditions-of-purchase>
- [37] Jay Jay Mills, purchase order terms. file dated Jan 2025. <https://jayjaymills.com/wp-content/uploads/2026/08/TERMS-CONDITIONS-FOR-THE-PURCHASE-ORDER.pdf>
- [38] Vantive India, purchase order terms. Sep 2024. <https://www.vantive.asia/sites/corpapac/files/resources/2025-01/India-English.pdf>
- [39] Goodyear, India purchase order addendum. undated. <https://supplier.goodyear.com/docs/resources/apac_gtc_goodyear_india.pdf>
- [40] Unisys, India purchase order terms. undated. <https://www.unisys.com/information-for-unisys-suppliers/purchase-order-terms-and-conditions/india/>
- [41] Eli Lilly Services India, purchase order terms. file dated Jul 2021. <https://assets.ctfassets.net/srys4ukjcerm/4HiYb1ppteNhIrTg5BWe7v/ff5b71d2968880c7a453155062893325/Eli_Lilly_Services_India_Private_Ltd_PO_Terms_and_Conditions.pdf>
- [42] BMC Software India, purchase order terms. file dated Dec 2017. <https://www.bmc.com/content/dam/bmc/corporate/PO_TC_India.pdf>
- [43] Boeing India, purchase order terms. file dated Apr 2019. <https://www.boeingsuppliers.com/content/dam/boeing/boeingsuppliers/boeing-suppliers/becoming/terms/BIPL_PO_TermsandConditions-Fixed_Price.pdf>
- [44] Bristol Myers Squibb, India purchase order terms. file dated 2017. <https://supplierlink.bms.com/assets/supplierlink/a-pac-en-(au-in-nz-sg)/IN_Terms.pdf>
- [45] Divgi-TTS, purchase order terms. file dated Aug 2021. <https://divgi-tts.com/wp-content/uploads/2022/09/Divgi-TTS-PO-Terms-and-Conditions.pdf>
