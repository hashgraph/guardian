# VMR0015 Safe Drinking Water dMRV (v4.2.2 / v4.2.3)

Guardian policy for Verra VMR0015 v1.0, used with CDM AMS-III.AV v09.0, VT0010, TOOL03 and TOOL30. This folder is the only version in the submission. It is not a Verra-approved project and it does not issue a real VCU.

## Files

| File | Use |
|---|---|
| `policy/VMR0015_v4.2.2_VCS-v5.0A.policy` | Project start date before 1 July 2027. VCS v5.0A templates. |
| `policy/VMR0015_v4.2.3_VCS-v5.0B.policy` | Project start date on or after 1 July 2027. VCS v5.0B templates. |
| `policy.yml` | Manifest for this version. |
| `AUDIT.md` | Full 18-item issue #7707 compliance matrix, side-by-side methodology equation check, negative gate proofs, and live testnet verification. |
| `ANSWERS.md` | The four questions on issue 7707. |
| `docs/FORM_FILLING_GUIDE.md` | Roles, workflow and how to fill the forms. |
| `docs/ui/` | Screenshots of a dry-run walkthrough of both files, `walkthrough.mp4`, and `submitted-walkthrough.mp4`. `50-a-pd-submitted.png` shows a submitted v5.0A project description waiting for approval. `51-a-pd-document.png` and `61-b-pd-document.png` show the submitted project-description documents. `52-a-err-calculated.png` and `62-b-err-calculated.png` show calculated emission-reduction documents, including ex-post `ER_final_total` 83.641685221. `53-a-mr-submitted.png` and `63-b-mr-submitted.png` show submitted monitoring reports. `54-a-vcu-issued.png` and `64-b-vcu-issued.png` show the registry Issue VCUs grid for each file with status `Issued` and verified reductions 83.641685221 t CO2e. `70-a-dry-run.png` through `77-a-token-grid-83.png` and `80-b-dry-run.png` through `87-b-token-grid-83.png` show, for v5.0A and v5.0B, the dry run, the three section 3.5.1 regulatory-surplus questions, listing, the calculated ex-post `ER_final_total` 83.641685221, the monitoring report, verification, the Issue VCUs grid with status `Issued`, and the trust-chain view with token amount 83. `issuance-walkthrough.mp4` is those screenshots in sequence, v5.0A first and then v5.0B. |
| `evidence/VMR0015_v4.2_VCS-v5.0A.record` | Recorder file for the v5.0A charcoal walkthrough: accounts, one submitted project description (year-1 `emissionReduction` 79.184752769), and rejection. Replays to integrity total 100. |
| `evidence/VMR0015_v4.2_VCS-v5.0B.record` | Recorder file for the v5.0B charcoal walkthrough: accounts, one submitted project description (year-1 `emissionReduction` 79.184752769), and rejection. Replays to integrity total 100. |
| `verra-templates/` | The twelve VCS v5.0A and v5.0B template files these policies were built from. |
| `docs/BEST_PRACTICES.md` | The thirteen methodology-digitization rules, and where each one is in these files. |
| `docs/SUBCALCULATIONS.md` | Each sub-calculation against an independent hand value, plus the VCS 3599 workbook check. |
| [methodology/](methodology/README.md) | Official VMR0015 v1.0 methodology and the documents it cites, with source links and versions. |
| [datasets/](datasets/README.md) | Excel calculation datasets with formulas, inputs and comparisons against Guardian results, including VCS 5771. |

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

The methodology equations are declared formula functions in the two math blocks (`fnBE`, `fnPE`, `fnER`, `fnQPW21`, `fnQPW22`, `fnFuel`, `fnPELoad`, and the sampling and fNRB functions). The block calls those functions for the equation results. `creditedBE`, `projectPE` and `emissionReduction` are declared formulas and are written to `creditedBaseline`, `projectEmissions` and `emissionReduction`. The JavaScript prepares the rows and runs the checks. It does not return a document, so a returned object cannot replace those outputs. A declared formula output is kept when it is finite and matches the row total; any mismatch throws an error rather than overwriting the formula. On submit, the policy writes `templateVersion` and `ghgType` on the project description and the monitoring report, so the calculation switch can select the ex-ante or ex-post block. Those two fields stay on the document root. A non-fossil fuel with no section 9.2 fNRB determination is counted at fNRB = 0 and flagged. The Appendix 2 fNRB cross-check compares the appendix value with the fNRB actually applied to the fuel rows. The project start date is read from the template path `projectDetails.startDates`. Vintage rows are written as `YYYY-MM-DD` wherever the schema requires a date. For a proportion (`m`, `X_boil`, `BL_fuel`), the sample size used by the monitoring calculation comes from the sampled records. `X_boil` and `BL_fuel` survey rows are counted on the matching registered project-description section. A missing sampling record for `m` stops that section. A section is not credited for `X_boil` or `BL_fuel` when the registered project description has no survey rows and the monitoring section has no sampling record. The calculation writes the baseline, project and leakage results, and the section 4.5.2 summary, back onto the form. On v5.0B the 4.5.2 vintage rows and totals are written from the calculation, with each value in the type that schema declares: `snNetReductions`, `snNetRemovals`, `snTotalNetReductions`, `snTotalNetRemovals`, `spTotalReductions` and `spTotalRemovals` are strings, and the other summary amounts are numbers. The monitoring-report summary rows are written with country, methodology and ISO dates. On v5.0A the summary and vintage amounts are numbers. On v5.0B `snTotalReductions`, `snTotalRemovals`, `vtReductions`, `vtRemovals`, `spReductionsMinusBuffer` and `spRemovalsMinusBuffer` are strings. The ex-ante versus ex-post table writes `exAnte`, `achieved` and `percentage` as numbers on both files. A monitoring period that crosses a calendar year splits the period ex-ante figure across the vintage rows by day count. The project-description `beResult`, `peResult` and leakage result are annual values: the crediting-period totals on the emission-reduction document are divided by `crediting_years`. Calculation preview reads a TOOL30 NRB or RB value only when the fNRB determination selects option 2.

A rejected project description, monitoring report, validation report or verification report is revised from the grid. The Revise action opens the rejected document with its values kept. Resubmission is not blocked by the project-ID check treating that same document as a duplicate. The validation report and the verification report each carry a VVB ID. That ID must match the approved VVB account. The same check runs when a rejected report is revised.

A template section must be completed, or marked not applicable with a justification. Submission of the project description, monitoring report, validation report and verification report is refused when a required section is empty and has no not-applicable justification.

The charcoal methodology-check case is: Q = 1,000,000 L, m = 0.95, X_boil = 0.88, eta_wb = 0.15, Adj_LE = 0.95, one charcoal row with no matching fNRB determination, and project emissions 5.666666667. Year-1 reductions are 79.184752769. The full-year ex-post case, period 2027-07-01 to 2028-06-30, m = 1 and eligible water 999,900 L, is `ER_final_total` 83.641685221. Both are in `docs/SUBCALCULATIONS.md` and `docs/ui/`. Both recorder files include the accounts, the year-1 charcoal project description calculation, and rejection, and replay to integrity total 100. End-to-end dry-run issuance on both files issues 83 VCUs (`floor(83.641685221)`, status `Issued`).

A public-registry real-data test run on VCS 5771 (*Thirst for Life: A Clean Water Initiative*, South Africa; test run on public registry data, not an issuance claim) is documented in `docs/SUBCALCULATIONS.md`, with live Guardian UI captures in `docs/ui/90-a-vcs5771-pd.png` through `docs/ui/93-a-vcs5771-token-grid.png` (`BE_y = ER_final_total = 710.949788145`, VCU status `Issued`, minted token amount `710`).

## Published on Hedera Testnet (Guardian 3.8.1)

| Variant | Version | Policy ID | Topic ID | Instance Topic ID | Message ID | Token ID (NFT) | Mirror-Node Supply | PP `0.0.12099949` Balance |
|---|---|---|---|---|---|---|---:|---:|
| **VCS v5.0A** (`< 2027-07-01`) | `4.2.2` | `6b38e1c8aac1fe9952e949c1` | [`0.0.12135486`](https://hashscan.io/testnet/topic/0.0.12135486) | [`0.0.12135496`](https://hashscan.io/testnet/topic/0.0.12135496) | `1798889956.187494157` | [`0.0.12135495`](https://hashscan.io/testnet/token/0.0.12135495) | `793` | `793` |
| **VCS v5.0B** (`>= 2027-07-01`) | `4.2.3` | `6b38e4daaac1fe9952e96032` | [`0.0.12135597`](https://hashscan.io/testnet/topic/0.0.12135597) | [`0.0.12135605`](https://hashscan.io/testnet/topic/0.0.12135605) | `1798890738.192749104` | [`0.0.12135604`](https://hashscan.io/testnet/token/0.0.12135604) | `793` | `793` |

Both tokens hold `83` ex-post Charcoal VCUs (`ER_final_total = 83.641685221`) plus `710` VCS 5771 real-data VCUs (`BE = ER_final_total = 710.949788145`), totaling `793` NFTs held by Project Proponent `0.0.12099949`. See [AUDIT.md](AUDIT.md) for the complete 18/18 issue #7707 compliance matrix.
