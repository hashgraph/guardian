# VM0010 Improved Forest Management: Conversion from Logged to Protected Forest

Guardian policy for VM0010 version 1.4, with the corrections that Verra requires: the correction to v1.2 to v1.4 (updated 11 June 2026) and the corrections and clarifications to v1.3 and v1.4 (4 September 2026).

## Introduction

VM0010 credits projects that protect a forest that would otherwise have been selectively logged. The baseline follows the timber harvest plan: dead wood that decays, wood products, regrowth and fossil fuel. The project scenario follows the measured growth of the trees that the baseline would harvest, less natural disturbance and illegal logging.

| Quantity | Sections and equations |
| --- | --- |
| Carbon stocks of the harvest, dead wood, wood products, fuel and regrowth | 8.1, Eqs 1 to 28 |
| Growth, fire, other disturbance and illegal logging | 8.2, Eqs 29 to 39 |
| Activity shifting and market leakage | 8.3, Box 2 |
| Net reductions and removals, uncertainty, buffer and VCUs | 8.4 to 8.6, Eqs 40 to 46 |

## Roles

| Role | What it does |
| --- | --- |
| Project Proponent | Registers, submits projects and monitoring reports, assigns a VVB, adds the program documents |
| VVB | Registers, validates or rejects projects, verifies or rejects monitoring results, adds its reports |
| Standard Registry | Approves the organisations, registers projects, issues the credits |

## Workflow

```mermaid
flowchart LR
  A[Proponent: project] --> B{Checks and ex-ante calculation}
  B -- not valid --> A
  B --> C[VVB: validation] --> D[Registry: registration]
  D --> E[Proponent: monitoring report] --> F{Checks and ex-post calculation}
  F -- not valid --> E
  F --> G[VVB: verification] --> H[Registry: issuance] --> I[Token and trust chain]
```

- The policy calculates every credited quantity. The user enters measured data and parameters, never totals or results.
- A project or report that fails a check is not stored. The reason is in the log of the policy service.
- The values fixed at validation come from the registered project; a report holds only the monitored parameters.
- A project or result that the VVB or the registry rejects can be corrected: **Correct** opens the form with the values that were submitted. A rejected result issues nothing.
- Before a project is registered or credits are issued, the policy checks the document again. For an issuance it calculates the credits anew from the submitted report and refuses if they differ, if the result was not verified, or if another result covers the period.
- **Save as Draft** stores an incomplete form in Guardian. It appears in the list of drafts, where **Continue** opens it again.

## Calculation

1. A script (`customLogicBlock`) reads the validated project and the monitored data, checks them, and resolves the inputs of each species, stratum, parcel and year. Its output is stored as a document of its own, *Inputs of the formulas*.
2. A `mathBlock` calculates the totals from that document with the formulas of the methodology, so that an auditor can read and follow them in the policy editor: Eqs 38, 40, 41, 45 and 46.
3. The result is stored, assigned and verified. The trust chain shows the token, the result, the inputs of the formulas, the report and the project.

The steps with a variable number of nested items and with conditions stay in the script, because a formula of the `mathBlock` cannot refuse a document or follow a treatment chain. The tests compare every formula with the script, and the script with the independent reference.

## Important schemas

| Schema | Content |
| --- | --- |
| VM0010 project | Applicability and eligibility, baseline scenario and additionality, species, strata, forest inventory, harvest volumes and schedule, fossil fuel, leakage, permanent sample plots at the project start, ex-ante estimates |
| VM0010 monitoring report | Sample plots, PMP_i, fires and other disturbances, illegal logging, activity shifting, uncertainty and risk rating of one to ten years |
| VM0010 monitoring result | The monitored data, each term for the period and since the project start, buffer credits, and the credits to issue for reductions and removals |

Species, strata, parcels, plots and trees can be any number. Reductions and removals are issued as separate tokens.

## Program documents

The project field *Program* decides which documents the page **Program documents** offers. The policy issues VCUs, so every option includes the VCS Program.

| Program | Proponent | VVB | Source of the template |
| --- | --- | --- | --- |
| VCS | Project Description, Monitoring Report | Validation Report, Verification Report | Verra templates v5.0B, in `src/templates` |
| VCS + CCB | Project Description, Monitoring Report | Validation Report, Verification Report | CCB v3.0 and VCS v4.4 schemas of the VM0033 policy in this library |
| VCS + SD VISta | VCS documents, SD VISta registration and monitoring report | VCS documents | SD VISta schemas of the community contribution in this library |

The library has no SD VISta template for the VVB and no joint VCS v5 and CCB template in Guardian format. The build changes template field keys that contain a dot, because Guardian does not accept them.

## Step-by-step guide

The screenshots come from a test run. It includes rejected documents and a result that was altered on purpose, which the policy refuses to issue.

1. Import `VM0010.policy` (Policies, Import, Import from file) and start a dry run, or publish it.
2. Choose the role **Project Proponent** and register the organisation. Do the same with a second user as **VVB**. As the Standard Registry, approve both under *Project proponents* and *VVBs*.
3. As the proponent, open **Projects** and press **New project**. Complete the sections and press **Validate & Create**.

   ![Project form](images/pp-project-form.png)

4. The project appears in the list with its ex-ante calculation. Choose the VVB in the column *Validation* of its row.

   ![Projects](images/pp-projects.png)

5. As the VVB, open **Validation**, read the project and press **Validate** or **Reject**.

   ![Validation](images/vvb-validation.png)

6. As the Standard Registry, open **Projects** and press **Register**.
7. As the proponent, press **New report** in the row of the registered project. Enter the monitored data of one or more whole years. The first report starts at the project start, each later one where the last issued result ended.

   ![Monitoring](images/pp-monitoring.png)

8. Choose the VVB in the column *Verification*. The VVB verifies the result under **Verification**.
9. As the Standard Registry, open **Issuance** and press **Issue**. The policy mints the credits that it calculated.

   ![Issuance](images/sr-issuance.png)

10. Open **Credits** and press **View trust chain** to follow a token back to the result, the report and the project.

    ![Trust chain](images/trust-chain.png)

Program documents are added from the row of a project at any time:

![Program documents](images/pp-documents.png)

`test/fixture.mjs` has a complete synthetic project and report. Its first period gives 5,372 credits for reductions and 1,070 for removals, the second 3,023 and 1,555.

## Interpretation of the methodology

The published text leaves some indices and time steps open. The policy uses the readings below; the code marks them with the same number. **A validation body or Verra should confirm them before the policy is used for a real project.**

| | Subject | Reading |
| --- | --- | --- |
| INT-1 | Eqs 9 to 11 | The carbon of a product class is its share multiplied by the extracted carbon (section 8.1.3) |
| INT-2 | Eqs 10 and 11 | Applied per product class, so that carbon is conserved. For one class this is the printed formula |
| INT-3 | Eqs 23 to 27 | One term per stratum and parcel; the printed double sum would count areas more than once |
| INT-4 | Eqs 22 and 26 | RGR_i is an annual increment on the area harvested so far |
| INT-5 | Eqs 40 to 46 | All terms are cumulative since the project start; a period receives the cumulative credits less those already issued |
| INT-6 | Box 2 | The 15% is relative to PMP_i; exactly 15% gives 0.4 |
| INT-7 | Eq 35 | C_AB,i,j\|BSL is all the biomass that the baseline removes or kills. This is higher than the harvested biomass alone |
| INT-8 | Eq 37 | The infrastructure ratio is taken per stratum; the fuel term follows the share of the illegally logged carbon |
| INT-9 | Section 8.5 | Errors are weighted by the absolute size of the calculated components. The user enters only percentages |
| INT-10 | Eqs 43 and 44 | Buffer credits are added with the rating of each period and never released by a lower rating or a loss |
| INT-11 | LF_ME | Never lower than the validated value or that of an earlier period, although PMP_i is monitored |

Reductions and removals together never exceed the cumulative entitlement. After a loss nothing is issued until it is recovered; the result shows the credits issued in excess. The uncertainty of a report applies to the cumulative result, as Eqs 40 and 41 print it, so a lower uncertainty later releases an earlier deduction.

The deduction for uncertainty is 0 up to and including 0.15, and the whole U_total above. GWP_CH4 is 28 (VCS Standard v5.0, section 3.14.4). The risk rating is 12 to 60 (AFOLU Non-Permanence Risk Tool v4.2, sections 2.5.2 and 2.5.3). The crediting period is 20 to 100 years.

## Limitations

- Crediting stops at the date *Baseline valid until*, at most 10 years after the start; Verra requires 5 years for new registrations from 2027. The policy has no step to replace the baseline of a registered project, so it does not cover the years after a reassessment.
- The policy cannot recognise a second document for the same project. The registry must not register both for the same years.
- Buffer credits are calculated and shown, but not deposited in the buffer account. Cancelling credits after a reversal is done outside the policy.
- The biomass of sample trees is entered with their DBH, because the allometric equations are free text. The policy checks that both agree in direction and size.
- Sample plots and trees are fixed at validation. New plots or a new stratification need a new project document.
- Some limits, for example 100 litres of fuel per m3, only catch unit and typing errors. They are listed at the top of `src/logic/core.js` and are not values of the methodology.
- A result is stored as *Issued* before the token is minted. If a mint fails, it must be retried in Guardian.

## Build and test

Node.js 22 or later, no dependencies. The build is reproducible: the same source gives the same file.

```bash
node build-policy.mjs                       # writes VM0010.policy
node --test test/*.test.mjs                 # unit, reference, schema, JSON-LD, workflow and package tests
python3 test/reference/reference.py in.json # independent calculation, input as in test/reference/cases.json
```

| Path | Content |
| --- | --- |
| `src/logic/math.mjs` | Formulas of the math blocks |
| `src/logic/core.js` | Calculation library; the project and the report use the same functions |
| `src/logic/entries.mjs`, `hub-*.js` | Scripts of the calculation blocks and of the Verra Project Hub mapping (`dataTransformationAddon`) |
| `src/schemas/definitions.mjs` | All fields of the project, report and results |
| `src/tools`, `src/templates` | Schema compiler, workflow, package writer and program templates |
| `test/reference` | Independent implementation in Python and its recorded cases |
