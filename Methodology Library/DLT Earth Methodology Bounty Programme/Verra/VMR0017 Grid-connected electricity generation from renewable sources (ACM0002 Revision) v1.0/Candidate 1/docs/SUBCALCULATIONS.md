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

## Side-by-side methodology comparison

Both `4.12.10` and `4.12.11` contain the same 97 declared LaTeX formulas in `vmr0017_engine`, with no JavaScript calculation fallback. The formulas below are taken from that engine. Dry-run results are listed alongside the corresponding published mint results where both were executed.

| Methodology reference | Declared formula in `vmr0017_engine` | Dry-run and published result | Assessment |
| --- | --- | --- | --- |
| VMR0017 v1.0 §4, Table 1; VCS v5.0 applicability | `tableHydroBad = hydroflag*{1 if capUsed>15; 1 if ldcCountry<1; 0 if ldcCountry≥ 1}`<br>`tableIncomeBad = {1 if tcode> 1.5; 0 if tcode≤ 1.5}*{1 if tcode≤ 4.5; 0 if tcode> 4.5}*ihigh` | Hydro and country-income limits feed `gateSum`. VCS 1774 LDC solar: applicable = 1. Earlier 96 MW hydro case: applicable = 0. Date guards refuse the out-of-range start date on each variant. | Aligned |
| ACM0002 v22.0 §5.5.1.1, para 59; VMR0017 §8.1 | `egUsed = {tableEg if tableEg>0; {monthly if monthly>0; egfacility if monthly≤ 0} if tableEg≤ 0}` | Greenfield VCS 1774: EG_facility = 40,808 MWh → EG_PJ = 40,808 MWh on both variants. | Aligned |
| ACM0002 v22.0 para 60, Eq. (13) | `egAddUsed = egShare * incr + (isAdd - egShare) * {1 if separateMeter ≥ 1; 0 if separateMeter < 1} * egadd` | Solar PV capacity addition dry-run: separately metered 10,000 MWh → ER = 6,368. Unmetered → applicable = 0, ER = 0. | Aligned |
| ACM0002 v22.0 para 61, Eqs. (14), (16) | `egShare = isAdd * ({1 if tcode > 0.5; 0 if tcode ≤ 0.5} * {1 if tcode ≤ 1.5; 0 if tcode > 1.5} + {1 if tcode > 3.5; 0 if tcode ≤ 3.5} * {1 if tcode ≤ 4.5; 0 if tcode > 4.5})`<br>`incr = {egUsed-histmean-sigma if egUsed-histmean-sigma>0; 0 if egUsed-histmean-sigma≤ 0}` | Hydro capacity addition dry-run: max(0, 60,000 − 45,000 − 3,000) = 12,000 MWh → ER = 7,188. | Aligned |
| ACM0002 v22.0 paras 62–64, Eq. (16) | `before = {1 if reportYear<datebl; 0 if reportYear≥ datebl}`<br>`egpj = isGreen*egUsed+isAdd*egAddUsed+isRetro*before*incr` | Rehabilitation hydro, reporting year 2030 before baseline retrofit year 2035: EG_PJ = 12,000 MWh on both published variants. | Aligned |
| VT0011 v1.0 paras 86 and 90 | `wom = ldc*1+(1-ldc)*(windsolar*(cpIs1*0.5+cpIs2*0.4+cpIs3*0.3)+(1-windsolar)*(cpIs1*0.4+(1-cpIs1)*0.25))`<br>`wbm = 1-wom` | LDC projects: w_OM = 1, w_BM = 0. VCS 1774 dry-run EF_CM = 0.6798; rehabilitation hydro EF_CM = 0.62. | Aligned |
| VT0011 v1.0 combined margin; ACM0002 v22.0 §5.5 baseline emissions | `efcm = wom*efom+wbm*efbm`<br>`bey = egpj*efcm` | Rehabilitation: 12,000 × 0.62 = 7,440. VCS 1774: 40,808 × 0.6798 = 27,741.2784 tCO2e. | Aligned |
| VMR0017 v1.0 §8.2, para 40, Eq. (1) | `pey = peff+pegp+pehp+pebess+pepsp+pefss+fossilmwh*efom` | PE = 0 in both integrity cases on both published variants. | Aligned |
| CDM TOOL03 v3.0, Options A and B; VMR0017 v1.0 §8.2 | `peff = cofireflag*{fuelSum if fuelSum>0; fuelqty*fuelef+fuelb2*efb2+fuelb3*efb3+fuelb4*efb4+fuelb5*efb5+massa1*wca1*44/12+massa2*wca2*44/12+massa3*wca3*44/12+massa4*wca4*44/12+massa5*wca5*44/12 if fuelSum≤ 0}` | Both integrity cases: no fossil fuel, PE_FF = 0. Earlier CSV case: 100 tCO2e fuel + 50 kg fire-suppression release → PE = 200, ER = 6,988. | Aligned |
| VCS Standard v5.0 §3.14.4; VMR0017 v1.0 GWP data parameter | `gwpch4c = 28`<br>`geofactor = wco2+wch4*gwpch4c`<br>`pegp = {1 if tcode> 3.5; 0 if tcode≤ 3.5}*{1 if tcode≤ 4.5; 0 if tcode> 4.5}*(geofactor*msteam+(minflow-moutflow)*geofactor+mworking*gwpwf)` | GWP_CH4 fixed at 28. PE_GP = 0 for the hydro and solar integrity cases; earlier flash-geothermal case: PE_GP = 12,000 tCO2e. | Aligned |
| ACM0002 v22.0 reservoir provisions, Eqs. (8)–(9) | `pd = {(capUsed-capblUsed)/denom if denom>0; 0 if denom≤ 0}`<br>`pehp = hydroflag*resflag*{efresc*tegUsed/1000 if pd>4; 0 if pd≤ 4}*{1 if pd≤ 10; 0 if pd>10}*{1 if denom>0; 0 if denom≤ 0}`<br>`pdBlocked = hydroflag*resflag*{1 if pd≤ 4; 0 if pd>4}*{1 if denom>0; 0 if denom≤ 0}` | Existing reservoir unchanged in the rehabilitation case: PE_HP = 0. Earlier reservoir case with PD ≤ 4: blocked. EF_Res is fixed at 100 kg CO2e/MWh. | Aligned |
| VMR0017 v1.0 §8.2, paras 49 and 53; VT0010 v1.1 Scenario A; VT0011 v1.0 para 86 Case 2 | `pebess = ecbess*efom*(1+tdlbess)`<br>`pepsp = ecpsp*efom*(1+tdlpsp)`<br>`blocked = {1 if egUsed>0; 0 if egUsed≤ 0}*{1 if (ecbess+ecpsp+fossilmwh)>0.02*egUsed; 0 if (ecbess+ecpsp+fossilmwh)≤ 0.02*egUsed}` | No storage charging in either integrity case: PE_BESS = PE_PSP = 0; blocked = 0. | Aligned |
| VMR0017 v1.0 §8.2.1, fire-suppression release | `releaseSum = Σ{releaseTable}`<br>`pefss = ({releaseSum if releaseSum>0; massfss+rel2+rel3 if releaseSum≤ 0}/1000)*gwpfss` | No release in either integrity case: PE_FSS = 0. | Aligned |
| VMR0017 v1.0 §8.3, Eqs. (19)–(20); embodied emission factor data parameter | `ley = (isGreen*egUsed+isAdd*egAddUsed+isRetro*before*incr)*efemb*0.001`<br>`efemb` = 21 hydro, 13 wind, 43 solar PV, 37 geothermal, 8 ocean, otherwise `efother` | Rehabilitation: 12,000 × 21 / 1,000 = 252. VCS 1774 solar: 40,808 × 43 / 1,000 = 1,754.744 tCO2e. Solar capacity addition: 10,000 × 43 / 1,000 = 430 tCO2e. | Aligned for greenfield and capacity addition; conservative extension to retrofit, rehabilitation and replacement (see [question 4](../AUDIT.md#questions-for-the-contributor)) |
| VMR0017 v1.0 §8.4, para 72, Eq. (17) | `applicable = {0 if gateSum>0; 1 if gateSum≤ 0}`<br>`raw = bey-pey-ley`<br>`net = raw-priorneg`<br>`ery = applicable*(1-blocked)*{net if net>0; 0 if net≤ 0}` | Rehabilitation ER = 7,188; VCS 1774 ER = 25,986.5344. Overlapping reports on both published variants: applicable = 0, ER = 0. | Aligned |
| ACM0002 v22.0 compensation of negative emission reductions, para 56 | `carry = {priorneg if applicable<1; priorneg+{-raw if raw<0; 0 if raw≥ 0} if blocked>0; {-net if net<0; 0 if net≥ 0} if applicable≥ 1}` | v5.0B: two VCS 1774 runs with prior negative balance 1 gave ER = 25,985.5344 and minted 25,985 VCUs each. | Aligned |
| Guardian issuance gate; VVB confirmation and verification | `mintGate = ery*pos*nearHi*nearLo` | Both variants minted 7,188 and 25,986 VCUs. Before VVB confirmation the dry-run mint gate was 0; overlapping reports also returned 0. | Aligned |

The table abbreviates the declared LaTeX: each piecewise expression is written as {value if condition; value if condition}. The original LaTeX declarations follow the table.

The leakage extension applies the embodied-emissions factor to the incremental electricity credited for retrofit, rehabilitation and replacement projects. No other deviation from the mapped equations was identified in the integrity cases.

### Declared LaTeX formulas

```latex
efemb = \begin{cases} 1 & \operatorname{tcode}> 0.5 \\ 0 & \operatorname{tcode}\le 0.5 \end{cases}*\begin{cases} 1 & \operatorname{tcode}\le 1.5 \\ 0 & \operatorname{tcode}> 1.5 \end{cases}*21+\begin{cases} 1 & \operatorname{tcode}> 1.5 \\ 0 & \operatorname{tcode}\le 1.5 \end{cases}*\begin{cases} 1 & \operatorname{tcode}\le 2.5 \\ 0 & \operatorname{tcode}> 2.5 \end{cases}*13+\begin{cases} 1 & \operatorname{tcode}> 2.5 \\ 0 & \operatorname{tcode}\le 2.5 \end{cases}*\begin{cases} 1 & \operatorname{tcode}\le 3.5 \\ 0 & \operatorname{tcode}> 3.5 \end{cases}*43+\begin{cases} 1 & \operatorname{tcode}> 3.5 \\ 0 & \operatorname{tcode}\le 3.5 \end{cases}*\begin{cases} 1 & \operatorname{tcode}\le 4.5 \\ 0 & \operatorname{tcode}> 4.5 \end{cases}*37+\begin{cases} 1 & \operatorname{tcode}> 4.5 \\ 0 & \operatorname{tcode}\le 4.5 \end{cases}*\begin{cases} 1 & \operatorname{tcode}\le 5.5 \\ 0 & \operatorname{tcode}> 5.5 \end{cases}*8+\begin{cases} 1 & \operatorname{tcode}>5.5 \\ 0 & \operatorname{tcode}\le 5.5 \end{cases}*\operatorname{efother}
tableHydroBad = \operatorname{hydroflag}*\begin{cases} 1 & \operatorname{capUsed}>15 \\ 1 & \operatorname{ldcCountry}<1 \\ 0 & \operatorname{ldcCountry}\ge 1 \end{cases}
tableIncomeBad = \begin{cases} 1 & \operatorname{tcode}> 1.5 \\ 0 & \operatorname{tcode}\le 1.5 \end{cases}*\begin{cases} 1 & \operatorname{tcode}\le 4.5 \\ 0 & \operatorname{tcode}> 4.5 \end{cases}*\operatorname{ihigh}
egUsed = \begin{cases} \operatorname{tableEg} & \operatorname{tableEg}>0 \\ \begin{cases} \operatorname{monthly} & \operatorname{monthly}>0 \\ \operatorname{egfacility} & \operatorname{monthly}\le 0 \end{cases} & \operatorname{tableEg}\le 0 \end{cases}
egAddUsed = \operatorname{egShare} \times \operatorname{incr} + \left(\operatorname{isAdd} - \operatorname{egShare}\right) \times \begin{cases} 1 & \operatorname{separateMeter} \ge 1 \\ 0 & \operatorname{separateMeter} < 1 \end{cases} \times \operatorname{egadd}
egShare = \operatorname{isAdd} \times \left(\begin{cases} 1 & \operatorname{tcode} > 0.5 \\ 0 & \operatorname{tcode} \le 0.5 \end{cases} \times \begin{cases} 1 & \operatorname{tcode} \le 1.5 \\ 0 & \operatorname{tcode} > 1.5 \end{cases} + \begin{cases} 1 & \operatorname{tcode} > 3.5 \\ 0 & \operatorname{tcode} \le 3.5 \end{cases} \times \begin{cases} 1 & \operatorname{tcode} \le 4.5 \\ 0 & \operatorname{tcode} > 4.5 \end{cases}\right)
incr = \begin{cases} \operatorname{egUsed}-\operatorname{histmean}-\operatorname{sigma} & \operatorname{egUsed}-\operatorname{histmean}-\operatorname{sigma}>0 \\ 0 & \operatorname{egUsed}-\operatorname{histmean}-\operatorname{sigma}\le 0 \end{cases}
before = \begin{cases} 1 & \operatorname{reportYear}<\operatorname{datebl} \\ 0 & \operatorname{reportYear}\ge \operatorname{datebl} \end{cases}
egpj = \operatorname{isGreen}*\operatorname{egUsed}+\operatorname{isAdd}*\operatorname{egAddUsed}+\operatorname{isRetro}*\operatorname{before}*\operatorname{incr}
wom = \operatorname{ldc}*1+(1-\operatorname{ldc})*(\operatorname{windsolar}*(\operatorname{cpIs1}*0.5+\operatorname{cpIs2}*0.4+\operatorname{cpIs3}*0.3)+(1-\operatorname{windsolar})*(\operatorname{cpIs1}*0.4+(1-\operatorname{cpIs1})*0.25))
wbm = 1-\operatorname{wom}
efcm = \operatorname{wom}*\operatorname{efom}+\operatorname{wbm}*\operatorname{efbm}
bey = \operatorname{egpj}*\operatorname{efcm}
pey = \operatorname{peff}+\operatorname{pegp}+\operatorname{pehp}+\operatorname{pebess}+\operatorname{pepsp}+\operatorname{pefss}+\operatorname{fossilmwh}*\operatorname{efom}
peff = \operatorname{cofireflag}*\begin{cases} \operatorname{fuelSum} & \operatorname{fuelSum}>0 \\ \operatorname{fuelqty}*\operatorname{fuelef}+\operatorname{fuelb2}*\operatorname{efb2}+\operatorname{fuelb3}*\operatorname{efb3}+\operatorname{fuelb4}*\operatorname{efb4}+\operatorname{fuelb5}*\operatorname{efb5}+\operatorname{massa1}*\operatorname{wca1}*44/12+\operatorname{massa2}*\operatorname{wca2}*44/12+\operatorname{massa3}*\operatorname{wca3}*44/12+\operatorname{massa4}*\operatorname{wca4}*44/12+\operatorname{massa5}*\operatorname{wca5}*44/12 & \operatorname{fuelSum}\le 0 \end{cases}
gwpch4c = 28
geofactor = \operatorname{wco2}+\operatorname{wch4}*\operatorname{gwpch4c}
pegp = \begin{cases} 1 & \operatorname{tcode}> 3.5 \\ 0 & \operatorname{tcode}\le 3.5 \end{cases}*\begin{cases} 1 & \operatorname{tcode}\le 4.5 \\ 0 & \operatorname{tcode}> 4.5 \end{cases}*(\operatorname{geofactor}*\operatorname{msteam}+(\operatorname{minflow}-\operatorname{moutflow})*\operatorname{geofactor}+\operatorname{mworking}*\operatorname{gwpwf})
pd = \begin{cases} (\operatorname{capUsed}-\operatorname{capblUsed})/\operatorname{denom} & \operatorname{denom}>0 \\ 0 & \operatorname{denom}\le 0 \end{cases}
pehp = \operatorname{hydroflag}*\operatorname{resflag}*\begin{cases} \operatorname{efresc}*\operatorname{tegUsed}/1000 & \operatorname{pd}>4 \\ 0 & \operatorname{pd}\le 4 \end{cases}*\begin{cases} 1 & \operatorname{pd}\le 10 \\ 0 & \operatorname{pd}>10 \end{cases}*\begin{cases} 1 & \operatorname{denom}>0 \\ 0 & \operatorname{denom}\le 0 \end{cases}
pdBlocked = \operatorname{hydroflag}*\operatorname{resflag}*\begin{cases} 1 & \operatorname{pd}\le 4 \\ 0 & \operatorname{pd}>4 \end{cases}*\begin{cases} 1 & \operatorname{denom}>0 \\ 0 & \operatorname{denom}\le 0 \end{cases}
pebess = \operatorname{ecbess}*\operatorname{efom}*(1+\operatorname{tdlbess})
pepsp = \operatorname{ecpsp}*\operatorname{efom}*(1+\operatorname{tdlpsp})
blocked = \begin{cases} 1 & \operatorname{egUsed}>0 \\ 0 & \operatorname{egUsed}\le 0 \end{cases}*\begin{cases} 1 & (\operatorname{ecbess}+\operatorname{ecpsp}+\operatorname{fossilmwh})>0.02*\operatorname{egUsed} \\ 0 & (\operatorname{ecbess}+\operatorname{ecpsp}+\operatorname{fossilmwh})\le 0.02*\operatorname{egUsed} \end{cases}
releaseSum = \sum{\operatorname{releaseTable}}
pefss = (\begin{cases} \operatorname{releaseSum} & \operatorname{releaseSum}>0 \\ \operatorname{massfss}+\operatorname{rel2}+\operatorname{rel3} & \operatorname{releaseSum}\le 0 \end{cases}/1000)*\operatorname{gwpfss}
ley = (\operatorname{isGreen}*\operatorname{egUsed}+\operatorname{isAdd}*\operatorname{egAddUsed}+\operatorname{isRetro}*\operatorname{before}*\operatorname{incr})*\operatorname{efemb}*0.001
applicable = \begin{cases} 0 & \operatorname{gateSum}>0 \\ 1 & \operatorname{gateSum}\le 0 \end{cases}
raw = \operatorname{bey}-\operatorname{pey}-\operatorname{ley}
net = \operatorname{raw}-\operatorname{priorneg}
ery = \operatorname{applicable}*(1-\operatorname{blocked})*\begin{cases} \operatorname{net} & \operatorname{net}>0 \\ 0 & \operatorname{net}\le 0 \end{cases}
carry = \begin{cases} \operatorname{priorneg} & \operatorname{applicable}<1 \\ \operatorname{priorneg}+\begin{cases} -\operatorname{raw} & \operatorname{raw}<0 \\ 0 & \operatorname{raw}\ge 0 \end{cases} & \operatorname{blocked}>0 \\ \begin{cases} -\operatorname{net} & \operatorname{net}<0 \\ 0 & \operatorname{net}\ge 0 \end{cases} & \operatorname{applicable}\ge 1 \end{cases}
mintGate = \operatorname{ery}*\operatorname{pos}*\operatorname{nearHi}*\operatorname{nearLo}
```

## Equations Outside Runtime MR Calculation (Ex-Ante / External Tools)

The following upstream methodology derivations occur ex-ante in validated PD workbooks or national grid tools and enter the MR as verified inputs:
- **VT0011 / TOOL07 plant-level dispatch derivation of `EF_grid,OM,y` and `EF_grid,BM,y`** from national power-plant fuel/generation datasets.
- **VT0008 / TOOL01 ex-ante additionality** (regulatory surplus, investment analysis and common practice; barrier analysis is not applicable under VMR0017) documented in the VCS PD.
- **TOOL03 Option B `NCV * EF_CO2` decomposition** (entered as combined fuel emission factor `fuelef` or pre-multiplied CSV `tco2`).

## Design Questions Addressed

1. **VCS v5.0A vs v5.0B templates:** Current policy variants are `VMR0017_v4.12.10_VCS-v5.0A.policy` (project start date `< 2027-07-01`) and `VMR0017_v4.12.11_VCS-v5.0B.policy` (project start date `>= 2027-07-01`). The 46 standalone section documents are removed. VCS sections stay inside the Project Description and Monitoring Report. Both current variants contain the same 97 formulas. `require_validation_report` and `require_validation_report_sr` require a linked Validation Report with `validationConclusion = Positive` before the project can be marked submitted or validated. `validate_pd_resubmit_start_date` runs on rejected-project revise. Both files also preserve Project Participant ownership through `reassign_report` (`actor: "owner"`) and `require_verification_report` (`pp_project_owner_source` -> direct `sr_save_approved_report -> vmr0017_er_gate -> mintToken`) so minted VCUs transfer directly to the Project Participant account. All 12 official Verra templates remain packaged in `verra-templates/`.
2. **Formula engine vs JS:** All 97 methodology equations are declared LaTeX formulas in `vmr0017_engine` (`0` JS characters); only non-mathematical normalization, assignment preservation, and approval gating use `customLogicBlock`.
3. **Cross-document period overlap:** Enforced in both `keep_vvb_assignment` (on submission) and `require_verification_report` (at SR approval) against `type="report", option.status="Approved"` and `type="approved_report_sr"`, in addition to the 6 prior-window formulas (`ov1..ov6`) inside `vmr0017_engine`.
4. **CSV table inputs:** `field140`, `field196`, and `field197` sum directly into `egUsed`, `peff`, and `pefss` via `\sum{...}` declared formulas.
5. **Hydropower & country-income applicability:** VMR0017 Table 1 rules (`<= 15 MW` hydropower cap, high-income country exclusion for wind/solar/geothermal, and `PD > 4 W/m^2` reservoir rule) are enforced directly in `gateSum` and `applicable`.
