# VMR0017 / ACM0002 — resubmission v4.7.0

Guardian policy for Verra VMR0017 v1.0 used with CDM ACM0002 v22.0. Grid-connected renewable electricity. Not the VMR0015 drinking-water methodology.

The project, monitoring, validation and verification forms are the VCS v5.0A templates. Methodology inputs sit on the monitoring report. The engine writes the results. It does not ask the user to type EG_PJ, the combined margin, or the emission reductions.

## Review case (Managed Guardian Service)

Policy dry-run `6b30e792f9e2b612209fd8af`, valid, 0 errors.

Hydro rehabilitation: EG_facility 60,000 MWh, EG_historical 45,000 MWh, sigma 3,000 MWh, report year 2030, DATE_BaselineRetrofit 2035, EF_OM = EF_BM = 0.62.

The saved monitoring report on MGS:

| Field | Result |
| --- | --- |
| w_OM / w_BM | 0.4 / 0.6 |
| EF_CM | 0.62 |
| EG_PJ | 12,000 MWh |
| Baseline emissions | 7,440 t |
| Leakage (hydro embodied 21) | 252 t |
| Emission reductions | 7,188 t |
| Mint quantity after VVB confirmation | 7,188 |

VVB confirmation set the conclusion and the confirmed figure to 7,188. Verification set the report to Verified. Registry approval minted.

Mint evidence on the same dry-run: document type `mint`, tag `mintToken`, token `VCU VMR0017` (`57183fc9-4a85-4a83-a2d3-4912730c1734`), amount `7188`, message `1798367263.181000000`. This is a Managed Guardian dry-run, not a mainnet transaction.

Viewer: https://guardianservice.app/policy-viewer/6b30e792f9e2b612209fd8af

`python3 -m unittest test_engine.py` — 27 tests, including this rehabilitation case, the hydro weight case, the flash-steam GWP case, BESS at 540 t, power density at or below 4 W/m2, and an overlapping period that does not issue.

## What v4.7 changes

- EG_PJ for rehabilitation is EG_facility minus the historical mean and sigma until DATE_BaselineRetrofit, and not below zero. The positive-part uses a cases expression, not `\max`, which this Guardian build does not evaluate.
- Formulas run only after the variables they use. The previous order left EG_PJ as the symbol `incr`, so the reductions stayed blank and nothing could mint.
- CH4 GWP is the read-only constant 28.
- w_OM and w_BM are computed (VT0011). Hydro in the first crediting period is 0.4 / 0.6.
- BESS and PSP charging use EF_OM. Charging above 2 percent of generation issues nothing.
- Reservoir power density at or below 4 W/m2 does not issue unless the integrated-project rule is met. Eq. 8 accepts up to eight plants.
- EF_Res is 100. EF_embodied is selected from the technology (hydro 21). An override is only for a technology that is not in the table.

## Roles

Project Participant, VVB, Standard Registry. The policy owner can perform the registry actions in dry-run. The participant submits the VCS project description and the monitoring report. The VVB submits the VCS validation report and confirms the calculated reductions before verification. The registry approval is what mints, and only when the mint quantity is greater than zero.

## Files

- `VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy` — version 4.7.0
- `policy-manifest.yml`
- `Schemas of VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).xlsx`
