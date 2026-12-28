# Test curls

Sanitised cURL requests for the policy's forms: `01-project-design.txt`
submits a project design to `pp_project_description_form`, and each
`02-er-<case>.txt` submits one test case's emission reduction document to
`pp_er_form`. Auth tokens and ids are placeholders. The bodies are the fixtures
in [`../test-fixtures/`](../test-fixtures/) in the form's shape: each names its
own test project (`project_id`), covers the 2027 calendar year, and gives a
project fuel's tracked energy as the Eq. 8 total.

## Expected results

| Case | Request | project_id | ER_y (tCO2e) |
|---|---|---|---:|
| `ctec-back-calculation-lpg` | `02-er-ctec-back-calculation-lpg.txt` | `CLEAR-DEV-01` | 191.8430 |
| `ctec-downward-adjustment-year-1` | `02-er-ctec-downward-adjustment-year-1.txt` | `CLEAR-DEV-02` | 159.1174 |
| `ctec-downward-adjustment-year-2` | `02-er-ctec-downward-adjustment-year-2.txt` | `CLEAR-DEV-03` | 156.1721 |
| `ctec-kpt-grid-electric` | `02-er-ctec-kpt-grid-electric.txt` | `CLEAR-DEV-04` | 226.5516 |
| `ctec-tracked-offgrid-electric` | `02-er-ctec-tracked-offgrid-electric.txt` | `CLEAR-DEV-05` | 494.0608 |
| `non-ctec-electric-survey-only` | `02-er-non-ctec-electric-survey-only.txt` | `CLEAR-DEV-06` | 9.0223 |
| `non-ctec-kpt-hawthorne` | `02-er-non-ctec-kpt-hawthorne.txt` | `CLEAR-DEV-07` | 775.0800 |

The project design is for `CLEAR-DEV-01`, whose options match the first case.
To take another case to the mint, submit a project design with that case's
`project_id` and options.

## Before running

1. Import `../CLEAR-Aug2025.policy` and publish it (or start a dry run) as the
   Standard Registry.
2. Register a Project Proponent account and have the registry approve it.
3. Replace the placeholders in each file:
   - `<YOUR_GUARDIAN_HOST>` — for example `localhost:3000`
   - `<POLICY_ID>` — the policy's id
   - `<YOUR_GUARDIAN_API_TOKEN>` — an access token for the Project Proponent:
     `POST /api/v1/accounts/login` with `{"username", "password"}` returns a
     `refreshToken`; `POST /api/v1/accounts/access-token` with
     `{"refreshToken"}` returns the `accessToken`

The requests address blocks by tag (`/policies/<POLICY_ID>/tag/<tag>/blocks`),
so no block ids are needed. The chain behind the emission reduction form
(validator, calculation, saves) runs after the request returns: the document
appears in `pp_er_grid` a moment later, with BE_y, PE_y and ER_y.

## The rest of the workflow

Every step is a `POST` to `/api/v1/policies/<POLICY_ID>/tag/<tag>/blocks`.
Approve buttons take `{"documentId": "<row id>"}`, with the row from a `GET` on
the grid's tag; assignments send the grid row with `assignedTo` set to the
VVB's DID.

| Step | User | Tag |
|---|---|---|
| Choose a role | new user | `Choose Role` (in a URL, `Choose%20Role`), body `{"role": "Project Proponent"}` or `{"role": "VVB"}` |
| Register accounts | proponent, VVB | `pp_create_account_form`, `vb_create_account_form` |
| Approve accounts | Standard Registry | `admin_pp_account_approve_button`, `admin_vb_account_approve_button` |
| Submit the project design and an ER document | proponent | `pp_project_description_form` (`01-project-design.txt`), `pp_er_form` (`02-er-<case>.txt`) |
| Assign both to the VVB | proponent | `pp_project_description_assign`, `pp_er_assign` |
| Approve both, file a validation report | VVB | `vb_pd_approve_button`, `vb_er_approve_button`, `vb_validation_report_form` |
| Approve the design, the ER document and the validation report | Standard Registry | `admin_pp_pd_approve_button`, `admin_pp_er_approve_button`, `admin_vb_validation_report_approve_button` |
| File a verification report | VVB | `vb_verification_report_form`, with `project_id` and `verified_emission_reductions` |
| Approve it, which mints | Standard Registry | `admin_vb_verification_report_approve_button` |

The mint issues the calculated ER_y of the Registry-approved emission reduction
document for the report's project and monitoring period, rounded down, to the
proponent of the report's `project_id`; the VVB's `verified_emission_reductions`
stays on the report as their statement. The approval is refused, before the
report is marked approved, when the project and period have no Registry-approved
emission reduction document or another verification report for them is approved
already.
