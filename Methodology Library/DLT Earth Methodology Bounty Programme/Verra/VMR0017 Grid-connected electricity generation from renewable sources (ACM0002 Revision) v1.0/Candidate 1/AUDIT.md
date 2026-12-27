# VMR0017 v4.9.0 audit against issue 7708

Date: 27 December 2026. Policy version 4.9.0. This is a dry-run on Managed Guardian Service, not a mainnet transaction and not a local Guardian 3.8.1 stack. This environment has no Docker, so a local 3.8.1 instance could not be stood up here. The calculation was also checked offline: 27 engine tests pass.

Viewer: https://guardianservice.app/policy-viewer/6b312c20f9e2b61220a06cb8

## Templates

The active forms are the VCS v5.0A templates that were supplied, not a separate methodology form.

| Form | Schema | Official template id |
| --- | --- | --- |
| Project Description | `#b1b88b0d-2e07-49b8-9396-2cf831eaca2b` | `e99e15de-2c8f-4937-9b43-ae718c60c0bd` |
| Monitoring Report | `#f9b76ab9-6472-4f1c-8463-589e9f1f9533` | `aa945dde-04b7-43aa-987c-fa1039f6e44d` |
| Validation Report | `#2701351b-cb11-4d9d-b596-b7756388bccc` | `35255886-b8c0-4fed-9218-b524f63dc78a` |
| Verification Report | `#7623bcb9-cdfb-4275-8aae-74efc6930fe6` | `ada21117-f2ee-4148-a951-97af54508f05` |

Nested schemas match the official templates. The root schemas keep those template ids and add the VMR0017 fields. Joint templates are not the active path: the review asked for validation, then a separate verification.

## Scorecard

| # | Item | Result |
| --- | --- | --- |
| 1 | VVB validation and Validation Report | Closed. Live: Listed, assign, VCS validation report, Validation report submitted, Validate. |
| 2 | VCS templates as the forms | Closed. The four request blocks use the template schemas above. |
| 3 | EG_PJ equations | Closed. Live rehabilitation case: EG_PJ 12,000, ER 7,188. |
| 4 | CH4 GWP is 28 | Closed. Engine constant `gwpch4c` is 28. |
| 5 | OM/BM weights | Closed. Derived. Hydro, first period, not an LDC: 0.4 / 0.6. |
| 6 | BESS / PSP / 2% rule | Closed in the engine. PE uses EF_OM. Above 2% blocks the period. Offline tests. |
| 7 | PD ≤ 4 and Eq. 8 | Closed in the engine. PD ≤ 4 on a reservoir does not issue. Up to eight plants. Offline tests. |
| 8 | EF_Res 100, EF_embodied by technology | Closed. Live leakage 252 = 12,000 × 21 × 0.001. EF_Res constant is 100. |
| 9 | Test data and a live run | Closed. Rehabilitation case minted 7,188 on MGS. No video. |
| 10 | No double mint of a period | Closed live. Second report for the same dates is REJECTED, field96 0, field27 0, comment set. No second mint. |
| 11 | Assign a VVB, queue filtered | Closed live. Before assign both VVB queues are empty. After assign only the assigned VVB sees the project and the report. Confirmation keeps the assignment. |
| 12 | Verification report before approval and mint | Closed live. Approve with no verification report stays Verified and the token grid is empty. After a positive report naming that monitoring report and repeating 7,188, the registry grid shows Approved and the mint is 7,188. |
| 13 | Rejection path | Present. Reject sets REJECTED. A rejected VVB returns to the profile form. Not each rejection click re-walked in this pass. |
| 14 | Drafts | Present on the project, monitoring report, validation report and verification report. |
| 15 | Table 1 applicability | In the engine. Hydro above 15 MW or outside an LDC does not issue. Wind, solar and geothermal in a high-income country do not issue. |
| 16 | Additionality | VMR0017 fields record VT0008 Step 3 and Step 4. No positive-list or barrier pathway is offered as the VMR0017 route. Official template advisory text still names those VCS methods. |
| 17 | Monitoring tables in the report | Twelve monthly fields are on the monitoring report. A filled month replaces the single facility figure. |
| 18 | Form best practices | Technology, project type and geothermal plant type are dropdowns. Computed outputs are read-only. |
| 19 | Dropdowns, not free text, for result fields | The fields that change the result are enums or 0/1. |
| 20 | Readme matches the policy | This folder. Version 4.9.0. |
| 21 | policy.yml | In this folder. Category renewable-energy. |
| 22 | Several fuels, TOOL03 A and B | In the engine. Offline tests. |
| 23 | Both geothermal terms | In the engine. Working-fluid mass uses its own GWP. |
| 24 | Dead calculation blocks | Inactive and not on a user step. Not deleted, so an import cannot drop a referenced schema. |
| 25 | Live links | Readme links this folder and the Verra and CDM pages. |
| 26 | Version, no other-methodology text | Policy version 4.9.0. Guardian shows "Dry Run" after a dry-run; that is Guardian, not the policy version. |

## Verification walk, 27 December 2026

Policy `6b312c20f9e2b61220a06cb8`, dry-run valid.

- Project and report queues empty for both VVBs before assignment.
- Assigned VVB sees the row. The other VVB sees nothing. Confirmation stays assigned.
- Rehabilitation report: field27 7,188, field72 12,000, field96 0 until confirmation, then field96 7,188.
- Approve before a verification report: still Verified, token grid empty.
- After a positive verification report for that monitoring report: registry grid status Approved, mint amount 7,188.
- Second report for the same dates: REJECTED, field27 0, field96 0, comment "Overlaps a monitoring period that was already approved".

Items 6, 7, 15, 22 and 23 were checked in the engine and the offline tests, not as separate live clicks in this walk.
