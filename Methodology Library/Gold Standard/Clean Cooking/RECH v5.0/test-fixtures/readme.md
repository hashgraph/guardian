# Test fixtures - RECH v5.0

**The `case-*` files are synthetic.** Their numbers were chosen to exercise the calculation paths and do not come from a real activity. The Downward Adjustment Factors are those of GS4GG Tool 05 for the host country named in each case; the country is named only to take a factor from the tool. The fNRB values are placeholders, not MoFuSS values.

**The `real-*` files are built from public documents of real Gold Standard projects**, certified under older methodologies. The projects are not named: titles, identifiers, developers, product names and localities were replaced by neutral descriptions. What those documents do not hold (Hawthorne option, embodied emissions, household-level KPT records and more) is filled with stated assumptions, so the results test the calculator on realistic data and are **not a re-assessment of the projects**. The status of every value (reported, derived or assumed) and the open questions are in `docs/real-project-fixtures.md` of the repository.

Each case has an `*.input.json` (the document as submitted, without Guardian's envelope fields) and an `*.expected.json` (the same document after the calculation script). The expected files were checked against hand calculations, an independent Python implementation and, for the synthetic cases, a spreadsheet with live formulas.

## Cases

| File | Covers | BE_y | AE_y | LE_y | HE_ind | ER_y | Issuable |
|---|---|---:|---:|---:|---:|---:|---:|
| `case-1-type-a-wood-usage-survey.design` | Type A, Baseline Option A (B-KPT), positive list, three-year ex-ante forecast | | | | | ex-ante 2027: 2448.8085; 2028: 7240.0378; 2029: 9298.871 | |
| `case-1-type-a-wood-usage-survey.monitoring` | Type A, Baseline Option A, usage survey, Hawthorne default, 2% market leakage, upfront embodied emissions | 16097.2867 | 10145.4491 | 289.0368 | 0.9 | 5067.6171 | 5067 |
| `case-2-type-c-charcoal-cap-batches.monitoring` | Type C fuel switch over two vintages (2028 and 2029): charcoal baseline above the cap, lower bound, consistency adjustment, batches, usage cohorts by year, Hawthorne Option 2, leakage Option 3, amortized embodied emissions | 106152.1686 | 23734.3323 | 109.2 | 0.90625 | 74581.9641 | 74581 |
| `case-3-type-b-suppressed-demand.monitoring` | Type B, suppressed demand (Option C, MSL), micro scale, 2030 vintage, de minimis market leakage; B-KPT with households provided with fuel (20% discount); P-KPT in two seasons, weighted by days, with a significant difference between them | 4679.754 | 2738.3021 | 0 | 0.75 | 1456.0889 | 1456 |
| `case-4-dsmart-full-application.monitoring` | Tool 07 D-SMART full application: household-level dKPT records, two fuels (mixed baseline), 90/10 on useful energy with the households as the sample (ratio estimator of Eq. 2), digital usage rate without cap, Hawthorne exemption | 10182.6879 | 7486.1132 | 101.5315 | 1 | 2595.0432 | 2595 |
| `real-1-india-rural-wood.design` | India, rural firewood (real project, names changed): two stoves per household, small scale, positive list for a lower-middle-income country, six forecast years | | | | | ex-ante 2023: 20685.9005; 2024: 49541.0145; 2025: 49744.7276; 2026: 48262.4963; 2027: 48262.4963; 2028: 2369.5503 | |
| `real-1-india-rural-wood.monitoring` | India, rural firewood (real project, names changed): Baseline KPT of 50 households, usage by census, two vintages (2023 and 2024) | 50438.206 | 15317.1528 | 974.4211 | 0.9 | 30634.5268 | 30633 |
| `real-2-mongolia-coal-heating.monitoring` | Mongolia, coal heating (real project, names changed): coal space-heating stoves, fossil fuel in baseline and activity, four scenario pairs, seasonal use, Project KPT in two seasons weighted by days, space heating above the cap on request, 240 days of use per year, three vintages (2020 to 2022) | 229697.9096 | 98370.8934 | 0 | 0.9 | 118194.3146 | 118193 |
| `real-3-uganda-charcoal-commercial.monitoring` | Uganda, charcoal (real project, names changed): charcoal with the project's own emission factors, households and commercial kitchens, Project KPT missing 90/10 (upper bound), KPT samples below 50, two vintages (2017 and 2018) | 1620473.0172 | 828678.5384 | 16053.4386 | 0.9 | 696561.5923 | 696561 |
| `real-4-ghana-charcoal-renewal.design` | Ghana, urban charcoal (real project, names changed): third crediting period with the renewal fallback, four scenario pairs, combustion-only charcoal factors, activity-specific additionality, six forecast years | | | | | ex-ante 2022: 290234.2062; 2023: 535027.6992; 2024: 536493.5194; 2025: 535027.6992; 2026: 492656.0209; 2027: 225406.9991 | |
| `real-5-uganda-micro-default-baseline.monitoring` | Uganda, micro scale (real project, names changed): micro scale, default baseline (Option B), usage by four age cohorts with small samples and rates above the cap | 10823.8278 | 4314.5772 | 132.514 | 0.9 | 5725.8116 | 5724 |

Emissions in tCO2e.

## Real projects: reported and calculated

| File | Reported by the project | This calculator (V5.0, with assumptions) | Why they differ |
|---|---|---|---|
| `real-1-india-rural-wood.design` | Ex-ante 56,471 tCO2e per full year with 18,000 households (design document) | ex-ante 2023: 20685.9005; 2024: 49541.0145; 2025: 49744.7276; 2026: 48262.4963; 2027: 48262.4963; 2028: 2369.5503 | Hawthorne default 0.90, 2% market leakage and embodied emissions, none of which existed in TPDDTEC v4 |
| `real-1-india-rural-wood.monitoring` | Certified 30,555 tCO2e for 20/01/2023 - 31/07/2024 (2023: 17,550; 2024: 13,005) | 30634.5268 tCO2e, issuable 30633 (2023: 17513.9086; 2024: 13120.6182) | Close by coincidence: the certified figure is about 14% below what the inputs printed in the verification report give, and V5.0 deducts about as much (Hawthorne 0.90, 2% leakage, embodied emissions) |
| `real-2-mongolia-coal-heating.monitoring` | 131,313 tCO2e for 06/04/2020 - 05/04/2022 (2020: 48,568; 2021: 65,657; 2022: 17,089) | 118194.3146 tCO2e, issuable 118193 (2020: 36281.207; 2021: 59019.1381; 2022: 22893.9696) | Hawthorne default 0.90 (131,313 x 0.9 = 118,182). The baseline is far above the cap of Section 7.4.2.3; the case asks that the cap is not applied to space heating. Without that request nothing would be issuable |
| `real-3-uganda-charcoal-commercial.monitoring` | 769,535 tCO2e for 01/10/2017 - 30/09/2018 (2017: 194,105; 2018: 575,430) | 696561.5923 tCO2e, issuable 696561 (2017: 175695.4599; 2018: 520866.1324) | Hawthorne default 0.90, 2% market leakage and embodied emissions; the upper bound for the commercial Project KPT was applied by the project as well |
| `real-4-ghana-charcoal-renewal.design` | No V5.0 design exists. For scale: 683,663 credits issued for vintage 2021 (registry) | ex-ante 2022: 290234.2062; 2023: 535027.6992; 2024: 536493.5194; 2025: 535027.6992; 2026: 492656.0209; 2027: 225406.9991 | Not comparable: the fleet and usage of 2017-2019 are assumed to continue; baseline less 5% (renewal fallback), Hawthorne 0.90, 2% leakage |
| `real-5-uganda-micro-default-baseline.monitoring` | 8,753 tCO2e for 01/10/2023 - 30/09/2024 | 5725.8116 tCO2e, issuable 5724 (2023: 1439.8605; 2024: 4285.9511) | Default baseline less 5%, usage capped at 0.90, Hawthorne 0.90, 2% leakage, and a lower non-CO2 factor for wood than the simplified methodology (9.46 tCO2e/TJ against 0.53 tCO2e per tonne) |

## Run a fixture without Guardian

The calculation scripts in `../calculation/` are exactly the expressions embedded in the bundle. `run-fixture.js` executes one of them in an isolated context like Guardian's customLogicBlock and compares the result with the expected file. Node.js 18 or later, no dependencies.

```bash
node run-fixture.js ../calculation/calculate_report_fields.js case-1-type-a-wood-usage-survey.monitoring.input.json
```

```bash
node run-fixture.js ../calculation/calculate_project_fields.js case-1-type-a-wood-usage-survey.design.input.json
```

Add `--json` to print the complete calculated document.

## Run a fixture in Guardian

1. Import `../RECH-v5.0.policy` and start a dry run.
2. As a VVB, register; as the Standard Registry, approve the VVB.
3. As a Project Proponent, create a design document with the content of a `.design.input.json` file (the form accepts the values field by field; through the API, post the JSON as the document of the `add_project_bnt` block).
4. Have it listed, validated and approved, then add a monitoring report from the project row with the content of a `.monitoring.input.json` file (block `add_report_bnt`).
5. Compare the saved document with the `.expected.json` file.
