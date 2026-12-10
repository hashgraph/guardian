# Gold Standard Methodology Tool 06 – Common Practice Analysis

Guardian tool for **GS4GG PAA MT400-06, "Common Practice Analysis", Version 1.0** (published 22/12/2025).

Status: **candidate**. The bundle passes Guardian's tool validator and its calculation is verified against hand calculations and an independent implementation. It is published on Hedera testnet; the message timestamp a policy can reference is given under [Using the tool in a policy](#using-the-tool-in-a-policy).

## What is in this folder

```
Tool 06 Common Practice Analysis/
├── Tool 06 Common Practice Analysis.tool        ← import this into Guardian (Tools → Import)
├── Tool-06-Common-Practice-schemas.xlsx         ← the tool schemas in Guardian's Excel schema format
├── policy.yml                                   ← Methodology Library manifest
├── readme.md
├── calculation/calc_tool_06_common_practice.js  ← the script embedded in the tool, readable
└── test-fixtures/                               ← four cases with expected results, and a runner
```

## What the tool does

The common practice analysis is part of the demonstration of additionality. It measures how far a technology, measure or practice has already spread in an area without carbon revenue, and compares that with a threshold.

| Output | Rule | Tool 06 |
|---|---|---|
| Common Practice Factor `common_practice_factor` | F = P_sim / P_all | Eq. 1 |
| Common Practice Threshold `common_practice_threshold`, with its basis | Specified by the methodology, or taken from the Technology Maturity Category, the approach and the classification of the area | Section 7.6, Tables 3 and 4 |
| `common_practice`, `conclusion`, `check_common_practice` | F at or above F_max: common practice, not additional. Below: not common practice | Section 6.6.1 |
| Age of the data `data_age_years`, `check_data_age` | Not older than three years before the submission for validation, unless the methodology specifies otherwise | Section 5.2.1 |

Thresholds of the tool:

| Technology Maturity Category | Stock-based, other countries | Stock-based, LDCs and SIDS | Flow-based, other countries | Flow-based, LDCs and SIDS |
|---|---:|---:|---:|---:|
| TMC-1 (Innovator / Nascent) | 2.5% | 5% | 5% | 10% |
| TMC-2 (Early Adopter) | 10% | 15% | 15% | 25% |
| TMC-3 (Early Majority – Take-off) | 16% | 25% | 25% | 35% |

The analysis rests on one of three bases:

- **Stepwise analysis (Section 6).** The activity developer enters the area, the approach, the target market P_all and the Similar Activities P_sim, with the year and the source of the data.
- **Methodology-level analysis (Section 5.3).** The methodology holds a valid analysis with F below F_max. The tool checks that the activity is within its scope and is submitted within the validity period: three years from the publication of the methodology, up to five with a justification.
- **Deemed additionality (Section 5.4).** The methodology classifies the technology as TMC-1 and the activity is small-scale or micro-scale. Same checks of scope and validity.

Rules applied on the way:

- **Carbon-financed activities (Section 5.2.2)** are left out of P_sim; the analysis needs this confirmed.
- **Low-income households or communities (Section 7.6.4)** take the thresholds of LDCs and SIDS in any country.
- **No recent data for the classification (Sections 7.6.7 and 7.6.8).** The TMC-1 threshold applies. This is not a TMC-1 classification and gives no deemed additionality.
- **Area (Section 7.2).** The host country by default; a sub-national or regional area needs a justification.
- **Flow-based approach (Section 7.5.4).** The reference period is entered: typically three years, at most five.

## Structure

```
tool  (input event: input_tool_06_common_practice, output event: output_tool_06_common_practice, variable: Role)
 ├─ extractDataBlock  get   – finds every "Tool 06 Common Practice Analysis" document embedded in the incoming document
 ├─ customLogicBlock        – calculates and writes the results into the same documents
 └─ extractDataBlock  set   – puts them back in place
```

| Schema | Content |
|---|---|
| Tool 06 Common Practice Analysis | Basis, area, approach, indicator, target market, P_all and P_sim, data, threshold inputs; results |
| Tool 06 Attribute Matrix Row | One attribute of the Attribute Matrix that identifies Similar Activities (Section 7.4) |

## Using the tool in a policy

<!-- publication:begin -->
The tool is published on Hedera testnet as version 1.0.0: message timestamp `1796915972.449717432`, tool topic `0.0.11821002`. To import that publication, choose *Tools → Import → From IPFS* and enter the timestamp.
<!-- publication:end -->

1. Import and publish the tool as a Standard Registry. Guardian assigns it a message identifier.
2. In the parent policy schema, add a field of type "Tool 06 Common Practice Analysis".
3. In the policy, add a tool block that references the published tool, bind its `Role` variable, and wire it between the block that saves the submitted document and the parent calculation: `RunEvent → input_tool_06_common_practice`, `output_tool_06_common_practice → RunEvent`.
4. In the parent calculation, read `check_common_practice`.

The RECH v5.0 policy in this library embeds the same schemas and the same calculation instead of referencing the tool, so it works without a published tool. Its design document carries the analysis in the section *Demonstration of additionality*, and the RECH calculation passes the parameters RECH prescribes (RECH Section 6.7): stock-based approach, count-based indicator, data not older than five years, a threshold of 25% for all regions and technologies, and the stepwise analysis for every activity.

## Test data and verification

`test-fixtures/` holds four invented cases: a stepwise stock-based analysis below the threshold, a flow-based one above it (common practice: the result carries a blocking error by design), a methodology-level analysis and a deemed additionality. See [test-fixtures/readme.md](test-fixtures/readme.md).

| Check | Result |
|---|---|
| Guardian `ToolValidator` (policy-service, v3.8.0) on the bundle | valid |
| Excel workbook written by Guardian's exporter and re-imported by Guardian's importer | identical schemas |
| Script extracted from the bundle and run in a replica of Guardian's script sandbox | results equal the expected files and validate against the schema |
| Hand-calculated unit tests of each rule, including the twelve thresholds | all pass |
| Independent Python implementation written from the tool text | agrees on all compared values |
| Spreadsheet implementation with live formulas (in `RECH-v5.0-reference-calculation.xlsx` of the RECH folder), recalculated with LibreOffice | agrees on all compared values |

## Known limitations

- **Requirements for methodologies (Section 7).** Defining the target market, building the Attribute Matrix and classifying the technology into a maturity category are judgements made before entry. The tool records them and calculates from their results.
- **Age of the data** is counted in calendar years: year of submission minus year of the data.

## References

- Gold Standard, *Methodology Tool 06 – Common Practice Analysis*, GS4GG PAA MT400-06, Version 1.0, 22/12/2025.
- Gold Standard, *Reduced Emissions from Cooking and Heating (RECH)*, GS4GG PAA M400-08, Version 5.0, 05/05/2026.
- This tool, the RECH v5.0 policy, the other tools and their reference documents: https://github.com/Climate-Solutions/RECH_v5-Tool7
