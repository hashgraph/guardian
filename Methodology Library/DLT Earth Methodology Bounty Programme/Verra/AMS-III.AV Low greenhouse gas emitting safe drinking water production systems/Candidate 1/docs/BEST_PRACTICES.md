# Best practices from Jailine

Source: Hedera Guardian Community Call notes, pages 18 and 19 (Jailine, Methodologies). The same thirteen rules are published in the Methodology Library README under Best practices. The twelve VCS template files are in `verra-templates/`.

This is one methodology, version 4.2, in two policy files. Guardian cannot switch a v5.0A template set for a v5.0B set inside one file.

| Rule | Where it is |
|---|---|
| 1. Follow the standard's templates | Each form is the VCS template root Jailine shared: Project Description, Monitoring Report, Validation Report, Verification Report. v5.0A is the file for a start date before 1 July 2027. v5.0B is the file for a start date on or after 1 July 2027. The joint templates are kept in `verra-templates/` and are not a second workflow. VMR0015 fields are added only in the quantification and appendix sections. |
| 2. Advisory text, not help text | Field labels are short. Template instructions sit in advisory text. The files use no help-text fields. |
| 3. Main sections collapsible | The project description root is the template sections: 1 Project Details, 2 Safeguards, 3 Application of Methodology, 4 Quantification, 5 Monitoring, 6 Appendix. Each is its own schema, which is what the form table of contents lists. |
| 4. Tables for data | Repeated records (fuels, devices, water quantity, grid loads, sampling, functionality checks, baseline survey households and survey device-use rows) are table fields, so they can be filled or uploaded as CSV. |
| 5. Answers drive the calculation | Water-quantity option, fNRB option, TOOL03 option and the SEC equation select the equation that runs. A section with its own baseline-survey rows uses that section's eta_wb and X_boil. |
| 6. Block clear errors | The project description and the monitoring report refuse a crediting end date before the start date, a failed applicability condition, a duplicate id, and a value outside its range. |
| 7. Preset values | The monitoring report, the validation report, the verification report and the VCU request copy the project id and the related document ids as read-only presets. |
| 8. Math blocks for the methodology | Both files have two math blocks, `pp_err_calculation_pd_vcs_ex_ante` and `pp_err_calculation_mr_vcs_ex_post`. The equations are declared formula functions in those blocks (`fnBE`, `fnPE`, `fnER`, `fnFuel`, `fnQPW21`, `fnQPW22`, `fnFNRB2`, `fnPELoad`, and the sampling functions). `creditedBE`, `projectPE` and `emissionReduction` are declared outputs for the credited baseline, project emissions and emission reductions. The script prepares the rows and the checks and does not return its own document. There is no tool block. The custom-logic blocks check ids, dates, overlaps, empty sections and write the result back onto the quantification section. They do not compute a tonne. |
| 9. Check against a known reference | `docs/SUBCALCULATIONS.md`. The reviewer's fNRB example and each sub-equation were run through the math that is inside both policy files. |
| 10. Resubmit when an issue is flagged | A rejected project description, monitoring report, validation report or verification report has a Revise action on the grid. The previous values stay. The same project ID is accepted on that revision. A revised validation or verification report is checked again against the approved VVB account. |
| 11. Save draft | The project description, the monitoring report and the validation report emit `DraftEvent` from `RunEvent`. A draft does not list the project and does not lock the emission reductions. |
| 12. Show intermediate results on the form | The calculation writes baseline, project and leakage into the quantification section of the project description or the monitoring report, and writes the emission-reduction document (vintage rows, BE, PE, ER). |
| 13. Test in the UI | Screenshots of submitted project descriptions, monitoring reports and calculated emission-reduction documents are in `docs/ui/`, with `submitted-walkthrough.mp4`. `evidence/VMR0015_v4.2_VCS-v5.0A.record` is a dry-run recording through one charcoal project description and its calculation. Replay on Managed Guardian Service finished 19 of 19 actions with no error and kept year-1 `emissionReduction` 79.184752769. The test row did not flip to Success (it stayed `Running` at 94%). `evidence/VMR0015_v4.2_VCS-v5.0B.record` still stops after account documents. |

Not claimed: a Policy Integrity Test pass, a Verra-approved project, or a real VCU.
