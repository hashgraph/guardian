# ACM0010 GHG emission reductions from manure management systems

Guardian policy for ACM0010 version 09.0 as adopted (CDM-EB126-A01, CDM Executive Board 126, Annex 1), used under the VCS Program with Verra's clarification of 5 July 2024. Equation, section and data-table numbers are those of the adopted text.

## Introduction

ACM0010 credits farms that replace an anaerobic manure management system, for example an uncovered lagoon, by one or more systems with lower emissions, for example a covered digester that flares or uses the biogas. The policy covers one or several farms, centralized plants, treatment in several stages, and biogas used for electricity or heat.

| Quantity | Equations |
| --- | --- |
| Baseline: CH4, N2O, displaced electricity and heat | 1 to 12 |
| Project: digester (TOOL14), aerobic treatment and sludge, N2O, energy (TOOL03, TOOL05), flare (TOOL06), transport (TOOL12) | 13 to 21 |
| Leakage: land application and digestate storage (TOOL14) | 22 to 32 |
| Emission reductions, ex ante and ex post | 33 to 35 |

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

- The policy calculates every credited quantity. The user enters measured data and parameters, never the results of the methodology. The one exception is the leakage of composting the digestate, which comes from TOOL13 and is entered in t CO2e.
- The methane conversion factors are not entered. The policy takes them from IPCC table 10.17.
- A project or report that fails a check is not stored. The reason is in the log of the policy service.
- The values fixed at validation come from the registered project; a report holds only the monitored parameters.
- A project or result that the VVB or the registry rejects can be corrected: **Correct** opens the form with the values that were submitted. A rejected result issues nothing.
- Before a project is registered or credits are issued, the policy checks the document again. For an issuance it calculates the credits anew from the submitted report and refuses if they differ, if the result was not verified, or if another result covers the period.
- **Save as Draft** stores an incomplete form in Guardian. It appears in the list of drafts, where **Continue** opens it again.

## Calculation

1. A script (`customLogicBlock`) reads the validated project and the monitored data, checks them, and resolves the inputs of each farm, treatment stage and livestock type. Its output is stored as a document of its own, *Inputs of the formulas*.
2. A `mathBlock` calculates the totals from that document with the formulas of the methodology, so that an auditor can read and follow them in the policy editor: Eqs 1, 13, 22, 33, 34 and 35 and the sums over the farms.
3. The result is stored, assigned and verified. The trust chain shows the token, the result, the inputs of the formulas, the report and the project.

The steps with a variable number of nested items and with conditions stay in the script, because a formula of the `mathBlock` cannot refuse a document or follow a treatment chain. The tests compare every formula with the script, and the script with the independent reference.

## Important schemas

| Schema | Content |
| --- | --- |
| ACM0010 project | Applicability conditions, baseline scenario and additionality, diagrams, parameters that are not monitored, farms with their climate data and baseline systems, ex-ante estimate |
| ACM0010 monitoring report | One year of the parameters of section 6.2 for every farm: monthly temperatures and animal records, project systems, land application, inspection, digester, flare, energy, transport and biogas destroyed, and a measurement record for each parameter |
| ACM0010 monitoring result | The monitored parameters, every emission term and the credits to issue |

## Program documents

The project field *Program* decides which documents the page **Program documents** offers. A project under the CCB Program alone follows the same workflow and receives no VCUs.

| Program | Proponent | VVB | Source of the template |
| --- | --- | --- | --- |
| VCS | Project Description, Monitoring Report | Validation Report, Verification Report | Verra templates v5.0B, in `src/templates` |
| VCS + CCB | Project Description, Monitoring Report | Validation Report, Verification Report | CCB v3.0 and VCS v4.4 schemas of the VM0033 policy in this library |
| CCB | CCB Project Description, Monitoring Report | CCB Validation Report, Verification Report | Sections and indicators of the Verra templates CCB v3.0, in `src/templates/ccb.mjs` |
| VCS + SD VISta | VCS documents, SD VISta registration and monitoring report | VCS documents | SD VISta schemas of the community contribution in this library |

The library has no SD VISta template for the VVB. Verra published joint VCS v5.0B and CCBS v3.0 templates on 27 October 2026; they are not in the library in Guardian format yet, so the joint option uses VCS v4.4. The build changes template field keys that contain a dot, because Guardian does not accept them.

## Step-by-step guide

The screenshots come from a test run of an earlier build, so their figures differ from the current ones. The run includes rejected documents and a result that was altered on purpose, which the policy refuses to issue.

1. Import `ACM0010.policy` (Policies, Import, Import from file) and start a dry run, or publish it.
2. Choose the role **Project Proponent** and register the organisation. Do the same with a second user as **VVB**. As the Standard Registry, approve both under *Project proponents* and *VVBs*.
3. As the proponent, open **Projects** and press **New project**. Complete the sections and press **Validate & Create**.

   ![Project form](images/pp-project-form.png)

4. The project appears in the list with its ex-ante calculation. Choose the VVB in the column *Validation* of its row.

   ![Projects](images/pp-projects.png)

5. As the VVB, open **Validation**, read the project and press **Validate** or **Reject**.

   ![Validation](images/vvb-validation.png)

6. As the Standard Registry, open **Projects** and press **Register**.
7. As the proponent, press **New report** in the row of the registered project. Enter the monitored parameters of one year: temperatures and animal records per month, and in *Measurement records* how each parameter was measured, how often, and the calibration of the flow meters.

   ![Monitoring](images/pp-monitoring.png)

8. Choose the VVB in the column *Verification*. The VVB verifies the result under **Verification**.
9. As the Standard Registry, open **Issuance** and press **Issue**. The policy mints the credits that it calculated.

   ![Issuance](images/sr-issuance.png)

10. Open **Credits** and press **View trust chain** to follow a token back to the result, the report and the project.

    ![Trust chain](images/trust-chain.png)

Program documents are added from the row of a project at any time:

![Program documents](images/pp-documents.png)

`test/fixture.mjs` has a complete synthetic project and report. Its result is 6,340 credits.

## Interpretation of the methodology

| Subject | What the policy does |
| --- | --- |
| VS_LT,y | Per animal in every equation; N_LT is applied once |
| Average weight | Lower limit of the 95% confidence interval for the baseline, upper limit for the project (data tables 29 and 42) |
| MCF_j and MCF_sl | From table 10.17 of the 2019 Refinement, by system and climate zone. The zone follows from the monitored temperature and from the elevation, precipitation, evapotranspiration and frost days of the site (figure 3A.5.2). Between 5 and 10 C the policy interpolates from 0 to the value of the cool temperate zone. The factor of 0.94 applies to both |
| Eq 4 | VS_default is VS_rate,LT,y / 1000 x W_default. The adopted equation shows VS_rate,LT,y / 1000 without the weight, which read literally would not give kg per animal |
| Eq 7 | N_p and N_da are recorded per month and give the animal-days of the year, which are divided by 365 |
| Monitoring frequency | The policy refuses a report if a parameter was recorded less often than section 6.2 requires, or if a flow meter has no calibration date |
| Treatment stages | Each later stage names the system before it and carries its reductions. It cannot treat more manure than that system, and the baseline systems and land application of a farm together cannot emit more methane than the potential of its manure |
| Project manure | The first stages must add up to 100%. Manure that stays in an old system is entered as *Unchanged baseline system*. The entry names the baseline system it was, and its methane is counted as a project emission with the validated MCF_j |
| Net leakage (Eq 22) | Paragraph 53 counts net leakage only when it is positive and does not say whether this applies to each gas or to the sum. The policy limits N2O and CH4 to zero separately, so that a decrease of one never offsets an increase of the other. This reading never gives more credits than the other |
| Eqs 31 and 32 | MS%_j is added over the first stages only, so that staged manure is not counted twice |
| Digester electricity | Counted in PE_AD,y only; an overlap with the other project energy is refused |
| MD_y | Methane destroyed cannot exceed the methane produced in the digester |
| GWP | 28 and 265 (VCS Standard v5.0, section 3.14.4), for periods from 2021 |
| Monitoring period | One report covers exactly one year y that has ended, within the crediting period and with an inspection of every farm |

## Limitations

- One validated project covers at most 10 years. After that the baseline must be reassessed (section 5.7) in a new project document. From 2027 the VCS Program uses periods of 5 years for livestock projects, so choose the dates accordingly.
- The policy cannot recognise a second document for the same project. The registry must not register both for the same years.
- The policy checks that values are complete, consistent and physically possible. Whether a value is right (for example the reductions of appendix 1, B_0, an emission factor or the climate data) is for the VVB to verify against the sources entered in the project.
- A result is stored as *Issued* before the token is minted. If a mint fails, it must be retried in Guardian.

## Build and test

Node.js 22 or later, no dependencies. The build is reproducible: the same source gives the same file.

```bash
node build-policy.mjs                       # writes ACM0010.policy
node --test test/*.test.mjs                 # unit, reference, schema, JSON-LD, workflow and package tests
python3 test/reference/record.py            # calculates test/reference/cases.json again in Python
GUARDIAN_HOME=... node test/guardian/flow.mjs # the whole workflow in the policy engine of Guardian
```

The last test needs a checkout of this repository with installed dependencies and the packages `interfaces`, `common`, `hedera`, `policy-service` and `guardian-service` compiled with `tsc`. It imports the policy with the importer of Guardian and runs registration, validation, monitoring, verification and issuance in its policy engine. The database and the transport are replaced by memory, so it needs no services; it does not test the screens or the Hedera network.

| Path | Content |
| --- | --- |
| `src/logic/math.mjs` | Formulas of the math blocks |
| `src/logic/core.js` | Calculation library; the project and the report use the same functions |
| `src/logic/entries.mjs`, `hub-*.js` | Scripts of the calculation blocks and of the Verra Project Hub mapping (`dataTransformationAddon`) |
| `src/schemas/definitions.mjs` | All fields of the project, report and results |
| `src/tools`, `src/templates` | Schema compiler, workflow, package writer and program templates |
| `test/reference` | Second implementation in Python and its recorded cases |
| `test/guardian` | Workflow test in the policy engine of Guardian |
