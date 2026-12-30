# SMEC v4.0 workflow guide

This is the step-by-step walkthrough of `SMEC-v4.0` version 1.0.1, role by role. The screenshots come from a Guardian 3.8.1 dry run of the policy in this folder, from project registration to minted tokens. They use synthetic data (project `GS-SMEC-001`, 1,000 wood stoves, 2026).

## Before you start

1. Import `SMEC-v4.0.policy` as the Standard Registry and start it in Dry Run.
2. You need three users: a Project Proponent (PP), a VVB and the Standard Registry. In dry run, use *Create user* to add the first two and switch between them.
3. Know how Guardian reports a refusal. A form shows "Document submitted" as soon as it is sent, and the policy's own checks run after that. If a check refuses the document, the reason appears in a red message at the top right for a few seconds, and the document is not added to the list. Look at the list after each step.
4. For each document, the submitter picks the reviewer in the *Assign* column. The VVB sees only documents assigned to it.

Every main form can be saved as a draft. A rejected document has a *Revise* button on its row. After revising, assign the VVB again.

## 1. Accounts

The PP and the VVB choose their role and fill in the registration form. The Standard Registry approves them under *Project proponent accounts* and *Verifier accounts*.

![Standard Registry approving the Project Proponent](images/registry-approve-pp.png)

## 2. Project design document (PP, then VVB)

1. PP: *Project submittal*, then *New project*. The form follows the official Gold Standard PDD v2.0: Key information, Transition details, Project Impact Summary and Sections A to I, with the official numbers and sub-headings. The list on the left jumps to a section. `test-fixtures/template-map.md` shows where each line of the Word template is.
2. SMEC data sits under the official heading it belongs to:
   - A.5.1 micro scale, A.5.3 double counting and the J-REDD+ Declaration of Non-Overlap (SMEC 2 and 3).
   - B.4.1 primary fuel share, traditional baseline stove and the baseline parameters (SMEC 7 to 15).
   - B.5 regulatory surplus, lock-in, the SMEC additionality option and the common-practice factor F.
   - B.7.4 ex-ante emission reductions and B.7.5 device efficiency and technical life (SMEC 1 and 6).
   - B.8.1 monitored parameters (SMEC 16 to 23) and B.8.2 sampling plan.
3. The policy refuses a PDD with a scale other than micro, a primary fuel share of 90% or less, a non-traditional baseline stove, F of 0.25 or more, a device below the 20/25/30% efficiency floor, more than 10,000 tCO2e per year, or a crediting start before the project start.
4. PP: assign the VVB on the new row.

![PDD form with the official sections](images/pp-pdd-form.png)
![Section B with its official sub-headings and SMEC fields](images/pp-pdd-section-b.png)

5. VVB: *Project descriptions*, open the document, then *Approve* or *Reject*. After a rejection, the PP uses *Revise*, which opens the form with the earlier answers.

![VVB reviewing the PDD](images/vvb-pdd-review.png)
![The rejected PDD with its Revise button](images/pp-pdd-rejected.png)

## 3. Validation report and registration (VVB, then Standard Registry)

1. VVB: on the approved PDD, choose *Validation report*. The project ID and title are locked. The form follows the official validation report, Parts I to VII. In Part IV, *Assessment by section* takes one row per official heading: pick the heading, then fill in the means of validation, findings and conclusion. The SMEC checklist asks for a conclusion on SMEC 1, 3, 16, 17, 22, 23, Table 8 and the J-REDD+ non-overlap declaration, with a field for the evidence of each.
2. VVB: under *Validation reports*, pick the PP in *Share with proponent*. The PP cannot see the report until this is done, and it must be done before the registry approves it.
3. Standard Registry: approve the validation report, then approve the PDD under *Project descriptions*. Registration is refused without an approved validation report that recommends it.

![Validation report with the SMEC checklist](images/vvb-validation-form.png)
![Standard Registry registering the project](images/registry-registered.png)

## 4. SMEC 4, 16 and 23 records (PP, then VVB)

| Record | Where the PP adds it | Where the VVB reviews it |
|---|---|---|
| SMEC 4 indoor air pollution assessment | *Project submittal*, *New SMEC 4 assessment* | *SMEC 4 assessments* |
| SMEC 16 end-user notification | *Emission reductions*, *New SMEC 16 notification* | *SMEC 16 notifications* |
| SMEC 23 Hawthorne index record | *Emission reductions*, *New SMEC 23 record* | *SMEC 23 Hawthorne records* |

Each record carries the GS project ID. These records support the calculation as evidence; the calculation itself uses the Hawthorne option entered in the emission-reduction form.

![SMEC 4 form](images/pp-smec4-form.png)
![VVB reviewing SMEC 23 records](images/vvb-smec23-review.png)

## 5. Emission reductions (PP, VVB, Standard Registry)

PP: *Emission reductions*, then *New ER document*.

- **Baseline emissions.** Option A asks for the B-KPT mean and whether 90/10 was met. LB90 appears only if it was not. *Option A at renewal* asks for the previous P_b,adj and applies the 5% improvement factor of section 17.3.3; it is for a renewed crediting period where a new B-KPT is not possible. Option B needs only the household size; the policy applies the MSL default. Charcoal adds the WCCF choice (SMEC 15). The policy applies the SMEC 8-10 defaults itself. NCV can be replaced only with a lower, justified value.
- **Baseline consistency check** (section 7.3.2). A drop of more than 20% in fuel share or household size is refused. A smaller drop lowers the baseline.
- **Scenario pairs.** One row per baseline/project pair, or a CSV upload in *Scenario pair table*. Stoves and usage are entered once per pair. Usage LB90 and P-KPT UB90 appear only when 90/10 was not met. *P-KPT cohorts* takes one result per stove age group and computes the weighted mean; the stoves must add up to N_p,y.
- **Usage survey rows.** Optional. When given, usage comes from these rows. At least 50 households per age group.
- **Hawthorne adjustment.** Option 1 uses the default for the vintage. Option 2 asks for PTC_m and PTC_KPT, which must be above zero. Option 3 is the dMRV exemption.
- **Leakage inputs.** Section 9.2 allows two ways to deduct the emissions of making the stoves (0.017 tCO2e per unit by default):

| Choice | Units to enter each year | What is deducted |
|---|---|---|
| `upfront` (Eq. 13), required below 5 years of technical life | Only units in their first monitoring period | The full amount, once |
| `amortize` (Eq. 14), for 5 years or more | Every unit that has had fewer than five yearly deductions, including units no longer in use | One fifth per unit, every year for five years |

  Example for `amortize`: 1,000 stoves in 2026 and 500 more in 2028. Enter 1,000 for 2026 and 2027, 1,500 for 2028 to 2030, 500 for 2031 and 2032, then 0. Keep reporting until every unit has had five deductions. If issuance ends earlier, set *Final issuance true-up* and enter the amount still left. This example is fixture T16; T17 is the same fleet with a true-up.

![Scenario pairs](images/pp-er-scenario-pairs.png)
![Leakage inputs](images/pp-er-leakage-inputs.png)

After submission, the row shows the calculated emission reductions. In the document, the PP and the VVB see every step: P_b,stat, P_b,adj, P_a,adj,y, BE_unadj,y to BE_y, AE_y, LE_y, HE_ind and ER_y, with the defaults that were applied. Assign the VVB, who approves it, then the Standard Registry approves it.

![Calculated results as the VVB sees them](images/vvb-er-results.png)

## 6. Usage survey (PP, optional)

Annual usage-survey rows can be sent from an external system as signed documents:

1. On the approved ER row, download the config file. It contains a private key, so treat it as a secret.
2. If your Guardian is not at `https://guardianservice.app`, change the URL in that file to `https://<your-host>/api/v1/external`.
3. Send the rows, for example with Guardian's `mrv-sender`. They appear under *MRV Data* for the PP and the VVB.

A survey row dated inside the period of an approved ER that has no monitoring report also creates one automatically. It contains what the policy knows: key information, Sections A, C, D, E and J. The PP must still give Sections B, F, G, H, I, K and the confirmations in L, so reject the automatic report and let the PP revise it before verification.

![Usage survey row received](images/pp-usage-survey.png)

## 7. Monitoring report (PP, VVB, Standard Registry)

1. PP: on the approved ER row, choose *Monitoring report*. The project, the period and the Section E results are locked, because they come from the approved ER document. Fill in the other sections, A to L. They follow the official Monitoring Report v2.0. D.3 compares the monitored parameters with the previous period. D.6 asks whether Planned Emission Reductions were issued; if the answer is "Yes", D.6.1 and D.6.2 appear.
2. PP: under *Generated Reports*, assign the VVB.
3. VVB: approve or reject it under *Monitoring reports*. The Standard Registry then approves it.

![Monitoring report with locked Section E results](images/pp-mr-locked-results.png)
![Section D.3, comparison with the previous period](images/pp-mr-section-d.png)

## 8. Verification report and minting (VVB, then Standard Registry)

1. VVB: on the approved monitoring report, choose *Verification report*. The amount, project, period and monitoring-report reference are locked. The form follows the official verification report, Parts I to VII, with *Assessment by section* in Part IV.
2. VVB: under *Verification reports*, pick the PP in *Share with proponent*.
3. Standard Registry: approve the report under *Verification reports*. This mints the tokens and sends them to the PP that owns the registered project.

![Locked amount in the verification report](images/vvb-verification-locked-amount.png)

Minting is refused if the project and period already have an approved verification report, if the outcome is "Not verified" or "Pending closure of findings", if the amount differs from the approved monitoring report, or if there is no registered PDD for the project.

![A second verification for the same period is refused](images/registry-duplicate-refused.png)

VER is a non-fungible token with no decimals, so the policy mints whole tonnes: 619 tokens for 619.176 tCO2e.

## 9. Trust chain

The Standard Registry and the PP open *VPs*, then *View TrustChain*, to follow the tokens back through the verification report, monitoring report, emission-reduction document, validation report and PDD.

![Trust chain](images/registry-trust-chain.png)

## What the calculation does

The custom-logic block `pp_er_calcs` checks the inputs and prepares one result row per scenario pair. The math block `smec_er_formula_audit_math` then sums Eq. 1, 4 and 11 over those rows and writes Eq. 5-8, 12, 15 and 16. The checks that must refuse a document with a specific reason stay in custom logic, because math blocks have no way to state such a rule. That covers missing fields, the 20% consistency limit, survey sample size, PTC_KPT and the 10,000 tCO2e limit.
