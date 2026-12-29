# Sub-calculations

The code run is the ex-ante math block inside both policy files. Guardian 3.8.1 `MathEngine.validate()` accepts the declared formulas, including `fnXboil` and `fnFNRB2`. The declared formula functions were supplied, and the JavaScript called them. This is the same code a dry run executes. It is not a Policy Integrity Test, and it was not clicked through the form in this pass.

Hand values were calculated independently, then compared with the block.

## Reviewer example (issue 7707, item 1)

Inputs: Q = 1,000,000 L (option 1), P_y = 10,000, m = 0.95, X_boil = 0.88, eta_wb = 0.15 so SEC = 357.48 / 0.15 = 2,383.2 kJ/L, Adj_LE = 0.95, one fuel "Charcoal (combustion + production)" with BL_fuel = 1, typed fNRB = 1, EF_CO2 = 165.22 t/TJ, EF_nonCO2 = 44.83 t/TJ (VMR0015 s9.1). The only determination is Woody biomass, TOOL33, 0.62.

| fNRB used | Hand, t CO2e | Block, t CO2e |
|---|---:|---:|
| 0, because charcoal has no determination | 84.851419435 | 84.851419435 |
| 0.62, when charcoal has its own TOOL33 determination | 278.736628934 | 278.736628934 |
| 1, the typed row, which the methodology does not allow | 397.569499272 | not returned |

The block flags the missing determination and does not credit the typed 1.0. With a matching determination it flags that the typed 1.0 differs from 0.62 and uses 0.62.

The declared output `creditedBE` is `fnBE(QPW, m, X_boil, SEC, fnFuel(BL, EF_CO2, fNRB, EF_nonCO2), Adj_LE)`. For a fuel with no section 9.2 determination, fNRB is 0, so that formula is the block output. The charcoal row is that case: baseline 84.851419435, reductions 79.184752769 after project emissions 5.666666667. When the fuel has its own determination, `fnFuel` uses that source value (0.62 in the second row) and that total replaces the fNRB = 0 output.

## Each equation

| Equation | Inputs | Hand | Block |
|---|---|---:|---:|
| AMS-III.AV Eq.(5), SEC | eta_wb 0.15 | 2,383.2 kJ/L | used in the row above |
| AMS-III.AV Eq.(3), Q_PW | P 1,000, Q_PW,pp 4, 365 days, cap 5.5 | 1,460,000 L | used in the TOOL30 row below |
| VMR0015 Eq.(1), BE, TOOL30 | NRB 80, RB 20, so fNRB = 0.592; woody 112 and 9.46; eta 0.2; m = 1; X_boil = 1; Adj_LE 0.95; Q from Eq.(3) | 187.828335583 t | 187.828335583 t |
| VMR0015 footnote 3, eta_wb | weekly boils 10 at 0.10 and 5 at 0.20 | 0.133333333 | typed 0.50 was rejected; 0.133333333 used |
| BE with that eta_wb | Q 1,000,000 L, m = 1, X_boil = 1, fNRB 0.50, EF_CO2 112, Adj_LE 0.95 | 142.634520000 t | 142.634520000 t |
| TOOL03 Eq.(4) then Eq.(1) | FC 10, NCV 0.043, EF_CO2 56.1, option B | PE 24.123 t | PE 24.123 t |
| VT0010 Eq.(9), (7), (5), (8) | EC_Grid 10, EG_PBWA 8, TDL_B 0.1, EF_A 0.8, TDL_A 0.05, EF_B 0.4 | EC_PE,B 7.272727273; EC_PE,A 2.727272727; PE 5.490909091 t | PE 5.490909091 t |
| TOOL30 x 0.74 | NRB 80, RB 20 | 0.592 | 0.592, and the block says the determination is used |
| VT0008 A2.3 WACC | r_e 12, W_e 0.60, r_d 8, tax 0.30, W_d 0.40 | 9.44 % | declared function `fnWACC` is the same expression |
| Sampling Guideline Eq.(1) | z 1.6449, N 1,000, p 0.5, precision 0.10 | n = 213.119 | declared function `fnSampN` is the same expression |

Negative project-only runs (TOOL03 and VT0010 with no baseline) report ER as 0 and keep the project-emission figure. That is the block's rule when project emissions exceed baseline.

## Real project data: VCS 3599

Source: the public Verra registry workbook `VCS ERS 3599 04JUL2022-31DEC2023.xlsx` (Grouped Projects for Safe Drinking Water for Schools in Viet Nam, SIPCO). The figures below are the workbook batch totals, read from the published spreadsheet rather than from a separate recompute script.

| | Workbook | Recompute |
|---|---:|---:|
| Rows | 114 | 114 |
| Baseline, t CO2e | 243,663.4058395072 | 243,663.4058395072 |
| Leakage, t CO2e | 12,242 | 12,242 |
| Reductions, t CO2e | 231,421.4058395072 | 231,421.4058395072 |

This project was registered on 25 September 2023 under AMS-III.AV version 08. VMR0015 was published on 31 October 2025. The workbook uses m = 1, X_boil = 1, SEC = 3,574.8 kJ/L, fNRB = 0.6522, EF = 85.7 t CO2/TJ, and a 5 percent leakage rounded up per batch. Those are not the VMR0015 equations. The match above is a check of the real workbook. It is not a VMR0015 result, and it was not minted.
