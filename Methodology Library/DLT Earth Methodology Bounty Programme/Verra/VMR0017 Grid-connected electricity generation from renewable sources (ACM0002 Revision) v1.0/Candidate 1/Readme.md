# VMR0017 — Grid-Connected Electricity Generation from Renewable Sources (ACM0002 Revision) v1.0

Guardian policy implementation (v4.12.0) for **Verra VMR0017 v1.0** used with **CDM ACM0002 v22.0**, **VT0011 v1.0**, **CDM TOOL03 v03.0**, and **VCS Standard v5.0**.

## Package Contents

- **Policy file:** [`VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy`](./VMR0017%20Grid-Connected%20Renewable%20Electricity%20Generation%20(ACM0002%20Revision,%20incl.%20Hydropower).policy) (v4.12.0)
- **Manifest:** [`policy.yml`](./policy.yml)
- **Calculation specification:** [`docs/SUBCALCULATIONS.md`](./docs/SUBCALCULATIONS.md)
- **Test cases & verification evidence:** [`docs/TEST-DATA.md`](./docs/TEST-DATA.md)
- **Issue 7708 compliance matrix:** [`AUDIT.md`](./AUDIT.md)
- **Integrity replay record:** [`records/vmr0017-v4.12.0-integrity.record`](./records/vmr0017-v4.12.0-integrity.record)
- **Verra VCS templates (12 files):** [`verra-templates/`](./verra-templates/)
- **UI evidence:** [`docs/ui/`](./docs/ui/)

## Roles and Workflow

The policy uses two participant roles (`Project Participant`, `VVB`) plus the policy owner (`Standard Registry` / `OWNER`):

```text
Project Participant (PP)                  VVB (Assigned Only)                  Standard Registry (OWNER)
------------------------                  -------------------                  -------------------------
1. Register PP profile     --------------------------------------------------> Approve PP & VVB profiles
2. Submit VCS v5.0A PD     --------------------------------------------------> List & Open validation
3. Assign PD to VVB1       -------------> 4. Submit VCS Validation Report
                                          5. Mark validation complete -------> 6. Validate / Reject PD
7. Submit VCS v5.0A MR + CSV tables
   (normalize_mr_inputs -> vmr0017_engine -> keep_vvb_assignment)
8. Assign MR to VVB1       -------------> 9. Confirm ER (field94=1, field95)
                                         10. Verify MR
                                         11. Submit VCS Verification Report -> 12. Approve & Mint VCU
                                                                                   (gated on Positive VR)
```

- **VVB isolation:** `assign_vvb_project` and `assign_vvb` bind assignments to the selected VVB DID; VVB grids filter with `onlyAssignDocuments: true`. Unassigned VVBs see empty grids.
- **Verification gating:** `require_verification_report` blocks Standard Registry approval and minting until a linked `VCS Verification Report` with `verificationConclusion = "Positive"` and `ERverified = field27` exists.
- **Drafts and resubmission:** Save Draft (`DraftEvent`) is enabled on the PD, MR, Validation Report, and Verification Report forms. Rejected projects and reports support edit-and-resubmit, with Standard Registry rejections visible in the PP grid and requiring a rejection reason dialog.

## Important Schemas and Verra VCS Templates

- **Project Description:** `VCS Project Description Template, v5.0A` (`#b1b88b0d-2e07-49b8-9396-2cf831eaca2b`) — collapsible VCS sections with methodology fields, dropdown enums, and advisory text.
- **Monitoring Report:** `VCS Monitoring Report Template, v5.0A` (`#f9b76ab9-6472-4f1c-8463-589e9f1f9533`) — collapsible VCS sections, CSV tables (`field140` monthly meter readings, `field196` fuel consumption, `field197` BESS release events), read-only `EF_Res = 100`, derived `EF_embodied`, derived VT0011 `w_OM` / `w_BM`.
- **Validation Report:** `VCS Validation Report Template, v5.0A` (`#2701351b-cb11-4d9d-b596-b7756388bccc`).
- **Verification Report:** `VCS Verification Report Template, v5.0A` (`#7623bcb9-cdfb-4275-8aae-74efc6930fe6`).
- **Templates folder:** `verra-templates/` packages all 12 Verra VCS v5.0 templates (4 v5.0A for projects starting before 1 July 2027, 4 v5.0B for projects starting on or after 1 July 2027, and the 4 joint templates as reference files only).

## Calculation Engine Summary

All emission quantification runs in `vmr0017_engine` (97 declared LaTeX formulas, 142 linked variables, 14 outputs, zero JavaScript fallback). Preceding it, `normalize_mr_inputs` normalizes omitted optional numeric inputs to `0` and empty CSV tables to zero-row placeholders without performing emission math.

- **CSV Table Wiring:** `tableEg = \sum{egTable}`, `fuelSum = \sum{fuelTable}`, and `releaseSum = \sum{releaseTable}` feed directly into `egUsed` (`EG_PJ,y`), `peff` (`PE_FF,y`), and `pefss` (`PE_FSS,y`).
- **Project Types (ACM0002 Eqs. 12–16, VMR0017 Eqs. 19–20):** Greenfield, retrofit, rehabilitation, replacement (with `EG_historical`, `\sigma_historical`, and `DATE_BaselineRetrofit`), and capacity addition (separate meter or capacity-share allocation).
- **Constants & Weights:** AR5 `GWP_CH4 = 28` (VCS Standard v5.0 §3.14.4); `EF_Res = 100 kg CO2e/MWh` (read-only); `EF_embodied` selected by technology (21 / 13 / 43 / 37 / 8 g CO2e/kWh); `w_OM` / `w_BM` derived per VT0011 paras 86 and 90 with `w_BM = 1 - w_OM`.
- **Grid Consumption & Reservoirs:** `PE_BESS,y` and `PE_PSP,y` apply `EF_OM` (VT0011 Case 2), enforce the 2% charging cap, carry negative ERs forward, and include fossil-generator charging. Reservoir projects require `PD > 4 W/m^2` (blocking `PD <= 4 W/m^2`) and support integrated multi-plant schemes (ACM0002 Eq. 8, up to 8 plants/reservoirs).

## Verification on Local Guardian 3.8.1

Verified on a fresh import into local Guardian 3.8.1 (Hedera testnet):

| Check | Result |
| --- | --- |
| Fresh import & dry-run validation | Valid, 0 errors |
| Locked rehabilitation case (`EG_facility = 60,000`, `EG_hist = 45,000`, `sigma = 3,000`, `EF_CM = 0.62`) | `EG_PJ = 12,000 MWh`, `BE = 7,440`, `LE = 252`, **`ER = 7,188 tCO2e`** |
| CSV `tableEg` wiring (`EG_facility = 0`, 12 CSV rows summing to 60,000 MWh) | `EG_PJ = 12,000 MWh`, **`ER = 7,188 tCO2e`** |
| CSV `fuelSum` (100 tCO2) + `releaseSum` (50 kg, GWP 2000 -> 100 tCO2) | `PE = 200`, **`ER = 6,988 tCO2e`** |
| VVB assignment isolation (project & report) | VVB1 sees assigned doc; VVB2 sees 0 |
| SR Approve before Verification Report | Blocked (0 VPs) |
| Full PP -> VVB -> SR -> Mint (with Positive VCS Verification Report) | Report status **Approved**, VP minted **7,188** |
| Integrity record & replay (`records/vmr0017-v4.12.0-integrity.record`) | **100%** (5/5 steps, 0 errors) |

### Step-by-Step UI Evidence

1. **Roles & Registry Overview:** [`docs/ui/09-v412-sr-overview.png`](./docs/ui/09-v412-sr-overview.png)
2. **Project Validation Step:** [`docs/ui/10-v412-sr-projects.png`](./docs/ui/10-v412-sr-projects.png)
3. **Monitoring Reports Approved:** [`docs/ui/11-v412-sr-reports-approved.png`](./docs/ui/11-v412-sr-reports-approved.png)
4. **Minted Verifiable Presentation (7,188 t):** [`docs/ui/12-v412-vp-7188.png`](./docs/ui/12-v412-vp-7188.png)
5. **Additional UI Screens:** [`docs/ui/01-roles.png`](./docs/ui/01-roles.png), [`docs/ui/02-vcs-form.png`](./docs/ui/02-vcs-form.png), [`docs/ui/03-form-sections.png`](./docs/ui/03-form-sections.png), [`docs/ui/walkthrough.webm`](./docs/ui/walkthrough.webm)

## Answers to Issue 7708 Questions

1. **VCS template variant:** The policy forms implement **VCS v5.0A** (applicable to projects with a start date before **1 July 2027**). All 12 official Verra templates — including the v5.0B templates (for start dates on or after **1 July 2027**) and the 4 joint templates as files only — are packaged in `verra-templates/`.
2. **Technology and project-type scope:** The policy is multi-technology across all VMR0017/ACM0002 grid-connected renewable technologies (hydropower, wind, solar, geothermal, wave/tidal/ocean, BESS, pumped storage) and all five project types (greenfield, retrofit, rehabilitation, replacement, capacity addition). VMR0017 Table 1 applicability is enforced directly in `vmr0017_engine` (hydropower capped at `<= 15 MW` in LDCs; wind/solar/geothermal excluded in high-income countries).
3. **Monitoring Report period:** Each Monitoring Report represents one monitoring period bounded by `pstart` and `pend` (YYYYMMDD), validated for `pend > pstart`, with all metered generation and emission quantities representing totals for that monitoring period (typically one calendar year).
4. **Embodied-emission leakage for retrofit/rehabilitation/replacement:** The engine conservatively applies `EG_PJ,y * EF_embodied * 0.001` across greenfield, capacity addition, and retrofit/rehabilitation/replacement projects (yielding 252 tCO2e leakage and 7,188 tCO2e net ER for the 12,000 MWh hydro rehabilitation reference case).
5. **Blank optional inputs:** `normalize_mr_inputs` runs immediately before `vmr0017_engine` and sets any omitted or blank optional numeric input to `0` and any empty CSV table to a zero-row placeholder, guaranteeing optional blanks evaluate cleanly as `0` without failing the math block.
