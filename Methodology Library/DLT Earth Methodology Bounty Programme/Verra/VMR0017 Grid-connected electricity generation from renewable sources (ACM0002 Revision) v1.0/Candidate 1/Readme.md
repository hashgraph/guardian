# VMR0017 v4.8.1 — resubmission for issue 7708

Guardian policy for Verra VMR0017 v1.0 used with CDM ACM0002 v22.0. This is not the VMR0015 drinking-water methodology. The forms are the VCS v5.0A Project Description, Monitoring Report, Validation Report and Verification Report templates.

Reviewed file: Candidate 1 at commit `67740d24` (PR #6706).

## What a reviewer imports

`VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy` (version 4.8.1).

## Managed Guardian Service evidence

Dry-run policy `6b31019ff9e2b61220a00d1a`, valid, 0 errors.

Viewer: https://guardianservice.app/policy-viewer/6b31019ff9e2b61220a00d1a

| Step | Result |
| --- | --- |
| Project listed, opened for validation | Listed, then Waiting for Validation on the VVB queue |
| VVB validation report (VCS v5.0A) submitted | Standard Registry sees Validation report submitted |
| Registry Validate | status Validated, type approved_project |
| Hydro rehabilitation report | EG_PJ 12,000 MWh, BE 7,440 t, leakage 252 t, ER **7,188 t** |
| Weights | w_OM 0.4, w_BM 0.6, EF_CM 0.62 |
| Assign VVB | Assign VVB action accepted, assignedTo set to the VVB |
| VVB confirmation | field94 1, field95 7,188, mint gate field96 **7,188** |
| Verify, then registry Approve | mint document amount **7,188** (tag mintToken) |

This is a Managed Guardian dry-run. It is not a mainnet transaction. There is no screen recording in this folder.

Inputs for the rehabilitation case: EG_facility 60,000 MWh, EG_historical 45,000, sigma 3,000, report year 2030, DATE_BaselineRetrofit 2035, EF_OM = EF_BM = 0.62, hydro, first crediting period.

## Issue 7708 scorecard

| # | Item | Status |
| --- | --- | --- |
| 1 | VVB validation and Validation Report | Closed. Pipeline listing, VCS Validation Report, registry Validate. Live Validated. |
| 2 | VCS templates as the forms | Closed. Active forms are the v5.0A PD, MR, Validation and Verification templates. Old section forms are inactive. |
| 3 | EG_PJ,y equations | Closed. Live ER 7,188 t, EG_PJ 12,000. |
| 4 | GWP of CH4 is 28 | Closed. Read-only 28. |
| 5 | OM/BM weights | Closed. Live 0.4 / 0.6. |
| 6 | BESS / PSP / 2% rule | Closed in the engine. EF_OM, TDL, PE_PSP, 2% block, negative carry. Offline tests. |
| 7 | PD ≤ 4 and Eq. 8 | Closed in the engine. Up to eight plants. PD ≤ 4 does not issue. Offline tests. |
| 8 | EF_Res 100, EF_embodied by technology | Closed. Live leakage 252 = 12,000 × 21 × 0.001. |
| 9 | Test data and a live run | Closed for the rehabilitation case, including a minted 7,188. No video. |
| 10 | Overlap of an issued period | Engine blocks overlap (ov1–ov6) and a bad period. Not re-run as a second live report in this pass. |
| 11 | Assign a VVB | Assign VVB is bound on the project and report grids and was used live. The VVB queue is not hard-filtered, because confirmation writes a new document that must stay visible. |
| 12 | Verification report gates the mint | The mint is gated by the VVB confirmation matching the calculated ER (field94, field95, field96). The VCS verification report form saves against the monitoring report. It is not a hard precondition of the Approve button. |
| 13–19 | Rejection, draft, applicability, additionality, monitoring, dropdowns | Present in the policy. Not each re-walked in this pass. |
| 20 | Readme matches the policy | This file. No screenshots. |
| 21 | policy.yml | In this folder. Category renewable-energy. |
| 22–23 | Several fuels, both geothermal terms | In the engine. Offline tests. |
| 24 | Dead calculation sub-flows | Inactive, not on a user step. Not deleted, so an import cannot drop a referenced schema. |
| 25 | Dead links | This Readme links the file in this folder and the Verra and CDM pages. |
| 26 | Version and description | Policy version 4.8.1. Guardian shows "Dry Run" after a dry-run; that is Guardian, not the policy version. |

## Roles

Project Participant, VVB, Standard Registry. The policy owner can perform the registry actions.

## Files

- Policy: `VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy`
- Manifest: `policy.yml` and `policy-manifest.yml`
- Schema workbook: `Schemas of VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).xlsx`

Methodology: https://verra.org/methodologies/vmr0017-grid-connected-electricity-generation-from-renewable-sources-acm0002-revision-v1-0/

Review: https://github.com/hashgraph/guardian/issues/7708
