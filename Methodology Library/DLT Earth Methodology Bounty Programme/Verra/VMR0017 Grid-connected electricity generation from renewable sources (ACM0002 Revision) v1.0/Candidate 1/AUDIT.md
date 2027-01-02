# VMR0017 Compliance Matrix (Issue #7708)

Current published pair: **4.12.10** (VCS v5.0A) and **4.12.11** (VCS v5.0B).
**26 / 26 items Met**: 10 Blockers, 11 Major and 5 Minor.

| # | Severity | Item (from #7708) | Status | Evidence (file, formula, dry-run result, screenshot/log) |
| --- | --- | --- | --- | --- |
| 1 | Blocker | Project validation workflow & Validation Report before SR Validate | Met | `require_validation_report` and `require_validation_report_sr` require a linked `Positive` VCS Validation Report. On both published variants, VVB submission and registry Validate before that report did not validate the project; after the Positive report, each project became `Validated`. |
| 2 | Blocker | Official Verra VCS v5.0 schemas & templates | Met | Twelve official Verra VCS v5.0 templates are in `verra-templates/`: four v5.0A, four v5.0B and four joint reference templates. Each current policy has 12 `requestVcDocumentBlock` forms: registry index, PP profile, VVB profile, geolocation, monitoring period, PD, PD revise, MR, MR revise, VVB ER confirmation, Validation Report and Verification Report. VCS sections are nested sub-schemas inside PD and MR; there are no standalone section documents. |
| 3 | Blocker | ACM0002 Eqs. 12–16 & VMR0017 Eqs. 19–20 (retrofit/rehab/cap add) | Met | `vmr0017_engine` implements ACM0002 v22.0 paras 59–64. Both published variants calculated rehabilitation ER = 7,188 and VCS 1774 ER = 25,986.5344. Dry-runs of both current files: unmetered solar capacity addition ER = 0; metered solar capacity addition ER = 6,368; hydro capacity addition ER = 7,188. |
| 4 | Blocker | AR5 `GWP_CH4 = 28` (VCS Standard v5.0 §3.14.4) | Met | `gwpch4c = 28` in `vmr0017_engine`; Flash Geothermal `PE_GP = 12,000 t` |
| 5 | Blocker | VT0011 `w_OM` / `w_BM` derived automatically | Met | `wom` derived per VT0011 paras 86/90, `wbm = 1 - wom`; Hydro CP1 `0.4/0.6`, LDC `1.0/0.0` |
| 6 | Blocker | `PE_BESS` / `PE_PSP` use `EF_OM`, 2% cap, carryover, fossil charging | Met | VT0011 Case 2 `efom`, 2% cap (`blocked`), `carry`, and `fossilmwh * efom` verified (Cases 6A & 6B) |
| 7 | Blocker | Reservoir `PD <= 4` blocked, required inputs, Eq. 8 integrated hydro | Met | `pdBlocked` & `resMissing` block `PD <= 4` (Case 7); 8-plant Eq. 8 integrated hydro formulas active |
| 8 | Blocker | Read-only `EF_Res = 100`, derived `EF_embodied` by technology | Met | `efresc = 100` (`readOnly: true`); `efemb` selects 21/13/43/37/8/`efother` (verified on hydro & VCS 1774 solar PV) |
| 9 | Blocker | Full E2E test evidence, minting, screenshots, replay 100% | Met | Both published variants completed the full workflow on local Guardian 3.8.1 and minted Rehabilitation hydro 7,188 and VCS 1774 25,986 VCUs. Excel datasets are in `methodology/`. UI walkthrough evidence from earlier publications is indexed in `Readme.md`; the 100% integrity replay records describe superseded publications `4.12.0` and `4.12.1`. |
| 10 | Blocker | Monitoring period validation & cross-document duplicate rejection | Met | Both published variants calculated an overlapping Monitoring Report with `ER = 0`, `applicable = 0` and `mintGate = 0`. `keep_vvb_assignment` and `require_verification_report` also reject overlaps against approved reports. |
| 11 | Major | VVB assignment isolation on projects and reports | Met | `assign_vvb_project` and `assign_vvb` bind each project and report to the selected VVB DID; VVB grids use `onlyAssignDocuments: true`. Earlier isolation test: assigned VVB saw 1 document and the unassigned VVB saw 0. |
| 12 | Major | SR Approve/Mint gated on Positive Verification Report | Met | `link_verification_report` and `require_verification_report` gate approval and minting. On both published variants, registry Approve before a Positive Verification Report left the report `Verified` and supply unchanged; after the Positive report, the registry minted the VCUs. |
| 13 | Major | Edit/resubmit rejected PD & MR, SR rejection visible to PP | Met | `edit_rejected_project` runs `validate_pd_resubmit_start_date` before `save_resubmit_project` (v5.0A `projectStartDate < 2027-07-01`, v5.0B `startDate >= 2027-07-01`). In `4.12.6` / `4.12.7` that validator existed and had no incoming event. `edit_rejected_report` has `stopPropagation` and runs `normalize_mr_inputs`. Grids: `project_grid_pp_2_rejected_projects_own`, `report_grid_pp_reports_rejected`, `report_grid_pp_reports_sr_rejected` |
| 14 | Major | Draft save on forms | Met | `DraftEvent` wired on PD, MR, Validation Report, Verification Report |
| 15 | Major | VMR0017 Table 1 applicability enforced | Met | `tableHydroBad` (`<= 15 MW`) & `tableIncomeBad` enforced (verified on 96 MW hydro `applicable=0` and VCS 1774 LDC solar `applicable=1`) |
| 16 | Major | Additionality aligned with VMR0017 §6–7 & VT0008 | Met | Stale positive-list/TOOL32 wording removed |
| 17 | Major | CSV monitored tables wired into calculation | Met | `field140` (`tableEg`), `field196` (`fuelSum`), `field197` (`releaseSum`) wired into `egUsed`, `peff`, `pefss` |
| 18 | Major | Form best practices (advisory text, collapsible sub-schemas, enums, preset) | Met | Advisory text, collapsible VCS sections, dropdown enums, `preset: true` on `add_report_bnt`. v5.0B Project Description and Monitoring Report now use the same `document.conditions` as v5.0A (technology and retrofit/rehabilitation/replacement fields) |
| 19 | Major | Strict enum/boolean inputs | Met | Strict enums on `field34`, `field45`, `field46`, `field8/9/14`, PD choice fields |
| 20 | Major | Complete, consistent documentation | Met | `Readme.md`, `policy.yml`, `AUDIT.md`, `docs/SUBCALCULATIONS.md`, `docs/TEST-DATA.md` and `docs/BEST_PRACTICES.md` identify `4.12.10` and `4.12.11` as the current published pair and record their on-chain mints. |
| 21 | Major | Valid `policy.yml` manifest with taxonomy tags | Met | `policy.yml`: version `4.12.11`; `policy_files` lists `VMR0017_v4.12.10_VCS-v5.0A.policy` and `VMR0017_v4.12.11_VCS-v5.0B.policy`, each with its internal version and applicability. |
| 22 | Minor | Multi-fuel `PE_FF,y` (TOOL03 Options A & B) | Met | CSV `field196` + 5 Option B & 5 Option A terms in `peff` |
| 23 | Minor | Non-exclusive `PE_GP,y` & working-fluid GWP | Met | `pegp` sums dry/flash + binary + `mworking * gwpwf` |
| 24 | Minor | Dead sub-flows, dead schemas, unused SR role removed | Met | Removed 4 dead buttons, 16 dead blocks, 4 dead schemas, unused `"Standard Registry"` role |
| 25 | Minor | Valid internal links in Readme & manifest | Met | All links point inside `Candidate 1/`; dead URLs removed |
| 26 | Minor | Text cleanup ("1 July 2027"), clean versioned policy | Met | Internal versions match the file names `4.12.10` and `4.12.11`. Only these two policy files are in the candidate folder. Historical integrity records retain their original `4.12.0` and `4.12.1` names. |

## Additional conformance checks

| Check | Status | Evidence |
| --- | --- | --- |
| VCS v5.0A / v5.0B date-range guards, including revision | Met | Published policies refused out-of-range start dates with HTTP 422, as recorded below. `edit_rejected_project` runs `validate_pd_resubmit_start_date`. Both variants have four Project Description conditions and three Monitoring Report conditions. |
| Minted VCUs transferred to the Project Participant | Met | Mirror node: PP `0.0.12099949` holds 33,174 VCUs of `0.0.12133472` and 85,144 VCUs of `0.0.12133581`; SR `0.0.12046651` holds 0. |
| Best practices, methodology PDFs and Excel datasets | Met | `docs/BEST_PRACTICES.md`; official PDFs and both calculation workbooks in `methodology/`. |
| Capacity addition aligned with ACM0002 v22.0 | Met | `egShare`, `egAddUsed` and `gateSum`; dry-run cases recorded under item 3. |

## Current Hedera testnet evidence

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

## Questions for the contributor

1. **Which VCS template variant does the policy target?** Both variants are supported by separate policies. `VMR0017_v4.12.10_VCS-v5.0A.policy` applies to projects starting before 1 July 2027, and `VMR0017_v4.12.11_VCS-v5.0B.policy` applies to projects starting on or after 1 July 2027. Document validators enforce the applicable range on initial submission and on revision of rejected projects.
2. **Is the policy meant to be hydropower-only?** No. The technology enum accepts hydro, wind, solar, geothermal, wave, tidal, ocean and other renewable technologies, subject to VMR0017 Table 1 and, for technologies without a listed default, a supplied embodied-emissions factor. Supported project types are greenfield, retrofit, rehabilitation, replacement and capacity addition. BESS and pumped storage are accounted for as associated storage, and integrated hydropower is supported. Applicability gates block issuance outside the implemented conditions, including hydropower above 15 MW or outside an LDC, specified technologies in high-income countries, reservoirs with power density at or below 4 W/m², and unmetered solar, wind, wave or tidal capacity additions.
3. **Is each Monitoring Report meant to cover exactly one calendar year?** No. Each Monitoring Report covers one monitoring period defined by its start and end dates. The `field7` and `field92` descriptions state that the period need not be a calendar year. Inputs are the measured totals for that period; the engine does not annualize or prorate them. The report year is used for the retrofit baseline cutoff. Reversed periods and periods overlapping previously reported periods do not issue, and the registry mints the floored emission reductions of the verified report.
4. **Is applying embodied-emission leakage to retrofit, rehabilitation and replacement deliberate?** Yes. VMR0017 v1.0 §8.3, p. 10, defines the lifecycle scope of leakage across construction, operation and decommissioning, and gives equations only for greenfield plants (Eq. 19) and capacity additions (Eq. 20). No separate equation specifies retrofit, rehabilitation or replacement. The policy deliberately extends the same factor to the incremental quantity `EG_PJ,y` credited for those projects, before `DATE_BaselineRetrofit`. This is a conservative implementation choice: it deducts more leakage than setting leakage to zero for those project types. In the rehabilitation case, 12,000 MWh × 21 g CO2e/kWh gives 252 tCO2e.
5. **How does `vmr0017_engine` behave when an optional input is left blank?** `normalize_mr_inputs` converts listed missing, null or blank numeric inputs to 0 before the calculation and initializes empty monitoring tables with zero-valued rows. A blank `field13` defaults to the reservoir emission factor 100. A non-numeric or non-finite value in a listed numeric field raises an error. Zero does not bypass applicability: blank reservoir data for a project requiring reservoir inputs, or a missing baseline retrofit date for a retrofit project, prevents issuance through `resMissing`, `capMissing` or `dateMissing`.

## Methodology comparison

The side-by-side mapping from VMR0017 v1.0, ACM0002 v22.0, VT0011 v1.0 and related tools to declared formulas and executed results is in [docs/SUBCALCULATIONS.md](docs/SUBCALCULATIONS.md#side-by-side-methodology-comparison).

## Superseded versions

Versions `4.12.0` through `4.12.9`, including `4.12.8` and `4.12.9`, are superseded by `4.12.10` (VCS v5.0A) and `4.12.11` (VCS v5.0B). Only the current pair is included in this folder.
