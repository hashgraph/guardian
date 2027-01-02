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

## Complete index of UI evidence

- **Account registration and project-description form:** [01-after-login.png](ui/01-after-login.png), [02-policies.png](ui/02-policies.png), [03-dry-run-a.png](ui/03-dry-run-a.png), [04-recorder-started.png](ui/04-recorder-started.png), [05-recorder-now.png](ui/05-recorder-now.png), [06-acting-as-menu.png](ui/06-acting-as-menu.png), [07-vu1-role.png](ui/07-vu1-role.png), [08-select-role.png](ui/08-select-role.png), [09-pp-account-form.png](ui/09-pp-account-form.png), [10-after-continue.png](ui/10-after-continue.png), [11-pp-account-filled.png](ui/11-pp-account-filled.png), [12-pp-account-result.png](ui/12-pp-account-result.png), [13-admin-pp-waiting.png](ui/13-admin-pp-waiting.png), [14-admin-pp-approved.png](ui/14-admin-pp-approved.png), [15-admin-pp-approved.png](ui/15-admin-pp-approved.png), [16-vu2-select-role.png](ui/16-vu2-select-role.png), [17-vvb-account-filled.png](ui/17-vvb-account-filled.png), [18-vvb-account-result.png](ui/18-vvb-account-result.png), [19-admin-vvb-approved.png](ui/19-admin-vvb-approved.png), [20-pd-form-top.png](ui/20-pd-form-top.png), [21-pd-methodology.png](ui/21-pd-methodology.png), [22-pd-additionality.png](ui/22-pd-additionality.png), [23-pd-regulatory-surplus.png](ui/23-pd-regulatory-surplus.png), [23b-regulatory-three-fields.png](ui/23b-regulatory-three-fields.png), [24-pd-quantification.png](ui/24-pd-quantification.png), [25-pd-calc-inputs.png](ui/25-pd-calc-inputs.png), [26-mr-grid.png](ui/26-mr-grid.png), [27-vvb-validation-grid.png](ui/27-vvb-validation-grid.png), [28-vvb-verification-grid.png](ui/28-vvb-verification-grid.png), [29-stop-recording-dialog.png](ui/29-stop-recording-dialog.png), [30-save-record-dialog.png](ui/30-save-record-dialog.png), [31-after-save-record.png](ui/31-after-save-record.png), [32-a-recorded-pd.png](ui/32-a-recorded-pd.png), [33-a-recorded-351.png](ui/33-a-recorded-351.png)
- **v5.0B form and sub-calculations:** [40-b-recorder.png](ui/40-b-recorder.png), [41-b-pp-account.png](ui/41-b-pp-account.png), [42-b-pp-approved.png](ui/42-b-pp-approved.png), [43-b-vvb-account.png](ui/43-b-vvb-account.png), [44-b-vvb-approved.png](ui/44-b-vvb-approved.png), [45-b-pd-template.png](ui/45-b-pd-template.png), [46-b-pd-methodology.png](ui/46-b-pd-methodology.png), [47-b-pd-calc.png](ui/47-b-pd-calc.png), [48-subcalculations.png](ui/48-subcalculations.png)
- **v5.0A submissions:** [50-a-pd-submitted.png](ui/50-a-pd-submitted.png), [51-a-pd-document.png](ui/51-a-pd-document.png), [52-a-err-calculated.png](ui/52-a-err-calculated.png), [53-a-mr-submitted.png](ui/53-a-mr-submitted.png), [54-a-vcu-issued.png](ui/54-a-vcu-issued.png)
- **v5.0B submissions:** [60-b-pd-submitted.png](ui/60-b-pd-submitted.png), [61-b-pd-document.png](ui/61-b-pd-document.png), [62-b-err-calculated.png](ui/62-b-err-calculated.png), [63-b-mr-submitted.png](ui/63-b-mr-submitted.png), [64-b-vcu-issued.png](ui/64-b-vcu-issued.png)
- **v5.0A issuance:** [70-a-dry-run.png](ui/70-a-dry-run.png), [71-a-351-regulatory.png](ui/71-a-351-regulatory.png), [72-a-listing.png](ui/72-a-listing.png), [73-a-calculation.png](ui/73-a-calculation.png), [74-a-mr.png](ui/74-a-mr.png), [75-a-verification.png](ui/75-a-verification.png), [76-a-vcu-issued.png](ui/76-a-vcu-issued.png), [77-a-token-grid-83.png](ui/77-a-token-grid-83.png)
- **v5.0B issuance:** [80-b-dry-run.png](ui/80-b-dry-run.png), [81-b-351-regulatory.png](ui/81-b-351-regulatory.png), [82-b-listing.png](ui/82-b-listing.png), [83-b-calculation.png](ui/83-b-calculation.png), [84-b-mr.png](ui/84-b-mr.png), [85-b-verification.png](ui/85-b-verification.png), [86-b-vcu-issued.png](ui/86-b-vcu-issued.png), [87-b-token-grid-83.png](ui/87-b-token-grid-83.png)
- **VCS 5771 public-registry test run (not an issuance claim):** [90-a-vcs5771-pd.png](ui/90-a-vcs5771-pd.png), [91-a-vcs5771-err.png](ui/91-a-vcs5771-err.png), [92-a-vcs5771-vcu-issued.png](ui/92-a-vcs5771-vcu-issued.png), [93-a-vcs5771-token-grid.png](ui/93-a-vcs5771-token-grid.png)
- **Videos:** [issuance-walkthrough.mp4](ui/issuance-walkthrough.mp4), [subcalculations.mp4](ui/subcalculations.mp4), [submitted-walkthrough.mp4](ui/submitted-walkthrough.mp4), [walkthrough.mp4](ui/walkthrough.mp4)

## Testnet publication evidence

Both policy variants were imported fresh into Guardian 3.8.1 and published to the Hedera testnet with real testnet role accounts.

### Published policies and tokens

| Variant | Version | Status | Policy ID | Policy Topic (HashScan) | Message ID | Token ID (HashScan) | Token Type | Mirror-Node Supply | PP Account Balance |
|---|---|---|---|---|---|---|---|---|---|
| VCS v5.0A | `4.2.2` | `PUBLISH` | `6b38e1c8aac1fe9952e949c1` | [`0.0.12135486`](https://hashscan.io/testnet/topic/0.0.12135486) | `1798889956.187494157` | [`0.0.12135495`](https://hashscan.io/testnet/token/0.0.12135495) | `NON_FUNGIBLE_UNIQUE` (`VCU VMR0015`) | `793` | `793` |
| VCS v5.0B | `4.2.3` | `PUBLISH` | `6b38e4daaac1fe9952e96032` | [`0.0.12135597`](https://hashscan.io/testnet/topic/0.0.12135597) | `1798890738.192749104` | [`0.0.12135604`](https://hashscan.io/testnet/token/0.0.12135604) | `NON_FUNGIBLE_UNIQUE` (`VCU VMR0015`) | `793` | `793` |

### Roles exercised on testnet

- **Standard Registry (`Administrator`):** `0.0.12046651` — imported and published both policies, assigned users, approved accounts, listed and registered project descriptions, approved validation, monitoring, and verification reports, and executed VCU issuance.
- **Project Proponent:** `0.0.12099949` — associated both HTS tokens, selected role, registered account, submitted project descriptions, monitoring reports, and VCU requests, and received `83` minted NFTs per variant.
- **VVB:** `0.0.12099950` — selected role, registered account, approved project descriptions and monitoring reports, and submitted validation and verification reports.

### Published workflow figures (API output)

- **Reference case (both v5.0A `PD-CHAR-V50A-003` / `MR-CHAR-V50A-2028-3` and v5.0B `PD-CHAR-V50B-002` / `MR-CHAR-V50B-2028-2`):**
  - Ex-ante ERR: `creditedBaseline = 84.8514194352`, `projectEmissions = 5.6666666667`, `emissionReduction = 79.1847527685` tCO2e.
  - Ex-post ERR: `BE_total = 89.308351888`, `PE_total = 5.666666667`, `ER_final_total = 83.641685221` tCO2e.
  - Minted and transferred on Hedera testnet: `83` VCU NFTs per variant (VP hashes `GYAVCowD1T1xtmXye7ZMuVp7sMRsKTbrAPZqh3qBKRZi` for v5.0A and `BYXT549XPotr2hLMJ6wv3kXPBvXado5884BoXizYHssJ` for v5.0B), confirmed via `https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.12135495` and `https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.12135604`.

### Verra templates and Guardian methodology best practices

- All 12 Verra VCS v5.0A and v5.0B template files are included in `verra-templates/` (4 active forms per variant plus 4 joint templates retained as reference files).
- Calculations use readable declared formulas with no JavaScript fallback, template advisory text is preserved, repeating records use tables with CSV upload, and multi-section forms use collapsible sections.

### Published-mode UI screenshots and walkthrough

- **Walkthrough video:** [vmr0015-testnet-walkthrough.mp4](ui/vmr0015-testnet-walkthrough.mp4)
- [testnet-01-published-policies.png](ui/testnet-01-published-policies.png) — Guardian Policies list showing VMR0015 v5.0A (`4.2.2`) and v5.0B (`4.2.3`) in `Published` status.
- [testnet-02-a-pp-pd-mr-err.png](ui/testnet-02-a-pp-pd-mr-err.png) — Project Proponent view on published v5.0A showing calculated Ex-Ante and Ex-Post Emission Reductions (ERR).
- [testnet-03-a-vvb-val-ver.png](ui/testnet-03-a-vvb-val-ver.png) — VVB view on published v5.0A showing the VCS Validation/Verification Report workflow.
- [testnet-04-a-sr-vcu-issued-vp.png](ui/testnet-04-a-sr-vcu-issued-vp.png) — Standard Registry `Issue VCUs` view on published v5.0A showing `VER-CHAR-V50A-003` (`ER verified = 83.641685221`, `Issued`).
- [testnet-04b-a-sr-vps.png](ui/testnet-04b-a-sr-vps.png) — Standard Registry `VPs` view on published v5.0A showing the minted VP hash and TrustChain link.
- [testnet-05-b-sr-vcu-issued-vp.png](ui/testnet-05-b-sr-vcu-issued-vp.png) — Standard Registry view on published v5.0B (`4.2.3`).
- [testnet-06-tokens-onchain.png](ui/testnet-06-tokens-onchain.png) — Guardian Hedera Tokens page showing live testnet tokens `0.0.12135495` (v5.0A) and `0.0.12135604` (v5.0B).


### VCS 5771 published run on testnet (v5.0A)

The public-registry VCS 5771 case was run end to end on the published v5.0A policy (`6b38e1c8aac1fe9952e949c1`, version `4.2.2`) with the same Standard Registry, Project Proponent and VVB testnet accounts, using the same inputs as the dry-run in [SUBCALCULATIONS.md](SUBCALCULATIONS.md).

| Step | Document | Result |
|---|---|---|
| Project description | `VCS-5771-PUBLISHED` (`6b355096806e3be126e3abce`) | Registered |
| Ex-ante ERR | — | `BE = 5883.383327003271`, `PE = 0`, `ER = 5883.383327003271` tCO2e |
| Ex-post ERR | `MR-VCS-5771-PUBLISHED` (`6b3550cb806e3be126e3ac09`) | `BE = 710.9497881450714`, `PE = 0`, `ER_final_total = 710.949788145` tCO2e |
| VCU request | `VER-VCS-5771-PUBLISHED` (`6b3550ee806e3be126e3ac2d`) | `ER verified = 710.949788145`, `Issued` |
| Mint | VP `ADT5wyY3i2mSue63HYZYR2y54mgz1UvXYeFsmB4qeZjh` | `710` VCU NFTs minted and transferred to the Project Proponent |

- The ex-post `BE` of `710.949788145` matches the public monitoring workbook. Equations were not changed for this run.
- Token [`0.0.12135495`](https://hashscan.io/testnet/token/0.0.12135495): mirror-node total supply rose from `83` to `793`, and the Project Proponent account `0.0.12099949` holds `793`.
- VP message `1798656251.472623411` on the instance topic [`0.0.12099969`](https://hashscan.io/testnet/topic/0.0.12099969) (sequence `88`).
- Screenshots (published mode):
  - [testnet-94-a-vcs5771-pd.png](ui/testnet-94-a-vcs5771-pd.png) — Project Proponent view of the `VCS-5771-PUBLISHED` project description.
  - [testnet-95-a-vcs5771-err.png](ui/testnet-95-a-vcs5771-err.png) — Emission reductions (ERR) with the VCS 5771 ex-post row, `BE total = 710.949788145`.
  - [testnet-96-a-vcs5771-vcu-issued.png](ui/testnet-96-a-vcs5771-vcu-issued.png) — Standard Registry `Issue VCUs` view, `VER-VCS-5771-PUBLISHED` with `ER verified = 710.949788145`, `Issued`.
  - [testnet-97-a-vcs5771-vps.png](ui/testnet-97-a-vcs5771-vps.png) — Standard Registry `VPs` view with both minted VP hashes.
  - [testnet-98-a-vcs5771-trustchain.png](ui/testnet-98-a-vcs5771-trustchain.png) — Trust chain of the VCS 5771 VP: token `0.0.12135495`, recipient `PPTestnet1`, token amount `710`, minted `710 / 710`, transferred `710 / 710`.
