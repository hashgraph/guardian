# Test curls

Sanitised cURL requests that submit each test case through the policy's forms:
`01-project-<case>.txt` sends the case's Project Description to
`add_project_bnt`, and `02-report-<case>.txt` sends its Monitoring Report to
`add_report_bnt` once the project is validated. Auth tokens and ids are
placeholders. The payloads are the fixtures in
[`../test-fixtures/`](../test-fixtures/) without the fields Guardian fills in:
the project's calculated values (its baseline math block writes them) and the
report's `ref`.

## Expected results

| Case | Requests | BEM (tCO2e) | R_Y (tCO2e) | VCUs |
|---|---|---:|---:|---:|
| `measured-fire-decrease-two-strata` | `01-project-measured-fire-decrease-two-strata.txt`, `02-report-measured-fire-decrease-two-strata.txt` | 128.3689 | 10,608.8858 | 10608 |
| `measured-grazing-livestock-cut` | `01-project-measured-grazing-livestock-cut.txt`, `02-report-measured-grazing-livestock-cut.txt` | 91.5019 | 4,008.7059 | 4008 |
| `measured-uncertainty-deduction` | `01-project-measured-uncertainty-deduction.txt`, `02-report-measured-uncertainty-deduction.txt` | 50.1967 | 390.0343 | 390 |
| `modeled-fire-increase-monte-carlo` | `01-project-modeled-fire-increase-monte-carlo.txt`, `02-report-modeled-fire-increase-monte-carlo.txt` | 52.8378 | 2,860.5348 | 2860 |

BEM is what the project's baseline math block writes; R_Y and the VCUs are on the calculated report.

## Before running

1. Import `../VM0032-v1.0.policy` and publish it (or start a dry run) as the
   Standard Registry.
2. Replace the placeholders in each file:
   - `<YOUR_GUARDIAN_HOST>` — for example `localhost:3000`
   - `<POLICY_ID>` — the policy's id
   - `<YOUR_GUARDIAN_API_TOKEN>` — an access token for the Project Proponent:
     `POST /api/v1/accounts/login` with `{"username", "password"}` returns a
     `refreshToken`; `POST /api/v1/accounts/access-token` with
     `{"refreshToken"}` returns the `accessToken`
   - `<PROJECT_CREDENTIAL_SUBJECT_ID>` (report requests only) — the validated
     project's credentialSubject id, from
     `GET /api/v1/policies/<POLICY_ID>/tag/project_grid_pp_2/blocks` →
     `data[i].document.credentialSubject[0].id`

The requests address blocks by tag (`/policies/<POLICY_ID>/tag/<tag>/blocks`),
so no block ids are needed.

## The whole workflow over the API

Every step is a `POST` to `/api/v1/policies/<POLICY_ID>/tag/<tag>/blocks` by the
user named. A button step sends the grid row (from a `GET` on the grid's tag)
with `option.status` set to the button's value, as the web page does.

| Step | User | Tag | Body |
|---|---|---|---|
| Choose a role | new user | `Choose_Roles` | `{"role": "VVB"}` or `{"role": "Project_Proponent"}` |
| Register the VVB | VVB | `create_new_vvb` | `{"document": {...}, "ref": null}` |
| Approve the VVB | Standard Registry | `approve_documents_btn` | row from `vvb_grid_verra`, status `APPROVED`, `"tag": "Button_0"` |
| Submit the project | Project Proponent | `add_project_bnt` | `01-project-<case>.txt` |
| Add the project | Standard Registry | `add_project` | row from `project_grid_verra`, status `Waiting for Validation`, `"tag": "Option_0"` |
| Assign the VVB | Project Proponent | `assign_vvb` | row from `project_grid_pp_2` with `assignedTo` set to the VVB's DID |
| Validate | VVB | `approve_project_btn` | row from `project_grid_vvb`, status `Validated`, `"tag": "Button_0"` |
| Submit the report | Project Proponent | `add_report_bnt` | `02-report-<case>.txt` |
| Verify | VVB | `approve_report_btn` | row from `report_grid_vvb`, status `Verified`, `"tag": "Button_0"` |
| Mint | Standard Registry | `mint_token_verra` | row from `report_grid_verra`, status `Minting`, `"tag": "Option_0"` |

Wait for each project or report to reach its grid before the next step: the
chain behind a form (validation, calculation, saves) runs after the request
returns. The calculated report carries `r_y` and `vcu_issuable`; the mint
issues `vcu_issuable` VCUs to the proponent.

## Requests the forms refuse

- A project with any `attest_app_*` set to `false`, or, on the modeled approach,
  `model_r2` of 0.80 or less or `model_ci95_pct` of 20 or more.
- A report whose `ref` is not one of the proponent's validated projects, or
  whose `project_id` differs from that project's.
