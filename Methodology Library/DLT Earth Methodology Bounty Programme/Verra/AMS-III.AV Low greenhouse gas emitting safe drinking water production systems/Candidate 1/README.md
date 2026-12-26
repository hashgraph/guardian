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
| `docs/ui/` | Screenshots of the 26 December 2026 dry-run walkthrough of both files, and `walkthrough.mp4` made from those screenshots. |
| `evidence/VMR0015_v4.2_VCS-v5.0A.record` | Recorder file for the v5.0A walkthrough. Not an integrity-test pass. |
| `evidence/VMR0015_v4.2_VCS-v5.0B.record` | Recorder file for the v5.0B walkthrough. Not an integrity-test pass. |
| `verra-templates/` | The twelve VCS v5.0A and v5.0B template files these policies were built from. |
| `docs/BEST_PRACTICES.md` | The thirteen rules from Jailine's December 2026 community-call slides, and where each one is in these files. |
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

The methodology equations are declared formula functions in the two math blocks (`fnBE`, `fnPE`, `fnER`, `fnQPW21`, `fnQPW22`, `fnFuel`, `fnPELoad`, and the sampling and fNRB functions). The block calls those functions. The JavaScript prepares the rows, runs the checks, and writes the emission-reduction document. On submit, the policy writes `templateVersion` and `ghgType` on the project description and the monitoring report, so the calculation switch can select the ex-ante or ex-post block. A non-fossil fuel with no section 9.2 fNRB determination is counted at fNRB = 0 and flagged. For a proportion (`m`, `X_boil`), the sample size and the attained precision used by the monitoring calculation come from the rows that were actually entered, not from a typed sample size that disagrees with those rows. A missing sampling record for `m` stops that section. A missing record for `X_boil` or `BL_fuel` is flagged. The calculation writes the baseline, project and leakage results, and the section 4.5.2 summary, back onto the form. The project-description `beResult`, `peResult` and leakage result are annual values: the crediting-period totals on the emission-reduction document are divided by `crediting_years`. Calculation preview reads a TOOL30 NRB or RB value only when the fNRB determination selects option 2.

## Local Guardian 3.8.1 execution

Both policy files imported and entered dry-run with `isValid` true, and the calculation switches matched.

On v5.0A, charcoal project description `TEST-VMR0015-SW-A1` produced an emission-reduction document with status Calculated. Year-1 BE was 84.851419435 t CO2e, PE 5.666666667, LE 0, and reductions 79.184752769. The project-description writeback stored `beResult` 84.85141943560211 and `peResult` 5.6666666667449554. The charcoal row `DET-CHARCOAL` had no matching determination, so fNRB was 0.

On v5.0B, project description `TEST-VMR0015-SW-B2` used the same charcoal inputs, with the interactive-effects survey copied from the v5.0A payload. Writeback stored `beResult` 84.85141943560211 and `peResult` 5.6666666667449554. The reported year-1 BE was 84.851419435 and reductions were 79.184752769.

An earlier v5.0B project description, `TEST-VMR0015-SW-B1`, used an interactive-effects survey of 1 household surveyed, 1 household with an interactive effect, and `proportionApplied` 1. The emission-reduction document was Calculated, but year-1 BE was 0, PE 5.666666667, and reductions 0. The flags said the survey stated 1% applied while 1 of 1 households is 100%, and that 100% of surveyed households report an interactive effect. On that document the writeback stored `beResult` 0 and `peResult` 39.666666667. The emission-reduction annual PE was 5.666666667, and `PE_total` over 7 years was 39.666666667, so that `peResult` was the crediting-period total rather than the annual value.

Monitoring reports were saved on both variants and the ex-post emission-reduction documents were Calculated. Those monitoring reports were sample records, not the reviewer charcoal case. Both ex-post results were BE 5.666666667, PE 5.666666667, and reductions 0, with a 100% interactive-effect flag. The v5.0A monitoring report also flagged that the Woody biomass determination is valid from 2027-07-01, after the period start 2026-12-31.

Calculation preview on the project-description form, with `previewFields` false, returned HTTP 422 Missing calculation inputs for `tool30NRB` and `tool30RB` on the fNRB determination, although the submitted determination was option 3 TOOL33. After those two fields were set to 1 on the preview payload only, preview returned 1 calculation and year-1 BE 84.851419435 on both variants.

The annual `peResult` writeback and the option-specific TOOL30 preview reads were changed after that execution. Those two changes have not been re-run on Guardian in this note.
