# VMR0017 v4.9.0 — resubmission for issue 7708

Guardian policy for Verra VMR0017 v1.0 used with CDM ACM0002 v22.0. This is not the VMR0015 drinking-water methodology. The forms are the VCS v5.0A Project Description, Monitoring Report, Validation Report and Verification Report templates.

Reviewed file: Candidate 1 at commit `67740d24` (PR #6706).

## What a reviewer imports

`VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy` (version 4.9.0).

## Managed Guardian Service evidence

Dry-run policy `6b312c20f9e2b61220a06cb8`, valid, 0 block errors. Not a mainnet transaction. No screen recording in this folder.

Viewer: https://guardianservice.app/policy-viewer/6b312c20f9e2b61220a06cb8

| Step | Result |
| --- | --- |
| Project listed, opened for validation | Both VVB validation grids empty before assignment |
| Assign project to one VVB | That VVB sees the project. The other VVB sees nothing |
| VVB validation report, then registry Validate | status Validated, type approved_project |
| Hydro rehabilitation report | EG_PJ 12,000 MWh, emission reductions **7,188 t** |
| Weights | w_OM 0.4, w_BM 0.6 |
| Assign the report | Assigned VVB sees it. The other VVB sees nothing. Confirmation keeps the assignment, field94 = 1, field96 = **7,188** |
| Registry Approve before a verification report | Status stays Verified. Nothing is minted |
| Positive VCS verification report for that monitoring report, verified ER 7,188 | Then Approve. Status becomes Approved. One mint, amount **7,188** |
| Second report, same dates | Status REJECTED, mint quantity 0. Comment: overlaps a monitoring period that was already approved. No second mint |

Inputs for the rehabilitation case: EG_facility 60,000 MWh, EG_historical 45,000, sigma 3,000, report year 2030, DATE_BaselineRetrofit 2035, EF_OM = EF_BM = 0.62, hydro, first crediting period.

## Issue 7708 scorecard

| # | Item | Status |
| --- | --- | --- |
| 1 | VVB validation and Validation Report | Closed. Live on this dry-run: validation report, then Validated. |
| 2 | VCS templates as the forms | Closed. Active forms are the v5.0A PD, MR, Validation and Verification templates. |
| 3 | EG_PJ,y equations | Closed. Live ER 7,188 t, EG_PJ 12,000. |
| 4 | GWP of CH4 is 28 | Closed. Read-only 28. |
| 5 | OM/BM weights | Closed. Live 0.4 / 0.6. |
| 6 | BESS / PSP / 2% rule | Closed in the engine. Offline tests. |
| 7 | PD ≤ 4 and Eq. 8 | Closed in the engine. Up to eight plants. PD ≤ 4 does not issue. Offline tests. |
| 8 | EF_Res 100, EF_embodied by technology | Closed. Live leakage path is the rehabilitation case above. |
| 9 | Test data and a live run | Closed for the rehabilitation case, including one minted 7,188. No video. |
| 10 | Overlap of an issued period | Closed live. The second same-date report is REJECTED and its mint quantity is 0. |
| 11 | Assign a VVB | Closed live. Project and report queues show a document only to the assigned VVB. Confirmation does not drop that assignment. |
| 12 | Verification report gates the mint | Closed live. Approve before the verification report does not mint. After a positive report whose verified ER equals the calculated ER, Approve mints 7,188. |
| 13–19 | Rejection, draft, applicability, additionality, monitoring, dropdowns | Present in the policy. This pass re-walked validation, verification, the approve gate and the overlap rejection. It did not click every dropdown. |
| 20 | Readme matches the policy | This file. |
| 21 | policy.yml | In this folder. Category renewable-energy. Version 4.9.0. |
| 22–23 | Several fuels, both geothermal terms | In the engine. Offline tests. |
| 24 | Dead calculation sub-flows | Inactive, not on a user step. Not deleted, so an import cannot drop a referenced schema. |
| 25 | Dead links | This Readme links the file in this folder and the Verra and CDM pages. |
| 26 | Version and description | Policy version 4.9.0. Guardian shows "Dry Run" after a dry-run; that is Guardian, not the policy version. |

## Roles

Project Participant, VVB, Standard Registry. The policy owner can perform the registry actions.

## Files

- Policy: `VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy`
- Manifest: `policy.yml` and `policy-manifest.yml`
- Schema workbook: `Schemas of VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).xlsx`

Methodology: https://verra.org/methodologies/vmr0017-grid-connected-electricity-generation-from-renewable-sources-acm0002-revision-v1-0/

Review: https://github.com/hashgraph/guardian/issues/7708
