# VMR0017 v4.12.0 — Subcalculations and Equation Reference

All calculations execute in the `vmr0017_engine` `mathBlock` using 97 declared LaTeX formulas (zero JavaScript fallback). Immediately before `vmr0017_engine`, `normalize_mr_inputs` initializes omitted optional numeric inputs to `0` and empty CSV table fields (`field140`, `field196`, `field197`) to zero-row table markers so all declared formulas resolve to finite numbers.

## 1. CSV Table Summations (Wired into Emission Paths)

| Formula | Variable Link | Path Wired Into |
| --- | --- | --- |
| `tableEg = \sum{egTable}` | `field140.eg_mwh` | `egUsed` -> `EG_PJ,y` -> `BE_y`, `LE_y`, `ER_y` |
| `fuelSum = \sum{fuelTable}` | `field196.tco2` | `peff` (`PE_FF,y`) -> `PE_y` -> `ER_y` |
| `releaseSum = \sum{releaseTable}` | `field197.mass_kg` | `pefss` (`PE_FSS,y`) -> `PE_y` -> `ER_y` |

Priority order:
- `egUsed`: uses `tableEg` when `tableEg > 0`, else `monthly` (`m1..m12`) when `monthly > 0`, else `egfacility` (`field7`).
- `peff`: when `cofireflag = 1`, uses `fuelSum` when `fuelSum > 0`, else sums the multi-fuel TOOL03 Option B (`fuelqty * fuelef`) and Option A (`massa * wca * 44/12`) terms.
- `pefss`: uses `releaseSum` when `releaseSum > 0`, else `massfss + rel2 + rel3`, multiplied by `gwpfss / 1000`.

## 2. Project Electricity `EG_PJ,y` (ACM0002 v22.0 Eqs. 12–16, VMR0017 Eqs. 19–20)

- **Greenfield (`ptype = 1`):** `EG_PJ,y = egUsed`.
- **Retrofit / Rehabilitation / Replacement (`ptype = 2`):**
  - `histmean`: mean of `y1..y5` when `nhist >= 2`, else `eghist`.
  - `sigma`: sample standard deviation `sqrt(sum((y_i - histmean)^2) / (nhist - 1))` when `nhist >= 2`, else `sigmaIn`.
  - `before = 1` if `reportYear < datebl` (`DATE_BaselineRetrofit`), else `0`.
  - `incr = max(0, egUsed - histmean - sigma)`.
  - `EG_PJ,y = before * incr`.
- **Capacity Addition (`ptype = 3`):**
  - Separate meter (`separateMeter = 1`): `egadd`.
  - Shared meter (`separateMeter = 0`): `egUsed * capAdd / (capAdd + capEx)`.

## 3. Combined Margin Emission Factor `EF_grid,CM,y` (VT0011 v1.0)

- `w_OM`: `1.0` if LDC option (`ldc = 1`); else for wind/solar `0.50 / 0.40 / 0.30` (CP1 / CP2 / CP3); else for hydro/geothermal/other `0.40` (CP1) and `0.25` (CP2+).
- `w_BM = 1 - w_OM`.
- `EF_CM = w_OM * EF_OM + w_BM * EF_BM`.
- `BE_y = EG_PJ,y * EF_CM`.

## 4. Project Emissions `PE_y` (6 Terms)

`PE_y = PE_FF,y + PE_GP,y + PE_HP,y + PE_BESS,y + PE_PSP,y + PE_FSS,y + fossilmwh * EF_OM`

- **`PE_FF,y` (TOOL03 v03.0):** Multi-fuel Option A (carbon content `mass * w_C * 44/12`) and Option B (`qty * EF`), or CSV `fuelSum`.
- **`PE_GP,y` (ACM0002 Eqs. 2–6):** Sums dry/flash (`(w_CO2 + w_CH4 * 28) * M_steam`) and binary (`(M_inflow - M_outflow) * (w_CO2 + w_CH4 * 28) + M_working * GWP_wf`). Uses AR5 `GWP_CH4 = 28` (VCS Standard v5.0 §3.14.4).
- **`PE_HP,y` (ACM0002 Eqs. 7–8, VMR0017 §9.1):**
  - Supports single reservoir and integrated multi-plant schemes (up to 8 plants/reservoirs).
  - `PD = (capUsed - capblUsed) / (areaUsed - ablUsed)`.
  - `PD <= 4 W/m^2` sets `pdBlocked = 1 -> applicable = 0 -> ER_y = 0`.
  - `4 < PD <= 10 W/m^2`: `PE_HP,y = 100 * tegUsed / 1000` (read-only `EF_Res = 100 kg CO2e/MWh`).
  - `PD > 10 W/m^2`: `PE_HP,y = 0`.
- **`PE_BESS,y` and `PE_PSP,y` (VT0010 / VT0011 Case 2):** `EC * EF_OM * (1 + TDL)` using consumption factor `EF_OM` (`w_OM = 1, w_BM = 0`). Enforces the 2% cap: if `(ecbess + ecpsp + fossilmwh) > 0.02 * egUsed`, `blocked = 1 -> ER_y = 0` and negative ERs carry forward in `carry`.
- **`PE_FSS,y`:** `(releaseSum or massfss + rel2 + rel3) / 1000 * gwpfss`.

## 5. Embodied-Emission Leakage `LE_y` and Net `ER_y`

- `EF_embodied` (g CO2e/kWh, VMR0017 pp. 12–13): Hydropower `21`, Wind `13`, Solar PV `43`, Geothermal `37`, Ocean/Wave/Tidal `8`, Other `efother`.
- `LE_y = EG_PJ,y * EF_embodied * 0.001`.
- `raw = BE_y - PE_y - LE_y`; `net = raw - priorneg`; `ER_y = applicable * (1 - blocked) * max(0, net)`; negative values carry forward in `carry`.
- `mintGate = ER_y * pos * nearHi * nearLo` (requires VVB positive confirmation `field94 = 1` and `|ER_y - confirmedEr| < 0.51`).

## 6. Applicability Gates (`applicable = 1` iff `gateSum = 0`)

- VMR0017 Table 1: Hydropower requires `capUsed <= 15 MW` and `ldcCountry = 1`; wind/solar/geothermal require non-high-income country (`ihigh = 0`).
- Required branch inputs: reservoir area/capacity when `resflag = 1`, `DATE_BaselineRetrofit` for retrofit/rehab/replacement, `pend > pstart`, integrated hydro flow and 10%/15 MW small-plant limits.
