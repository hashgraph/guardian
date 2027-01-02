# VMR0017 Test Data, Real Registry Comparison & Verification Evidence

<a id="current-hedera-testnet-publications"></a>
## Current Hedera testnet publications

The current files are `VMR0017_v4.12.10_VCS-v5.0A.policy` and `VMR0017_v4.12.11_VCS-v5.0B.policy`. Both were executed end-to-end on local Guardian 3.8.1 and minted on Hedera testnet.

| Variant | Policy file | Policy ID | Policy topic | Instance topic | VCU token | Publish message |
| --- | --- | --- | --- | --- | --- | --- |
| VCS v5.0A | `VMR0017_v4.12.10_VCS-v5.0A.policy` | `6b38ab68250c0a7ab11db059` | [`0.0.12133448`](https://hashscan.io/testnet/topic/0.0.12133448) | [`0.0.12133473`](https://hashscan.io/testnet/topic/0.0.12133473) | [`0.0.12133472`](https://hashscan.io/testnet/token/0.0.12133472) | `1798876149.443036104` |
| VCS v5.0B | `VMR0017_v4.12.11_VCS-v5.0B.policy` | `6b38af05250c0a7ab11dc4cf` | [`0.0.12133577`](https://hashscan.io/testnet/topic/0.0.12133577) | [`0.0.12133582`](https://hashscan.io/testnet/topic/0.0.12133582) | [`0.0.12133581`](https://hashscan.io/testnet/token/0.0.12133581) | `1798876955.283261979` |

| Variant | Minted cases | Total supply (mirror node) | PP `0.0.12099949` | SR `0.0.12046651` |
| --- | --- | ---: | ---: | ---: |
| VCS v5.0A `4.12.10` | Rehabilitation hydro **7,188** + VCS 1774 **25,986** | [**33,174**](https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.12133472) | [**33,174**](https://testnet.mirrornode.hedera.com/api/v1/accounts/0.0.12099949/tokens?token.id=0.0.12133472) | 0 |
| VCS v5.0B `4.12.11` | Rehabilitation hydro **7,188** + VCS 1774 **25,986** + two carry-forward runs of **25,985** each | [**85,144**](https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.12133581) | [**85,144**](https://testnet.mirrornode.hedera.com/api/v1/accounts/0.0.12099949/tokens?token.id=0.0.12133581) | 0 |

On-chain mint results for both current policies:

- Rehabilitation hydro (EG_PJ 12,000 MWh): BE = 7,440, PE = 0, LE = 252, ER = **7,188** tCO2e; minted **7,188** VCUs on v5.0A and on v5.0B.
- VCS 1774 Bokhol Solar PV (EG_PJ 40,808 MWh, EF_CM 0.6798): BE = 27,741.2784, PE = 0, LE = 1,754.744, ER = **25,986.5344** tCO2e; minted **25,986** VCUs on v5.0A and on v5.0B. v5.0A uses the original 2024 monitoring period, which precedes 1 July 2027. v5.0B replays the same generation and emission-factor inputs in a post-cutover monitoring period. These are test executions using public registry data, not issuance claims.
- The v5.0B supply of **85,144** VCUs is Rehabilitation hydro 7,188 + VCS 1774 25,986 + two additional runs of 25,985 VCUs each. The two additional runs tested the negative-emission carry-forward rule: a prior negative balance of 1 tCO2e was deducted before minting, reducing ER from 25,986.5344 to 25,985.5344 tCO2e and the floored mint from 25,986 to 25,985 VCUs.

| Check on published policies | VCS v5.0A `4.12.10` | VCS v5.0B `4.12.11` |
| --- | --- | --- |
| Date guard | Start date `2028-01-15` refused: HTTP 422, `Field "projectStartDate": Value "2028-01-15" is not less than "2027-07-01"` | Start date `2026-01-15` refused: HTTP 422, `Field "startDate": Value "2026-01-15" is not greater than or equal to "2027-07-01"` |
| Positive Validation Report | VVB submission and registry Validate without a Positive Validation Report did not validate the project; after the Positive report, the project became `Validated` | Same result |
| Positive Verification Report | Registry Approve before the Positive Verification Report left the report `Verified` and token supply unchanged at 7,188; after the report, 25,986 VCUs were minted | Registry Approve before the Positive Verification Report left the report `Verified` and token supply unchanged at 25,985; after the report, 7,188 VCUs were minted |
| Overlapping monitoring period | `ER = 0`, `applicable = 0`, `mintGate = 0` | `ER = 0`, `applicable = 0`, `mintGate = 0` |

### Additional dry-run cases on both current files

| Case | EG_PJ (MWh) | ER (tCO2e) | Applicable |
| --- | ---: | ---: | ---: |
| Solar PV capacity addition, added units not separately metered | 0 | 0 | 0 |
| Solar PV capacity addition, separately metered | 10,000 | 6,368 | 1 |
| Hydro capacity addition, historical approach | 12,000 | 7,188 | 1 |

## Historical test evidence

Versions `4.12.0` through `4.12.9`, including `4.12.8` and `4.12.9`, are superseded by `4.12.10` (VCS v5.0A) and `4.12.11` (VCS v5.0B). Only the current pair is included in this folder. The following sections preserve earlier calculation cases, UI walkthroughs and replay records. Sections 1 to 4 describe the earlier v5.0A publication `4.12.0`; sections 5 and 6 identify the other superseded publications they describe.

## 1. Real Registered Verra VCS Project Test Run (VCS 1774 — Bokhol Solar PV, Senegal)

> **Label:** This is a **test run on public Verra Registry data** to verify VMR0017 v1.0 policy execution end-to-end; it is **not an issuance claim**.

No project is currently registered under VMR0017 v1.0 itself on the Verra Registry. **VCS 1774** (*Grid-connected Solar PV project in Bokhol*, Proponent: Senergy 2 SAS) is a registered **ACM0002 v16** greenfield Solar PV project (**20.03 MW**) in **Senegal** (a UN Least Developed Country), which falls directly within VMR0017 v1.0 Table 1 applicability.

- **Registry page:** https://registry.verra.org/app/projectDetail/VCS/1774
- **Public source documents:** PD ([FileID=25796](https://registry.verra.org/mymodule/ProjectDoc/Project_ViewFile.asp?FileID=25796)), 7th Monitoring Report MR7 `01 Jan 2024 – 31 Dec 2024` ([FileID=137663](https://registry.verra.org/mymodule/ProjectDoc/Project_ViewFile.asp?FileID=137663)), 7th Verification Report ([FileID=137664](https://registry.verra.org/mymodule/ProjectDoc/Project_ViewFile.asp?FileID=137664), verifier: 4K Earth Science Private Limited), and fixed crediting-period `EF_grid,CM,y = 0.6798 tCO2/MWh` ([FileID=90261](https://registry.verra.org/mymodule/ProjectDoc/Project_ViewFile.asp?FileID=90261)).

| Metric | Published Verra Registry (ACM0002 v16, MR7 2024) | VMR0017 v4.12.0 Local Guardian Run (superseded publication) | Delta & Explanation |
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
| 8A (Capacity addition, Solar PV, added units not separately metered) | `ptype=3`, `tcode=3`, `separateMeter=0`, `EG_PJ_Add=10,000`, `capAdd=5`, `capEx=10`, `EG=30,000` | `EG_PJ=0`, `applicable=0`, **`ER=0`** (refused: ACM0002 v22.0 para 60 requires direct metering, Eq. (13)) |
| 8B (Capacity addition, Solar PV, added units separately metered) | Same as 8A with `separateMeter=1` | `EG_PJ=10,000` (`EG_PJ_Add`), `BE=6,798`, `LE=430`, **`ER=6,368`**, `applicable=1` |
| 8C (Capacity addition, Hydro, added units not separately metered) | `ptype=3`, `tcode=1`, `separateMeter=0`, `EG_fac=60,000`, `EG_hist=45,000`, `sigma=3,000` | `EG_PJ=12,000` (`60,000 - 45,000 - 3,000`, historical approach, ACM0002 v22.0 para 61), `BE=7,440`, `LE=252`, **`ER=7,188`**, `applicable=1` |
| 9A (Item 10 Exact Duplicate) | Resubmit `20300101–20301231` after Rehab approval | **`status=REJECTED`**, `ER=0`, `mintGate=0`, no 2nd VP |
| 9B (Item 10 Partial Overlap) | Submit `20300601–20310531` after Rehab approval | **`status=REJECTED`**, `ER=0`, `mintGate=0`, no 2nd VP |
| 10 (Verra Hydro Table 1 Cap) | Public Verra ACM0002 Hydro MR ([FileID=78157](https://registry.verra.org/mymodule/ProjectDoc/Project_ViewFile.asp?FileID=78157): 96 MW, 1.21 km^2, 290,997 MWh, `EF_CM=0.616`) | `BE=179,254.152`, `PE_HP=0` (`PD=79.34 > 10`), `LE=6,110.937`, **`applicable=0, ER=0`** (enforces VMR0017 Table 1 `<= 15 MW` hydro cap) |

## 3. Integrity Record & Replay

- **File:** `records/vmr0017-v4.12.0-integrity.record`
- **Result on fresh import (`6b3539b7d4d9839fac320123`):** **`total: 100`** (`index: 5, count: 5, error: null`).

## 4. UI Walkthrough Screenshots & Video

- **Walkthrough video:** `docs/ui/vmr0017-v4.12.0-walkthrough.mp4`
- **Screenshots:** `docs/ui/13-pp-projects-both.png` through `docs/ui/21-sr-trustchain-25986.png` (plus `09`–`12`).


## 5. Superseded VCS v5.0B Publication (`v4.12.1`, superseded by `4.12.3`)

- **Policy file:** `VMR0017_v4.12.3_VCS-v5.0B.policy` as published earlier (published Policy ID `6b35641b3309a3a60c2ee476`, version `4.12.1`, topic `0.0.12101485`, instance topic `0.0.12101493`, token `0.0.12101491`)
- **Date-range applicability guard (dry-run):** Pre-1-July-2027 PD (`2027-06-30`) refused by `check_pd_start_date` (`0` projects saved); post-1-July-2027 PD (`2027-07-01`) accepted (`1` project saved).
- **Published Rehab Hydro case (`MP-2027-REHAB-V50B-2`):** `EG_PJ = 12,000 MWh`, `BE = 7,440 tCO2e`, `PE = 0`, `LE = 252 tCO2e`, `ER = 7,188 tCO2e`, `applicable = 1`.
- **Mirror-node token recipient check:**
  - Token supply (`/api/v1/tokens/0.0.12101491`): `total_supply = "7188"`
  - Project Participant `0.0.12099949` (`/api/v1/accounts/0.0.12099949/tokens?token.id=0.0.12101491`): **`balance = 7188`**
  - Standard Registry treasury `0.0.12046651`: **`balance = 0`**
- **Integrity record & replay:** `records/vmr0017-v4.12.1-v5.0B-integrity.record` — **`total: 100`** (`index: 5, count: 5, error: null`).
- **Excel calculation datasets:** `methodology/VMR0017-Rehab-Case-Dataset.xlsx` and `methodology/VMR0017-VCS1774-Dataset.xlsx` reproduce every intermediate and final output (`BE`, `PE`, `LE`, `ER`, minted VCUs) with live spreadsheet formulas.


## 6. Capacity-Addition Rule and Superseded Published Versions `4.12.2` (VCS v5.0A) and `4.12.3` (VCS v5.0B)

The capacity-share apportionment previously used for capacity additions whose added units are not separately metered is removed from both policy files. Capacity additions now follow ACM0002 v22.0 section 5.5.1: para 60 and Eq. (13) for solar PV, wind, wave or tidal plants (directly metered `EG_PJ_Add,y`; an unmetered addition does not issue), and para 61 with the section 5.5.1.4 historical approach, Eqs. (14) and (16), for hydro or geothermal plants. VMR0017 v1.0 section 8.1 makes no change to the ACM0002 baseline determination.

Dry-run results on fresh imports into local Guardian 3.8.1, identical for both files:

| Check | VCS v5.0A file | VCS v5.0B file |
| --- | --- | --- |
| Policy validation | `isValid: true`, 0 block errors | `isValid: true`, 0 block errors |
| Rehab Hydro case | `EG_PJ=12,000`, `BE=7,440`, `LE=252`, **`ER=7,188`** | `EG_PJ=12,000`, `BE=7,440`, `LE=252`, **`ER=7,188`** |
| VCS 1774 Bokhol Solar PV | **`ER=25,986.5344`** | **`ER=25,986.5344`** |
| 8A Solar PV addition, unmetered | `applicable=0`, **`ER=0`** | `applicable=0`, **`ER=0`** |
| 8B Solar PV addition, metered | `EG_PJ=10,000`, **`ER=6,368`** | `EG_PJ=10,000`, **`ER=6,368`** |
| 8C Hydro addition, unmetered | `EG_PJ=12,000`, **`ER=7,188`** | `EG_PJ=12,000`, **`ER=7,188`** |
| Integrity replay | `records/vmr0017-v4.12.0-integrity.record`: **`total: 100`** (5/5, `error: null`) | `records/vmr0017-v4.12.1-v5.0B-integrity.record`: **`total: 100`** (5/5, `error: null`) |

Superseded history: published Hedera testnet runs of the Rehab Hydro case (PP -> VVB -> SR -> mint):

| Item | VCS v5.0A `4.12.2` | VCS v5.0B `4.12.3` |
| --- | --- | --- |
| Policy ID | `6b3589673995f2433b1f8b01` | `6b358baa3995f2433b1f9f8e` |
| Policy Topic | [`0.0.12102953`](https://hashscan.io/testnet/topic/0.0.12102953) | [`0.0.12103039`](https://hashscan.io/testnet/topic/0.0.12103039) |
| Instance Topic | [`0.0.12102962`](https://hashscan.io/testnet/topic/0.0.12102962) | [`0.0.12103045`](https://hashscan.io/testnet/topic/0.0.12103045) |
| Token | [`0.0.12102961`](https://hashscan.io/testnet/token/0.0.12102961) | [`0.0.12103043`](https://hashscan.io/testnet/token/0.0.12103043) |
| Rehab result | `EG_PJ=12,000`, `BE=7,440`, `PE=0`, `LE=252`, **`ER=7,188`** | `EG_PJ=12,000`, `BE=7,440`, `PE=0`, `LE=252`, **`ER=7,188`** |
| VP | `7,188`, message `1798671238.191480104`, relayer `0.0.12099949` | `7,188`, message `1798671415.316415104`, relayer `0.0.12099949` |
| Mirror-node supply | `7,188` | `7,188` |
| PP `0.0.12099949` balance | **`7,188`** | **`7,188`** |
| SR treasury `0.0.12046651` balance | `0` | `0` |

## Superseded history: 4.12.4 / 4.12.5 corrections

- v5.0A project submission runs `validate_pd_start_date` (document validator, `projectStartDate < 2027-07-01`) before `check_pd_start_date`. `add_project_bnt` and `save_project_hedera` set `stopPropagation`, so a passing date follows only the explicit link through the check and is saved once. A date on or after 1 July 2027 is rejected by the validator and is not listed.
- v5.0B runs the matching validator (`startDate >= 2027-07-01`) and keeps the custom-logic guard for a missing date. `add_project_bnt` already had `stopPropagation`.
- v5.0B Project Description `document.conditions` (4) and Monitoring Report `document.conditions` (3) match v5.0A.
- `Revise` is bound to `project_grid_pp_2_rejected_projects_own`, `report_grid_pp_reports_rejected`, and `report_grid_pp_reports_sr_rejected`. On the Methodology Service v5.0B dry-run, Standard Registry rejection put the project on `project_grid_pp_2_rejected_projects_own`. The Revise action `edit_rejected_project` on that row accepted the project form and `save_resubmit_project` returned HTTP 200. This was the grid action the button calls, not a browser click. That call wrote a new document and left the rejected row in place.
- `edit_rejected_report` sets `stopPropagation` and its only RunEvent is `normalize_mr_inputs`, then the engine, then `save_report_form_hedera`. It does not target `save_resubmit_report`.
- `edit_rejected_project` targets `validate_pd_resubmit_start_date`, which targets `save_resubmit_project` only when the start date passes. v5.0A requires `projectStartDate < 2027-07-01`. v5.0B requires `startDate >= 2027-07-01`.

## 7. Superseded history: gates added in 4.12.8 / 4.12.9

The Rehab `7,188` and VCS 1774 `25,986` figures are the same formulas as `4.12.6` / `4.12.7`. The current pair retains these formulas; its on-chain mint results are listed at the beginning of this document.

| Check | 4.12.6 / 4.12.7 | 4.12.8 / 4.12.9 |
| --- | --- | --- |
| VVB "Submit validation report" | Sets status with no report | `require_validation_report` throws unless a `vvb_validation_report` is linked and `validationConclusion` is `Positive` |
| Registry Validate | Runs on status alone | `require_validation_report_sr` throws unless that Positive report is linked |
| Registry Reject | Unchanged | Unchanged |
| Revise rejected project | `save_resubmit_project` with no date check | Date validator runs first. A refused date is not listed |
| Formula bodies | 97 formulas | Byte-identical |
- Internal policy versions of the superseded files were `4.12.8` and `4.12.9`. Integrity records `vmr0017-v4.12.0-integrity.record` and `vmr0017-v4.12.1-v5.0B-integrity.record` replay the superseded `4.12.0` and `4.12.1` publications.
- Superseded history: the Rehab case was not minted again on the earlier `4.12.4` / `4.12.5` Methodology Service policies.

### Superseded history: Methodology Service dry-run of 4.12.4 / 4.12.5

MGS allows one dry-run policy at a time. v5.0A was tested, then returned to draft so v5.0B could be tested. The dry-run date results below are unchanged. Those versions were later superseded by the current 4.12.10 / 4.12.11 publications. v5.0A was published from a fresh import of the same file. v5.0B was published from the dry-run policy after it was returned to draft.

| | VCS v5.0A `4.12.4` | VCS v5.0B `4.12.5` |
| --- | --- | --- |
| Policy id | `6b35a2df1cc33c1111c834cf` | `6b35a2f61cc33c1111c83d41` |
| MGS policy tag | `Tag_1798677198657.ba014fe3` | `Tag_1798677222113.c74c05a9` |
| Dry-run topic | `0.0.12103915` | `0.0.12103922` |
| Status after the test | `DRAFT` (version restored to `4.12.4`) | `DRY-RUN` |
| Accepted start date | `2026-06-01` — HTTP 200, project grid `Listed`, no cycle error | `2027-07-01` — HTTP 200, project grid `Listed`, no cycle error |
| Refused start date | `2027-07-01` — HTTP 422, `projectStartDate` is not less than `2027-07-01`, grid unchanged | `2026-06-01` — HTTP 422, `startDate` is not greater than or equal to `2027-07-01`, grid unchanged |
