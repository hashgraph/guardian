# SMEC v4.0 parameter map

The 23 parameters of SMEC v4.0 section 12 onwards, by their number in the methodology, and where the policy records them. ER means the emission-reduction form. The PDD also records parameters 7 to 15 ex ante in B.4.1, parameters fixed ex ante in B.7.5 and monitored parameters in B.8.1; the calculation uses only the ER values.

| SMEC # | Parameter | Where it is entered | Use in the calculation |
|---|---|---|---|
| 1 | Activity technology and thermal efficiency | PDD B.7.5, *Activity device*; validation checklist | PDD check against the 20/25/30% floors |
| 2 | Double counting among activity participants | PDD A.5.3; ownership in A.4.2 | None |
| 3 | Double counting with other mitigation actions | PDD A.5.3, including the J-REDD+ declaration; validation checklist | None |
| 4 | Indoor air pollution assessment | *SMEC IAP Assessment GS* | None |
| 5 | Regulatory framework analysis | PDD B.5.2 | None |
| 6 | Expected technical life | PDD B.7.5, *Activity device*; ER `leakage.tech_lifetime_yrs` | Decides whether Eq. 14 is allowed |
| 7 | Baseline Scenario Survey results | ER `baseline_emissions.baseline_survey_ref` | None |
| 8 | EF_fuel,CO2 | Applied by the policy, reported in `emission_reduction.ef_co2` | Eq. 1, 4, 11 |
| 9 | EF_fuel,non-CO2 | Applied by the policy, reported in `emission_reduction.ef_nonco2` | Eq. 1, 4, 11 |
| 10 | NCV_fuel | Applied by the policy; `baseline_emissions.ncv` only for a lower, justified value | Eq. 1, 4, 11 |
| 11 | P_b,mean, P_b,stat, P_b,adj, P_CAP | `baseline_emissions.pb_mean`, `precision_90_10_met`, `pb_lb90`, or `pb_adj_previous` at renewal; cap and threshold applied by the policy | Eq. 1, 2 |
| 12 | P_MSL,capita | Applied by the policy (0.50 wood, 0.13 charcoal) | Option B, Eq. 3 |
| 13 | HN_b | `baseline_emissions.hn_b` | Cap and MSL |
| 14 | fNRB,y | ER `fnrb` | Eq. 1, 4, 11 |
| 15 | WCCF | `baseline_emissions.wccf`, charcoal only | Selects the SMEC 8 and 9 charcoal values |
| 16 | Notification to end-users | *SMEC End-User Notification GS*; both VVB checklists | None |
| 17 | N_p,y | `scenario_pairs[].n_p_y`; both VVB checklists | Eq. 1, 4, 11 |
| 18 | U_p,y | `scenario_pairs[]` usage fields, or `usage_survey_rows` | Eq. 1, 4, 11, after LB90 and the usage cap |
| 19 | HN_p,y | `usage_survey_rows[].hn_p_y`; `baseline_consistency_check.actual_hn` | Section 7.3.2 check |
| 20 | P_a,mean,y, P_a,UB90,y, P_a,adj,y | `scenario_pairs[].pp_mean_y` or `pkpt_cohorts`, `precision_90_10_met`, `pp_ub90_y` | Eq. 9, 10, 11 |
| 21 | LE_Market,y | Computed, 2% of (BE_y - AE_y) | Eq. 15 |
| 22 | DAF_NetZero,y | ER `daf`; both VVB checklists | Eq. 5 |
| 23 | HE_ind/def | ER `hawthorne_adjustment`; evidence in *SMEC Hawthorne Adjustment GS* | Eq. 16-18 |

Embodied emissions (section 9.2, Eq. 13 and 14) have no SMEC number. They use `leakage.embodied_units_y`, `leakage_path`, `crediting_year`, `emef` (default 0.017 tCO2e per unit) and the final-issuance fields `true_up_unamortized` and `unamortized_embodied`.
