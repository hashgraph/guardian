# VMR0017 v4.11.0 — resubmission for issue 7708

Guardian policy for Verra VMR0017 v1.0 used with CDM ACM0002 v22.0. This is not the VMR0015 drinking-water methodology. The forms are the VCS v5.0A Project Description, Monitoring Report, Validation Report and Verification Report templates.

Reviewed file: Candidate 1 at commit `67740d24` (PR #6706).

## What a reviewer imports

`VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy` (version 4.11.0).

## Managed Guardian Service evidence

Dry-run policy `6b31fdd2f9e2b61220a0da11`, status DRY-RUN. Not a mainnet transaction. Re-read on 28 December 2026: the project report grid holds one report with EG_PJ 12,000 MWh and emission reductions 7,188 t (status Waiting for Verification) and a second report with the same dates at status REJECTED. The walk log of that same dry-run records the registry Approve step with grid status Approved and amount 7,188. The registry report grid currently returns 503 Block Unavailable, and the tokens grid is empty. Testnet publish is blocked by the account policy limit (7 policies; discontinued policies cannot be returned to draft or deleted).

Templates: VCS Project Description, Monitoring Report, Validation Report and Verification Report v5.0A. These are the current Verra templates (issued 9 June 2026, last updated 27 October 2026). v5.0B applies to projects with a start date on or after 1 July 2027.

Viewer: https://guardianservice.app/policy-viewer/6b31fdd2f9e2b61220a0da11

Screenshots in `docs/ui/` are from the earlier dry-run of the same inputs. The 28 December walk is the one cited below. `docs/ui/walkthrough.webm` is the registry walk from that earlier open, not a click-by-click recording of every form control.

| Step | Result |
| --- | --- |
| Project participant and two VVBs approved by the registry | Profiles saved |
| Project listed, opened for validation | Both VVB validation grids empty before assignment |
| Assign project to one VVB | That VVB sees the project. The other VVB sees nothing |
| VVB validation report, then registry Validate | Project status Validated |
| Hydro rehabilitation report | EG_PJ 12,000 MWh, emission reductions **7,188 t**, status Waiting for Verification |
| Weights | w_OM 0.4, w_BM 0.6 |
| Assign the report | Assigned VVB sees it. The other VVB sees nothing. Confirmation keeps the assignment, field94 = 1, field96 = **7,188** |
| Registry Approve before a verification report | Status stays Verified. The VP grid stays empty |
| Positive VCS verification report, then Approve | Grid status Approved. One mint, amount **7,188** |
| Second report, same dates | Status REJECTED, field27 = 0, field96 = 0. Comment: overlaps a monitoring period that was already approved |

Inputs for the rehabilitation case: EG_facility 60,000 MWh, EG_historical 45,000, sigma 3,000, report year 2030, DATE_BaselineRetrofit 2035, EF_OM = EF_BM = 0.62, hydro, first crediting period. The twelve month fields were left at zero, so EG_facility is the generation figure the engine used.

## What 4.11.0 adds

- Advisory text on the fields the reviewer fills. The text matches the field. An earlier draft had pasted the generation sentence onto the reservoir question and the technology sentence onto unrelated fields. That is corrected in this file.
- CSV tables for monthly meter readings (`field140`, columns month and eg_mwh), fuel consumption (`field196`), and BESS release events (`field197`).
- Independent formulas `tableEg`, `fuelSum`, and `releaseSum` (`\sum` of those columns). They are not inputs to EG_PJ or to the emission reduction. The 7,188 t result is `egUsed = monthly if monthly > 0 else EG_facility`, then the rehabilitation increment. Putting the table sum inside that choice left EG_PJ as a formula name instead of 12,000, so the sum stays off the emission path.

## What 4.10.0 adds

- Project-description choices are dropdowns: technology, project type, reservoir type, operating-margin method, income class, LDC status. No field says "enter exactly one of".
- Conditional sections: reservoir type and baseline alternatives appear only for hydropower or for retrofit/rehabilitation/replacement. On the monitoring report, hydropower fields appear only when the technology is hydro, geothermal fields only when it is geothermal, and fuel rows only when co-firing is yes.
- The monthly meter readings, the fuel consumption, and the BESS release events are CSV tables. The emission result still adds the twelve month fields, or EG_facility when those are zero.
- The old standalone section documents and the 21 data-parameter documents are not shown. The participant sees the VCS project description, the monitoring report, and the token list.

## Issue 7708 scorecard

| # | Item | Status |
| --- | --- | --- |
| 1 | VVB validation and Validation Report | Closed. Live: validation report, then Validated. |
| 2 | VCS templates as the forms | Closed. Active forms are the v5.0A PD, MR, Validation and Verification templates. |
| 3 | EG_PJ,y equations | Closed. Live ER 7,188 t, EG_PJ 12,000. |
| 4 | GWP of CH4 is 28 | Closed. Read-only 28. |
| 5 | OM/BM weights | Closed. Live 0.4 / 0.6. |
| 6 | BESS / PSP / 2% rule | Closed in the engine. Offline tests. |
| 7 | PD ≤ 4 blocks issuance | Closed in the engine. |
| 8 | EF_Res and EF_embodied preset | Closed. Read-only 100 and technology table. |
| 9 | Test data and UI evidence | Live walk closed for the numbers, the roles, the gate, and the overlap. Screenshots are from the earlier dry-run of the same inputs. A click-by-click recording of filling every form control is not in this folder. |
| 10 | Same period minted twice | Closed. Live: second report REJECTED, quantity 0, reason recorded. |
| 11 | VVB assignment | Closed. Live: other VVB sees nothing. |
| 12 | Verification report gates the mint | Closed. Live: approve before the report mints nothing; after it, 7,188. |
| 13 | Rejection path | Closed. The overlap sets REJECTED with a reason. |
| 14 | Drafts | Closed. Draft save is on the project, monitoring, validation and verification forms. |
| 15 | Applicability | Closed. Table 1 is enforced. |
| 16 | Additionality | Closed. No positive-list pathway. VT0008 Step 3 and Step 4. |
| 17 | Monitoring tables | Partial. The three uploads are CSV tables, and `tableEg` / `fuelSum` / `releaseSum` exist. The 7,188 t result does not add the CSV column. Wiring that sum into EG_PJ made the result a formula name, so it was removed from the emission path. |
| 18 | Form best practices | Closed for dropdowns, conditions, and read-only outputs. Advisory sentences now describe the field they sit on. |
| 19 | Free text changed the result | Closed. Technology, project type, and geothermal plant type are dropdowns. |
| 20 | Readme | This file. Screenshots in `docs/ui/`. The filled-form recording is the gap called out in item 9. |
| 21 | Manifest | `policy.yml`. Category renewable-energy. Taxonomy tags. |
| 22 | One fuel, Option B only | Closed. Up to five fuels, Option A and Option B. |
| 23 | Geothermal plant types exclusive | Closed. Both terms added. Working-fluid GWP used. |
| 24 | Dead blocks | The four old math blocks stay inactive. A rejected VVB returns to the profile form. |
| 25 | Dead links | Links are files in this folder and the methodology pages. |
| 26 | Development notes | Not in the calculation fields. Version is 4.11.0. |
