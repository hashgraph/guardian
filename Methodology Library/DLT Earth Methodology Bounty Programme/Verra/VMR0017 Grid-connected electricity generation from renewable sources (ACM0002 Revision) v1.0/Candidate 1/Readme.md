# VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower) v1.0

Guardian policy implementing Verra **VMR0017 v1.0** (*Grid-connected electricity generation from renewable sources (ACM0002 Revision)*), aligned with **VCS Standard v5.0**, **VT0011** (*Tool to calculate the emission factor for an electricity system*), **VT0008**, and **CDM TOOL03**.

## Policy Package Contents

- **Policy files (VCS v5.0 split):**
  - `VMR0017_v4.12.10_VCS-v5.0A.policy` (version `4.12.10`; `policyTag: VMR0017-v4.12.10-v5.0A`) — current v5.0A file, for projects with start date **before 1 July 2027** (`< 2027-07-01`). The Project Description, Monitoring Report, Validation Report and Verification Report are the VCS v5.0A templates. Their sections are collapsible sub-schemas of those four forms. The 46 standalone section documents are not in this file. A document validator on project submission, and the same validator on rejected-project revise, rejects a start date on or after 1 July 2027 before the project can be saved. The VVB cannot mark validation submitted, and the registry cannot press Validate, unless a linked Validation Report has conclusion `Positive`. Reject stays available. The rejected-project tab binds `edit_rejected_project`, and the rejected monitoring-report tabs bind `edit_rejected_report`.
  - `VMR0017_v4.12.11_VCS-v5.0B.policy` (version `4.12.11`; `policyTag: VMR0017-v4.12.11-v5.0B`) — current v5.0B file, for projects with start date **on or after 1 July 2027** (`>= 2027-07-01`). Same section structure, calculation, validation-report gate and rejected-tab revise actions, with the v5.0B templates and the on-or-after date guard.
- **Manifest:** `policy.yml`
- **Sub-calculation & architecture reference:** `docs/SUBCALCULATIONS.md`
- **Test matrix, real registry comparison & walkthrough index:** `docs/TEST-DATA.md`
- **Best-practices conformance:** `docs/BEST_PRACTICES.md`
- **Compliance matrix:** `AUDIT.md`
- **Methodology PDFs & Excel calculation datasets:** `methodology/` (`VMR0017-v1.0.pdf`, `ACM0002-v22.0.pdf`, cited UNFCCC CDM tools `TOOL01`/`TOOL03`/`TOOL05`/`TOOL07`/`TOOL32`, cited Verra VCS tools `VT0008`/`VT0009`/`VT0010`/`VT0011`, and Excel datasets `VMR0017-Rehab-Case-Dataset.xlsx` & `VMR0017-VCS1774-Dataset.xlsx`)
- **Integrity records:** `records/vmr0017-v4.12.0-integrity.record` (replay of superseded v5.0A `4.12.0`, 100%) and `records/vmr0017-v4.12.1-v5.0B-integrity.record` (replay of superseded v5.0B `4.12.1`, 100%). The file names match those superseded publications and are not renamed.
- **Official Verra VCS v5.0 templates (12 files):** `verra-templates/` (4 v5.0A, 4 v5.0B, and 4 joint templates packaged as reference files)

| File in `verra-templates/` | Template | Used by |
| --- | --- | --- |
| `VCS PROJECT DESCRIPTION TEMPLATE, V5.0A v3 (2).template` | VCS Project Description Template, v5.0A | Project Description of the v5.0A policy |
| `VCS MONITORING REPORT TEMPLATE, V5.0A v3 (2).template` | VCS Monitoring Report Template, v5.0A | Monitoring Report of the v5.0A policy |
| `VCS_VALIDATION_REPORT_TEMPLATE_V5.0A v1 (2).template` | VCS Validation Report Template, v5.0A | VVB Validation Report of the v5.0A policy |
| `VCS VERIFICATION REPORT TEMPLATE, V5.0A v3 (2).template` | VCS Verification Report Template, v5.0A | VVB Verification Report of the v5.0A policy |
| `VCS PROJECT DESCRIPTION TEMPLATE, V5.0B Advisory Text (7) (3).template` | VCS Project Description Template, v5.0B | Project Description of the v5.0B policy |
| `VCS MONITORING REPORT TEMPLATE, V5.0B Advisory Text (1) (3).template` | VCS Monitoring Report Template, v5.0B | Monitoring Report of the v5.0B policy |
| `VCS VALIDATION REPORT TEMPLATE, V5.0B Advisory Text (2) (3).template` | VCS Validation Report Template, v5.0B | VVB Validation Report of the v5.0B policy |
| `VCS VERIFICATION REPORT TEMPLATE, V5.0B Advisory Text (1) (3).template` | VCS Verification Report Template, v5.0B | VVB Verification Report of the v5.0B policy |
| `VCS JOINT PROJECT DESCRIPTION AND MONITORING REPORT TEMPLATE, V5.0A (2) (2).template` | VCS Joint Project Description and Monitoring Report Template, v5.0A | Reference only |
| `VCS JOINT PROJECT DESCRIPTION AND MONITORING REPORT TEMPLATE, V5.0B hub v20 (3).template` | VCS Joint Project Description and Monitoring Report Template, v5.0B | Reference only |
| `VCS_JOINT_VALIDATION_AND_VERIFICATION_REPORT_TEMPLATE_V5.0A v1 (2).template` | VCS Joint Validation and Verification Report Template, v5.0A | Reference only |
| `VCS JOINT VALIDATION AND VERIFICATION REPORT TEMPLATE, V5.0B (3).template` | VCS Joint Validation and Verification Report Template, v5.0B | Reference only |
- **UI walkthrough evidence:** `docs/ui/` (screenshots `09`–`21` and `vmr0017-v4.12.0-walkthrough.mp4`)

## Workflow Architecture

The policy models three active roles: **Standard Registry** (policy owner), **Project Participant (PP)**, and **Validation/Verification Body (VVB)**.

```text
Project Participant (PP)              VVB                               Standard Registry (SR)
------------------------              ---                               ----------------------
1. Register PP profile     -------------------------------------------> 2. Approve PP & VVB profiles
3. Submit VCS v5.0A PD     -------------------------------------------> 4. Open project validation
5. Assign PD to VVB1       ---------> 6. Submit VCS Validation Report
                                      7. Submit project validation ---> 8. Validate project
9. Submit VCS v5.0A MR + CSV tables
   (normalize_mr_inputs -> vmr0017_engine -> keep_vvb_assignment)
10. Assign MR to VVB1      ---------> 11. Confirm ER (field94=1, field95)
                                      12. Verify MR
                                      13. Submit VCS Verification Report -> 14. Approve & Mint VCU
                                                                                (gated on Positive VR &
                                                                                 non-overlapping period)
```

- **VVB isolation:** `assign_vvb_project` and `assign_vvb` bind assignments to the selected VVB DID; VVB grids filter with `onlyAssignDocuments: true`. Unassigned VVBs see empty queues.
- **Verification & duplicate-period gating:** `keep_vvb_assignment` (on submission) and `require_verification_report` (at Standard Registry approval) enforce cross-document monitoring-period non-overlap against previously approved reports (`type = "report", option.status = "Approved"` and `type = "approved_report_sr"`). Overlapping submissions are marked `REJECTED` with `ER_y = 0` and `mintGate = 0`, and SR approval is blocked until a linked Positive `VCS Verification Report` matching `ER_y` exists.
- **Drafts and resubmission:** Save Draft (`DraftEvent`) is enabled on PD, MR, Validation Report, and Verification Report forms. Rejected projects and reports support edit-and-resubmit, with Standard Registry rejections visible in the PP grid and requiring a rejection reason dialog.

## Important Schemas and Verra VCS Templates

- **Project Description:** `VCS Project Description Template, v5.0A` (`#b1b88b0d-2e07-49b8-9396-2cf831eaca2b`) — collapsible VCS sections with methodology fields, dropdown enums, and advisory text.
- **Monitoring Report:** `VCS Monitoring Report Template, v5.0A` (`#f9b76ab9-6472-4f1c-8463-589e9f1f9533`) — collapsible VCS sections, CSV tables (`field140` monthly meter readings, `field196` fuel consumption, `field197` BESS release events), read-only `EF_Res = 100`, derived `EF_embodied`, derived VT0011 `w_OM` / `w_BM`.
- **Validation Report:** `VCS Validation Report Template, v5.0A` (`#2701351b-cb11-4d9d-b596-b7756388bccc`).
- **Verification Report:** `VCS Verification Report Template, v5.0A` (`#7623bcb9-cdfb-4275-8aae-74efc6930fe6`).
- **Templates folder:** `verra-templates/` packages all 12 Verra VCS v5.0 templates (4 v5.0A for projects starting before 1 July 2027, 4 v5.0B for projects starting on or after 1 July 2027, and the 4 joint templates as reference files only).

## Calculation Engine Summary

All emission quantification runs inside `vmr0017_engine` (**`mathBlock`: 0 characters / 0 lines of JavaScript, 97 declared LaTeX formulas, 142 linked variables, 14 outputs**, zero duplicated JS equations, zero silent fallbacks). Four lightweight `customLogicBlock` helpers handle non-mathematical data plumbing and workflow gating with strict `Number.isFinite` guards (`normalize_mr_inputs`, `keep_vvb_assignment`, `require_verification_report`, `link_verification_report`). See `docs/SUBCALCULATIONS.md` for the complete breakdown.

## Verification on Local Guardian 3.8.1

The packaged `4.12.10` and `4.12.11` policies match the published policies in calculation, workflow logic and form conditions. Dry-run validation of both files returned `isValid: true` with 0 block errors.

| Check | Result on both current variants |
| --- | --- |
| Rehabilitation hydro (`EG_facility=60,000`, `EG_hist=45,000`, `sigma=3,000`, `EF_CM=0.62`) | `EG_PJ=12,000`, `BE=7,440`, `PE=0`, `LE=252`, `ER=7,188 tCO2e`, minted `7188` |
| VCS 1774 (Bokhol 20.03 MW Solar PV, Senegal, LDC) | `EG_PJ=40,808`, `BE=27,741.2784`, `PE=0`, `LE=1,754.744`, `ER=25,986.5344 tCO2e`, minted `25986` |
| Solar PV capacity addition, dry-run | Unmetered: `applicable=0`, `ER=0`; metered 10,000 MWh: `applicable=1`, `ER=6,368` |
| Hydro capacity addition, dry-run | Historical approach: `applicable=1`, `ER=7,188` |
| Overlapping monitoring period | `ER=0`, `applicable=0`, `mintGate=0` |

## UI Walkthrough Index

The following screenshots and videos illustrate earlier, superseded publications. The current on-chain evidence is listed under [Testnet Publication Evidence](#testnet-publication-evidence).

- Walkthrough video: `docs/ui/vmr0017-v4.12.0-walkthrough.mp4`
- `docs/ui/13-pp-projects-both.png` — PP Projects view (both Rehab 12 MW and VCS 1774 Bokhol 20.03 MW validated)
- `docs/ui/14-pp-reports-er-and-dup-rejected.png` — PP Monitoring reports view (calculated MRs + Item 10 `REJECTED` duplicate periods)
- `docs/ui/15-vvb-projects-validation.png` — VVB project validation & verification queue
- `docs/ui/16-vvb-reports-queue.png` — VVB reports queue with verified reports and VCS Verification Report action
- `docs/ui/17-sr-projects-validated.png` — SR Projects validation view (2 validated projects)
- `docs/ui/18-sr-reports-approved.png` — SR Monitoring reports approval view (Approved reports & linked Verification Reports)
- `docs/ui/19-sr-vps-minted-7188-and-25986.png` — SR VPs grid showing both minted VPs (`7188` and `25986`)
- `docs/ui/20-sr-trustchain.png` — SR Trustchain for Rehab VP (`Token amount: 7188`, `Minted: 7188 / 7188`)
- `docs/ui/21-sr-trustchain-25986.png` — SR Trustchain for VCS 1774 Bokhol VP (`Token amount: 25986`, `Minted: 25986 / 25986`)
- Earlier single-case reference shots: `09-v412-sr-overview.png`, `10-v412-sr-projects.png`, `11-v412-sr-reports-approved.png`, `12-v412-vp-7188.png`

### Published-mode UI screenshots and walkthrough (superseded v5.0A `4.12.0`)

- Walkthrough video: `docs/ui/vmr0017-testnet-walkthrough.mp4`
- `docs/ui/testnet-01-published-policy.png` — Guardian Policies list showing VMR0017 (`4.12.0`) in `Published` status.
- `docs/ui/testnet-02-pp-projects-reports.png` — Project Participant view on published `v4.12.0`.
- `docs/ui/testnet-03-vvb-verification.png` — VVB view on published `v4.12.0`.
- `docs/ui/testnet-04-sr-reports-approved.png` — Standard Registry workflow view on published `v4.12.0`.
- `docs/ui/testnet-05-sr-vps-minted.png` — Standard Registry `VPs` grid showing both minted VPs (`7188` and `25986`).
- `docs/ui/testnet-06-token-trustchain.png` — Guardian Hedera Tokens page showing live testnet token `0.0.12100462`.


## Testnet Publication Evidence

### Current Hedera Testnet Publications

Both current policy files are published on Hedera testnet from local Guardian 3.8.1.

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

### Roles exercised on testnet

- **Standard Registry:** `0.0.12046651` — publishes policies, approves profiles, validates projects after Positive Validation Reports, and approves monitoring reports after Positive Verification Reports.
- **Project Participant:** `0.0.12099949` — submits Project Descriptions and Monitoring Reports, assigns the VVB, and receives the minted VCUs.
- **VVB:** submits Validation Reports, confirms emission reductions, and submits Verification Reports.

### Superseded publications

Versions `4.12.0` through `4.12.9`, including `4.12.8` and `4.12.9`, are superseded by `4.12.10` (VCS v5.0A) and `4.12.11` (VCS v5.0B). Only the current pair is included in this folder.

Historical export details for superseded publications are described in [docs/TEST-DATA.md](docs/TEST-DATA.md#3-integrity-record--replay).

## Methodology Source PDFs & Excel Calculation Datasets

- `methodology/README.md` — Source list with official URLs and versions for every PDF in this folder
- `methodology/ACM0002-v22.0.pdf` — CDM ACM0002 v22.0 (VMR0017 must be used with ACM0002 v22.0)
- `methodology/Verra-VT0009-v1.0.pdf` — Verra VCS Tool VT0009 v1.0 (Combined Baseline and Additionality Assessment)
- `methodology/VMR0017-v1.0.pdf` — Official Verra VCS Methodology VMR0017 v1.0 (23 April 2026)
- `methodology/CDM-TOOL07-v7.0.pdf` — UNFCCC CDM TOOL07 v7.0 (Emission factor for an electricity system)
- `methodology/CDM-TOOL03-v3.0.pdf` — UNFCCC CDM TOOL03 v3.0 (Project or leakage CO2 emissions from fossil fuel combustion)
- `methodology/CDM-TOOL05-v3.0.pdf` — UNFCCC CDM TOOL05 v3.0 (Baseline, project and/or leakage emissions from electricity consumption)
- `methodology/CDM-TOOL01-v7.0.0.pdf` — UNFCCC CDM TOOL01 v7.0.0 (Demonstration and assessment of additionality)
- `methodology/CDM-TOOL32-v4.0.pdf` — UNFCCC CDM TOOL32 v4.0 (Positive lists of technologies)
- `methodology/Verra-VT0008-v1.0.pdf` — Verra VCS Tool VT0008 v1.0 (Additionality Assessment)
- `methodology/Verra-VT0010-v1.1.pdf` — Verra VCS Tool VT0010 v1.1 (Emissions from Electricity Consumption and Generation)
- `methodology/Verra-VT0011-v1.0.pdf` — Verra VCS Tool VT0011 v1.0 (Electricity System Emission Factors)
- `methodology/VMR0017-Rehab-Case-Dataset.xlsx` — Excel workbook with live formulas for the Rehabilitation Hydropower case (`EG_PJ=12,000`, `BE=7,440`, `PE=0`, `LE=252`, `ER=7,188`)
- `methodology/VMR0017-VCS1774-Dataset.xlsx` — Excel workbook with live formulas for the VCS 1774 Bokhol Solar PV public-registry test run (`EG_PJ=40,808`, `BE=27,741.2784`, `LE=1,754.744`, `ER=25,986.5344`, `25,986` VCUs)

## Capacity-Addition Rule

Both policy files determine `EG_PJ,y` for capacity additions exactly as ACM0002 v22.0 section 5.5.1 prescribes (VMR0017 v1.0 section 8.1 leaves the ACM0002 baseline unchanged):

- **Solar PV, wind, wave or tidal:** `EG_PJ,y = EG_PJ_Add,y`, where the electricity supplied by the added units is directly metered (para 60, Eq. (13)). If the added units are not separately metered, the report does not issue.
- **Hydro or geothermal:** the historical approach of section 5.5.1.4, `EG_PJ,y = max(0, EG_facility,y - (EG_historical + sigma_historical))` (para 61, Eqs. (14) and (16)).

The earlier capacity-share apportionment is removed because neither methodology defines it. Details are in `docs/SUBCALCULATIONS.md`; test cases 8A-8C are in `docs/TEST-DATA.md`.
