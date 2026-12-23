# Response to Guardian review #7705

Review: https://github.com/hashgraph/guardian/issues/7705

A hosted Guardian dry run was not performed. Local fixture checks were run.

## Requested changes

| # | Status | Notes |
|---|---|---|
| 1 | Done | Engine computes P_b,stat, Eq. 2/3, threshold flag, Eq. 9/10 from form fields. Pre-adjusted inputs are rejected. |
| 2 | Done | Usage monitoring level, sample size, 90/10 flag and LB90 are required. Claimable U is capped per SMEC 18. When usage-survey rows are present, U_p,y is derived from those rows. |
| 3 | Done | PTC_KPT > 0, vintage from monitoring period, N and U once per pair, SMEC 8-10 defaults, 0-1 bounds, required lifetime, empty EM_EF uses 0.017. |
| 4 | Done | `er_inputs` removed. ER schema uses typed SMEC fields and scenario pairs. MECD required fields removed from ER/MR/PDD. Test curls rewritten and checked locally against the schema required fields. |
| 5 | Done | MR form now targets `calculate_report_fields`. IAP, Hawthorne and notification saves stop propagation, use their own entity types, and have VVB review grids. |
| 6 | Done | MR `baseline_emission_tech` required leftover removed. MR schema rebuilt on v2.0 sections A-L. `er_source` filters to Approved. Assembly writes schema fields. |
| 7 | Done | Verification amount is preset read-only from the monitoring-report `er_y` and must be positive before approval. A second registry approval for the same project and period is rejected. Mint fails if no registered PDD matches. |
| 8 | Partial | Raw-input fixtures and local checks added. No Guardian UI walkthrough, screenshots or recording. |
| 9 | Partial | PDD description updated to v2.0, junk enums and help-text headers removed, scale limited to micro, LUF and MECD fields removed, missing section fields added. The form is not a complete field-for-field collapsible v2.0 template. |
| 10 | Done | Validation and verification reports gained the SMEC checklist items with conclusion and evidence fields. Junk enums removed. |
| 11 | Partial | 10,000 t limit, fuel share, traditional stove, device floors, common-practice factor, optional upfront deduction, true-up, cohort-weighted P-KPT, stacking fuel, WCCF and AIF renewal are implemented. The consistency-check schema now states the 20% threshold, but that check is not yet applied as a calculation gate. |
| 12 | Done | BE_unadj uses P_b,mean. Advisory texts corrected. P_b,stat, P_b,adj, P_a,adj,y and HE source are reported. |
| 13 | Partial | Math block now writes Eq. 5-8, 12, 15 and 16. Pair summation, caps and 90/10 branches remain in `pp_er_calcs` because they need loops and conditionals. |
| 14 | Done | Revise buttons added for PDD, ER, MR and VVB reports. DraftEvent save blocks added. |
| 15 | Partial | SMEC conditionals, minima and presets improved. Scenario pairs and usage-survey rows are repeating sub-schemas, not CSV tables. |
| 16 | Partial | Role guide, Python reference, and engine extraction step added. No screenshots or demo video. |
| 17 | Done | Registration is gated on an approved validation report. MR review is restricted to the assigned VVB. `assign_vvb` now looks for `vb_account`. |
| 18 | Done | Fixtures use SMEC 8-10 defaults. |
| 19 | Done | MECD leftovers listed in the review were removed, including unused schemas. |
| 20 | Done | Policy name `SMEC-v4.0`, version `1.0.1`, descriptions corrected. |
| 21 | Done | MECD path updated. |

## Reviewer questions

1. **Eq. 14 `newUnits`.** The current code, and this revision, treat `new_units`
   as the units entered for that monitoring year and deduct `new_units × EM_EF / 5`
   in crediting years 1-5. Eq. 14 defines N_disseminated,y as units disseminated
   in year y, while the surrounding text speaks of an annual deduction per
   operational unit. **Jeremy needs to confirm which reading is intended.**
2. **`er_inputs`.** The previous untyped object is removed. The PP now fills
   typed baseline, Hawthorne, leakage and scenario-pair fields. The form was
   not submitted in a running Guardian instance in this revision.
3. **`smec_calc.py`.** It was not in the original submission. It is now at
   `calculation/smec_calc.py`.
4. **Fixture emission factors.** The original fixtures used synthetic
   IPCC-2006-ballpark values (wood EF_non-CO2 4.8, charcoal 9.6). They now use
   the SMEC 9 defaults.
5. **VER token type.** The token remains non-fungible, as in the merged
   candidate and MECD v2.0. **Jeremy needs to confirm whether 1 token per
   tCO2e should stay non-fungible or become fungible like RECH v5.0.**

## Dry-run evidence

Not produced. No Guardian instance was available, and Docker was not installed
in the revision environment.
