# Issue 7708 Compliance Matrix (VMR0017 v4.12.0)

| # | Severity | Requirement Summary | Status | Evidence |
| --- | --- | --- | --- | --- |
| 1 | Blocker | VVB validation & Validation Report before SR | Met | `sr_open_validation_btn`, `assign_vvb_project`, `create_vvb_validation_report` (VCS v5.0A), `vvb_submit_validation_btn`, `sr_validate_project_btn` verified on local Guardian 3.8.1 |
| 2 | Blocker | VCS templates integrated into PD, MR, Validation, Verification | Met | Active PD/MR/Validation/Verification schemas are VCS v5.0A with collapsible sub-schemas; all 12 Verra templates packaged in `verra-templates/` |
| 3 | Blocker | `EG_PJ,y` equations for retrofit/rehab/replacement/capacity addition | Met | ACM0002 Eqs. 12–16 & VMR0017 Eqs. 19–20 in `vmr0017_engine`; Rehab 12,000 MWh -> **7,188 t** and Capacity Addition -> **5,990 t** verified via API |
| 4 | Blocker | AR5 GWP of CH4 = 28 | Met | `gwpch4c = 28` read-only constant; Flash Geothermal case produces `PE_GP = 12,000 t` |
| 5 | Blocker | VT0011 OM/BM weights derived, sum = 1 | Met | `wom` derived from technology, CP, LDC; `wbm = 1 - wom`; Hydro CP1 gives `0.4 / 0.6` and `ER = 29,950 t` |
| 6 | Blocker | BESS & PSP consumption EF, 2% cap, negative ER carryover, fossil charging | Met | `pebess`/`pepsp` use `efom` (VT0011 Case 2), `blocked` enforces 2% cap, `carry` preserves negative ERs, `fossilmwh * efom` included; verified via Cases 6A & 6B |
| 7 | Blocker | Reservoir `PD <= 4` blocked, required inputs, Eq. 8 integrated hydro | Met | `pdBlocked`, `resMissing`, `capMissing`, 8-plant Eq. 8 sums; Case 7 (`PD = 3`) gives `applicable = 0, ER = 0` |
| 8 | Blocker | Fixed methodology values preset & read-only | Met | `EF_Res = 100` (`readOnly: true`), `efemb` derived by technology (21/13/43/37/8/efother) |
| 9 | Blocker | Test data, expected results, UI walkthrough, integrity replay | Met | 10 API-verified cases in `docs/TEST-DATA.md`, local Guardian 3.8.1 screenshots (`docs/ui/09..12`), minted VP 7,188, replay 100% (`records/vmr0017-v4.12.0-integrity.record`) |
| 10 | Blocker | Monitoring period dates & overlap prevention | Partly met | `pstart`/`pend` validated (`pend > pstart`); engine `ov1..ov6` checks prior windows; `keep_vvb_assignment` overlap check against SR-owned `approved_report` did not trigger on dry-run duplicate test (documented in `TEST-DATA.md`) |
| 11 | Major | VVB assignment reachable & grids filtered | Met | `assign_vvb_project` & `assign_vvb` active; VVB1=1 / VVB2=0 isolation verified on both project and report |
| 12 | Major | Verification report linked & gates approval/mint | Met | `link_verification_report` & `require_verification_report` block Approve before Positive VR (0 VPs) and mint 7,188 after Positive VR |
| 13 | Major | Resubmission after rejection & SR rejection visible to PP | Met | `edit_rejected_project` & `edit_rejected_report` wired through `normalize_mr_inputs -> vmr0017_engine`; SR Reject uses `selector-dialog`; `report_grid_pp_reports_sr_rejected` added |
| 14 | Major | Save Draft enabled | Met | `DraftEvent` wired on PD, MR, Validation Report, and Verification Report |
| 15 | Major | Applicability conditions structured & Table 1 enforced | Met | `tableHydroBad` (`<= 15 MW`, LDC) & `tableIncomeBad` enforced in `vmr0017_engine` (verified by Case 10: 96 MW hydro -> `applicable = 0`) |
| 16 | Major | Additionality & baseline-scenario aligned with VMR0017 §6–7 | Met | Positive-list/TOOL32 wording removed; VCS v5.0A PD sections aligned with VT0008 investment & common-practice analysis |
| 17 | Major | Monitored data in CSV tables wired into calculation | Met | `field140` (`tableEg`), `field196` (`fuelSum`), `field197` (`releaseSum`) wired directly into `egUsed`, `peff`, `pefss`; verified by Cases 2 & 3 |
| 18 | Major | Form best practices (advisory text, sub-schemas, enums, preset) | Met | Advisory text on fields, collapsible VCS sub-schemas, dropdown enums, `preset: true` on `add_report_bnt` |
| 19 | Major | Enum/boolean inputs instead of fragile free text | Met | `field34`, `field45`, `field46`, `field8`, `field9`, `field14`, PD `field2/5/7/8/12/13` use strict enums |
| 20 | Major | Complete, consistent Readme with guide, screenshots, workflow | Met | `Readme.md` & `docs/SUBCALCULATIONS.md` match v4.12.0 policy, document local Guardian 3.8.1, and answer all 5 questions |
| 21 | Major | Valid `policy.yml` manifest with taxonomy tags | Met | Stale `policy-manifest.yml` removed; `policy.yml` uses valid category, resource types, methodology fields, and taxonomy tags |
| 22 | Minor | Multi-fuel `PE_FF,y` with TOOL03 Options A & B | Met | CSV `field196` (`fuelSum`) + 5 Option B & 5 Option A terms in `peff` |
| 23 | Minor | Non-exclusive `PE_GP,y` & working-fluid GWP used | Met | `pegp` sums dry/flash + binary + `mworking * gwpwf` |
| 24 | Minor | Remove dead sub-flows, dead schemas, unused SR role | Met | Removed 4 dead buttons, 16 dead addon/sub-flow blocks, 4 dead schemas, and unused `"Standard Registry"` from `policyRoles` |
| 25 | Minor | Fix dead links in Readme and manifest | Met | All Readme links point to files inside `Candidate 1/`; dead Hackathon 404 URLs removed |
| 26 | Minor | Text cleanup, no "1 January 2027", clean versioned policy | Met | All 10 occurrences of "1 January 2027" updated to "1 July 2027", stale TOOL30 note removed, policy named cleanly at `version: 4.12.0` |
