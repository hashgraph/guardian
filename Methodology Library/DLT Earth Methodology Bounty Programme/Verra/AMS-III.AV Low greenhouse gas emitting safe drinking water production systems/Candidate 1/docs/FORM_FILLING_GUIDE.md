# How to fill VMR0015 version 4.2

Use v5.0A if the project start date is before 1 July 2027. Use v5.0B if it is on or after 1 July 2027. Do not mix the two files.

## Roles and what each one fills

| Role | Forms |
|---|---|
| Project Proponent | Account, project description, monitoring report, VCU request |
| VVB | Account, validation report, verification report |
| Admin | Listing, registration, issue. No project form. |

## Project description

1. Create the project proponent account and wait until it is approved.
2. Open Project Description. The form is the VCS template for this file (v5.0A or v5.0B).
3. On each template section, set Section status to Completed or Not applicable. Not applicable needs a justification. Completed needs the section filled. Submission is refused when a required section is empty and has no not-applicable justification. Section 3.5.1 needs the three regulatory-surplus answers.
4. In the quantification section, fill the VMR0015 methodology records: project sections, baseline fuels, fNRB determinations, baseline survey households, survey device-use rows, and the appendix parameters. Fuels, loads and survey rows are tables. A CSV can be uploaded.
5. For option 2.1, one row may stand for many units. Put that count in `functionalUnits`. Do not type one row per household when `t` comes from a 90/10 sample.
6. For one purpose-built wheeling plant that serves several loads, put each load on its own row and put the same PBWA id and the same generation on those rows. The calculation applies equation (9) once.
7. Save a draft if the form is not finished. Submit when it is. The policy rejects a crediting end date before the start date, a failed applicability condition, a duplicate id, and a value outside its range.
8. Status becomes Waiting for Approval. The registry must list it before a VVB can open it.

## Monitoring report

1. Open Monitoring Report and point it at the registered project.
2. Enter the monitored tables: functionality checks, water quantity, water quality, devices, sampling records, fuels and grid loads. Baseline-survey household rows stay on the registered project description. The monitoring report does not have a baseline-survey table.
3. On each monitoring section, the sampling table can hold a record for `m`, `X_boil` and `BL_fuel`. The sample size for `X_boil` and `BL_fuel` is the number of baseline-survey household rows on the matching registered project-description section. A typed sample size that disagrees with those rows is not used. A section is not credited when the registered project description has no survey rows and the monitoring section has no sampling record for that parameter. A valid sampling record together with the registered project-description survey rows can credit the section.
4. Submit. The calculation fills baseline, project and leakage results and the monitoring summary. Do not type those results by hand.

## Validation and verification

1. The VVB opens a Listed project description, writes the validation report, and approves or rejects. The validation report cover and the verification report appendix each ask for the VVB ID. Enter the same ID as the approved VVB account. The report is refused when that ID is missing or does not match.
2. A rejected project description, monitoring report, validation report or verification report is revised from that row with the Revise action. The previous answers stay. It is sent again. The form is not created from scratch. The same project ID is accepted on that revision. A revised validation or verification report is checked against the approved VVB account again.
3. After verification, the project proponent requests issuance. The registry issues the lower of the verified amount and the calculated amount, floored to a whole tonne.

## UI evidence in this package

The screenshots in `docs/ui/` show a dry-run of both files: role choice, account approval, the opened project-description form, section 3.5.1, quantification, and the empty monitoring, validation and verification grids. The videos [docs/ui/walkthrough.mp4](ui/walkthrough.mp4) and [docs/ui/submitted-walkthrough.mp4](ui/submitted-walkthrough.mp4) compile the UI captures in sequence (including the clean v5.0A/v5.0B charcoal submissions and the VCS 5771 public-registry test run in `90-a` through `93-a`). They are not separate camera recordings.

The recorder files `evidence/VMR0015_v4.2_VCS-v5.0A.record` and `evidence/VMR0015_v4.2_VCS-v5.0B.record` contain the accounts, the charcoal project description with its year-1 calculation, and the rejection of that project. Each replays to integrity total 100. Screenshots `docs/ui/51-a-pd-document.png` and `docs/ui/61-b-pd-document.png` show the submitted project-description documents. Screenshots `docs/ui/52-a-err-calculated.png` and `docs/ui/62-b-err-calculated.png` show the calculated emission-reduction documents. Screenshots `docs/ui/54-a-vcu-issued.png` and `docs/ui/64-b-vcu-issued.png` show the registry Issue VCUs grid for each file with status `Issued` and verified reductions 83.641685221 t CO2e, from which 83 VCUs are minted.

| Variant | What the files show | Files |
|---|---|---|
| v5.0A | Account approval, the opened VCS v5.0A project description, section 3.5.1, and quantification. The grids were opened and were empty. | `evidence/VMR0015_v4.2_VCS-v5.0A.record`, `docs/ui/08` through `docs/ui/28` |
| v5.0B | The same account path, then the opened VCS v5.0B project description. | `evidence/VMR0015_v4.2_VCS-v5.0B.record`, `docs/ui/40` through `docs/ui/47` |

v5.0A, choosing a role:

![v5.0A role choice](ui/08-select-role.png)

v5.0A, the three regulatory-surplus questions in section 3.5.1:

![v5.0A regulatory surplus](ui/23b-regulatory-three-fields.png)

v5.0B, the project description template:

![v5.0B project description](ui/45-b-pd-template.png)

## Dry-run issuance evidence

Immediately after verification submission, the ERR grid endpoint returned HTTP 503 for a few seconds on both policies; a follow-up read returned status `Verification submitted`, and `Issue VCUs` then minted token amount `83` with status `Issued`. That transient 503 was a read error during state propagation, not a mint failure.

The screenshots numbered 70 to 77 are the v5.0A dry run, and those numbered 80 to 87 are the v5.0B dry run. For each file they show the policy in dry run, the three Yes/No questions in section 3.5.1, the project description with status Listed, the ex-post emission-reduction document with `ER_final_total` 83.641685221, the monitoring-report document, the verification report with verified reductions 83.641685221, the Issue VCUs grid with status `Issued`, and the trust-chain view of the minted verifiable presentation with token amount 83 and minted 83 / 83.

The video [docs/ui/issuance-walkthrough.mp4](ui/issuance-walkthrough.mp4) is these screenshots in sequence. It is not a separate camera recording. For v5.0A, and then for v5.0B, the order is: dry run, the three section 3.5.1 regulatory questions, calculation, listing, monitoring report, verification, the Issue VCUs grid with status `Issued`, and the trust-chain view with token amount 83.

| Step | v5.0A | v5.0B |
|---|---|---|
| Dry run | `docs/ui/70-a-dry-run.png` | `docs/ui/80-b-dry-run.png` |
| Section 3.5.1 regulatory questions | `docs/ui/71-a-351-regulatory.png` | `docs/ui/81-b-351-regulatory.png` |
| Calculation | `docs/ui/73-a-calculation.png` | `docs/ui/83-b-calculation.png` |
| Listing | `docs/ui/72-a-listing.png` | `docs/ui/82-b-listing.png` |
| Monitoring report | `docs/ui/74-a-mr.png` | `docs/ui/84-b-mr.png` |
| Verification | `docs/ui/75-a-verification.png` | `docs/ui/85-b-verification.png` |
| Issue VCUs, status Issued | `docs/ui/76-a-vcu-issued.png` | `docs/ui/86-b-vcu-issued.png` |
| Trust chain, token amount 83 | `docs/ui/77-a-token-grid-83.png` | `docs/ui/87-b-token-grid-83.png` |

v5.0A, the trust-chain view with token amount 83:

![v5.0A trust chain token amount 83](ui/77-a-token-grid-83.png)

v5.0B, the trust-chain view with token amount 83:

![v5.0B trust chain token amount 83](ui/87-b-token-grid-83.png)
