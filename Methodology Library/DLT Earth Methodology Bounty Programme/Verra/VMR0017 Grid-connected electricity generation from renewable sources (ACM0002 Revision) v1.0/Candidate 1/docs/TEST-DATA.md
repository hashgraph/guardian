# Test project used on the dry-run

Policy `6b315a61f9e2b61220a097d0`, Managed Guardian Service, dry-run, 27 December 2026. Not a mainnet transaction. The same run is what the screenshots in `docs/ui/` were taken from.

## Roles

| Who | Role | What they could see |
| --- | --- | --- |
| Administrator | Standard Registry | Projects, monitoring reports, verification report, VPs |
| Virtual User 1 | Project Participant | Own project and own reports |
| Virtual User 2 | VVB | The project and the report after they were assigned |
| Virtual User 3 | VVB | Nothing. The grids stayed empty |

`docs/ui/04-roles-with-data.png` is that menu, opened while the test documents were already on the policy.

## Project

| Field | Value |
| --- | --- |
| Name | Rehab hydro demonstration |
| Technology | hydro |
| Project type | rehabilitation |
| EG_facility,y | 60,000 MWh |
| EG_historical | 45,000 MWh |
| Standard deviation | 3,000 MWh |
| Report year | 2030 |
| DATE_BaselineRetrofit | 2035 |
| EF_OM and EF_BM | 0.62 tCO2/MWh |
| Crediting period | first |
| Registry status | Validated |

## Result

| Field | Value |
| --- | --- |
| EG_PJ,y (field72) | 12,000 MWh |
| w_OM / w_BM | 0.40 / 0.60 |
| Emission reductions (field27) | 7,188 t |
| VVB conclusion (field94) | 1 |
| Mint quantity (field96) | 7,188 t |
| Verifiable presentation amount | 7,188 |
| Report status | Approved |

`docs/ui/08-vp-7188.png` is the registry VPs step. The token row amount is 7188.

## What was refused

Approve before the verification report: status stayed Verified, nothing was minted.

A second monitoring report with the same start and end dates: status REJECTED, field27 = 0, field96 = 0, comment "Overlaps a monitoring period that was already approved". No second mint.

## Screens

| File | What it shows |
| --- | --- |
| `docs/ui/01-roles.png` | Role menu on an earlier open of the same policy |
| `docs/ui/02-vcs-form.png` | VCS v5.0A project description form |
| `docs/ui/04-roles-with-data.png` | Roles while the test documents existed |
| `docs/ui/05-registry.png` | Registry workflow |
| `docs/ui/06-projects-step.png` | Projects step |
| `docs/ui/07-reports-step.png` | Monitoring reports step (Approved is in the page) |
| `docs/ui/08-vp-7188.png` | VPs step, amount 7188 |
| `docs/ui/walkthrough.webm` | The same registry clicks, in order |
