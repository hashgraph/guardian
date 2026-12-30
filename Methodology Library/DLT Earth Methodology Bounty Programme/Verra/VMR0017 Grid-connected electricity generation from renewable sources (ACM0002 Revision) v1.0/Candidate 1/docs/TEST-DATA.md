# VMR0017 Test Data, Real Registry Comparison & Verification Evidence

The runs in sections 1 to 4 were executed on fresh imports of the v5.0A policy `VMR0017_v4.12.0_VCS-v5.0A.policy` (`v4.12.0`) on local Guardian 3.8.1 (Hedera testnet). Section 5 covers the published v5.0B policy `VMR0017_v4.12.1_VCS-v5.0B.policy` (`v4.12.1`).

## 1. Real Registered Verra VCS Project Test Run (VCS 1774 — Bokhol Solar PV, Senegal)

> **Label:** This is a **test run on public Verra Registry data** to verify VMR0017 v1.0 policy execution end-to-end; it is **not an issuance claim**.

No project is currently registered under VMR0017 v1.0 itself on the Verra Registry. **VCS 1774** (*Grid-connected Solar PV project in Bokhol*, Proponent: Senergy 2 SAS) is a registered **ACM0002 v16** greenfield Solar PV project (**20.03 MW**) in **Senegal** (a UN Least Developed Country), which falls directly within VMR0017 v1.0 Table 1 applicability.

- **Registry page:** https://registry.verra.org/app/projectDetail/VCS/1774
- **Public source documents:** PD (`FileID=25796`), 7th Monitoring Report MR7 `01 Jan 2024 – 31 Dec 2024` (`FileID=137663`), 7th Verification Report (`FileID=137664`, verifier: 4K Earth Science Private Limited), and fixed crediting-period `EF_grid,CM,y = 0.6798 tCO2/MWh` (`FileID=90261`).

| Metric | Published Verra Registry (ACM0002 v16, MR7 2024) | VMR0017 v4.12.0 Local Guardian Run | Delta & Explanation |
| --- | ---: | ---: | --- |
| Net electricity to grid (`EG_PJ,y`) | 40,808 MWh | 40,808 MWh | Identical input |
| Grid emission factor (`EF_grid,CM,y`) | 0.6798 tCO2/MWh | 0.6798 tCO2/MWh (`w_OM=1, w_BM=0`, LDC) | Identical fixed CM factor |
| Baseline emissions (`BE_y`) | 27,741 tCO2e (rounded) | 27,741.2784 tCO2e | +0.2784 tCO2e (unrounded float vs integer rounding) |
| Project emissions (`PE_y`) | 0 tCO2e | 0 tCO2e | Identical |
| Leakage emissions (`LE_y`) | 0 tCO2e | 1,754.744 tCO2e | +1,754.744 tCO2e: **VMR0017 s9.1 EF_embodied table embodied emissions for Solar PV (`43 kgCO2e/MWh`)**, absent in ACM0002 v16 |
| Net Emission Reductions (`ER_y`) | 27,741 tCO2e | 25,986.5344 tCO2e | -1,754.4656 tCO2e (fully explained by VMR0017 s9.1 EF_embodied table leakage + 0.2784 rounding) |
| Applicability (`applicable`) | Eligible (ACM0002) | `1` (Eligible under VMR0017 Table 1) | Senegal UN LDC, greenfield Solar PV |
| Minted VP / Token amount | 27,741 VCUs (issued) | **25,986** (VP `6b3539a732cc542949c5e283`) | Integer token truncation of `25,986.5344` |

## 2. Locked Rehabilitation Case & Full Calculation Matrix

| Case | Scenario & Key Inputs | Observed Guardian API Output |
| --- | --- | --- |
| 1 (Locked Rehab) | Hydro 12 MW, Rehab, `EG_fac=60,000`, `EG_hist=45,000`, `sigma=3,000`, `EF_CM=0.62`, CP1 | `EG_PJ=12,000`, `w_OM=0.4`, `w_BM=0.6`, `BE=7,440`, `PE=0`, `LE=252`, **`ER=7,188`**, VP minted **`7188`** (`6b35394832cc542949c5e12c`) |
| 2 (CSV `tableEg`) | `EG_fac=0`, `field140` CSV 12 rows × 5,000 MWh | `EG_PJ=12,000`, **`ER=7,188`**, `applicable=1` |
| 3 (CSV `fuelSum` + `releaseSum`) | `field196` CSV `tco2=100`, `field197` CSV `mass_kg=50`, `gwpfss=2000` | `PE=200`, **`ER=6,988`**, `applicable=1` |
| 4 (Greenfield Hydro) | `EG=50,000`, `EF_OM=0.8`, `EF_BM=0.5`, CP1 | `w_OM=0.4`, `w_BM=0.6`, `EF_CM=0.62`, `BE=31,000`, `LE=1,050`, **`ER=29,950`** |
| 5 (Flash Geothermal) | AR5 `GWP_CH4=28`, `w_CO2=0.01`, `w_CH4=0.0005`, `M_steam=500,000` | `PE=12,000`, `LE=1,850`, **`ER=17,150`** |
| 6A (BESS 1%) | VT0011 Case 2 `EF_OM=0.9`, `TDL=0.20`, 500 MWh | `PE=540`, **`ER=28,410`** |
| 6B (BESS 3% > 2% cap) | Same as 6A with 1,500 MWh | `PE=1,620`, **`ER=0`** (blocked by 2% cap) |
| 7 (Reservoir `PD=3 <= 4`) | 12 MW / 4 km^2 | `applicable=0`, **`ER=0`** (blocked) |
| 8 (Capacity addition, capacity-share apportionment) | Shared meter `capAdd=5`, `capEx=10`, `EG=30,000` | `EG_PJ=10,000`, **`ER=5,990`** |
| 9A (Item 10 Exact Duplicate) | Resubmit `20300101–20301231` after Rehab approval | **`status=REJECTED`**, `ER=0`, `mintGate=0`, no 2nd VP |
| 9B (Item 10 Partial Overlap) | Submit `20300601–20310531` after Rehab approval | **`status=REJECTED`**, `ER=0`, `mintGate=0`, no 2nd VP |
| 10 (Verra Hydro Table 1 Cap) | Public Verra ACM0002 Hydro MR (`FileID=78157`: 96 MW, 1.21 km^2, 290,997 MWh, `EF_CM=0.616`) | `BE=179,254.152`, `PE_HP=0` (`PD=79.34 > 10`), `LE=6,110.937`, **`applicable=0, ER=0`** (enforces VMR0017 Table 1 `<= 15 MW` hydro cap) |

## 3. Integrity Record & Replay

- **File:** `records/vmr0017-v4.12.0-integrity.record`
- **Result on fresh import (`6b3539b7d4d9839fac320123`):** **`total: 100`** (`index: 5, count: 5, error: null`).

## 4. UI Walkthrough Screenshots & Video

- **Walkthrough video:** `docs/ui/vmr0017-v4.12.0-walkthrough.mp4`
- **Screenshots:** `docs/ui/13-pp-projects-both.png` through `docs/ui/21-sr-trustchain-25986.png` (plus `09`–`12`).


## 5. VCS v5.0B Published Hedera Testnet Run & PP Token Recipient Verification (`v4.12.1`)

- **Policy file:** `VMR0017_v4.12.1_VCS-v5.0B.policy` (published Policy ID `6b35641b3309a3a60c2ee476`, version `4.12.1`, topic `0.0.12101485`, instance topic `0.0.12101493`, token `0.0.12101491`)
- **Date-range applicability guard (dry-run):** Pre-1-July-2027 PD (`2027-06-30`) refused by `check_pd_start_date` (`0` projects saved); post-1-July-2027 PD (`2027-07-01`) accepted (`1` project saved).
- **Published Rehab Hydro case (`MP-2027-REHAB-V50B-2`):** `EG_PJ = 12,000 MWh`, `BE = 7,440 tCO2e`, `PE = 0`, `LE = 252 tCO2e`, `ER = 7,188 tCO2e`, `applicable = 1`.
- **Mirror-node token recipient check:**
  - Token supply (`/api/v1/tokens/0.0.12101491`): `total_supply = "7188"`
  - Project Participant `0.0.12099949` (`/api/v1/accounts/0.0.12099949/tokens?token.id=0.0.12101491`): **`balance = 7188`**
  - Standard Registry treasury `0.0.12046651`: **`balance = 0`**
- **Integrity record & replay:** `records/vmr0017-v4.12.1-v5.0B-integrity.record` — **`total: 100`** (`index: 5, count: 5, error: null`).
- **Excel calculation datasets:** `methodology/VMR0017-Rehab-Case-Dataset.xlsx` and `methodology/VMR0017-VCS1774-Dataset.xlsx` reproduce every intermediate and final output (`BE`, `PE`, `LE`, `ER`, minted VCUs) with live spreadsheet formulas.
