# Response to Guardian review #7705

Review: https://github.com/hashgraph/guardian/issues/7705

A full Guardian dry run through the UI, from PDD to minted tokens, showed that several items first reported as done did not work in practice. They are fixed here. The PDD, monitoring report and VVB report forms were then rebuilt on the official Gold Standard templates, and the whole dry run was repeated on the policy in this folder.

## Requested changes

| # | Status | What changed |
|---|---|---|
| 1 | Done | The policy computes P_b,stat, P_b,adj (Eq. 2 and 3), the threshold and cap flags and P_a,adj,y (Eq. 9 and 10) from the form fields. Pre-adjusted inputs are not accepted. All of these values are shown in the ER document. |
| 2 | Done | The monitoring level, sample size, 90/10 result and LB90 are recorded. Usage is capped at 75% or 90% as in SMEC 18, LB90 is used when 90/10 is not met, and usage comes from the survey rows when they are given. |
| 3 | Done | PTC_KPT must be above zero. The vintage and HE default come from the monitoring period. Stoves and usage are entered once per pair. Fractions are limited to 0-1. The technical lifetime is required, and an empty EM_EF uses 0.017. The policy applies the SMEC 8-10 defaults itself and reports the values used, instead of showing them as preset inputs; NCV accepts only a lower value with a justification. |
| 4 | Done | `er_inputs` is replaced by typed SMEC fields and scenario-pair rows. MECD fields are gone. Conditional fields follow SMEC choices. Both test curls validate against the schemas. |
| 5 | Done | The monitoring report is saved. SMEC 4, 16 and 23 records each have their own form, list and VVB review page, linked by GS project ID. The VVB reviews them; the registry does not have a separate review step for them. |
| 6 | Done | The monitoring report follows the official v2.0 sections A-L, checked line by line. D.3 (comparison with the previous period) and D.6 (issued Planned Emission Reductions, with D.6.1 and D.6.2 when there are any) had the wrong content and are corrected. Its results come from the approved ER document of the same project and period, both in the form and in the automatic report. |
| 7 | Done | The verification amount, project, period and report reference are locked to the approved monitoring report, and the server refuses altered values. The registry's approval is refused for a second report on the same period, an outcome of "Not verified", or a project without a registered PDD, before anything is minted. |
| 8 | Done | See "Dry-run evidence". The 19 fixtures start from raw inputs. |
| 9 | Done | The PDD form is rebuilt on the official PDD v2.0 (15 May 2026): Key information, Transition details, Project Impact Summary and Sections A-I with the official sub-headings and tables. SMEC data sits under the heading it belongs to. Scale is limited to micro. `template-map.md` lists every line of the template with its field, and what is left out and why (land-use, removals and buffer tables). |
| 10 | Done | Both VVB reports have a required SMEC checklist with a conclusion and an evidence field for every item the review lists. The rest of each report now follows the official Gold Standard VVB templates v1.0 (15 May 2026), Parts I-VII. |
| 11 | Done | All listed options and conditions are implemented: 10,000 t limit, fuel share, stove type, efficiency floors, technical life, common practice, 7.3.2 consistency, upfront deduction, true-up, cohort-weighted P-KPT, stacking fuel, WCCF and the renewal formula. A PDD with the optional device record used to be refused, whatever its values; this is fixed, and the 20/25/30% floors are tested. |
| 12 | Done | BE_unadj,y uses P_b,mean. The full 7.7.1 chain is reported with corrected descriptions. |
| 13 | Mostly done | A math block sums Eq. 1, 4 and 11 over the scenario pairs and writes Eq. 5-8, 12, 15 and 16. The fuel and usage adjustments (Eq. 2, 3, 9, 10), embodied emissions (Eq. 13, 14) and Hawthorne index (Eq. 17, 18) stay in custom logic, next to the checks that must refuse a document with a stated reason. |
| 14 | Done | PDD, ER, monitoring report and both VVB reports can be revised after a rejection. The main forms can be saved as drafts. |
| 15 | Done | The PDD, ER, monitoring report and VVB reports use collapsible sections. Scenario pairs, usage rows and KPT data have CSV tables. Fields for Option A, LB90, UB90, WCCF and Hawthorne Option 2 appear only when they apply. Numeric limits and date order are checked. |
| 16 | Done | `guide.md` is a step-by-step guide by role with screenshots. The recording of the dry run is provided with the pull request. The Python reference, the engine and the extraction step are included. |
| 17 | Done | Registration needs an approved validation report that recommends it. The VVB sees only monitoring reports assigned to it. `assign_vvb` uses the saved VVB accounts. |
| 18 | Done | Fixtures use the SMEC 8-10 defaults. |
| 19 | Done | Unused MECD fields, schemas, labels and stored contexts are removed, including the California question and the MECD policy's export proof. `check-local.js` fails if they return. |
| 20 | Done | The policy is `SMEC-v4.0`, version 1.0.1, with corrected descriptions. |
| 21 | Done | The path is updated. |

## Reviewer questions

### 1. Eq. 14: which units are counted?

All units still within their five yearly deductions. Each unit is deducted EM_EF / 5 per year for five years, whatever year it was disseminated. The candidate reviewed did not make this clear, and it allowed a unit to be deducted only one fifth in total.

The variable list does define N_disseminated,y as "new" units in year y, but read alone that would leave four fifths of the emissions undeducted. The rest of section 9.2.3 rules that out:

- 9.2.3.1.b says the **total** embodied emissions are "annualized (distributed evenly)" over five years, and calls the result "the annual deduction per operational unit".
- 9.2.3.1.a, the other path, deducts the full amount for each "specific unit". Both paths should reach the same total.
- 9.2.3.2 requires a true-up so that no "unpaid carbon debt" is left. With one deduction of one fifth, there would always be debt.

The form field `embodied_units_y` states which units to enter. Fixture T16 shows 1,000 stoves in 2026 and 500 in 2028 deducted in full (25.5 tCO2e) by 2032. T17 shows the same total with a true-up in 2029.

Three points the text leaves open, and what the policy does:

- Units added after year 1 finish their five deductions after the first crediting period ends, although 9.2.3.1.b speaks of "the duration of the 1st Crediting Period". The policy continues until each unit is fully deducted.
- The true-up can be used at any final issuance while deductions remain, not only within the first five years.
- Units no longer in use stay in the count, because their emissions have already happened.

The policy assumes one monitoring period per year.

### 2. What did the form show for `er_inputs`?

Nothing usable, and the form had not been submitted in a running Guardian. The object is gone. The PP now fills in typed fields and one row per scenario pair, and this form was submitted through the UI in the dry run. The math block now writes its results to the document, and the document reaches `pp_er_calcs_save`.

### 3. Where is `smec_calc.py`?

In `calculation/smec_calc.py`. `test-fixtures/run-fixtures.py` compares it with every fixture.

### 4. Why did the fixtures use 4.8 and 9.6 for EF_non-CO2?

They were placeholder values and had no basis in SMEC 9. The fixtures now use the defaults: 9.46 for wood and 5.87 for charcoal (combustion only).

### 5. Is the non-fungible VER token intended?

Yes. It follows MECD v2.0, from which this policy is derived. Each token is a separately identifiable tonne that can be traced to one verification report. The cost is that whole tonnes only are minted (619 tokens for 619.176 tCO2e), and that it differs from the fungible GSVER in RECH v5.0.

## Dry-run evidence

Guardian 3.8.1, local quickstart in Dry Run mode, with a Hedera testnet account for the Standard Registry. Dry run mints virtual tokens, so there are no mint transactions on the network. Policy file: `SMEC-v4.0.policy`, sha256 `cf111dbdf10abe524a0e61d1409ad5b0f47d490c7ca31e6fd0c6a2b8089eb33f`. All data is synthetic.

**Through the UI forms, recorded.** An automated browser session filled in and submitted every form as the Project Proponent, the VVB and the Standard Registry. The screenshots in `guide.md` come from this run.

| Step | Result |
|---|---|
| Accounts, PDD, validation report, registration | Completed. The first PDD was rejected, revised and then registered. |
| SMEC 4, 16 and 23 records | Submitted by the PP and approved by the VVB. |
| ER document | ER_y 619.176 tCO2e, equal to fixture T1. |
| Usage survey | A signed row sent with Guardian's `mrv-sender` appeared for the PP and the VVB. This is the one step sent from outside the UI, as designed. |
| Monitoring report | Results locked to the approved ER document; approved. |
| Verification report | Amount locked at 619.176. Approval minted **619** VER, against 619 expected (whole tonnes). |
| Second verification report for the same period | Refused: "A verification report for this project and monitoring period has already been approved". Nothing more was minted. |

**Through the API, on the same policy file:**

- All 19 fixtures give the expected ER_y and intermediate values in the running policy. T1 also gives the same result when the scenario pair and the usage rows are uploaded as CSV files.
- A new monitoring report with an altered `er_y` in Section E is refused (HTTP 422) and nothing is stored. An altered `er_y` sent outside Section E, or in a revision, is accepted as a request but replaced with the approved value before the report is stored.
- A verification report, new or revised, with an altered `verified_emission_reductions` is refused (HTTP 422). So is a new one with an altered project, period or report reference.
- A verification report with the outcome "Not verified" cannot be approved, and nothing is minted.
- The PDD checks give the right answer on both sides of each limit. A device at exactly 20% (wood griddle), 25% (other wood) or 30% (charcoal) is accepted, and one point lower is refused. A PDD without the optional device record is accepted. A PDD is refused for a primary fuel share of 0.90, a common-practice factor of 0.25, ex-ante reductions of 10,001 t, a technical life of 0, a crediting period that starts before the project, a non-traditional baseline stove, or small scale.
- A usage survey row dated 2027 created the 2027 monitoring report automatically, with the approved ER results. The VVB rejected it, the PP completed the empty sections with the locked amount unchanged, and it was verified and minted 619 VER for 619.176 tCO2e (the 2027 test uses the same inputs as 2026).
- The PDD, validation report, ER document, monitoring report and verification report were each rejected, revised and approved.

## Known limitations

These do not affect the calculation or the workflow gates:

- Guardian shows "Document submitted" before the policy's own checks finish. A refusal follows as a red message.
- The *Verification report* button stays on a monitoring report that is already verified. A second approval is refused.
- Reject buttons do not ask for a reason.
- Calculated values are stored unrounded, for example 619.1761977999996.
- Checklist answers are shown as stored, for example `not_compliant`.
- The policy cannot check the count of units entered for Eq. 14 against earlier years. The VVB must verify it.
- The number of households in a KPT (SMEC section 14.5.2.3) has no field of its own. It belongs in the KPT report or table, and the VVB must check it. The usage-survey minimum of 50 households per age group is checked.
- A monitoring report created automatically from survey rows leaves the developer's own statements empty: Sections B, F, G, H, I, K and the confirmations in L. The form requires them only when a person fills it in, so the VVB must reject such a report until the developer completes it.
- The policy records an ER document before the PDD is registered. Registration is checked before minting, so nothing can be minted for such a project.
