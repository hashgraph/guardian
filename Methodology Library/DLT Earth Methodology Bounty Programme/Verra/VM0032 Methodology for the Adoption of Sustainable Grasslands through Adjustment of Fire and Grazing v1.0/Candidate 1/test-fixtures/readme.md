# Test fixtures — four hand-worked VM0032 cases

Four synthetic cases that between them cover both soil carbon approaches, all
three fire options, burning and woody plants, displaced livestock and market
leakage, both uncertainty routes, and the deduction above 30% uncertainty
(Eq. 53). The numbers are made up but physically plausible; every expected value
was worked by hand from VM0032's equations, case by case, separately from the
policy's code. Each fixture's `_working` field shows the arithmetic.

## Headline numbers

| Case | Soil carbon | Fire | Burning / woody plants | Livestock cut | Uncertainty | Years | R_Y (tCO2e) | VCUs |
|---|---|---|---|---|---|---:|---:|---:|
| `measured-fire-decrease-two-strata` | measured | decrease | calculated / monitored | no | error propagation | 2 | 10,608.8858 | 10608 |
| `measured-grazing-livestock-cut` | measured | none | excluded / excluded | yes | error propagation | 2 | 4,008.7059 | 4008 |
| `measured-uncertainty-deduction` | measured | none | excluded / excluded | no | monte carlo | 1 | 390.0343 | 390 |
| `modeled-fire-increase-monte-carlo` | modeled | increase | calculated / monitored | no | monte carlo | 1 | 2,860.5348 | 2860 |

VCUs are R_Y rounded down (`vcu_issuable`), all minted. Each case records a 20% non-permanence risk rating, and `run-fixture.js` prints the buffer credits it reports. The cases are synthetic.

## What a fixture holds

Each file is the **Monitoring Report** a proponent submits, in the form's own
shape, with its validated **Project Description** in `_sources` — exactly what
the policy's `calculate_report_fields` block receives in Guardian:

| Field | What it is |
|---|---|
| `_label` | What the case exercises |
| `_working` | The hand calculation of the expected values |
| `_expected` | The values worked by hand: BEM, the year-1 components (PEM_t, PRS_t, PER_t, UT_t, …), R_t and R_Y |
| `_sources[0]` | The Project Description: method options, baseline tables, the 19 applicability confirmations, and the values the baseline math block writes (BEM, UBEM, per-category values) |
| everything else | The report's monitoring data: animal years, stratum years, station monitoring, station years, leakage inputs, Monte Carlo results |

The report's `ref` is the project's credentialSubject id; Guardian sets both when
the documents are submitted through the forms.

## Run a fixture (no Guardian instance needed)

```bash
node run-fixture.js measured-grazing-livestock-cut.json
```

The helper reads `calculate_report_fields` straight out of
`../VM0032-v1.0.policy`, runs it on the fixture with the project as its source,
applies the crediting math block's formulas (Eq. 21, 53, 54 and the whole-VCU
amount), and prints each year and R_Y next to the hand-worked value:

```text
Case:     Synthetic: measured SOC, grazing only, livestock cut, error propagation, 2 years
Project:  VCS-DEV-measured-grazing-liv  (options: measured, none, excluded, excluded, yes, error_propagation)
Baseline: BEM 91.5019 tCO2e, UBEM 36.28%  (baseline math block, in the fixture)
year      PER_t      NCCS_t        LE_t     UT_t %         R_t   R_t,disc
   1    27.4506   1980.0000      8.3904      18.77   1999.0602  1999.0602
   2    33.6458   1980.0000      4.0000      18.86   2009.6458  2009.6458
-----------
R_Y      = 4008.7059 tCO2e   (worked by hand: 4008.7059)
VCUs     = 4008
```

It exits with status 2 if R_Y differs from the hand-worked value.

## Run a fixture inside Guardian

Use the requests in [`../test-curls/`](../test-curls/): `01-project-<case>.txt`
submits the case's Project Description, `02-report-<case>.txt` its Monitoring
Report once the project is validated. Guardian's own math blocks then compute
BEM and UBEM on the project, and R_t, R_Y and `vcu_issuable` on the report.
