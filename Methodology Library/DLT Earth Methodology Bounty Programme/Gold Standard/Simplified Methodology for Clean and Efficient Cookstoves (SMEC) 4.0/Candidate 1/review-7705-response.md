# Response to Guardian review #7705

Review: https://github.com/hashgraph/guardian/issues/7705

## Requested changes

| # | Status | Notes |
|---|---|---|
| 1 | Done | Engine computes P_b,stat, Eq. 2/3, threshold flag, Eq. 9/10 from form fields. Pre-adjusted inputs are rejected. |
| 2 | Done | Usage monitoring level, sample size, 90/10 flag and LB90 are required. Claimable U is capped per SMEC 18. When usage-survey rows are present, U_p,y is derived from those rows. |
| 3 | Done | PTC_KPT > 0, vintage from monitoring period, N and U once per pair, SMEC 8-10 defaults, 0-1 bounds, required lifetime, empty EM_EF uses 0.017. |
| 4 | Done | `er_inputs` removed. ER schema uses typed SMEC fields and scenario pairs. MECD required fields removed from ER/MR/PDD. Test curls match the nested PDD and the required consistency check. |
| 5 | Done | MR form targets `calculate_report_fields`. IAP, Hawthorne and notification saves stop propagation, use their own entity types, and have VVB review grids. |
| 6 | Done | MR `baseline_emission_tech` required leftover removed. MR schema rebuilt on v2.0 sections A-L. `er_source` filters to Approved. |
| 7 | Done | Verification amount is preset read-only from the monitoring-report `er_y` and must be positive before approval. A second registry approval for the same project and period is rejected. Mint fails if no registered PDD matches. |
| 8 | Open | Guardian services started locally. The Standard Registry could not be given a Hedera DID, so the policy could not be imported and no PDD-to-mint dry run was completed. No screenshots or recording were produced. Raw-input fixtures and local checks were run. |
| 9 | Done | GS PDD uses collapsible v2.0 sections: Key information and Sections A-I, including the fields listed in the review (A.3.1-A.7, B.6-B.8, C.1/C.2, D, E.1-E.3, F.1-F.6, H, I). Scale is limited to micro. SMEC data sit in B.4, B.7 and B.8. F.3-F.6 titles follow the review list; the official PDD v2.0 template file was not in this repository. |
| 10 | Done | Validation and verification reports include the SMEC checklist items with conclusion and evidence fields. Junk enums removed. |
| 11 | Done | Implemented: 10,000 t limit; fuel share and traditional stove; device floors, technical life and replacement; common-practice F; section 7.3.2 consistency with the 20% validity threshold; optional upfront deduction; true-up; cohort-weighted P-KPT; stacking fuel; WCCF; AIF renewal. A consistency deviation above 20% is rejected. A deviation of 20% or less applies the conservative baseline adjustment. |
| 12 | Done | BE_unadj uses P_b,mean. Advisory texts corrected. P_b,stat, P_b,adj, P_a,adj,y and HE source are reported. |
| 13 | Done | The math block sums Eq. 1, 4 and 11 over the scenario-pair result rows and writes Eq. 5-8, 12, 15 and 16. Custom logic still prepares those rows and rejects invalid documents. A math block can sum a table with `Length`, `At` and `\sum`. It cannot stop the workflow with the SMEC rejection messages, so those checks stay in `pp_er_calcs`. |
| 14 | Done | Revise buttons added for PDD, ER, MR and VVB reports. DraftEvent save blocks added. |
| 15 | Done | PDD and ER sections are sub-schema cards. Scenario pairs, usage-survey cohorts and KPT measurements have CSV tables. Option A, LB90, UB90, charcoal WCCF and Hawthorne Option 2 fields are shown only when they apply. Fraction, sample-size and date-order checks are present. SMEC 8-10 defaults are read-only presets. |
| 16 | Partial | Role-by-role guide, Python reference, and engine extraction step are included. Screenshots and a demo video are not included, because the dry run did not complete. |
| 17 | Done | Registration is gated on an approved validation report. MR review is restricted to the assigned VVB. `assign_vvb` looks for `vb_account`. |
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
2. **`er_inputs`.** The previous untyped object is removed. The PP fills typed
   baseline, Hawthorne, leakage, consistency and scenario-pair fields.
3. **`smec_calc.py`.** It is at `calculation/smec_calc.py`.
4. **Fixture emission factors.** The fixtures use the SMEC 9 defaults.
5. **VER token type.** The token remains non-fungible, as in the merged
   candidate and MECD v2.0. **Jeremy needs to confirm whether 1 token per
   tCO2e should stay non-fungible or become fungible like RECH v5.0.**

## Dry-run evidence

Not produced.

Guardian quickstart services were started. Container-to-container traffic
initially failed because the host iptables legacy FORWARD policy dropped
bridge packets; that local forwarding rule was opened and the API then
answered. A Standard Registry account could log in, but it had no Hedera
DID. `GET /api/v1/demo/random-key` failed with
`Cannot read properties of null (reading 'toString')`. The guardian-service
log recorded `OPERATOR_ID field in settings: undefinedis wrong` and
`AccountCreateTransaction` failed. Policy import then returned
`422 User is not registered.` The repository env files contain only
placeholder operator values. No PDD, verification or mint step was run, and
no screenshot or video was saved.
