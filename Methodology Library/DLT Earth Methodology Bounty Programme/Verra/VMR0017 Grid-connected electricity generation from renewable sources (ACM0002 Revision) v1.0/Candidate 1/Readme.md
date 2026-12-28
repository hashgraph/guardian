# VMR0017 v4.11.0 — resubmission for issue 7708

Guardian policy for Verra VMR0017 v1.0 used with CDM ACM0002 v22.0. This is not the VMR0015 drinking-water methodology. The forms are the VCS v5.0A Project Description, Monitoring Report, Validation Report and Verification Report templates.

Reviewed file: Candidate 1 at commit `67740d24` (PR #6706).

## What a reviewer imports

`VMR0017 Grid-Connected Renewable Electricity Generation (ACM0002 Revision, incl. Hydropower).policy` (version 4.10.0).

## Managed Guardian Service evidence

Dry-run policy `6b315a61f9e2b61220a097d0`, valid, 0 block errors. Not a mainnet transaction.

Viewer: https://guardianservice.app/policy-viewer/6b315a61f9e2b61220a097d0

Screenshots of the dry-run are in `docs/ui/`. The filled test project (name, inputs, 7,188 t, roles, and the refused overlap) is written out in [docs/TEST-DATA.md](docs/TEST-DATA.md). `docs/ui/walkthrough.webm` is the registry walk.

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

## What 4.11.0 adds

- The engine sums the monthly CSV table (`field140.eg_mwh`) when it has rows, and falls back to the twelve month fields only when the table is empty.
- Fuel consumption and BESS release events are also read from their CSV tables when rows are present.
- The methodology fields and the three tables carry advisory text, not only a field label.

## What 4.10.0 adds

- Project-description choices are dropdowns: technology, project type, reservoir type, operating-margin method, income class, LDC status. No field says "enter exactly one of".
- Conditional sections: reservoir type and baseline alternatives appear only for hydropower or for retrofit/rehabilitation/replacement. On the monitoring report, hydropower fields appear only when the technology is hydro, geothermal fields only when it is geothermal, and fuel rows only when co-firing is yes.
- The monthly meter readings, the fuel consumption, and the BESS release events are CSV tables. The engine still adds the twelve month fields and the fuel rows; the tables are the upload the review asked for.
- The old standalone section documents and the 21 data-parameter documents are not shown. The participant sees the VCS project description, the monitoring report, and the token list.

## Issue 7708 scorecard

| # | Item | Status |
| --- | --- | --- |
| 1 | VVB validation and Validation Report | Closed. Live: validation report, then Validated. |
| 2 | VCS templates as the forms | Closed. Active forms are the v5.0A PD, MR, Validation and Verification templates. Old section documents are hidden. |
| 3 | EG_PJ,y equations | Closed. Live ER 7,188 t, EG_PJ 12,000. |
| 4 | GWP of CH4 is 28 | Closed. Read-only 28. |
| 5 | OM/BM weights | Closed. Live 0.4 / 0.6. |
| 6 | BESS / PSP / 2% rule | Closed in the engine. Offline tests. |
| 7 | PD ≤ 4 blocks issuance | Closed in the engine. |
| 8 | EF_Res and EF_embodied preset | Closed. Read-only 100 and technology table. |
| 9 | Test data and UI evidence | Closed. `tests/expected-results.json`, `test_engine.py`, this dry-run, and `docs/ui/` screenshots. |
| 10 | Same period minted twice | Closed. Live: second report REJECTED, quantity 0, reason recorded. |
| 11 | VVB assignment | Closed. Live: other VVB sees nothing. |
| 12 | Verification report gates the mint | Closed. Live: approve before the report mints nothing; after it, 7,188. |
| 13 | Rejection path | Closed. Reject sets REJECTED with a reason the participant sees. |
| 14 | Drafts | Closed. Draft save is on the project, monitoring, validation and verification forms. |
| 15 | Applicability | Closed. Table 1 is enforced. |
| 16 | Additionality | Closed. No positive-list pathway. VT0008 Step 3 and Step 4. |
| 17 | Monitoring tables | Closed. Monthly readings, fuels, and release events are CSV tables. The engine adds the month fields and the fuel rows. |
| 18 | Form best practices | Closed. Dropdowns, conditions, read-only computed outputs. |
| 19 | Free text changed the result | Closed. Technology, project type, and geothermal plant type are dropdowns. |
| 20 | Readme | This file. Screenshots in `docs/ui/`. |
| 21 | Manifest | `policy.yml`. Category renewable-energy. Taxonomy tags. |
| 22 | One fuel, Option B only | Closed. Up to five fuels, Option A and Option B. |
| 23 | Geothermal plant types exclusive | Closed. Both terms added. Working-fluid GWP used. |
| 24 | Dead blocks | The four old math blocks stay inactive. A rejected VVB returns to the profile form. |
| 25 | Dead links | Links are files in this folder and the methodology pages. |
| 26 | Development notes | Not in the calculation fields. Version is 4.10.0. |
