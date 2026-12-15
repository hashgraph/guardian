# Gold Standard Methodology Tool 07 – D-SMART

Guardian tool for **GS4GG PAA MT400-07, "Tool 7: Digital Stove Monitoring, Analysis and Reporting Tool (D-SMART)", Version 1.0** (published 05/05/2026).

Status: **candidate**. The bundle passes Guardian's tool validator and its calculation is verified against hand calculations and an independent implementation. It is published on Hedera testnet; the message timestamp a policy can reference is given under [Using the tool in a policy](#using-the-tool-in-a-policy).

## What is in this folder

```
Tool 07 D-SMART/
├── Tool 07 D-SMART.tool             ← import this into Guardian (Tools → Import)
├── Tool-07-D-SMART-schemas.xlsx     ← the tool schemas in Guardian's Excel schema format
├── policy.yml                       ← Methodology Library manifest
├── readme.md
├── calculation/calc_tool_07_dsmart.js   ← the script embedded in the tool, readable
└── test-fixtures/                   ← synthetic input with expected result, and a runner
```

## What the tool does

D-SMART is an optional digital monitoring add-on for Gold Standard clean cooking methodologies. It does not calculate emission reductions: it produces the measured inputs of the parent methodology, whose caps, Downward Adjustment Factor and leakage rules continue to apply (Tool 07, Sections 2.2.2 and 9.1.1).

| Output | Rule | Tool 07 |
|---|---|---|
| Mean baseline and activity fuel consumption per fuel, `p_mean_kg_day` and `p_applied_kg_day` | P_x,mean = (Σ Fuel_x / Σ SAM_x) × SAM_avg,p from digital KPTs, normalised per Standard Adult Meal | Eq. 2, Annex B |
| Digital usage rate `usage_rate` | U_p,y = OR_p,y × min(1, CE_p,y / CE_KPT,p) | Eq. 1 |
| Technology-days `technology_days` | N = Σ min(t_f − t_i, t_f − t_sale,n) from the digital activity database | Eq. 3 |
| Hawthorne effect index `he_ind` | 1.0 under the full application | Section 9.1.3 |
| Claim blocked `er_claim_blocked` | No emission reductions if mean CE_KPT,p is below 0.14 cooking events per day | Section 11.4.d |

Rules applied on the way:

- **Uncertainty (Section 10).** 90/10 is tested for every sampled parameter. If it is not met, the lower bound of the one-sided 90% confidence interval is used for baseline fuel consumption, ownership rate and long-term usage, and the upper bound for activity fuel consumption and usage during the KPT.
- **90/10 on fuel consumption.** One test per field test, on all fuels together, added up as useful energy or as emissions. It follows Eq. 2: the estimate is Σ(household total) / Σ(Standard Adult Meals), with the households as the sample (one pair per household), and its standard error is that of a ratio estimator.
- **Fuel provided to households (RECH Annex 2, A2.3.2).** A household that was provided with fuel during a field test is marked, with the quantity of each fuel provided. In the Baseline Field Test its consumption is discounted by 20%; in the Project Field Test it is only identified. The field test also records the share of households that collect fuel daily and cannot store it.
- **Seasons (RECH Annex 2, A2.3.6).** A field test conducted in several seasons carries a season table, and each household its season. Fuel per Standard Adult Meal, and in the Project Field Test also SAM_avg,p and CE_KPT,p, are weighted by the days of each season. When every season meets 90/10 on its own, Welch's test checks whether the seasons differ (p < 0.05); if they do not, the next field test may be conducted in a single season.
- **Household validity (Annex B).** Households with fewer than three valid measurement days are removed; households with zero consumption stay in the data.
- **Baseline household eligibility (Annex D.4).** A Baseline Field Test household is excluded if it owns the activity technology, if its socioeconomic score is more than 20% away from its matched Project Field Test household, or (commercial programmes) if its willingness to pay is below the retail price.
- **Moisture (Annex B.4.2, Section 6.2.3.1).** Fuel can be kept as weighed, converted to dry mass, or converted and normalised to the reference moisture of the NCV.
- **Standard Adult factors (Annex B.5).** Child 0.5, female over 14 0.8, male 15–59 1.0, male over 59 0.8.
- **Continuous Stove Monitors (Annex A).** Long-term usage is weighted by the surviving fleet of each age cohort; a sensor loss rate above 20% forces the lower bound; an audited algorithm error rate above 5% discounts the usage.

Applicability: the full application is limited to RECH V5.0 Intervention Types A and C with Baseline Option A. The modular application (digital KPT and Baseline Field Test guidelines only) gives the fuel consumption results without the usage rate and without the Hawthorne exemption.

## Structure

The tool follows the pattern of the published tools in the Methodology Library (for example CDM Tool 07 and AR Tool 14):

```
tool  (input event: input_tool_07_dsmart, output event: output_tool_07_dsmart, variable: Role)
 ├─ extractDataBlock  get   – finds every "Tool 07 D-SMART" document embedded in the incoming document
 ├─ customLogicBlock        – calculates and writes the results into the same documents
 └─ extractDataBlock  set   – puts them back in place
```

| Schema | Content |
|---|---|
| Tool 07 D-SMART | Application mode, activity database batches, the two field tests, ownership survey, CSM cohorts, results |
| Tool 07 Field Test | One Baseline or Project Field Test: design, fuels, households |
| Tool 07 Field Test Fuel | A fuel with its moisture handling and results |
| Tool 07 Field Test Household | One household: valid days, Standard Adult Meals or meal attendance, cooking events, eligibility data |
| Tool 07 Household Fuel Consumption | Fuel mass of one fuel in one household |
| Tool 07 CSM Usage Cohort | Sensor results of one age cohort |
| Activity Database Batch | Commissioning batch (shared with RECH ICS 19) |

Each household is entered with its Standard Adult Meals (or meal attendance) and the fuel it used; all totals and statistics are computed by the script.

## Using the tool in a policy

<!-- publication:begin -->
The tool is published on Hedera testnet as version 1.0.0: message timestamp `1796915997.104326849`, tool topic `0.0.11821006`. To import that publication, choose *Tools → Import → From IPFS* and enter the timestamp.
<!-- publication:end -->

1. Import and publish the tool as a Standard Registry. Guardian assigns it a message identifier.
2. In the parent policy schema, add a field of type "Tool 07 D-SMART".
3. In the policy, add a tool block that references the published tool, bind its `Role` variable, and wire it between the block that saves the submitted document and the parent calculation: `RunEvent → input_tool_07_dsmart`, `output_tool_07_dsmart → RunEvent`.
4. In the parent calculation, read `usage_rate`, `technology_days`, `he_ind` and the fuel results.

The RECH v5.0 policy in this library embeds the same schemas and the same calculation instead of referencing the tool, so it works without a published tool.

## Test data and verification

`test-fixtures/` holds a synthetic full-application case: 64 baseline and 66 activity households, two fuels, an ownership survey and two sensor cohorts. See [test-fixtures/readme.md](test-fixtures/readme.md) for the results and for running the script without Guardian.

| Check | Result |
|---|---|
| Guardian `ToolValidator` (policy-service, v3.8.0) on the bundle | valid |
| Excel workbook written by Guardian's exporter and re-imported by Guardian's importer | identical schemas |
| Script extracted from the bundle and run in a replica of Guardian's script sandbox | result equals the expected file and validates against the schema |
| Hand-calculated unit tests of each rule | all pass |
| Independent Python implementation written from the tool text | agrees on all compared values |
| Spreadsheet implementation with live formulas (in `RECH-v5.0-reference-calculation.xlsx` of the RECH folder), one row per household, recalculated with LibreOffice | agrees on all compared values |

## Known limitations

- **Raw traces are processed before submission.** The running-median filter, drop detection, event matching and orphan-event classification of Annex B.7 act on per-minute scale and sensor data. The tool starts from household-level results and records the declarations needed to audit that processing.
- **Methodology interpretation.** Where the tool text is open (SAM_avg,p, how the 90/10 rule is applied to several fuels, the bounds, seasons, fuel provided to households), what is implemented follows the decisions of the methodology developer and is described in the comments of the calculation script (`calculation/`).

## References

- Gold Standard, *Methodology Tool 07 – Digital Stove Monitoring, Analysis and Reporting Tool (D-SMART)*, GS4GG PAA MT400-07, Version 1.0, 05/05/2026.
- Gold Standard, *Reduced Emissions from Cooking and Heating (RECH)*, GS4GG PAA M400-08, Version 5.0, 05/05/2026.
- This tool, the RECH v5.0 policy, the other tools and their reference documents: https://github.com/Climate-Solutions/RECH_v5-Tool7
