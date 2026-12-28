# VMR0015 Safe Drinking Water dMRV, version 4.2

Guardian policy for Verra VMR0015 v1.0, used with CDM AMS-III.AV v09.0, VT0010, TOOL03 and TOOL30. This folder is the only version in the submission. It is not a Verra-approved project and it does not issue a real VCU.

## Files

| File | Use |
|---|---|
| `policy/VMR0015_v4.2_VCS-v5.0A.policy` | Project start date before 1 July 2027. VCS v5.0A templates. |
| `policy/VMR0015_v4.2_VCS-v5.0B.policy` | Project start date on or after 1 July 2027. VCS v5.0B templates. |
| `policy.yml` | Manifest for this version. |
| `ANSWERS.md` | The four questions on issue 7707. |
| `docs/FORM_FILLING_GUIDE.md` | Roles, workflow and how to fill the forms. |
| `docs/ui/` | Screenshots of a dry-run walkthrough of both files, `walkthrough.mp4`, and `submitted-walkthrough.mp4`. `50-a-pd-submitted.png` shows a submitted v5.0A project description waiting for approval. `51-a-pd-document.png` and `61-b-pd-document.png` show the submitted project-description documents. `52-a-err-calculated.png` and `62-b-err-calculated.png` show calculated emission-reduction documents, including ex-post `ER_final_total` 83.641685221. `53-a-mr-submitted.png` and `63-b-mr-submitted.png` show submitted monitoring reports. |
| `evidence/VMR0015_v4.2_VCS-v5.0A.record` | Recorder file for the v5.0A charcoal walkthrough (accounts, one submitted project description, and the calculation). Replayed on Managed Guardian Service. The runner finished action 19 of 19 with no error, and the replayed documents include year-1 `emissionReduction` 79.184752769. The test row stayed `Running` at 94% and did not flip to Success. |
| `evidence/VMR0015_v4.2_VCS-v5.0B.record` | Recorder file for the v5.0B walkthrough. It stops after account documents. Not an integrity-test pass. |
| `verra-templates/` | The twelve VCS v5.0A and v5.0B template files these policies were built from. |
| `docs/BEST_PRACTICES.md` | The thirteen methodology-digitization rules, and where each one is in these files. |
| `docs/SUBCALCULATIONS.md` | Each sub-calculation against an independent hand value, plus the VCS 3599 workbook check. |

## Roles

- **Project Proponent** creates the project description, the monitoring report and the VCU request.
- **VVB** validates the listed project description and verifies the monitoring report.
- **Admin** (the registry) lists the project description before validation, registers it after the validation report, and issues the token after the verification report.

## Workflow

1. The project proponent submits the project description. Status becomes `Waiting for Approval`.
2. The registry lists it. Status becomes `Listed`. The VVB does not see it before this step.
3. The VVB approves or rejects it. A rejection is revised from the same row, with the previous values kept, and sent again.
4. After the validation report, the registry registers the project.
5. The project proponent submits a monitoring report. The calculation writes the quantification sections. The VVB verifies it.
6. The registry issues from the verified amount, floored to a whole tonne, and never above the calculated amount.

A draft can be saved on the project description, the monitoring report and the validation report. A draft does not list the project or lock the emission reductions. The VCU request and the verification report do not use draft save, because that event would mark the verification as requested or lock the result.

## Schemas that carry the calculation

The Verra template is the form. VMR0015 fields are added only where the number has to be stored:

- Project description and monitoring report quantification: methodology records, appendix parameters, applicability, and the calculated baseline, project and leakage results.
- Validation report cover: VVB id.
- Verification report appendix: verification id, project, monitoring report, and the verified and calculated tonnes.

Record lists that are repeated rows (functionality checks, water quantity, devices, fuels, grid loads, sampling, baseline survey households and survey device-use rows) are Guardian table fields, so they can be uploaded as CSV.

## Calculation

The methodology equations are declared formula functions in the two math blocks (`fnBE`, `fnPE`, `fnER`, `fnQPW21`, `fnQPW22`, `fnFuel`, `fnPELoad`, and the sampling and fNRB functions). The block calls those functions for the equation results. `creditedBE`, `projectPE` and `emissionReduction` are declared formulas and are written to `creditedBaseline`, `projectEmissions` and `emissionReduction`. The JavaScript prepares the rows and runs the checks. It does not return a document, so a returned object cannot replace those outputs. A declared total is kept when it is a finite number and it matches the row total. On submit, the policy writes `templateVersion` and `ghgType` on the project description and the monitoring report, so the calculation switch can select the ex-ante or ex-post block. Those two fields stay on the document root. A non-fossil fuel with no section 9.2 fNRB determination is counted at fNRB = 0 and flagged. The Appendix 2 fNRB cross-check compares the appendix value with the fNRB actually applied to the fuel rows. The project start date is read from the template path `projectDetails.startDates`. Vintage rows are written as `YYYY-MM-DD` wherever the schema requires a date. For a proportion (`m`, `X_boil`, `BL_fuel`), the sample size used by the monitoring calculation comes from the sampled records. `X_boil` and `BL_fuel` survey rows are counted on the matching registered project-description section. A missing sampling record for `m` stops that section. A section is not credited for `X_boil` or `BL_fuel` when the registered project description has no survey rows and the monitoring section has no sampling record. The calculation writes the baseline, project and leakage results, and the section 4.5.2 summary, back onto the form. On v5.0B the 4.5.2 vintage rows and totals are written from the calculation, with each value in the type that schema declares: `snNetReductions`, `snNetRemovals`, `snTotalNetReductions`, `snTotalNetRemovals`, `spTotalReductions` and `spTotalRemovals` are strings, and the other summary amounts are numbers. The monitoring-report summary rows are written with country, methodology and ISO dates. On v5.0A the summary and vintage amounts are numbers. On v5.0B `snTotalReductions`, `snTotalRemovals`, `vtReductions`, `vtRemovals`, `spReductionsMinusBuffer` and `spRemovalsMinusBuffer` are strings. The ex-ante versus ex-post table writes `exAnte`, `achieved` and `percentage` as numbers on both files. A monitoring period that crosses a calendar year splits the period ex-ante figure across the vintage rows by day count. The project-description `beResult`, `peResult` and leakage result are annual values: the crediting-period totals on the emission-reduction document are divided by `crediting_years`. Calculation preview reads a TOOL30 NRB or RB value only when the fNRB determination selects option 2.

A rejected project description, monitoring report, validation report or verification report is revised from the grid. The Revise action opens the rejected document with its values kept. Resubmission is not blocked by the project-ID check treating that same document as a duplicate. The validation report and the verification report each carry a VVB ID. That ID must match the approved VVB account. The same check runs when a rejected report is revised.

A template section must be completed, or marked not applicable with a justification. Submission of the project description, monitoring report, validation report and verification report is refused when a required section is empty and has no not-applicable justification.

The charcoal methodology-check case is: Q = 1,000,000 L, m = 0.95, X_boil = 0.88, eta_wb = 0.15, Adj_LE = 0.95, one charcoal row with no matching fNRB determination, and project emissions 5.666666667. On Managed Guardian Service the patched v5.0A file was dry-run as policy `6b326166f9e2b61220a0f997` (validation `isValid` true). A submitted project description `PD-CHAR-CLEAN-001` wrote `creditedBaseline` 84.8514194352, `projectEmissions` 5.666666667 and `emissionReduction` 79.184752769. The baseline figure is the declared formula product (it is not the 9-decimal JavaScript rounding 84.851419435). It rounds to the hand value in `docs/SUBCALCULATIONS.md`. The same three numbers are in the replayed documents of `evidence/VMR0015_v4.2_VCS-v5.0A.record`. The full-year ex-post case, period 2027-07-01 to 2028-06-30, m = 1 and eligible water 999,900 L, `ER_final_total` 83.641685221, was not submitted again on this dry-run. The v5.0B recorder file is unchanged and still stops after the account documents.

Advisory text stays in the field comment (`advisoryText`). The form template prints it in `div.sf-advisory` when that comment is set. This pass did not open the live form, so it does not add a screenshot of that text.
