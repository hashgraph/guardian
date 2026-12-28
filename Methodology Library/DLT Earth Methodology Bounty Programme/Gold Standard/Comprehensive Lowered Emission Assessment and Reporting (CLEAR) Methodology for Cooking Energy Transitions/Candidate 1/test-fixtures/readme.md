# Test fixtures — seven hand-worked CLEAR cases

Seven synthetic cases that between them cover both CTEC baseline options,
tracked and KPT project emissions, the downward adjustment in its first and
second crediting year, grid and off-grid electricity for CTEC and non-CTEC
projects (Eq. 11 included), the non-CTEC global default baseline, and both Hawthorne options. The numbers are made up but plausible;
every expected value was worked by hand from CLEAR's equations, case by case,
separately from the policy's code.

## Headline numbers

| Case | Options | BE_y (tCO2e) | PE_y (tCO2e) | ER_y (tCO2e) |
|---|---|---:|---:|---:|
| `ctec-back-calculation-lpg` | project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=none, downward_adjustment=not_required | 344.4800 | 142.5400 | 191.8430 |
| `ctec-downward-adjustment-year-1` | project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=none, downward_adjustment=required | 344.4800 | 142.5400 | 159.1174 |
| `ctec-downward-adjustment-year-2` | project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=none, downward_adjustment=required | 344.4800 | 142.5400 | 156.1721 |
| `ctec-kpt-grid-electric` | project_type=ctec, ctec_baseline=kpt, ctec_project=kpt, electricity=grid, downward_adjustment=not_required | 775.0800 | 543.9049 | 226.5516 |
| `ctec-tracked-offgrid-electric` | project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=offgrid, downward_adjustment=not_required | 620.0640 | 100.0000 | 494.0608 |
| `non-ctec-electric-survey-only` | project_type=non_ctec, non_ctec_baseline=global_default, hawthorne=kpt_and_survey_only, electricity=both | 14.4857 | 4.4610 | 9.0223 |
| `non-ctec-kpt-hawthorne` | project_type=non_ctec, non_ctec_baseline=kpt, hawthorne=usage_monitoring, electricity=none | 2,325.2400 | 1,550.1600 | 775.0800 |

The cases are synthetic. BE_y is before the downward adjustment where it applies.

## What a fixture holds

Each file is one emission reduction document as the policy's `pp_er_calcs`
block takes it: the method options, `baseline_fuels`, `project_fuels`,
`offgrid_sources` where electricity is off-grid, and the household and
electricity data, with every energy in TJ. `_label` says what the case
exercises and `_expected` holds the values worked by hand.

Project fuel rows give the tracked energy per household (`tec_proj_j_h_y`);
the form takes their sum (`tec_proj_j_y`, Eq. 8), which the calculation accepts
too, so the requests in [`../test-curls/`](../test-curls/) carry the sum.

## Run a fixture (no Guardian instance needed)

```bash
node run-fixture.js ctec-back-calculation-lpg.json
```

The helper reads `pp_er_calcs` straight out of `../CLEAR-Aug2025.policy`, runs
it on the fixture, and prints BE_y, PE_y and ER_y next to the hand-worked
values:

```text
Case:    Synthetic: CTEC, back-calculation baseline, tracked LPG, no electricity
Options: project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=none, downward_adjustment=not_required
-----------
BE_y    = 344.4800 tCO2e   (worked by hand: 344.4800)
PE_y    = 142.5400 tCO2e   (worked by hand: 142.5400)
ER_y    = 191.8430 tCO2e   (worked by hand: 191.8430)
```

It exits with status 2 if ER_y differs from the hand-worked value.

## Run a fixture inside Guardian

Send the matching request in [`../test-curls/`](../test-curls/) to the emission
reduction form; the saved document carries the same BE_y, PE_y and ER_y.
