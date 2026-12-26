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
3. On each template section, set Section status to Completed or Not applicable. Not applicable needs a justification. Completed needs the section filled. Section 3.5.1 needs the three regulatory-surplus answers.
4. In the quantification section, fill the VMR0015 methodology records: project sections, baseline fuels, fNRB determinations, baseline survey households, survey device-use rows, and the appendix parameters. Fuels, loads and survey rows are tables. A CSV can be uploaded.
5. For option 2.1, one row may stand for many units. Put that count in `functionalUnits`. Do not type one row per household when `t` comes from a 90/10 sample.
6. For one purpose-built wheeling plant that serves several loads, put each load on its own row and put the same PBWA id and the same generation on those rows. The calculation applies equation (9) once.
7. Save a draft if the form is not finished. Submit when it is. The policy rejects a crediting end date before the start date, a failed applicability condition, a duplicate id, and a value outside its range.
8. Status becomes Waiting for Approval. The registry must list it before a VVB can open it.

## Monitoring report

1. Open Monitoring Report and point it at the registered project.
2. Enter the monitored tables: functionality checks, water quantity, water quality, devices, survey rows, fuels and grid loads.
3. The sample size and the attained precision used for `m` and `X_boil` come from the rows that were entered. A typed sample size that disagrees with those rows is not used. A section with functionality checks and no sampling record for `m` is not credited.
4. Submit. The calculation fills baseline, project and leakage results and the monitoring summary. Do not type those results by hand.

## Validation and verification

1. The VVB opens a Listed project description, writes the validation report, and approves or rejects.
2. A rejected project description, monitoring report, validation report or verification report is revised from that row. The previous answers stay. It is sent again. The form is not created from scratch.
3. After verification, the project proponent requests issuance. The registry issues the lower of the verified amount and the calculated amount, floored to a whole tonne.

## Walkthrough recorded on Managed Guardian Service

Both files were opened in dry-run on Managed Guardian Service on 26 December 2026, with the recorder on. The account used was BikramBiswasVMR0015. These recordings are the manual UI walkthrough. They are not a Policy Integrity Test result, and they are not a completed issuance.

The short video [docs/ui/walkthrough.mp4](ui/walkthrough.mp4) is the same screenshots in order, with a caption on each frame. It is not a separate camera recording.

| Variant | What was recorded | Files |
|---|---|---|
| v5.0A | Virtual users for the project proponent and the VVB, both accounts approved, the VCS v5.0A project description opened through methodology, regulatory surplus (the three 3.5.1 questions), and quantification. Monitoring, validation and verification grids were opened. | `evidence/VMR0015_v4.2_VCS-v5.0A.record`, `docs/ui/08` through `docs/ui/28` |
| v5.0B | The same account path, then the VCS v5.0B project description. | `evidence/VMR0015_v4.2_VCS-v5.0B.record`, `docs/ui/40` through `docs/ui/47` |

Live dry-run ids at the time of the recording: v5.0A `6b2f91a2f9e2b612209db1b0` (the service appended a timestamp to the name because an older draft of the same name was still present), v5.0B `6b2f9201f9e2b612209dc67f`. The files in `policy/` have the clean names.

v5.0A, choosing a role:

![v5.0A role choice](ui/08-select-role.png)

v5.0A, the three regulatory-surplus questions in section 3.5.1:

![v5.0A regulatory surplus](ui/23b-regulatory-three-fields.png)

v5.0B, the project description template:

![v5.0B project description](ui/45-b-pd-template.png)
