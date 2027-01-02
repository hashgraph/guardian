# Sub-calculations

All methodology calculations execute inside the ex-ante and ex-post math blocks of both policy files (`pp_err_calculation_pd_vcs_ex_ante` and `pp_err_calculation_mr_vcs_ex_post`). Guardian 3.8.1 `MathEngine.validate()` accepts every declared formula in both blocks. Every methodology equation—including TOOL30 Option 2 (`fnFNRB2Val`), fossil-fuel `COEF` (`fnCOEFAmass`, `fnCOEFAvol`, `fnCOEFB`), `PE_FF` (`fnPEFFRow`), `PE_EC` (`fnPEEC`, `fnHSPP`, `fnEFSPP`), and ex-post ex-ante pro-rating and variance (`fnProRate`, `fnPctDiff`)—executes through the declared formula engine via `FX(name, args)` and `SV(name)` with zero JavaScript fallback anywhere: if a declared formula or scope variable is missing or evaluates to a non-finite value, the calculation throws.

Hand values were calculated independently and verified against live Guardian 3.8.1 API outputs.

## Declared-formula parity and fNRB determination

The declared block outputs `creditedBE`, `projectPE`, and `emissionReduction` evaluate across every project section, every baseline fuel, all three water-quantity options (Option 1, Option 2.1, and Option 2.2 with the 5.5 L/person/day cap), and every `fNRB` source (fossil fuel `1`, UNFCCC Option 1, TOOL30 Option 2 with the `0.74` factor, TOOL33 Option 3, or `0` when a non-fossil fuel has no matching section 9.2 determination).

Both `declaredTotal` and `keepDeclared` enforce strict throw-on-mismatch parity between the declared formula outputs and the per-section/per-fuel audit rows: any discrepancy exceeding `1e-6 * max(1, |value|)` throws an error rather than overwriting the declared output.

Inputs for the charcoal reference case: `Q = 1,000,000 L` (Option 1), `P_y = 10,000`, `m = 0.95` (ex-ante; `m = 1` and `999,900 L` ex-post), `X_boil = 0.88`, `eta_wb = 0.15` so `SEC = 357.48 / 0.15 = 2,383.2 kJ/L`, `Adj_LE = 0.95`, one fuel "Charcoal (combustion + production)" with `BL_fuel = 1`, typed `fNRB = 1`, `EF_CO2 = 165.22 t/TJ`, `EF_nonCO2 = 44.83 t/TJ` (VMR0015 s9.1).

| Case | Hand, t CO2e | Declared & API block output, t CO2e |
|---|---:|---:|
| Charcoal, `fNRB = 0` (no section 9.2 determination) | BE 84.851419435 / PE 5.666666667 / ER 79.184752769 | BE 84.851419435 / PE 5.666666667 / ER 79.184752769 |
| Charcoal, `fNRB = 0.62` (matching TOOL33 determination) | BE 278.736628934 / PE 5.666666667 / ER 273.069962267 | BE 278.736628934 / PE 5.666666667 / ER 273.069962267 |
| Charcoal, ex-post (`m = 1`, `999,900 L`, `fNRB = 0`) | BE 89.308351888 / PE 5.666666667 / ER 83.641685221 | BE 89.308351888 / PE 5.666666667 / ER 83.641685221 |
| Multi-section + multi-fuel (Option 1 + Option 2.2 + fossil LPG) | BE 289.022298134 / PE 5.666666667 / ER 283.355631468 | BE 289.022298134 / PE 5.666666667 / ER 283.355631468 |
| Fossil fuel (LPG, `fNRB = 1`) | BE 119.621006208 / PE 5.666666667 / ER 113.954339541 | BE 119.621006208 / PE 5.666666667 / ER 113.954339541 |
| Charcoal, typed `fNRB = 1` with no determination | 397.569499272 (disallowed) | not credited; `fNRB = 0` enforced |

The block flags a missing determination and does not credit a typed `1.0`. When a matching determination exists, it flags that the typed `1.0` differs from `0.62` and uses `0.62` in both the declared formula and the audit rows.

## Each equation

| Equation | Inputs | Hand | Declared formula |
|---|---|---:|---|
| AMS-III.AV Eq.(5), `SEC` | `eta_wb = 0.15` | 2,383.2 kJ/L | `eqSEC` / `fnSEC5` |
| AMS-III.AV Eq.(3), `Q_PW` | `P = 1,000`, `Q_PW,pp = 4`, `365` days, cap `5.5` | 1,460,000 L | `fnQ21` / `fnQ22` / `fnCap` |
| Survey per-person water use, `Q_PW,pp` | Survey sum / valid respondent count | mean L/person/day | `fnQPWpp` |
| AMS-I.E leakage adjustment, `Adj_LE` | Project-level factor fixed at validation: `0.95` net-to-gross default, or a survey-based value (90/30); applied once to `BE` in VMR0015 Eq.(1) for every baseline fuel, including fossil fuels | 0.95 | `fnAdjLE` / `eqAdjLE` |
| E. coli failure fraction | Failed samples / total samples | failure share | `fnWQFail` |
| Public-network exclusion | `1 - excluded / total` | eligible share | `fnNetExcl` |
| Attained sampling precision | `z`, `p`, `n`, `N` with finite-population correction | attained relative precision | `fnAttPrec` |
| VMR0015 Eq.(1), `BE`, TOOL30 | `NRB = 80`, `RB = 20`, `fNRB = 0.592`; woody `112` and `9.46`; `eta = 0.2`; `m = 1`; `X_boil = 1`; `Adj_LE = 0.95` | 187.828335583 t | `fnBE` / `fnFNRB2` / `creditedBE` |
| VMR0015 footnote 3, `eta_wb` | Weekly boils `10` at `0.10` and `5` at `0.20` | 0.133333333 | `fnEtaWB`; typed `0.50` rejected |
| `BE` with weighted `eta_wb` | `Q = 1,000,000 L`, `m = 1`, `X_boil = 1`, `fNRB = 0.50`, `EF_CO2 = 112`, `Adj_LE = 0.95` | 142.634520000 t | `fnBE` |
| TOOL03 Eq.(4) then Eq.(1) | `FC = 10`, `NCV = 0.043`, `EF_CO2 = 56.1`, Option B | PE 24.123 t | `eqPEFF` / `fnPEFFB` |
| VT0010 Eq.(9), (7), (5), (8) | `EC_Grid = 10`, `EG_PBWA = 8`, `TDL_B = 0.1`, `EF_A = 0.8`, `TDL_A = 0.05`, `EF_B = 0.4` | `EC_PE,B = 7.272727273`; `EC_PE,A = 2.727272727`; PE 5.490909091 t | `eqPEEC` |
| TOOL30 x 0.74 | `NRB = 80`, `RB = 20` | 0.592 | `fnFNRB2` |
| VT0008 A2.3 WACC | `r_e = 12`, `W_e = 0.60`, `r_d = 8`, `tax = 0.30`, `W_d = 0.40` | 9.44 % | `fnWACC` |
| Sampling Guideline Eq.(1) | `z = 1.6449`, `N = 1,000`, `p = 0.5`, precision `0.10` | `n = 213.119` | `fnSampN` |

Negative project-only runs (TOOL03 and VT0010 with no baseline) report `ER` as `0` and preserve the project-emission figure.

## Conditional and upstream methodology equations

The following conditional or upstream equations are documented as not separately modelled inside the policy math block, with justification:

- **TOOL30 Eqs. (2)–(4) (spatial woody-biomass balance sub-steps):** Projects supply the verified `NRB` and `RB` (or `tool30Value`) determination outputs from the TOOL30 assessment; `fnFNRB2` applies TOOL30 Eq. (1) and the VMR0015 `0.74` factor.
- **VT0010 Scenario C2 and Scenario D special cases:** Applicable only to off-grid/captive hybrid configurations with exported electricity or distinct Scenario D boundary rules; standard grid and PBWA imports are covered by VT0010 Eqs. (5)–(9) in `eqPEEC`.
- **VT0011 grid emission factor derivation:** Upstream national/regional grid factor (`EF_grid`) is entered as a cited parameter into the VT0010 inputs rather than recomputed from power-plant dispatch data.
- **VT0008 CAPM (`r_e` derivation):** Upstream cost of equity `r_e` is entered from the project financial model and combined with debt, tax, and capital weights in `fnWACC`.
- **Charcoal production fugitive emissions:** Incorporated in the VMR0015 section 9.1 combined charcoal emission factors (`165.22 t CO2/TJ` and `44.83 t CO2e/TJ`), which are applied directly in `fnFuel`.

## Real project data: VCS 3599

Source: the public Verra registry workbook `VCS ERS 3599 04JUL2022-31DEC2023.xlsx` (Grouped Projects for Safe Drinking Water for Schools in Viet Nam, SIPCO). The figures below are the workbook batch totals, read from the published spreadsheet rather than from a separate recompute script.

| | Workbook | Recompute |
|---|---:|---:|
| Rows | 114 | 114 |
| Baseline, t CO2e | 243,663.4058395072 | 243,663.4058395072 |
| Leakage, t CO2e | 12,242 | 12,242 |
| Reductions, t CO2e | 231,421.4058395072 | 231,421.4058395072 |

This project was registered on 25 September 2023 under AMS-III.AV version 08. VMR0015 was published on 31 October 2025. The workbook uses `m = 1`, `X_boil = 1`, `SEC = 3,574.8 kJ/L`, `fNRB = 0.6522`, `EF = 85.7 t CO2/TJ`, and a 5 percent leakage rounded up per batch. Those are not the VMR0015 equations. The match above is a check of the real workbook. It is not a VMR0015 result, and it was not minted.
## Public-registry real-data test run (VCS 5771)

> **Notice:** This is an independent technical test run against public registry data to verify end-to-end Guardian execution; it is not an issuance claim.

- **Public project:** VCS 5771 — *Thirst for Life: A Clean Water Initiative* (South Africa), Verra Registry: https://registry.verra.org/app/projectDetail/VCS/5771
- **Source inputs (public ex-post monitoring workbook):** 2,877 active water filters over an 87-day monitoring period (`2025-08-21` to `2025-11-15`), `Q_PW,y = 9,161.5 L/filter-yr`, sum of 2,877 operational filter-years `= 347.657534247`, total eligible water `Q_PW = 3,185,064.5 L`, `m = 1`, `X_boil = 1`, `eta_wb = 0.1`, `SEC = 3,574.8 kJ/L`, `EF_CO2 = 112 t/TJ`, `EF_nonCO2 = 9.46 t/TJ`, `Adj_LE = 0.95`, `PE = 0`, and TOOL30 Option 2 raw `fNRB = 0.6789` × `0.74` = `0.502386`.

| Metric | Public workbook (`ER_Calculation` / `ER Summary`) | Guardian v5.0A live API (`VCS-5771-FINAL`) | Notes |
|---|---:|---:|---|
| Per-filter annual `BE` (t CO2e) | 2.044971612 | 2.044971612 (`5,883.383327003 / 2,877`) | Exact match; includes `Adj_LE = 0.95` |
| Ex-post 87-day `BE_y` (t CO2e) | 710.949788145 (summary: 710) | 710.949788145 | Exact match to 9 decimal places |
| Ex-post `PE_y` (t CO2e) | 0 | 0 | Exact match |
| Ex-post `LE_y` (t CO2e) | 35.547489407 (summary: 36) | 0 | See explanation below |
| Ex-post `ER_y` / `ER_final_total` (t CO2e) | 675.402298738 (summary: 674) | 710.949788145 | Difference is solely the extra 5% `LE` line |
| Dry-run VCU issuance | — | Status `Issued`, minted `710` (`floor(710.949788145)`) | Verified in Guardian Trust Chain |

**Explanation of the `LE` difference:** The public workbook includes `Adj_LE = 0.95` inside per-filter `BE` (`2.044971612 t/filter`, giving `710.949788145 t` across 347.657534247 filter-years) and also deducts a separate 5% leakage line (`35.547489407 t`, rounded to `36`), yielding `675.402298738 t` (summary `710 - 36 = 674`). Under VMR0015 v1.0 Eq.(1), `Adj_LE = 0.95` is applied once inside `BE_y` with `LE_y = 0`, so Guardian outputs `BE_y = ER_final_total = 710.949788145 t` and mints `710` VCUs.

UI evidence from the live Guardian dry-run is stored in `docs/ui/90-a-vcs5771-pd.png`, `docs/ui/91-a-vcs5771-err.png`, `docs/ui/92-a-vcs5771-vcu-issued.png`, and `docs/ui/93-a-vcs5771-token-grid.png`.


**Published testnet runs:** The same VCS 5771 inputs were run on both published policies on Hedera testnet: v5.0A `4.2.2` (`6b38e1c8aac1fe9952e949c1`, project `VCS-5771-A`, start date `2025-08-21`) and v5.0B `4.2.3` (`6b38e4daaac1fe9952e96032`, project `VCS-5771-B`, start date `2027-08-21`). Both returned ex-post `BE = 710.9497881450714` and `ER_final_total = 710.949788145` tCO2e, and `710` VCU NFTs were minted to Project Proponent `0.0.12099949` on top of the `83` ex-post Charcoal VCUs, bringing mirror-node supply to `793` on both [`0.0.12135495`](https://hashscan.io/testnet/token/0.0.12135495) (v5.0A) and [`0.0.12135604`](https://hashscan.io/testnet/token/0.0.12135604) (v5.0B). Details are in [AUDIT.md](../AUDIT.md) and [FORM_FILLING_GUIDE.md](FORM_FILLING_GUIDE.md).
