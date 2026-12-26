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

The methodology equations are declared formula functions in the two math blocks (`fnBE`, `fnPE`, `fnER`, `fnQPW21`, `fnQPW22`, `fnFuel`, `fnPELoad`, and the sampling and fNRB functions). The block calls those functions. The JavaScript prepares the rows, runs the checks, and writes the emission-reduction document. On submit, the policy writes `templateVersion` and `ghgType` on the project description and the monitoring report, so the calculation switch can select the ex-ante or ex-post block. A non-fossil fuel with no section 9.2 fNRB determination is counted at fNRB = 0 and flagged. For a proportion (`m`, `X_boil`), the sample size and the attained precision used by the monitoring calculation come from the rows that were actually entered, not from a typed sample size that disagrees with those rows. A missing sampling record for `m` stops that section. A missing record for `X_boil` or `BL_fuel` is flagged. The calculation writes the baseline, project and leakage results, and the section 4.5.2 summary, back onto the form.
