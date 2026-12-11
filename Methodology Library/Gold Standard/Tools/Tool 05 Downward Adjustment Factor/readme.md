# Gold Standard Methodology Tool 05 – Downward Adjustment Factor Determination

Guardian tool for **GS4GG PAA MT400-05, "Downward Adjustment Factor Determination", Version 1.0** (published 22/12/2025).

Status: **candidate**. The bundle passes Guardian's tool validator and its calculation is verified against hand calculations and an independent implementation. It is published on Hedera testnet; the message timestamp a policy can reference is given under [Using the tool in a policy](#using-the-tool-in-a-policy).

## What is in this folder

```
Tool 05 Downward Adjustment Factor/
├── Tool 05 Downward Adjustment Factor.tool   ← import this into Guardian (Tools → Import)
├── Tool-05-DAF-schemas.xlsx                  ← the tool schemas in Guardian's Excel schema format
├── policy.yml                                ← Methodology Library manifest
├── readme.md
├── calculation/calc_tool_05_daf.js           ← the script embedded in the tool, readable
└── test-fixtures/                            ← three cases with expected results, and a runner
```

## What the tool does

The Downward Adjustment Factor (DAF) sets the crediting baseline of a Gold Standard activity below business as usual. Tool 05 gives the factor of a host country and the way it is applied to the baseline. A methodology says which of its results the factor applies to; the tool does not calculate emission reductions.

| Output | Rule | Tool 05 |
|---|---|---|
| Table values of the host country: net-zero year and status, country DAF, ambition floor, default DAF | Default values of the application period 1 January 2026 to 31 December 2030, for 199 countries | Table 3, Section 6.2 |
| Country DAF `country_daf` | DAF_NetZero = 1 / (Y_NetZero − 2021) | Eq. 1 |
| Ambition floor `comparison_group_average_daf` | Σ(DAF_x × GHG_x) / Σ GHG_x over the comparison group | Eq. 2 |
| Applicable DAF `daf`, with its basis `daf_basis` | The higher of the country DAF and the ambition floor; the floor alone without a net-zero target; the Absolute DAF Floor of 1.25% without a comparison group | Step 7, Table 2 |
| DAF of each calendar year and adjusted baseline | BE_adjusted = BE_unc,y × (1 − DAF) for emission reductions; BR_adjusted = BR_unc,y × (1 + DAF) for removals | Eq. 3, Eq. 4 |

The factor is determined in one of three ways:

- **Default value.** The default DAF of Table 3 for the host country. A country that is not in the table has no comparison group there and takes the Absolute DAF Floor (Step 7.b).
- **Calculated.** The procedure of Section 5: the net-zero target year of the host country, if it has one, and the countries of its comparison group with their target years and their GHG emissions of the reference year. Under the sectoral approach the net-zero year of the sector is entered as well; the sectoral DAF is accepted only if it is not below the result from the national target (Section 5.1.1.b). A result below the default of Table 3 raises a warning (Section 6.2.1.b).
- **Approved alternative.** A factor approved for the methodology, or the mechanism of a PACM methodology, with its reference (Sections 6.4 and 4.1.2.b). A value below what the tool gives raises a warning (Section 6.4.1.b).

Rules applied on the way:

- **Sectors with the Absolute DAF Floor (Step 7.c).** Land Use and Forestry removals, engineered removals, agriculture and blue carbon take 1.25%, unless the methodology directs otherwise.
- **Application period (Section 6.2).** No factor is applied to a year before 2026. The default values end in 2030; for a later year the tool reports an error, because the values of 2031 to 2035 come with the next version (Section 6.3.1).
- **Fixed factor (Section 6.1.1).** The same factor applies to every year of the application period, whatever the start or the length of the crediting period.

## Structure

```
tool  (input event: input_tool_05_daf, output event: output_tool_05_daf, variable: Role)
 ├─ extractDataBlock  get   – finds every "Tool 05 Downward Adjustment Factor" document embedded in the incoming document
 ├─ customLogicBlock        – calculates and writes the results into the same documents
 └─ extractDataBlock  set   – puts them back in place
```

| Schema | Content |
|---|---|
| Tool 05 Downward Adjustment Factor | Host country, type of activity, how the factor is determined, the years; table values and results |
| Tool 05 Comparison Group Country | A country of the comparison group: net-zero target year, GHG emissions, its DAF |
| Tool 05 Calendar Year | A year with its baseline before the adjustment; the factor applied and the adjusted baseline |

The host country is chosen from the 199 countries of Table 3, spelled as in the tool, or as "other country".

## Using the tool in a policy

<!-- publication:begin -->
The tool is published on Hedera testnet as version 1.0.0: message timestamp `1796915948.256324104`, tool topic `0.0.11820997`. To import that publication, choose *Tools → Import → From IPFS* and enter the timestamp.
<!-- publication:end -->

1. Import and publish the tool as a Standard Registry. Guardian assigns it a message identifier.
2. In the parent policy schema, add a field of type "Tool 05 Downward Adjustment Factor".
3. In the policy, add a tool block that references the published tool, bind its `Role` variable, and wire it between the block that saves the submitted document and the parent calculation: `RunEvent → input_tool_05_daf`, `output_tool_05_daf → RunEvent`.
4. In the parent calculation, read `daf`, or the `daf` of each year.

The RECH v5.0 policy in this library does not embed this document. RECH takes the default value by host country and calendar year (RECH Section 7.4.6.1), so its calculation uses the same table and the same function directly: each vintage row of a design document or monitoring report shows the tool value, the factor applied and its basis.

## Test data and verification

`test-fixtures/` holds three cases: a default value with years before and inside the application period, the procedure of Section 5 with a comparison group of four countries, and a removal activity in a sector with the Absolute DAF Floor. The baseline quantities and the comparison group are invented; the table values are those of the tool. See [test-fixtures/readme.md](test-fixtures/readme.md).

| Check | Result |
|---|---|
| Guardian `ToolValidator` (policy-service, v3.8.0) on the bundle | valid |
| Excel workbook written by Guardian's exporter and re-imported by Guardian's importer | identical schemas |
| Script extracted from the bundle and run in a replica of Guardian's script sandbox | results equal the expected files and validate against the schema |
| Table 3: every row checked against Eq. 1 and Step 7 | consistent, with the exceptions listed below |
| Hand-calculated unit tests of each rule | all pass |
| Independent Python implementation written from the tool text, with its own extraction of Table 3 | agrees on all compared values |
| Spreadsheet implementation with live formulas (in `RECH-v5.0-reference-calculation.xlsx` of the RECH folder), recalculated with LibreOffice | agrees on all compared values |

## Known limitations

- **Table 3 is implemented as printed.** The default of the Russian Federation is printed as 2.56% although its ambition floor is 3.45%; Step 7 would give 3.45%. Guyana, which has declared net zero achieved, has the default of 1.25% like the other countries with that status, while its ambition floor column holds 2.56%. For eight countries the basis column reads "Ambition Floor" although the country DAF is not lower. The printed default values are used in every case.
- **Selection of the comparison group.** Annex 01 selects the comparison countries from development tier, economic structure and climate vulnerability. This is done before entry; the tool takes the selected countries.
- **Values after 2030.** They need a new version of this tool.

## References

- Gold Standard, *Methodology Tool 05 – Downward Adjustment Factor Determination*, GS4GG PAA MT400-05, Version 1.0, 22/12/2025.
- Gold Standard, *Reduced Emissions from Cooking and Heating (RECH)*, GS4GG PAA M400-08, Version 5.0, 05/05/2026.
- This tool, the RECH v5.0 policy, the other tools and their reference documents: https://github.com/Climate-Solutions/RECH_v5-Tool7
