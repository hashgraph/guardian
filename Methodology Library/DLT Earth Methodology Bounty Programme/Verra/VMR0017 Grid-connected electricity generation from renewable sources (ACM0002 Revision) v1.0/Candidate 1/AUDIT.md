# VMR0017 Compliance Matrix (Issue #7708)

| # | Severity | Requirement | Status | Evidence |
| --- | --- | --- | --- | --- |
| 1 | Blocker | Project validation workflow & Validation Report before SR Validate | Met | VVB assignment, `create_vvb_validation_report` (VCS v5.0A), `vvb_submit_validation_btn`, and `sr_validate_project_btn` verified for both Rehab & VCS 1774 |
| 2 | Blocker | Official Verra VCS v5.0 schemas & templates | Met | Active PD/MR/Validation/Verification schemas use VCS v5.0A collapsible structure; all 12 official templates packaged in `verra-templates/` |
| 3 | Blocker | ACM0002 Eqs. 12–16 & VMR0017 Eqs. 19–20 (retrofit/rehab/cap add) | Met | Implemented in `vmr0017_engine` declared LaTeX formulas; Rehab `12,000 -> 7,188 t`. Capacity addition follows ACM0002 v22.0: solar PV, wind, wave or tidal uses directly metered `EG_PJ_Add` (para 60, Eq. (13)) and an unmetered addition does not issue; hydro or geothermal uses the historical approach (para 61, Eqs. (14) and (16)). The former capacity-share apportionment, which neither VMR0017 v1.0 nor ACM0002 v22.0 defines, is removed |
| 4 | Blocker | AR5 `GWP_CH4 = 28` (VCS Standard v5.0 §3.14.4) | Met | `gwpch4c = 28` in `vmr0017_engine`; Flash Geothermal `PE_GP = 12,000 t` |
| 5 | Blocker | VT0011 `w_OM` / `w_BM` derived automatically | Met | `wom` derived per VT0011 paras 86/90, `wbm = 1 - wom`; Hydro CP1 `0.4/0.6`, LDC `1.0/0.0` |
| 6 | Blocker | `PE_BESS` / `PE_PSP` use `EF_OM`, 2% cap, carryover, fossil charging | Met | VT0011 Case 2 `efom`, 2% cap (`blocked`), `carry`, and `fossilmwh * efom` verified (Cases 6A & 6B) |
| 7 | Blocker | Reservoir `PD <= 4` blocked, required inputs, Eq. 8 integrated hydro | Met | `pdBlocked` & `resMissing` block `PD <= 4` (Case 7); 8-plant Eq. 8 integrated hydro formulas active |
| 8 | Blocker | Read-only `EF_Res = 100`, derived `EF_embodied` by technology | Met | `efresc = 100` (`readOnly: true`); `efemb` selects 21/13/43/37/8/`efother` (verified on hydro & VCS 1774 solar PV) |
| 9 | Blocker | Full E2E test evidence, minting, screenshots, replay 100% | Met | 12 API cases, live mints `7188` & `25986`, UI screenshots `09`–`21`, walkthrough MP4, replay `100%` |
| 10 | Blocker | Monitoring period validation & cross-document duplicate rejection | Met | `pstart`/`pend` validated, `ov1..ov6` active, and `keep_vvb_assignment` + `require_verification_report` reject exact (`20300101–20301231`) and partial (`20300601–20310531`) overlaps against approved reports (`REJECTED`, `ER=0`, `mintGate=0`, no 2nd VP) |
| 11 | Major | VVB assignment isolation on projects and reports | Met | `assign_vvb_project` & `assign_vvb` isolate queues (`VVB1=1, VVB2=0`) |
| 12 | Major | SR Approve/Mint gated on Positive Verification Report | Met | `link_verification_report` & `require_verification_report` block pre-VR mint (`0 VPs`) and mint after Positive VR |
| 13 | Major | Edit/resubmit rejected PD & MR, SR rejection visible to PP | Met | `edit_rejected_project`, `edit_rejected_report`, SR Reject dialog, `report_grid_pp_reports_sr_rejected` |
| 14 | Major | Draft save on forms | Met | `DraftEvent` wired on PD, MR, Validation Report, Verification Report |
| 15 | Major | VMR0017 Table 1 applicability enforced | Met | `tableHydroBad` (`<= 15 MW`) & `tableIncomeBad` enforced (verified on 96 MW hydro `applicable=0` and VCS 1774 LDC solar `applicable=1`) |
| 16 | Major | Additionality aligned with VMR0017 §6–7 & VT0008 | Met | Stale positive-list/TOOL32 wording removed |
| 17 | Major | CSV monitored tables wired into calculation | Met | `field140` (`tableEg`), `field196` (`fuelSum`), `field197` (`releaseSum`) wired into `egUsed`, `peff`, `pefss` |
| 18 | Major | Form best practices (advisory text, collapsible sub-schemas, enums, preset) | Met | Advisory text, collapsible VCS sections, dropdown enums, `preset: true` on `add_report_bnt` |
| 19 | Major | Strict enum/boolean inputs | Met | Strict enums on `field34`, `field45`, `field46`, `field8/9/14`, PD choice fields |
| 20 | Major | Complete, consistent documentation | Met | `Readme.md`, `docs/SUBCALCULATIONS.md`, `docs/TEST-DATA.md`, `AUDIT.md` synchronized with the published versions `4.12.2` (v5.0A) and `4.12.3` (v5.0B) |
| 21 | Major | Valid `policy.yml` manifest with taxonomy tags | Met | Stale `policy-manifest.yml` removed; `policy.yml` lists `4.12.2` and `4.12.3` |
| 22 | Minor | Multi-fuel `PE_FF,y` (TOOL03 Options A & B) | Met | CSV `field196` + 5 Option B & 5 Option A terms in `peff` |
| 23 | Minor | Non-exclusive `PE_GP,y` & working-fluid GWP | Met | `pegp` sums dry/flash + binary + `mworking * gwpwf` |
| 24 | Minor | Dead sub-flows, dead schemas, unused SR role removed | Met | Removed 4 dead buttons, 16 dead blocks, 4 dead schemas, unused `"Standard Registry"` role |
| 25 | Minor | Valid internal links in Readme & manifest | Met | All links point inside `Candidate 1/`; dead URLs removed |
| 26 | Minor | Text cleanup ("1 July 2027"), clean versioned policy | Met | All 10 "1 January 2027" strings updated to "1 July 2027", stale TOOL30 note removed, policy files named for published versions `4.12.2` and `4.12.3` |
| 27 | Major | VCS v5.0B variant (>= 1 July 2027) & runtime date-range guards | Met | `VMR0017_v4.12.3_VCS-v5.0B.policy` (649 pruned v5.0B schemas), `check_pd_start_date` + `normalize_mr_inputs` guards verified; published on testnet as `4.12.3` (topic `0.0.12103039`, token `0.0.12103043`); the earlier `4.12.1` publication (topic `0.0.12101485`, token `0.0.12101491`) is superseded & 100% replay (`records/vmr0017-v4.12.1-v5.0B-integrity.record`) |
| 28 | Major | Minted VCUs transferred to Project Participant account | Met | Fixed in both v5.0A & v5.0B (`reassign_report.actor="owner"`, `pp_project_owner_source`, direct `sr_save_approved_report -> vmr0017_er_gate -> mintToken`); mirror node confirms PP `0.0.12099949` balance = `7,188`, SR `0.0.12046651` = `0` |
| 29 | Major | Best-practices conformance doc, official methodology/tool PDFs & Excel datasets | Met | `docs/BEST_PRACTICES.md`; `methodology/` contains official Verra `VMR0017-v1.0.pdf`, 8 cited UNFCCC CDM / Verra VCS tool PDFs, and `VMR0017-Rehab-Case-Dataset.xlsx` + `VMR0017-VCS1774-Dataset.xlsx` |
| 30 | Major | Capacity addition `EG_PJ,y` aligned with ACM0002 v22.0 (no capacity-share apportionment) | Met | Both `VMR0017_v4.12.2_VCS-v5.0A.policy` and `VMR0017_v4.12.3_VCS-v5.0B.policy`: `egShare`, `egAddUsed` and `gateSum` implement ACM0002 v22.0 para 60 / Eq. (13) and para 61 / Eqs. (14), (16); dry-run cases 8A-8C in `docs/TEST-DATA.md`; published on Hedera testnet as `4.12.2` (v5.0A, token `0.0.12102961`) and `4.12.3` (v5.0B, token `0.0.12103043`), each minting `7,188` Rehab VCUs to PP `0.0.12099949` |
