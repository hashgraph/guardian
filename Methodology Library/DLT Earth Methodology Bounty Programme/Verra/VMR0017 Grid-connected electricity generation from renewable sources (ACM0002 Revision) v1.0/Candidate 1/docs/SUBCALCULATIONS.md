# VMR0017 Sub-Calculations & Engine Reference

## Math and Logic Block Inventory

All methodology emission quantification executes inside `vmr0017_engine` using declared LaTeX formulas with zero JavaScript fallback. Non-mathematical workflow plumbing and input normalization live in four `customLogicBlock` nodes with strict `Number.isFinite` validation (any non-finite value throws rather than falling back silently):

| Block Tag | Block Type | JS Chars | JS Lines | Declared Formulas | Purpose |
| --- | --- | ---: | ---: | ---: | --- |
| `vmr0017_engine` | `mathBlock` | 0 | 0 | 97 (142 vars, 14 outputs) | All VMR0017 / ACM0002 / VT0011 / TOOL03 equations |
| `normalize_mr_inputs` | `customLogicBlock` | 3,163 | 47 | 0 | Initializes omitted optional numeric fields to `0` (throwing on non-numeric strings) and empty CSV tables to 1-row zero placeholders; zero emission math |
| `keep_vvb_assignment` | `customLogicBlock` | 2,726 | 74 | 0 | Preserves VVB assignment across MR recalculations and rejects cross-document monitoring-period overlaps against approved reports (`type="report", option.status="Approved"` and `type="approved_report_sr"`) |
| `require_verification_report` | `customLogicBlock` | 1,963 | 54 | 0 | Gates SR approval/minting on `field94=1`, `field96>0`, a matching Positive `vvb_verification_report`, and SR-side cross-document period non-overlap |
| `link_verification_report` | `customLogicBlock` | 667 | 24 | 0 | Attaches the referenced monitoring report's `messageId` to the Verification Report's `relationships` array |

## Declared Formula Architecture (`vmr0017_engine`)

1. **CSV Table Aggregations:** `tableEg = \sum{egTable}` (`field140.eg_mwh`), `fuelSum = \sum{fuelTable}` (`field196.tco2`), `releaseSum = \sum{releaseTable}` (`field197.mass_kg`).
2. **Baseline Electricity (`EG_PJ,y`):** Greenfield (`egUsed`), Capacity Addition, determined by technology as ACM0002 v22.0 prescribes: for solar PV, wind, wave or tidal plants, `EG_PJ,y = EG_PJ_Add,y` from direct metering of the added units (ACM0002 v22.0 para 60, Eq. (13)), and a report whose added units are not separately metered (`separateMeter < 1`) does not issue (`gateSum` > 0, `applicable = 0`); for hydro or geothermal plants, the historical approach of section 5.5.1.4, `EG_PJ,y = max(0, EG_facility,y - (EG_historical + sigma_historical))` (ACM0002 v22.0 para 61, Eqs. (14) and (16); `DATE_BaselineRetrofit` applies only to retrofit or replacement projects). Neither VMR0017 v1.0 (section 8.1: "No changes or additions to ACM0002") nor ACM0002 v22.0 defines a capacity-share apportionment, so none is applied; the added and existing capacity fields are informational only, Retrofit / Rehabilitation / Replacement (ACM0002 Eqs. 12–16: 5-year historical mean `histmean`, sample standard deviation `sigma`, `DATE_BaselineRetrofit` gate `before`, `incr = max(0, egUsed - histmean - sigma)`).
3. **Combined Margin Emission Factor (`EF_grid,CM,y`):** VT0011 paras 86 & 90 weights (`w_OM = 1.0` for LDC; `0.5 / 0.4 / 0.3` for wind/solar across CP1/CP2/CP3; `0.4 / 0.25` for other technologies; `w_BM = 1 - w_OM`; `efcm = wom * efom + wbm * efbm`).
4. **Project Emissions (`PE_y`):**
   - `PE_FF,y`: CSV `fuelSum` or TOOL03 Option B (5 fuel terms) + Option A (5 carbon-mass terms `m * w_C * 44/12`).
   - `PE_GP,y`: Non-exclusive dry/flash steam + binary non-condensable + working-fluid leakage (`mworking * gwpwf`) using AR5 `GWP_CH4 = 28`.
   - `PE_HP,y`: Reservoir power density `PD = (Cap_PJ - Cap_BL) / (A_PJ - A_BL)` including 8-plant integrated hydro (ACM0002 Eq. 8); `PD <= 4 W/m^2` blocked (`applicable = 0`); `4 < PD <= 10` uses read-only `EF_Res = 100 kg CO2e/MWh`; `PD > 10` yields `0`.
   - `PE_BESS,y` & `PE_PSP,y`: `EC * EF_OM * (1 + TDL)` (VT0011 Case 2 `EF_OM`), plus fossil-generator charging `fossilmwh * efom` and 2% charging-cap gate (`blocked`).
   - `PE_FSS,y`: Fire-suppression release (`releaseSum` or `massfss + rel2 + rel3`) divided by 1,000 times `gwpfss`.
5. **Leakage Emissions (`LE_y`):** `EG_PJ,y * EF_embodied * 0.001` per VMR0017 s9.1 EF_embodied table (21 hydro, 13 wind, 43 solar PV, 37 geothermal, 8 marine, or `efother`).
6. **Emission Reductions, Carryover & Mint Gate:** `raw = BE - PE - LE`, `net = raw - priorneg`, `ER_y = applicable * (1 - blocked) * max(0, net)`, negative-ER carryover `carry`, and VVB confirmation tolerance `mintGate`.

## Equations Outside Runtime MR Calculation (Ex-Ante / External Tools)

The following upstream methodology derivations occur ex-ante in validated PD workbooks or national grid tools and enter the MR as verified inputs:
- **VT0011 / TOOL07 plant-level dispatch derivation of `EF_grid,OM,y` and `EF_grid,BM,y`** from national power-plant fuel/generation datasets.
- **VT0008 / TOOL01 ex-ante additionality** (regulatory surplus, investment analysis and common practice; barrier analysis is not applicable under VMR0017) documented in the VCS PD.
- **TOOL03 Option B `NCV * EF_CO2` decomposition** (entered as combined fuel emission factor `fuelef` or pre-multiplied CSV `tco2`).

## Design Questions Addressed

1. **VCS v5.0A vs v5.0B templates:** Current policy variants are `VMR0017_v4.12.8_VCS-v5.0A.policy` (project start date `< 2027-07-01`) and `VMR0017_v4.12.9_VCS-v5.0B.policy` (project start date `>= 2027-07-01`). The 46 standalone section documents are removed. VCS sections stay inside the Project Description and Monitoring Report. The 97 formulas are the same as `4.12.6` / `4.12.7`. `require_validation_report` and `require_validation_report_sr` require a linked Validation Report with `validationConclusion = Positive` before the project can be marked submitted or validated. `validate_pd_resubmit_start_date` runs on rejected-project revise. Both files also preserve Project Participant ownership through `reassign_report` (`actor: "owner"`) and `require_verification_report` (`pp_project_owner_source` -> direct `sr_save_approved_report -> vmr0017_er_gate -> mintToken`) so minted VCUs transfer directly to the Project Participant account. All 12 official Verra templates remain packaged in `verra-templates/`.
2. **Formula engine vs JS:** All 97 methodology equations are declared LaTeX formulas in `vmr0017_engine` (`0` JS characters); only non-mathematical normalization, assignment preservation, and approval gating use `customLogicBlock`.
3. **Cross-document period overlap:** Enforced in both `keep_vvb_assignment` (on submission) and `require_verification_report` (at SR approval) against `type="report", option.status="Approved"` and `type="approved_report_sr"`, in addition to the 6 prior-window formulas (`ov1..ov6`) inside `vmr0017_engine`.
4. **CSV table inputs:** `field140`, `field196`, and `field197` sum directly into `egUsed`, `peff`, and `pefss` via `\sum{...}` declared formulas.
5. **Hydropower & country-income applicability:** VMR0017 Table 1 rules (`<= 15 MW` hydropower cap, high-income country exclusion for wind/solar/geothermal, and `PD > 4 W/m^2` reservoir rule) are enforced directly in `gateSum` and `applicable`.
