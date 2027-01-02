# VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower) v1.0

Guardian policy implementing Verra **VMR0017 v1.0** (*Grid-connected electricity generation from renewable sources (ACM0002 Revision)*), aligned with **VCS Standard v5.0**, **VT0011** (*Tool to calculate the emission factor for an electricity system*), **VT0008**, and **CDM TOOL03**.

## Policy Package Contents

- **Policy files (VCS v5.0 split):**
  - `VMR0017_v4.12.8_VCS-v5.0A.policy` (version `4.12.8`; `policyTag: VMR0017-v4.12.8-v5.0A`) — current v5.0A file, for projects with start date **before 1 July 2027** (`< 2027-07-01`). The Project Description, Monitoring Report, Validation Report and Verification Report are the VCS v5.0A templates. Their sections are collapsible sub-schemas of those four forms. The 46 standalone section documents are not in this file. A document validator on project submission, and the same validator on rejected-project revise, rejects a start date on or after 1 July 2027 before the project can be saved. The VVB cannot mark validation submitted, and the registry cannot press Validate, unless a linked Validation Report has conclusion `Positive`. Reject stays available. The rejected-project tab binds `edit_rejected_project`, and the rejected monitoring-report tabs bind `edit_rejected_report`.
  - `VMR0017_v4.12.9_VCS-v5.0B.policy` (version `4.12.9`; `policyTag: VMR0017-v4.12.9-v5.0B`) — current v5.0B file, for projects with start date **on or after 1 July 2027** (`>= 2027-07-01`). Same section structure, calculation, validation-report gate and rejected-tab revise actions, with the v5.0B templates and the on-or-after date guard.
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

Verified on fresh imports into local Guardian 3.8.1 (Hedera testnet):

| Check | Result |
| --- | --- |
| Fresh import & dry-run validation | Valid, 0 errors |
| Locked rehabilitation case (`EG_facility=60,000`, `EG_hist=45,000`, `sigma=3,000`, `EF_CM=0.62`) | `EG_PJ=12,000`, `BE=7,440`, `LE=252`, `ER=7,188 tCO2e`, VP minted `7188` |
| Real public registry test run — [VCS 1774 (Bokhol 20.03 MW Solar PV, Senegal, LDC, MR7 2024)](https://registry.verra.org/app/projectDetail/VCS/1774) | `EG_PJ=40,808`, `BE=27,741.2784`, `PE=0`, `LE=1,754.744` (VMR0017 s9.1 EF_embodied table Solar PV), `ER=25,986.5344 tCO2e`, VP minted `25986` (test run on public registry data, not an issuance claim) |
| Live duplicate-period rejection (exact `20300101–20301231` & partial `20300601–20310531` after approval) | Both `REJECTED` (`ER=0`, `mintGate=0`, comment: overlapping approved period; no second VP minted) |
| CSV table wiring (`tableEg`, `fuelSum`, `releaseSum`) | Verified: `tableEg=60,000 -> ER=7,188`; `fuelSum=100 + releaseSum=50 kg -> PE=200, ER=6,988` |
| VVB assignment isolation & pre-VR mint block | `VVB1=1, VVB2=0` on project and report; SR Approve before Positive VR blocked (`0 VPs`) |
| Integrity record & replay (`records/vmr0017-v4.12.0-integrity.record`) | **100%** (5/5 steps, 0 errors) |

## UI Walkthrough Index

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

## Testnet Publication Evidence

> The current files are `VMR0017_v4.12.8_VCS-v5.0A.policy` and `VMR0017_v4.12.9_VCS-v5.0B.policy`. They keep the `4.12.6` / `4.12.7` calculation and the removal of the 46 standalone section documents. They add two gates that those files left unwired: `require_validation_report` before the VVB status change, `require_validation_report_sr` before registry Validate, and `validate_pd_resubmit_start_date` on rejected-project revise.

### Current Hedera testnet publications (2 January 2027)

| Variant | Policy ID | Version | Policy topic | Instance topic | VCU token | Message |
| --- | --- | --- | --- | --- | --- | --- |
| v5.0A | `6b37b3c31cc33c1111c929ee` | 4.12.8 | [`0.0.12124122`](https://hashscan.io/testnet/topic/0.0.12124122) | [`0.0.12128280`](https://hashscan.io/testnet/topic/0.0.12128280) | [`0.0.12128278`](https://hashscan.io/testnet/token/0.0.12128278) | 1798840185.930044958 |
| v5.0B | `6b37b5541cc33c1111c93ed3` | 4.12.9 | [`0.0.12124185`](https://hashscan.io/testnet/topic/0.0.12124185) | [`0.0.12128274`](https://hashscan.io/testnet/topic/0.0.12128274) | [`0.0.12128271`](https://hashscan.io/testnet/token/0.0.12128271) | 1798840181.265149104 |

Integrity on these exact published files: Rehab case ER 7,188 / mint 7,188 (both variants); VCS 1774 solar case ER 25,986.5344 / mint 25,986 (v5.0B). Date guard refuses out-of-range start dates. Earlier publications (4.12.6 / 4.12.7 topics 0.0.12119836 / 0.0.12119843 and prior) are superseded.

The policy was imported fresh into Guardian 3.8.1 and published to the Hedera testnet with real testnet role accounts.

### Superseded publication: VCS v5.0A `4.12.0` (superseded by `4.12.2`)

| Field | Value |
|---|---|
| Policy ID | `6b354a09d4d9839fac324c9b` |
| Version / Status | `4.12.0` / `PUBLISH` |
| Policy Topic | [`0.0.12100451`](https://hashscan.io/testnet/topic/0.0.12100451) (Message ID `1798654504.996072731`) |
| Instance Topic | [`0.0.12100463`](https://hashscan.io/testnet/topic/0.0.12100463) |
| Token ID | [`0.0.12100462`](https://hashscan.io/testnet/token/0.0.12100462) (`VCU VMR0017`, `FUNGIBLE_COMMON`) |
| Mirror-Node Total Supply | `33,174` VCU (`7,188` Rehab Hydro + `25,986` VCS 1774 Bokhol Solar PV), confirmed via `https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.12100462` |

### Roles exercised on testnet

- **Standard Registry (`Administrator`):** `0.0.12046651` — imported and published v4.12.0, assigned users, approved Project Participant and VVB profiles, opened and validated projects, approved monitoring reports after positive verification reports, and minted tokens on Hedera testnet.
- **Project Participant:** `0.0.12099949` — associated token `0.0.12100462`, registered profile, submitted project descriptions and monitoring reports, and assigned the VVB.
- **VVB:** `0.0.12099950` — registered profile, submitted validation reports, confirmed emission reductions (`field94=1`, `field96=ER`), verified monitoring reports, and filed positive verification reports.

### Published workflow figures (API output)

| Case | Project / Period | EG_PJ (MWh) | BE (tCO2e) | PE (tCO2e) | LE (tCO2e) | ER (tCO2e) | Minted VCU | VP Hash |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Reference Rehab Hydro | `MP-2030-REHAB` | 12,000 | 7,440 | 0 | 252 | 7,188 | 7,188 | `EDmgrKcwKnrG77Z7xMfFDARr2uGpfke4an82ZxS1AByD` |
| Public-registry test run: VCS 1774 Bokhol Solar PV (Senegal, MR7 2024; not an issuance claim) | `VCS1774-MR7-2024` | 40,808 | 27,741.2784 | 0 | 1,754.744 | 25,986.5344 | 25,986 | `YFfs3bWMa7ytVn4EPfDpuFo1fZ7yTbqDKxbZHP3GQY5` |

### Verra templates and Guardian methodology best practices

- All 12 Verra VCS v5.0A and v5.0B template files are included in `verra-templates/`.
- Calculations use 97 readable declared formulas with zero JavaScript calculation fallback, template advisory text is preserved, repeating inputs support tables with CSV upload, and multi-section forms use collapsible sections.

### Published-mode UI screenshots and walkthrough

- Walkthrough video: `docs/ui/vmr0017-testnet-walkthrough.mp4`
- `docs/ui/testnet-01-published-policy.png` — Guardian Policies list showing VMR0017 (`4.12.0`) in `Published` status.
- `docs/ui/testnet-02-pp-projects-reports.png` — Project Participant view on published `v4.12.0`.
- `docs/ui/testnet-03-vvb-verification.png` — VVB view on published `v4.12.0`.
- `docs/ui/testnet-04-sr-reports-approved.png` — Standard Registry workflow view on published `v4.12.0`.
- `docs/ui/testnet-05-sr-vps-minted.png` — Standard Registry `VPs` grid showing both minted VPs (`7188` and `25986`).
- `docs/ui/testnet-06-token-trustchain.png` — Guardian Hedera Tokens page showing live testnet token `0.0.12100462`.


### Superseded publication: VCS v5.0B `4.12.1` (superseded by `4.12.3`)

To enforce Verra's **1 July 2027** VCS v5.0A/v5.0B template cutover and ensure minted VCUs transfer directly to the **Project Participant's Hedera account** (rather than remaining in the Standard Registry treasury), both policy variants include:
- **Date-range applicability guards** (`check_pd_start_date` on PD submission and date checks inside `normalize_mr_inputs` on MR submission): v5.0A rejects start dates `>= 2027-07-01`; v5.0B rejects start dates `< 2027-07-01`.
- **Direct Project Participant token delivery:** `reassign_report` sets `actor: "owner"` (preserving PP ownership when VVB signs the verified report), `require_verification_report` attaches `pp_project_owner_source` to preserve the PP's DID and `relayerAccount`, and `sr_save_approved_report` routes directly to `vmr0017_er_gate -> mintToken` while `sr_reassign_approved_report` archives the SR copy in parallel.

| Field | Value |
|---|---|
| Policy File | `VMR0017_v4.12.3_VCS-v5.0B.policy` (published as `4.12.1` before the capacity-addition correction) |
| Policy ID | `6b35641b3309a3a60c2ee476` |
| Version / Status | `4.12.1` / `PUBLISH` |
| Policy Topic | [`0.0.12101485`](https://hashscan.io/testnet/topic/0.0.12101485) |
| Instance Topic | [`0.0.12101493`](https://hashscan.io/testnet/topic/0.0.12101493) |
| Token ID | [`0.0.12101491`](https://hashscan.io/testnet/token/0.0.12101491) (`VCU VMR0017`, `FUNGIBLE_COMMON`) |
| Rehab Case MR Output | `EG_PJ = 12,000 MWh`, `BE = 7,440 tCO2e`, `PE = 0`, `LE = 252 tCO2e`, `ER = 7,188 tCO2e` (`MP-2027-REHAB-V50B-2`, start date `2027-07-01`) |
| Minted VP | Message ID `1798663069.139790272`, Amount `7,188`, `owner = PP DID`, `relayerAccount = 0.0.12099949` |
| Mirror-Node Token Supply | `7,188` (`https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.12101491`) |
| Mirror-Node PP Balance (`0.0.12099949`) | **`7,188`** (`https://testnet.mirrornode.hedera.com/api/v1/accounts/0.0.12099949/tokens?token.id=0.0.12101491`) |
| Mirror-Node SR Treasury Balance (`0.0.12046651`) | **`0`** (all minted VCUs transferred to the Project Participant) |
| Integrity Record & Replay | `records/vmr0017-v4.12.1-v5.0B-integrity.record` — **100%** (5/5 steps, 0 errors) |

#### Published VCS v5.0B UI Screenshots

- `docs/ui/v50b-testnet-01-policies.png` — Guardian Policies list showing `VMR0017` VCS v5.0B (`4.12.1`) in `Published` status.
- `docs/ui/v50b-testnet-02-mr-7188.png` — Standard Registry Monitoring Reports view on published `v4.12.1` showing approved/verified Rehab MR.
- `docs/ui/v50b-testnet-03-vp-mint-7188.png` — Standard Registry `VPs` view showing `7,188` minted VCUs (`3NLXNU7zJ9vNXtNaHMwVRNRqvj39AvP3GXTTsyzAMpeH`).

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

## Capacity-Addition Rule & Published Versions `4.12.2` / `4.12.3`

Both policy files determine `EG_PJ,y` for capacity additions exactly as ACM0002 v22.0 section 5.5.1 prescribes (VMR0017 v1.0 section 8.1 leaves the ACM0002 baseline unchanged):

- **Solar PV, wind, wave or tidal:** `EG_PJ,y = EG_PJ_Add,y`, where the electricity supplied by the added units is directly metered (para 60, Eq. (13)). If the added units are not separately metered, the report does not issue.
- **Hydro or geothermal:** the historical approach of section 5.5.1.4, `EG_PJ,y = max(0, EG_facility,y - (EG_historical + sigma_historical))` (para 61, Eqs. (14) and (16)).

The earlier capacity-share apportionment is removed because neither methodology defines it. Details are in `docs/SUBCALCULATIONS.md`; test cases 8A-8C are in `docs/TEST-DATA.md`.

| Published version | Policy ID | Policy Topic | Instance Topic | Token | Rehab mint | PP `0.0.12099949` balance |
| --- | --- | --- | --- | --- | --- | --- |
| VCS v5.0A `4.12.2` | `6b3589673995f2433b1f8b01` | [`0.0.12102953`](https://hashscan.io/testnet/topic/0.0.12102953) | [`0.0.12102962`](https://hashscan.io/testnet/topic/0.0.12102962) | [`0.0.12102961`](https://hashscan.io/testnet/token/0.0.12102961) | `7,188` | **`7,188`** |
| VCS v5.0B `4.12.3` | `6b358baa3995f2433b1f9f8e` | [`0.0.12103039`](https://hashscan.io/testnet/topic/0.0.12103039) | [`0.0.12103045`](https://hashscan.io/testnet/topic/0.0.12103045) | [`0.0.12103043`](https://hashscan.io/testnet/token/0.0.12103043) | `7,188` | **`7,188`** |

`4.12.4` and `4.12.5` corrected the start-date path, v5.0B conditional fields, and rejected-tab revise bindings, and were published on Hedera testnet. `4.12.6` and `4.12.7` removed the 46 standalone section documents and were published with token supply 0. `4.12.8` and `4.12.9` are the current files: the same calculation, plus the validation-report gate and the rejected-project date validator. The Rehab mint of `7,188` was not repeated on the `4.12.4` / `4.12.5` publications.

| Published version | Policy ID | Policy Topic | Instance Topic | Token |
| --- | --- | --- | --- | --- |
| VCS v5.0A `4.12.4` | `6b3606fc1cc33c1111c87d9c` | [`0.0.12107698`](https://hashscan.io/testnet/topic/0.0.12107698) | [`0.0.12107709`](https://hashscan.io/testnet/topic/0.0.12107709) | [`0.0.12107708`](https://hashscan.io/testnet/token/0.0.12107708) |
| VCS v5.0B `4.12.5` | `6b35a2f61cc33c1111c83d41` | [`0.0.12103922`](https://hashscan.io/testnet/topic/0.0.12103922) | [`0.0.12107685`](https://hashscan.io/testnet/topic/0.0.12107685) | [`0.0.12107684`](https://hashscan.io/testnet/token/0.0.12107684) |
