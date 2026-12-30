# VMR0017 v4.12.0 — Test Data and Local Guardian 3.8.1 Verification Evidence

All results below were obtained from a fresh import of `VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy` (v4.12.0) on **local Guardian 3.8.1** (Hedera testnet dry-run; not a mainnet transaction).

- **Dry-run validation:** `isValid: true`, 0 errors.
- **Integrity replay:** `records/vmr0017-v4.12.0-integrity.record` replayed at **100%** (5/5 steps, 0 errors).

## 1. Roles and VVB Assignment Isolation

| User | Role | Observed Visibility |
| --- | --- | --- |
| Administrator | Standard Registry (`OWNER`) | Profiles, projects, monitoring reports, validation/verification reports, VPs |
| Virtual User 1 | Project Participant | Own project and own monitoring reports |
| Virtual User 2 (VVB1) | VVB | Empty before assignment; sees project (1) and report (1) after assignment |
| Virtual User 3 (VVB2) | VVB | Empty (0) before and after assignment to VVB1 |

## 2. API-Verified Calculation Matrix (10 Cases)

| Case | Description & Key Inputs | EG_PJ (MWh) | w_OM / w_BM | EF_CM | BE_y (t) | PE_y (t) | LE_y (t) | ER_y (t) | Applicable |
| --- | --- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | :---: |
| 1. Locked Rehab | Hydro rehab, `EG_fac=60,000`, `EG_hist=45,000`, `sigma=3,000`, `EF_OM=EF_BM=0.62`, CP1, LDC, 12 MW | 12,000 | 0.4 / 0.6 | 0.620 | 7,440.000 | 0 | 252.000 | **7,188** | 1 |
| 2. CSV `tableEg` | Same rehab case with `EG_fac=0`, `m1..m12=0`, `field140` CSV 12 rows x 5,000 MWh | 12,000 | 0.4 / 0.6 | 0.620 | 7,440.000 | 0 | 252.000 | **7,188** | 1 |
| 3. CSV `fuelSum`+`releaseSum` | Rehab + `cofireflag=1`, `field196` CSV `tco2=100`, `field197` CSV `mass_kg=50`, `gwpfss=2000` | 12,000 | 0.4 / 0.6 | 0.620 | 7,440.000 | 200 | 252.000 | **6,988** | 1 |
| 4. Greenfield Hydro | `EG=50,000`, `EF_OM=0.8`, `EF_BM=0.5`, CP1 (VT0011 0.4/0.6 weights) | 50,000 | 0.4 / 0.6 | 0.620 | 31,000.000 | 0 | 1,050.000 | **29,950** | 1 |
| 5. Flash Geothermal | `w_CO2=0.01`, `w_CH4=0.0005`, `M_steam=500,000` (AR5 `GWP_CH4=28` -> `PE_GP=12,000`) | 50,000 | 0.4 / 0.6 | 0.620 | 31,000.000 | 12,000 | 1,850.000 | **17,150** | 1 |
| 6A. BESS (VT0011 Case 2) | `EC_BESS=500` (1%), `TDL=0.20`, `EF_OM=0.9`, `EF_BM=0.4` -> `PE_BESS=540` | 50,000 | 0.4 / 0.6 | 0.600 | 30,000.000 | 540 | 1,050.000 | **28,410** | 1 |
| 6B. BESS 2% Cap | `EC_BESS=1,500` (3% > 2%), `TDL=0.20`, `EF_OM=0.9` -> blocked | 50,000 | 0.4 / 0.6 | 0.600 | 30,000.000 | 1,620 | 1,050.000 | **0** | 1 |
| 7. Reservoir `PD <= 4` | 12 MW / 4 km^2 -> `PD = 3 W/m^2 <= 4` -> blocked | 50,000 | 0.4 / 0.6 | 0.620 | 31,000.000 | 0 | 1,050.000 | **0** | 0 |
| 8. Capacity Addition | Eq. 20 shared meter: `capAdd=5`, `capEx=10`, `EG=30,000` | 10,000 | 0.4 / 0.6 | 0.620 | 6,200.000 | 0 | 210.000 | **5,990** | 1 |
| 10. Real Verra Registry Hydro (Labelled Comparison) | Public Verra Registry ACM0002 Hydropower MR (`FileID=78157`): 96 MW, 1.21 km^2 (`PD=79.34 > 10`), `EG=290,997 MWh`, `EF_CM=0.616` | 290,997 | 0.4 / 0.6 | 0.616 | 179,254.152 | 0 | 6,110.937 | **0** | 0 |

*Note on Case 10 (Real Verra Registry Comparison):* The published ACM0002 monitoring report (`registry.verra.org`, `FileID=78157`) reports `BE_y = 179,252 tCO2` (rounded from `290,997 * 0.616 = 179,254.152`), `PE_HP = 0` (`PD = 79.34 W/m^2 > 10`), and `LE_y = 0`. Running those exact public figures through VMR0017 v1.0 reproduces `BE_y = 179,254.152`, `PE_HP = 0`, adds VMR0017 embodied leakage `LE_y = 6,110.937 tCO2e`, and sets `applicable = 0` / `ER_y = 0` because VMR0017 Table 1 restricts hydropower projects to `<= 15 MW`.

## 3. End-to-End Minting and Gating Evidence (7,188 t)

1. **VVB Confirmation:** VVB1 confirmed `field94 = 1`, `field95 = 7,188` -> `field96 (mintGate) = 7,188`.
2. **Pre-Verification-Report Gating:** Standard Registry clicked Approve before a Verification Report was submitted -> VP count remained **0**.
3. **Positive Verification Report & Mint:** After VVB1 submitted the VCS v5.0A Verification Report (`ERverified = 7,188`, `verificationConclusion = "Positive"`), Standard Registry clicked Approve -> Report status became **Approved**, and `vp_grid` recorded **1 Verifiable Presentation with amount 7,188** (screenshot: [`docs/ui/12-v412-vp-7188.png`](./ui/12-v412-vp-7188.png)).
