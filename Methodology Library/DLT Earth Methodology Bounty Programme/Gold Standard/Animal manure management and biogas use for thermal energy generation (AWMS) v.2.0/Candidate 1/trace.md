# Trace table

The equations, default values and conditions of GS4GG PAA M400-10 v2.0 that the policy uses, and the place where it uses them. Page numbers are those printed in the methodology document (they are equal to the PDF pages).

The names in the column "Formula" are the names in the math blocks `pdd_calculation` (estimate, design document) and `mr_calculation` (monitoring report). Both blocks hold the same formulas.

## 1. Equations

| Equation | Page | Formula | Note |
| --- | --- | --- | --- |
| Eq. 1 | 28 | `beY`, `beAc`, `beTc` | The two parts are kept separate for the equations that need them |
| Eq. 2 | 32 | `beUnadj` |  |
| Eq. 3 | 32 | `kAwms`, `beA` | AWMS Method 1; the 1000 turns kg into tonnes |
| Eq. 4 | 33 | `kAwms`, `beA` | AWMS Method 2 |
| Eq. 5 | 33 | `nLt` |  |
| Eq. 6 | 34 | `vsY` | One of three ways to get VS, chosen per row |
| Eq. 7 | 34 | `vsY` | One of three ways to get VS, chosen per row |
| Eq. 8 | 35 | `kTh`, `beT` |  |
| Eq. 9 | 36 | `beT` | Thermal Method 2 |
| Eq. 10 | 36 | `beT` | Biogas energy converted from GJ to TJ |
| Eq. 11 | 36 | `efUse`, `efUseAdj` |  |
| Eq. 12 | 37 | `lowB`, `nLtAdj` | Lower 90 % bound only when the 90/10 rule is not met |
| Eq. 13 | 37 | `lowB`, `pBadj` | Option A |
| Eq. 14 | 37 | `uppB`, `etaBadj`, `efUseAdj` | Upper 90 % bound, as in the formula |
| Eq. 15 | 37 | `lowB`, `etaPadj` |  |
| Eq. 16 | 38 | `pBadj` | Option C |
| Eq. 17 | 38 | `capOne` | See reading 2 |
| Eq. 18 | 39 | `beAdj` | DAF from GS4GG Tool 05 |
| Eq. 19 | 39 | `bauY` |  |
| Eq. 20 | 39 | `beY` | Minimum of adjusted baseline and business as usual |
| Eq. 21 | 40 | `deltaY` |  |
| Eq. 22 | 41 | `aeY` |  |
| Eq. 23 | 41 | `aeA` | AWMS Method 1 |
| Eq. 24 | 41 | `aeA` | AWMS Method 2 |
| Eq. 25 | 41 | `kPot`, `aePl` | Option 1; Option 2 uses monitored data |
| Eq. 26 | 42 | `aeTr` | See reading 4 |
| Eq. 27 | 43 | `stDecay`, `kSt`, `aeSt` | Decay constant 0.069 per day, at most 45 days |
| Eq. 28 | 44 | `kPf`, `aeT` | Thermal Method 1 |
| Eq. 29 | 45 | `uppB`, `pPadj` |  |
| Eq. 30 | 45 | `uppB`, `pPadj` |  |
| Eq. 31 | 45 | `aeT` | Thermal Method 2; see reading 3 |
| Eq. 32 | 46 | `leY` |  |
| Eq. 33 | 46 | `leEm` |  |
| Eq. 34 | 46 | `emTot` |  |
| Eq. 35 | 47 | `emTot` | See reading 5 |
| Eq. 36 | 47 | `emTot` |  |
| Eq. 37 | 48 | `leNet` |  |
| Eq. 38 | 49 | `leDg` | Tier 2 |
| Eq. 39 | 49 | `lePo` |  |
| Eq. 40 | 50 | `erTh`, `erA`, `erY` | The Hawthorne index is applied to the thermal part only |
| Eq. 41 | 52 | `heInd` | Option with stove use monitors |

## 2. Fixed values

| Value | Used in the policy | Source |
| --- | --- | --- |
| BGTA 21: global warming potential of methane (IPCC AR5) | 28 tCO2e/tCH4 | BGTA 21 (p. 71) |
| BGTA 22: global warming potential of nitrous oxide (IPCC AR5) | 265 tCO2e/tN2O | BGTA 22 (p. 72) |
| BGTA 23: model correction factor, AWMS Method 1 | 0.89  | BGTA 23 (p. 72) |
| BGTA 24: model correction factor, AWMS Method 2 | 0.94  | BGTA 24 (p. 72) |
| BGTA 25: density of methane | 0.00067 t/m3 | BGTA 25 (p. 73) |
| Physical leakage, Option 1 (Eq. 25) | 0.1 fraction | Eq. 25 (p. 41) |
| BGTA 27: embodied emissions of a digester up to 20 m3 | 2.9 tCO2e/unit | BGTA 27 (p. 74) |
| BGTA 27: embodied emissions of a thermal device | 0.017 tCO2e/unit | BGTA 27 (p. 74) |
| BGTA 28: Hawthorne default (Table 8) | 0.90 until 2027; 0.85 in 2028 and 2029; 0.75 from 2030  | BGTA 28 (p. 74) |
| BGTA 29: conservativeness factor for digestate, Tier 2 | 2.4  | BGTA 29 (p. 75) |
| N2O of digestate in aerobic storage or composting | 0.005 fraction of N | 3.2.7.1 (p. 10) |
| N2O of digestate applied to land | 0.01 fraction of N | 3.2.7.1 (p. 10) |
| Non-CO2 emission factor of biogas (Table A2.2) | 0.13 tCO2e/TJ | Table A2.2 (p. 100) |
| Per capita cap and threshold (7.4.2.1), t per person and year | Fuelwood 1.25 and 0.75; charcoal or mixed 0.40 and 0.20  | 7.4.2.1 (p. 38) |

All fixed values are read-only in the design document. Guardian puts a changed value back.

## 3. Conditions

| Condition | Source | What the policy does |
| --- | --- | --- |
| Only manure that would decay anaerobically without the activity is counted, shown by a baseline survey (3.2.2) | 3.2.2 (p. 8) | "Yes" is required |
| No methane is recovered or destroyed in the baseline (3.2.3) | 3.2.3 (p. 9) | "Yes" is required |
| Households and institutions do not act as developers individually (3.2.4) | 3.2.4 (p. 9) | "Yes" is required |
| The captured biogas is used for thermal energy (3.2.6.1) | 3.2.6.1 (p. 9) | "Yes" is required |
| Rated thermal efficiency of the primary biogas device (3.2.6.2: at least 40 %) | 3.2.6.2 (p. 9) | At least 40 is required |
| Continuous useful energy output per unit (3.2.6.3: below 150 kW) | 3.2.6.3 (p. 10) | Below 150 is required |
| Gas holding capacity as a share of the daily maximum gas production (3.2.6.4: above 50 %) | 3.2.6.4 (p. 10) | Above 50 is required |
| Method 2: the livestock is kept fully or partly under confined conditions (3.2.6.5 a) | 3.2.6.5 (p. 10) | "Yes" is required |
| Method 2: annual average temperature (3.2.6.5 b: above 5 degrees C) | 3.2.6.5 (p. 10) | Above 5 is required (AWMS Method 2) |
| Method 2: baseline lagoons are at least 1 m deep (3.2.6.5 c) | 3.2.6.5 (p. 10) | "No" is refused |
| Method 2: retention time of uncovered lagoons is at least 12 months (3.2.6.5 d) | 3.2.6.5 (p. 10) | "No" is refused |
| Method 2: storage of manure before digestion, including transport (3.2.6.5 e: at most 45 days) | 3.2.6.5 (p. 10) | At most 45 is required (AWMS Method 2), and Table 8 of the design document must not have a longer storage |
| The digestate is handled aerobically and not discharged into natural water (3.2.7) | 3.2.7 (p. 10) | "Yes" is required |
| Method of installation of digesters and thermal devices (3.2.9.1 a) | 3.2.9.1 (p. 11) | Recorded, checked by the VVB |
| Every unit has a unique identifier in the activity database (3.2.9.1 b) | 3.2.9.1 (p. 11) | "Yes" is required |
| Ownership of the reductions is communicated to participants, manufacturers and retailers (3.2.9.1 c) | 3.2.9.1 (p. 11) | "Yes" is required |
| Informed consent of the end-users is documented in an accessible local language (3.2.9.1 d) | 3.2.9.1 (p. 11) | "Yes" is required |
| Units of other carbon programmes are excluded (3.2.9.1 e) | 3.2.9.1 (p. 11) | "Yes" is required |
| Overlap with a safe water supply activity (3.2.9.2) | 3.2.9.2 (p. 12) | Recorded, checked by the VVB |
| Overlap with a jurisdictional REDD+ programme (3.2.10) | 3.2.10 (p. 12) | Recorded, checked by the VVB |
| There is no routine venting, and emergency venting is recorded (3.2.11) | 3.2.11 (p. 13) | "Yes" is required |
| Design, leak tests, maintenance, training and technical support (3.2.11) | 3.2.11 (p. 13) | Recorded, checked by the VVB |
| Indoor air pollution does not get worse compared with the baseline (3.2.12) | 3.2.12 (p. 14) | "Yes" is required |
| The activity complies with national law and with health and safety rules (3.3) | 3.3 (p. 15) | "Yes" is required |
| AWMS Method 2 is mandatory above 5 tCO2e per digester and year (3.2.5.2) | 3.2.5.2 (p. 9) | Calculated; a document with Method 1 above the limit is refused |
| Per capita cap and threshold for the fuel consumption (7.4.2.1) | 7.4.2.1 (p. 38) | The cap is applied in the calculation; above the threshold, third-party evidence is required before the document is accepted |
| 90/10 rule and conservative bound (7.4.1.2, 7.4.1.3) | 7.4.1.2 (p. 37), 7.4.1.3 (p. 37) | Calculated from mean, standard deviation and sample size |
| 90/10 rule for the usage rate over all age cohorts (BGTA 32) | BGTA 32 (p. 77) | Tested for each calendar year and technology, so that one survey entered for two years is not counted twice and different technologies are not averaged |
| Age of the youngest cohort at least 0.5 years at the survey (BGTA 32) | BGTA 32 (p. 77) | A younger cohort is refused |
| Primary fuel of at least 90 % for Options B and C and for the fuelwood cap (7.3.6.7, 7.4.2.1) | 7.3.6.7 (p. 35), 7.4.2.1 (p. 38) | Options B and C take one fuel per area; the class Fuelwood needs 90 % fuelwood in the fuel table |
| Charcoal factors for the 6:1 or the 4:1 ratio (Table A2.2) | Table A2.2 (p. 100) | The class is chosen in the design document, 6:1 only for Sub-Saharan Africa and LDCs (BGTA 20, p. 71); factors of the other class are refused, in the reports too |
| Technologies that differ by more than 5 % are calculated separately (8.1.4) | 8.1.4 (p. 40) | Each target area has a technology number. Thermal Method 1: own target area for each technology, and the usage survey is tested for each number. Thermal Method 2: one technology in a design document |
| Stove use monitors and digital monitoring (10.1.5.2, 10.1.5.3) | 10.1.5.2 (p. 52), 10.1.5.3 (p. 52) | The ratio is refused without a 90/10 sample in the households of the kitchen test; no correction needs a reason and its evidence |
| Start of the crediting period at most two years before the design certification | Section 1 | Compared in every monitoring report |
| Consistency check with the real participants, limit 20 % (7.3.2.3) | 7.3.2.3 (p. 30) | Required in every monitoring report. Values are scaled down; above 20 % the report is refused and a new survey is needed. The design shares must be those of Table 1 of the registered design document, and the manure share there must not be below the share of the system with the highest factor in Table 3 |
| Tier 1 for the digestate only with verified best management practices (9.4.3) | 9.4.3 (p. 48) | Refused otherwise |
| Embodied emissions at once or over five years, rest at the final issuance (9.3.5) | 9.3.5 (p. 47) | Calculated per batch of units; the policy carries the deducted amount to the next report. The report that ends the crediting period must deduct the rest |
| Default deduction of 2 % when old stoves are not documented (9.4.5) | 9.4.5 (p. 49) | Calculated |
| Net leakage effects are not below zero (9.5.2) | 9.5.2 (p. 50) | Calculated |
| Hawthorne index, default values per calendar year (10.1.4.1) | 10.1.4.1 (p. 51) | Calculated per calendar year |
| Baseline values carried forward at a renewal (17.3.3.2) | 17.3.3.2 (p. 96) | Factor 0.95; only from the second crediting period on, and not after Option B or C |
| Positive list (6.2.1) | 6.2.1 (p. 22) | Refused for large-scale activities |
| Standard adults of Option C (7.3.6.7) | 7.3.6.7 (p. 35) | More standard adults than persons are refused |
| Embodied emissions of a verified LCA or of a digester above 20 m3 (9.3.2, 9.3.3) | 9.3.2 (p. 46), 9.3.3 (p. 47) | A value of zero is refused |
| Regulatory surplus | Section 6 | "Yes" is required |
| Activity type not on a negative list of the host country (6.3.5, 6.3.6) | 6.3.5 (p. 23), 6.3.6 (p. 23) | "Yes" is required, with one of the three proofs |
| Common practice below 25 % (6.7.1, 6.7.2.1) | 6.7.1 (p. 26), 6.7.2.1 (p. 27) | Required on every route; P_sim / P_all is calculated and 25 % or more is refused |
| Technical life shorter than the crediting period (3.2.8.1) | 3.2.8.1 (p. 11) | Refused unless a replacement or retrofit is described; every monitoring report confirms that no unit is counted after its technical life |
| At least 50 households per age cohort (BGTA 32) | BGTA 32 (p. 77) | Counted from the usage table; all units when there are fewer than 50 |
| At least 50 households per age cohort in the kitchen test (14.4.3.4) | 14.4.3.4 (p. 91) | The sample size of Table 11 is compared with the sum over the age cohorts of each year and technology; all units when there are fewer than 50 |
| Biogas in the fuel consumption of the activity (8.2.4.1) | 8.2.4.1 (p. 43) | Thermal Method 1: a report or design document without biogas in Table 11 is refused |
| Efficiency of the primary biogas device at least 40 % (BGTA 17) | BGTA 17 (p. 69) | Thermal Method 2: a tested mean below 0.40 is refused |
| Fuel values of Annex 2 (Table A2.1, Table A2.2) | A2.1, table "Default NCVs" (p. 99), Table A2.2 (p. 99) | Compared by the name of the fuel, whole words; other values need a source that names the fuel |
| Scale limits (Section 1, Table 1) | Table 1 | Reductions per 365 days are compared in the design document and in every report, the thermal energy per year in the design document |
| Crediting period of at most five years | GS4GG requirements | Refused if longer; the calendar years and their days must be those of the period |
| No issuance twice for the same days | GS4GG requirements | A report that overlaps with another report of the same project is refused, and a renewal that starts before the end of the earlier crediting period |
| No unit and no amount counted twice (3.2.9.1) | 3.2.9.1 (p. 11) | The same area, fuel, animal type, age cohort or metered amount twice in a table is refused; so is the same technology with shared assets as another project at the location |
| Embodied emissions of all digesters in use (9.3) | 9.3 (p. 46) | For a new activity the technology-days of a year must not need more digesters than the table of embodied emissions has |
| Other stoves still in use (BGTA 46) | BGTA 46 (p. 89) | The kitchen test must then have a fuel other than biogas, or other devices are entered |
| Calibration of the instruments (BGTA 36 to 41) | BGTA 36 (p. 81), BGTA 37 (p. 82), BGTA 38 (p. 82), BGTA 39 (p. 83), BGTA 40 (p. 84), BGTA 41 (p. 85) | The result of the calibration is required in every monitoring report; excluded data need a description of the gap |
| Items of a positive VVB report | GS4GG report templates | Each item needs a conclusion. "Not applicable" is possible only for reversal risk, forward requests, design changes, energy and transport, Hawthorne effect and calibration. The misstatement must not be above the materiality threshold |

## 4. Parameters of the methodology

| Parameter | Page | Where in the policy |
| --- | --- | --- |
| BGTA 1 | 60 | Design document, B.4.1 regulatory framework |
| BGTA 2 | 61 | Design document, A.3.2 technical life of digester and device |
| BGTA 3 | 62 | Design document, baseline data; default from Tool 05, Table 3 |
| BGTA 4 | 62 | Design document, baseline data, climate; site temperature |
| BGTA 5 | 63 | Design document, B.2 indoor air |
| BGTA 6 | 63 | Baseline table 2 (livestock) |
| BGTA 7 | 64 | Baseline table 3 (manure systems) |
| BGTA 8 | 64 | Baseline table 2 |
| BGTA 9 | 65 | Baseline table 3 |
| BGTA 10 | 65 | Baseline table 2 |
| BGTA 11 | 66 | Baseline table 3 |
| BGTA 12 | 66 | Baseline table 2 |
| BGTA 13 | 67 | Baseline table 2 |
| BGTA 14 | 67 | Baseline table 4 (fuels) |
| BGTA 15 | 68 | Baseline table 1 (target areas) |
| BGTA 16 | 68 | Baseline table 5 (devices) |
| BGTA 17 | 69 | Baseline data, efficiency test of the biogas device |
| BGTA 18 | 70 | Baseline tables 4 and 5 |
| BGTA 19 | 70 | Baseline tables 4 and 5 |
| BGTA 20 | 71 | Baseline tables 4 and 5 |
| BGTA 21 | 71 | Fixed parameters |
| BGTA 22 | 72 | Fixed parameters |
| BGTA 23 | 72 | Fixed parameters |
| BGTA 24 | 72 | Fixed parameters |
| BGTA 25 | 73 | Fixed parameters |
| BGTA 26 | 73 | Baseline data, net calorific value of biogas |
| BGTA 27 | 74 | Fixed parameters; activity table 14 |
| BGTA 28 | 74 | Fixed parameters |
| BGTA 29 | 75 | Fixed parameters |
| BGTA 30 | 75 | Design document, B.8.3; monitoring report, D.2 |
| BGTA 31 | 76 | Activity data, table 2 |
| BGTA 32 | 77 | Activity data, table 2 |
| BGTA 33 | 78 | Monitoring report, B.1; activity table 14 |
| BGTA 34 | 79 | Monitoring report, B.1; activity table 14 |
| BGTA 35 | 80 | Activity data, table 3 |
| BGTA 36 | 81 | Activity data, table 6 |
| BGTA 37 | 82 | Activity data, table 7 |
| BGTA 38 | 82 | Activity data, table 8 |
| BGTA 39 | 83 | Activity data, table 11 |
| BGTA 40 | 84 | Activity data, table 12 |
| BGTA 41 | 85 | Activity data, Hawthorne option and stove use data |
| BGTA 42 | 86 | Activity data, table 15 |
| BGTA 43 | 87 | Activity data, digestate, tables 9 and 10 |
| BGTA 44 | 88 | Activity data, table 16 |
| BGTA 45 | 88 | Activity data, documentation of the old stoves |
| BGTA 46 | 89 | Monitoring report, D.4 stove stacking |

## 5. All formulas

### Constants and options

| Formula | Meaning | Source |
| --- | --- | --- |
| `gwpC` | GWP of CH4, IPCC AR5 (BGTA 21, p. 71) | BGTA 21 (p. 71) |
| `gwpN` | GWP of N2O, IPCC AR5 (BGTA 22) | BGTA 22 (p. 72) |
| `dCH` | Density of CH4, t/m3 (BGTA 25) | BGTA 25 (p. 73) |
| `ufOne` | Model correction factor, AWMS Method 1 (BGTA 23) | BGTA 23 (p. 72) |
| `ufTwo` | Model correction factor, AWMS Method 2 (BGTA 24) | BGTA 24 (p. 72) |
| `efBg` | Non-CO2 emission factor of biogas, tCO2e/TJ (Table A2.2) | Table A2.2 (p. 100) |
| `isAone` | 1 when AWMS Method 1 chosen (7.3.6.2) | 7.3.6.2 (p. 32) |
| `isAtwo` | 1 when AWMS Method 2 chosen (7.3.6.3) | 7.3.6.3 (p. 33) |
| `isTone` | 1 when Thermal Method 1 chosen (7.3.6.6) | 7.3.6.6 (p. 35) |
| `isTtwo` | 1 when Thermal Method 2 chosen (7.3.6.9) | 7.3.6.9 (p. 36) |
| `optA` | 1 when Thermal Method 1 with Option A is used (7.3.6.7) | 7.3.6.7 (p. 35) |
| `optB` | 1 when Thermal Method 1 with Option B is used (7.3.6.7) | 7.3.6.7 (p. 35) |
| `optC` | 1 when Thermal Method 1 with Option C is used (7.3.6.7) | 7.3.6.7 (p. 35) |
| `pwYes` | 1 when energy is used by the digester system | Helper value |
| `naYes` | 1 when households use improved devices that are not part of the activity | Helper value |
| `rsYes` | 1 when other organic material is co-digested | Helper value |
| `fzYes` | 1 when positive leakage is claimed | Helper value |
| `stYes` | 1 when manure is stored before digestion and AWMS Method 2 is used (8.2.3) | 8.2.3 (p. 43) |
| `aifF` | Autonomous improvement factor: 0.95 when baseline values are carried forward at a renewal (17.3.3.2), otherwise 1 | 17.3.3.2 (p. 96) |

### Sampling (90/10 rule)

| Formula | Meaning | Source |
| --- | --- | --- |
| `tTwo` | Student t (table values up to 10 samples, series above) for a two-sided 90 % interval with ns - 1 degrees of freedom (90/10 test, 7.4.1.2) | 7.4.1.2 (p. 37) |
| `tOne` | Student t (table values up to 10 samples, series above) for a one-sided 90 % bound with ns - 1 degrees of freedom (LB90, UB90, 7.4.1.3) | 7.4.1.3 (p. 37) |
| `isMet` | 1 when the 90/10 rule is met: margin of the two-sided 90 % interval is at most 10 % of the mean (7.4.1.2) | 7.4.1.2 (p. 37) |
| `lowB` | Mean if the 90/10 rule is met, otherwise the one-sided lower 90 % bound (7.4.1.3, Eq. 12, 13, 15) | Eq. 12 (p. 37), Eq. 13 (p. 37), Eq. 15 (p. 37), 7.4.1.3 (p. 37) |
| `uppB` | Mean if the 90/10 rule is met, otherwise the one-sided upper 90 % bound (7.4.1.3, Eq. 14, 29, 30) | Eq. 14 (p. 37), Eq. 29 (p. 45), Eq. 30 (p. 45), 7.4.1.3 (p. 37) |

### Consistency check

| Formula | Meaning | Source |
| --- | --- | --- |
| `csYes` | 1 when the consistency check with the participants was made (7.3.2) | 7.3.2 (p. 29) |
| `csFms` | Manure share: observed over design value, at most 1 (7.3.2.3 b) | 7.3.2.3 (p. 30) |
| `csFfu` | Primary fuel share: observed over design value, at most 1 (7.3.2.3 b) | 7.3.2.3 (p. 30) |
| `csFhn` | Household size: observed over design value, at most 1 (7.3.2.3 b) | 7.3.2.3 (p. 30) |
| `csBad` | Number of target areas where a deviation is above 20 %: a new baseline survey is needed (7.3.2.3 c) | 7.3.2.3 (p. 30) |
| `fMs` | Factor per target area; 1 before the check (7.3.2) | 7.3.2 (p. 29) |
| `fFu` | Factor per target area; 1 before the check (7.3.2) | 7.3.2 (p. 29) |
| `fHn` | Factor per target area; 1 before the check (7.3.2) | 7.3.2 (p. 29) |

### Livestock and volatile solids

| Formula | Meaning | Source |
| --- | --- | --- |
| `nLt` | N_LT,mean, animals per unit (Eq. 5, p. 33) | Eq. 5 (p. 33) |
| `nLtAdj` | N_LT,adj (Eq. 12, p. 37) | Eq. 12 (p. 37) |
| `vsY` | VS_LT,y, kg dry matter per animal and year (Eq. 6 or 7, p. 34, or default of BGTA 8) | Eq. 6 (p. 34), Eq. 7 (p. 34), BGTA 8 (p. 64) |
| `kAwms` | Baseline AWMS emissions per unit and 365 technology-days with mean values, tCO2e (sum term of Eq. 3 or 4, p. 32-33) | Eq. 3 (p. 32), Eq. 4 (p. 33) |
| `kAwmsAdj` | The same with N_LT,adj and the consistency factor (7.4.4.1, p. 38) | 7.4.4.1 (p. 38) |

### Usage

| Formula | Meaning | Source |
| --- | --- | --- |
| `usTec` | Technology number of the target area of the row (8.1.4) | 8.1.4 (p. 40) |
| `usDt` | Technology-days of all cohorts of the same year and technology, used as weights | Helper value |
| `uBar` | Usage rate of the year and technology, weighted by technology-days over all age cohorts (BGTA 32, 8.1.4) | BGTA 32 (p. 77), 8.1.4 (p. 40) |
| `uNs` | Sample size of the usage survey for the year and technology, all cohorts | Helper value |
| `uSe` | Standard error of the weighted usage rate (stratified sample) | Helper value |
| `uFac` | Weighted usage rate after the 90/10 rule over its mean: 1 if met, else lower bound (BGTA 32) | BGTA 32 (p. 77) |
| `uAdj` | U_p,y per age cohort (BGTA 32) | BGTA 32 (p. 77) |
| `tDays` | N_b,p,y, technology-days per year, all areas and cohorts (BGTA 31) | BGTA 31 (p. 76) |

### Baseline thermal energy

| Formula | Meaning | Source |
| --- | --- | --- |
| `capV` | P_CAP, t per person and year: 1.25 fuelwood users, 0.40 charcoal or mixed (7.4.2.1) | 7.4.2.1 (p. 38) |
| `thrV` | Threshold above which the consumption must be substantiated, t per person and year (7.4.2.1) | 7.4.2.1 (p. 38) |
| `refNcv` | NCV used to express the consumption as fuelwood or charcoal equivalent, TJ/t (Table A2.1) | A2.1, table "Default NCVs" (p. 99) |
| `hnEff` | HN_b, persons per household; standard adults for Option C (7.3.6.7 c) | 7.3.6.7 (p. 35) |
| `pB` | P_b,mean, t per household and day: B-KPT (Option A) or 0.5 t fuelwood or 0.13 t charcoal per person and year (Options B, C; 7.3.6.7, 7.3.6.8) | 7.3.6.7 (p. 35), 7.3.6.8 (p. 35) |
| `pBadj` | P_b,adj (Eq. 13 for Option A, none for Option B, Eq. 16 for Option C) | Eq. 13 (p. 37), Eq. 16 (p. 38) |
| `perCap` | Adjusted consumption as fuelwood or charcoal equivalent, t per person and year (7.4.2.1) | 7.4.2.1 (p. 38) |
| `capOne` | Cap factor: P_b,final / P_b,adj (Eq. 17, p. 38), Option A only | Eq. 17 (p. 38) |
| `kTh` | Baseline fuel emissions per technology-day with mean values, tCO2e (Eq. 8, p. 35) | Eq. 8 (p. 35) |
| `kThAdj` | The same with P_b,final and the consistency factor (7.4.4.1) | 7.4.4.1 (p. 38) |
| `etaPadj` | eta_p,adj (Eq. 15) | Eq. 15 (p. 37) |
| `etaBadj` | eta_b,adj (Eq. 14) | Eq. 14 (p. 37) |
| `efUse` | EF_b,useful, tCO2e per TJ useful energy, mean efficiencies (Eq. 11, p. 36) | Eq. 11 (p. 36) |
| `efUseAdj` | EF_b,useful with eta_b,adj (Eq. 11 and 14) | Eq. 11 (p. 36), Eq. 14 (p. 37) |
| `egB` | Energy in the metered biogas, TJ (Q_biogas x NCV_biogas, GJ converted to TJ) | Helper value |
| `mixR` | Fuel per TJ of useful energy as fuelwood or charcoal equivalent, t (7.4.2.1) | 7.4.2.1 (p. 38) |
| `perCapM` | Back-calculated baseline consumption for Method 2 as fuelwood or charcoal equivalent, t per person and year, for the area and year of the row (7.4.2.1) | 7.4.2.1 (p. 38) |
| `capTwo` | Cap factor for Method 2, for the area and year of the row (7.4.2.1) | 7.4.2.1 (p. 38) |
| `aboveThr` | Number of target areas above the threshold: third-party evidence is needed (7.4.2.1) | 7.4.2.1 (p. 38) |

### Baseline emissions per year

| Formula | Meaning | Source |
| --- | --- | --- |
| `beA` | BE_AWMS,unadj,y (Eq. 3 or 4) | Eq. 3 (p. 32), Eq. 4 (p. 33) |
| `beT` | BE_TA,unadj,y (Eq. 8, or Eq. 9 and 10) | Eq. 8 (p. 35), Eq. 9 (p. 36), Eq. 10 (p. 36) |
| `beUnadj` | BE_unadj,y (Eq. 2) | Eq. 2 (p. 32) |
| `beAunc` | AWMS part of BE_unc,y (7.4.4.1) | 7.4.4.1 (p. 38) |
| `beTunc` | Thermal part of BE_unc,y (7.4.4.1) | 7.4.4.1 (p. 38) |
| `beUnc` | BE_unc,y (7.4.4.1) | 7.4.4.1 (p. 38) |
| `beAdj` | BE_adj,y (Eq. 18, p. 39) | Eq. 18 (p. 39) |
| `bauY` | BAU_y (Eq. 19) | Eq. 19 (p. 39) |
| `beY` | BE_y, crediting baseline (Eq. 20 and Eq. 1) | Eq. 20 (p. 39), Eq. 1 (p. 28) |
| `deltaY` | Emission reductions not credited because of the downward adjustment (Eq. 21, p. 40) | Eq. 21 (p. 40) |
| `beAc` | AWMS part of BE_y (Eq. 1) | Eq. 1 (p. 28) |
| `beTc` | Thermal part of BE_y (Eq. 1) | Eq. 1 (p. 28) |

### Activity emissions per year

| Formula | Meaning | Source |
| --- | --- | --- |
| `msPadj` | MS%_p,i; upper bound if the 90/10 rule is not met (BGTA 35) | BGTA 35 (p. 80) |
| `kPot` | Largest methane production of the manure fed to one unit in 365 days, tCO2e (sum term of Eq. 25, p. 41) | Eq. 25 (p. 41) |
| `plMon` | 1 when physical leakage is monitored with TOOL14 (8.2.2.2 b) | 8.2.2.2 (p. 41) |
| `aePl` | AE_PL,y (Eq. 25, or monitored) | Eq. 25 (p. 41) |
| `aePw` | AE_power,y, fuel and electricity of the digester system (8.2.2.3) | 8.2.2.3 (p. 42) |
| `trYes` | 1 when incremental transport is counted: AWMS Method 2, above 200 km, or baseline fuel transport included (8.2.2.4, Table 4) | 8.2.2.4 (p. 42) |
| `aeTr` | AE_transport,y (Eq. 26, p. 42) | Eq. 26 (p. 42) |
| `stDecay` | Storage: (365/AI) x sum over days of (1 - exp(-k (AI - d))), k = 0.069, d up to 45 (Eq. 27, p. 43) | Eq. 27 (p. 43) |
| `stOn` | 1 when storage is longer than 24 h and dry matter below 20 % (8.2.3) | 8.2.3 (p. 43) |
| `kSt` | Pre-digestion storage emissions per unit and 365 technology-days, tCO2e (Eq. 27) | Eq. 27 (p. 43) |
| `aeSt` | AE_storage,y (Eq. 27), Method 2 only | Eq. 27 (p. 43) |
| `aeNo` | N2O from aerobic digestate handling: 0.5 % of N in storage or composting, 1 % of N applied to land (3.2.7.1; counted here by 9.4.3 a ii) | 3.2.7.1 (p. 10), 9.4.3 (p. 48) |
| `aeVe` | Emergency venting recorded in the year, tCO2e (3.2.11.1) | 3.2.11.1 (p. 13) |
| `aeA` | AE_AWMS,y (Eq. 23 or 24, with recorded venting) | Eq. 23 (p. 41), Eq. 24 (p. 41) |
| `pPadj` | P_p,adj (Eq. 29 and 30, p. 45) | Eq. 29 (p. 45), Eq. 30 (p. 45) |
| `kPf` | Activity fuel emissions per technology-day, tCO2e (Eq. 28, p. 44) | Eq. 28 (p. 44) |
| `aeOt` | Improved devices that are not part of the activity (8.2.5 b) | 8.2.5 (p. 44) |
| `aeT` | AE_TA,y (Eq. 28, or Eq. 31, p. 45) | Eq. 28 (p. 44), Eq. 31 (p. 45) |
| `aeY` | AE_y (Eq. 22) | Eq. 22 (p. 41) |

### Leakage per year

| Formula | Meaning | Source |
| --- | --- | --- |
| `emTot` | Embodied emissions of each batch, tCO2e (Eq. 34, 35, 36, p. 46-47) | Eq. 34 (p. 46), Eq. 35 (p. 47), Eq. 36 (p. 47) |
| `emRest` | Embodied emissions not yet deducted before this period, tCO2e | Helper value |
| `emStep` | Deduction per day for durable units: total / 5 years (9.3.5 b) | 9.3.5 (p. 47) |
| `leEm` | LE_Embodied,y: at once if the technical life is below 5 years, otherwise over 5 years, and the rest at the final issuance (Eq. 33, 9.3.5) | Eq. 33 (p. 46) |
| `emDed` | Embodied emissions of each batch deducted in this document, tCO2e (9.3.5) | 9.3.5 (p. 47) |
| `emOpen` | Embodied emissions of each batch that are still to be deducted, tCO2e (9.3.5) | 9.3.5 (p. 47) |
| `leRs` | LE_resource,y: feedstock with competing uses (9.4.2) | 9.4.2 (p. 48) |
| `leDg` | LE_digestate,y: Tier 1 is 0; Tier 2 is TOOL14 storage methane x 2.4 (Eq. 38, p. 49); Tier 3 is measured | Eq. 38 (p. 49) |
| `lePo` | LE_positive,y (Eq. 39, p. 49) | Eq. 39 (p. 49) |
| `heInd` | HE_ind (Table 8, Eq. 41, 10.1.4.1 and 10.1.5.3) | Eq. 41 (p. 52) |
| `erTh` | Net thermal reductions: (BE_TA - AE_TA) x HE_ind; a negative balance is not reduced by HE_ind (Eq. 40) | Eq. 40 (p. 50) |
| `leTh` | LE_Thermal,y: 2 % of the net thermal reductions unless stove removal or stacking is documented (9.4.5) | 9.4.5 (p. 49) |
| `leNet` | LE_NetEffects,y, not below 0 (Eq. 37 and 9.5.2) | Eq. 37 (p. 48) |
| `leY` | LE_y (Eq. 32) | Eq. 32 (p. 46) |

### Net emission reductions

| Formula | Meaning | Source |
| --- | --- | --- |
| `erA` | AWMS reductions: BE_AWMS - AE_AWMS (first term of Eq. 40) | Eq. 40 (p. 50) |
| `erY` | ER_y, tCO2e (Eq. 40, p. 50) | Eq. 40 (p. 50) |
| `defT` | Negative balances to set off: earlier reports and this one, tCO2e | Helper value |
| `erIss` | Whole tonnes that can be issued for the year, after setting off negative balances | Helper value |
| `defOut` | Negative balance carried to the next report, tCO2e | Helper value |
| `erIssT` | Total to be issued, whole tCO2e | Helper value |
| `sBeUnadj` | Total of BE_unadj over the period, tCO2e | Helper value |
| `sBeUnc` | Total of BE_unc over the period, tCO2e | Helper value |
| `sBe` | Total of BE over the period, tCO2e | Helper value |
| `sAe` | Total of AE over the period, tCO2e | Helper value |
| `sLe` | Total of LE over the period, tCO2e | Helper value |
| `sEr` | Total of ER over the period, tCO2e | Helper value |
| `sDelta` | Total of the uncredited adjustment over the period, tCO2e | Helper value |
| `sDays` | Days in the period | Helper value |
| `erAvg` | Emission reductions per 365 days, tCO2e (scale limits, Table 1) | Helper value |
| `perDig` | AWMS reductions per digester and year, tCO2e (Method 2 is mandatory above 5) | Helper value |
| `mOneBad` | 1 when AWMS Method 1 was chosen but the reductions are above 5 tCO2e per digester and year | Helper value |

### Data checks

| Formula | Meaning | Source |
| --- | --- | --- |
| `ckArea` | Rows whose target area is not listed exactly once in the table of target areas | Helper value |
| `ckType` | Rows whose livestock type is not listed exactly once for the area in the livestock table | Helper value |
| `ckYear` | Rows whose calendar year is not listed exactly once in the table of years, or whose days are not 1 to 366 | Helper value |
| `ckShare` | Shares above 1 (usage, manure), or baseline fuel shares of an area that do not add up to 1 | Helper value |
| `ckTier` | 1 when Tier 3 is chosen without measured digestate gas (9.4.3 c), or AWMS Method 2 without transport data (Table 4) | 9.4.3 (p. 48) |
| `ckCover` | Rows that are missing: manure systems or manure fed for a livestock type, fuels of a target area, or the consistency check of a target area | Helper value |
| `ckAll` | Number of rows to correct; the document is refused unless it is 0 | Helper value |

## 6. How the text of the methodology was read

The text leaves some points open or refers to a wrong number. The policy uses these readings.

1. Hawthorne index (Eq. 40): it reduces the thermal part only when that part is positive. A loss is never made smaller.
2. Cap (Eq. 17): with several fuels, the consumption is added up by energy as fuelwood or charcoal equivalent. With one fuel this is Eq. 17 exactly. For Thermal Method 2 the consumption is calculated back from the metered biogas.
3. Non-CO2 emission factor of biogas: Annex 2 gives it per TJ, Eq. 31 uses GJ. The policy converts once.
4. Eq. 26 calls its result PE_transp. It is the term AE_transport of Eq. 24.
5. Eq. 35 gives the embodied emissions of one digester above 20 m3. The policy multiplies by the number of units.
6. A calendar year with a negative result is set off against the other years of the same report. A rest is carried to the next report.
7. Durable units (9.3.5): one fifth of the embodied emissions per year, pro rata to the days of the period, until the total is deducted.
8. Consistency check (7.3.2): a value up to 20 % below the design value scales the baseline down; a higher observed value does not raise it. The design shares are registered in Table 1 of the baseline data, and a report with other design shares is refused. The fuel share is the share of cooking events with the primary fuel (7.3.2.2 b).
9. Technology-days (Eq. 3, 4, 25): the equations use yearly animal numbers, so the technology-days are divided by 365.
10. The emission factor of Eq. 3 is entered in kg CH4 per kg. Table 10.14 (IPCC) gives it in g per kg, so the user divides by 1000 before entering it. The 1000 in Eq. 3 turns kg into tonnes.
11. Storage before digestion (Eq. 27) is scaled by the technology-days without the usage rate, because manure is stored on days without use too.
12. Upstream emission factors (Table A2.3) are left out on both sides, as neither Eq. 8 nor Eq. 28 has a term for them.
13. Eq. 14 uses the upper bound of the baseline efficiency, because a higher efficiency gives a lower baseline (7.4.1.3 b ii).
14. The 90/10 rule for the fuel consumption of the activity (Eq. 29, 30) is tested per area and fuel. Age cohorts are used for the usage rate. The kitchen test needs devices of all ages (14.4.3.5) and, like the usage survey, at least 50 households per age cohort, or all units when there are fewer (14.4.3.4). Its table has no cohorts, so the policy compares the sample with the sum over the cohorts of a year and technology.
15. Usage rate (BGTA 32): the 90/10 rule is tested for each calendar year and technology, over the areas and age cohorts with that technology (8.1.4).
16. Shared digesters: the unit of all equations is one digester. When households share a digester, persons, animals and fuel are entered per digester.
17. Share of the primary fuel (90 %): measured by the energy of the fuels, or by the share of cooking for Thermal Method 2.
18. Charcoal: Section 2 (p. 7) and BGTA 20 (p. 71) give the 6:1 ratio for Sub-Saharan Africa and LDCs and 4:1 for all others. Table A2.2 (p. 100) also names LMICs for 6:1. The policy follows Section 2 and BGTA 20, which give fewer credits, and the VVB checks the class of the country. The class is asked for in every design document, because charcoal can also appear in a later report.
19. Embodied emissions of units installed later in the crediting period: what is still open is deducted in the report that ends the period, so that nothing is left at a renewal.
20. Cap for Thermal Method 2: the consumption is calculated back for each area and calendar year, and the cap is applied to each year, because the cap is given per person and year.
21. Tier 2 for the digestate (Eq. 38): the methane is the measured value, or the largest methane production of the manure when nothing is measured. It is multiplied by the storage factor that TOOL14 gives for the digester type. With co-digestion the methane must be measured, because the maximum of the manure does not cover the other material.
22. N2O of the old manure system (Table 3): the methodology includes it in Method 2 but has no equation for it. The policy leaves it out, which lowers the baseline and is conservative.
23. Net leakage effects (9.5.2) are not below zero: positive leakage can offset negative leakage, but not embodied emissions or activity emissions.
24. Usage survey and kitchen test (BGTA 32, 14.4.3.4): with fewer than 50 units in a cohort, all units are surveyed. The methodology names no exception; this is our reading.
25. Fewer reductions than zero in a whole report: nothing is issued, and the negative balance is taken from the next report.
26. Recorded emergency venting (3.2.11.1) is added as GWP x mass of methane, on top of the default leakage.
27. Renewal (17.3.3.2): the 5 % shift is applied as a factor of 0.95 to the fuel consumption of Option A and to the anaerobic manure shares.
28. The downward adjustment factor is one value per host country, fixed for the crediting period. A country that is not in Table 3 of Tool 05 gets the floor of 1.25 %.
29. Fuel still used in the activity (Eq. 28): the methodology does not say which fNRB it has. The policy compares it with the baseline of the same area. A lower fNRB lowers the activity emissions, so it is refused unless the document gives a reason with evidence, for example a new inventory of the forests. This is a choice of the policy, not a sentence of the methodology.
