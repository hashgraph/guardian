# VM0032 — Adoption of Sustainable Grasslands through Adjustment of Fire and Grazing, v1.0

## Table of contents

<!-- TOC -->

- [What this is](#what-this-is)
- [What's in this folder](#whats-in-this-folder)
- [Grassland projects in plain English](#grassland-projects-in-plain-english)
- [How the policy calculates](#how-the-policy-calculates)
- [Method options](#method-options)
- [Checks built into the forms](#checks-built-into-the-forms)
- [Roles](#roles)
- [Workflow at a glance](#workflow-at-a-glance)
- [Important schemas](#important-schemas)
- [Token](#token)
- [Importing the policy](#importing-the-policy)
- [Testing](#testing)
- [Known gaps and open decisions](#known-gaps-and-open-decisions)
- [References](#references)

<!-- /TOC -->

## What this is

A Hedera Guardian policy that implements Verra's **VM0032 Methodology for the
Adoption of Sustainable Grasslands through Adjustment of Fire and Grazing,
v1.0** (16 July 2015, sectoral scope 14), developed by Soils for the Future in
partnership with The Nature Conservancy and Fauna & Flora International, as
amended by Verra's **Errata and Clarifications of 1 April 2019** and
**Corrections of 16 October 2025**.

The policy takes a grassland project from listing to VCU issuance on the Verra
VCS workflow of the library's VM0047 ARR policy: project description → registry
listing → VVB validation → monitoring report → VVB verification → mint. Every
step is a verifiable credential anchored to a Hedera Consensus Service topic.

The calculation is split between Guardian **math blocks**, whose formulas can be
read in the policy editor, and one **custom logic block** for the parts a math
block cannot express (per-station soil carbon, per-stratum burning, the
uncertainty routes). Both were checked against an independent implementation of
the equations on four hand-worked test cases.

## What's in this folder

```text
Candidate 1/
├── VM0032-v1.0.policy        ← import this into Guardian (built and tested on 3.8.0)
├── readme.md                 ← you are here
├── guide.md                  ← step-by-step walkthrough of a dry run, with screenshots
├── images/                   ← the guide's screenshots
├── methodology-notes.md      ← how the policy reads VM0032 where its text allows more than one reading
├── test-curls/               ← sanitised cURL requests: a project and its monitoring report per test case
│   └── readme.md
└── test-fixtures/            ← four hand-worked test cases and a Node helper that runs them without Guardian
    ├── *.json
    ├── run-fixture.js
    └── readme.md
```

## Grassland projects in plain English

Grasslands store most of their carbon in the soil. Where grazing is too heavy or
fires come too often, soil organic carbon (SOC) is lost year after year, and the
livestock and the burning themselves emit methane.

VM0032 credits projects that change how land is grazed or burned:

- **Grazing** — the number and type of animals, and how they are grouped and
  moved (continuous, planned rotational, bunched herd rotation, resting land so
  vegetation recovers).
- **Fire** — how often, when and how intensely land burns, for example shifting
  late-season fires to early season, or burning every five years instead of
  every other year. A single burn to turn shrubland back into grassland is
  allowed if the soil carbon gained outweighs the woody biomass lost and the
  extra methane and nitrous oxide.
- **Restoration** — seeding legumes or perennial grasses, without tilling the
  soil.

Credits are the soil carbon gained plus the livestock and burning emissions
avoided, minus leakage (livestock moved elsewhere, or less meat and milk on the
market) and minus a deduction where uncertainty is high.

## How the policy calculates

| What | VM0032 | Where in the policy |
|---|---|---|
| Baseline livestock methane BEM and its uncertainty UBEM | Eq. 1, Eq. 2 as corrected by the 2019 errata, Eq. 26–29, Table 4 | `vm0032_baseline_math` — math block on the Project Description |
| Baseline burning BEBB; project livestock and burning PEM_t, PEBB_t | Eq. 3, 8, 9, 10 | `calculate_report_fields` — custom logic block on the Monitoring Report |
| Soil carbon removals PRS_t — measured or modeled | Eq. 4–7, 11–14 | `calculate_report_fields` |
| Woody plants PERWP_t | Eq. 15 | `calculate_report_fields` |
| Leakage LE_t — displaced livestock, market leakage from VMD0033, the negligibility test | Eq. 16–18 | `calculate_report_fields` |
| Net emission reductions PER_t and net carbon stock change NCCS_t | Eq. 19, 20 | `calculate_report_fields` |
| Total uncertainty UT_t — Monte Carlo or error propagation | Eq. 22–52 | `calculate_report_fields` |
| R_t, the deduction above 30% uncertainty, R_Y and the VCU amount | Eq. 21, 53, 54 | `vm0032_crediting_math` — math block on the Monitoring Report |
| AFOLU buffer credits: the non-permanence risk rating times the net change in carbon stocks | VCS Standard (AFOLU non-permanence) | `vm0032_crediting_math` |

The report calculation reads the validated Project Description, so the method
options and baseline data are entered once, on the project. The mint reads
`vcu_issuable`: R_Y rounded down to whole VCUs, all of it. Each monitoring report
also records the project's non-permanence risk rating (`buffer_pct`, from the
AFOLU Non-Permanence Risk Tool) and reports `buffer_credits`, the rating times
the net change in carbon stocks (the sum of the positive NCCS_t): the registry
holds the buffer, so **nothing is withheld in the policy**.

Where VM0032's text allows more than one reading (Eq. 19's printed sign, SOC%
units, the 15% vs 30% deduction threshold, and 22 smaller points), the reading
the policy uses is listed in [`methodology-notes.md`](methodology-notes.md).

## Method options

Six options on the Project Description select VM0032's routes. Fields a route
does not use are hidden on the project form.

| Option | Values | What it selects |
|---|---|---|
| `soc_approach` | measured, modeled | Soil carbon measured at sampling stations (Eq. 4, 11, 12) or modeled with a tested soil carbon model (Eq. 5–7, 13, 14). VT0014 digital soil mapping is allowed only with the measured approach (2025 correction). |
| `fire_change` | none, decrease, increase | How the project changes fire (sections 8.1.3.2, 8.2.2, 8.2.4). |
| `biomass_burning` | excluded, calculated | Burning emissions left out (BEBB = PEBB = 0, only where fire is unchanged or reduced) or calculated (Eq. 3, 9, 10). |
| `woody_biomass` | excluded, monitored | Existing woody plants left out (PERWP = 0, only where fire management does not change) or monitored (Eq. 15). |
| `livestock_reduction` | no, yes | Whether the project reduces livestock numbers; if so, market leakage comes from VMD0033 (section 8.3.1.2). |
| `uncertainty_route` | monte_carlo, error_propagation | Total uncertainty by Monte Carlo (Eq. 22, 51) or by weighting by magnitude (Eq. 23, 52). |

## Checks built into the forms

- **Project form** (`validate_project_applicability`): refuses a project unless
  all 19 applicability conditions are confirmed and, on the modeled approach,
  the model's R² is above 0.80 and its 95% confidence interval is under 20%
  (section 6, errata 2 and 4).
- **Report form** (`validate_report_project`): refuses a report unless it refers
  to one of the proponent's own validated projects and carries that project's ID.
- **Report calculation**: stops with a `VM0032: …` message, and produces no
  calculated report, on fewer than four baseline censuses per animal category
  (erratum 3), VT0014 with the modeled approach, option combinations VM0032
  rules out (more fire needs burning calculated and woody plants monitored), a
  one-year monitoring period on the error-propagation route (Eq. 37, 39 and 40
  divide by (Y − 1)^½), a missing or repeated row for a monitoring year, or any
  value that would make a result undefined.

## Roles

- **Verra (Standard Registry)** — owns the policy, approves VVBs, adds projects
  to the pipeline and mints VCUs on verified reports.
- **VVB** — registers, validates project descriptions and verifies monitoring
  reports.
- **Project Proponent** — submits the project description and monitoring
  reports, assigns a VVB and receives the VCUs.

## Workflow at a glance

1. A **VVB registers**; the registry approves it.
2. The **proponent submits the Project Description**. The form checks
   applicability, and the baseline math block works out BEM and UBEM.
3. The **registry adds the project** to the pipeline.
4. The **proponent assigns a VVB**, which **validates** the project.
5. The **proponent submits a monitoring report** on the validated project. The
   project ID is preset; the rest is monitoring data.
6. The report form checks the project; `calculate_report_fields` works out each
   year's components from the report and the validated project; the result is
   published (`report_calc`); `vm0032_crediting_math` applies Eq. 21, 53 and 54.
7. The **VVB verifies** the report and the **registry mints** `vcu_issuable`
   VCUs to the proponent.

The trust chain of a minted report runs: minted report → verified report →
calculation (`report_calc`) → report form → project.

## Important schemas

| Schema | What it holds |
|---|---|
| VM0032 Project Description | Project details, the six method options, the 19 applicability confirmations, baseline data, and the baseline math block's results (BEM, UBEM and per-category values). |
| VM0032 Monitoring Report | The monitoring period's data and every calculated result: per animal category, stratum, station and year, then R_Y and `vcu_issuable`. |
| Baseline tables on the project | Animal Category, Census, Stratum, Station, Baseline Fire Year, Station Baseline Year, Model Test |
| Monitoring tables on the report | Animal Year, Stratum Year, Station Monitoring, Station Year, Stratum Model Runs |
| Result tables on the report | Animal Result, Stratum Result, Station Result, Year Result |
| VVB | VVB registration (from the template) |

Every list is a flat table whose rows hold no lists, linked by category, stratum
and station. Every quantity carries its unit, and its description cites the
VM0032 equation or section it comes from.

## Token

**VCU** — the template's non-fungible token with 0 decimals: one token per whole
tCO2e. Minted to the proponent's Hedera account when the registry approves a
verified report; the amount is the report's `vcu_issuable`.

The token has KYC enabled, as in the template. On a published policy, the
Standard Registry grants KYC to each proponent's account on Guardian's Tokens
page before that proponent's first mint. A dry run does not need this step.

## Importing the policy

Import `VM0032-v1.0.policy` from file into Guardian (built and tested on 3.8.0),
then publish it as the Standard Registry. The file is an export of the tested
policy in dry-run mode; it has not been published.

[`guide.md`](guide.md) walks through the policy step by step, with screenshots
from a dry run.

## Testing

### Test cases

Four synthetic test cases, worked by hand from the equations, cover both soil
carbon approaches, all three fire options, both uncertainty routes, leakage, and
the deduction above 30% uncertainty. See
[`test-fixtures/readme.md`](test-fixtures/readme.md).

| Case | Soil carbon | Fire | Burning / woody plants | Livestock cut | Uncertainty | Years | R_Y (tCO2e) | VCUs |
|---|---|---|---|---|---|---:|---:|---:|
| `measured-fire-decrease-two-strata` | measured | decrease | calculated / monitored | no | error propagation | 2 | 10,608.8858 | 10608 |
| `measured-grazing-livestock-cut` | measured | none | excluded / excluded | yes | error propagation | 2 | 4,008.7059 | 4008 |
| `measured-uncertainty-deduction` | measured | none | excluded / excluded | no | monte carlo | 1 | 390.0343 | 390 |
| `modeled-fire-increase-monte-carlo` | modeled | increase | calculated / monitored | no | monte carlo | 1 | 2,860.5348 | 2860 |

VCUs are R_Y rounded down (`vcu_issuable`), all minted. Each case records a 20% non-permanence risk rating, and `run-fixture.js` prints the buffer credits it reports. The cases are synthetic.

### What was checked

- **Report calculation**: on all four cases the custom logic block's yearly
  components agree with an independent Python implementation of the equations
  to 1e-6, and with the hand-worked values.
- **Math blocks**: both expressions, run in Guardian 3.8.0's own math engine,
  give the same results as the independent implementation on all four cases.
- **Dry run** on Guardian 3.8.0: the project form refused an unconfirmed
  applicability condition and a modeled project with R² = 0.75; the report form
  refused a report on a project not yet validated; five projects and reports
  (the four cases and the grazing case at 20 ha) were calculated by Guardian
  equal to the independent implementation, value by value; the registry minted
  140 VCUs for the 20 ha project (14 mint and 14 transfer transactions), and its
  trust chain is complete.

## Known gaps and open decisions

- **AFOLU buffer: reported, not withheld.** The policy mints all of
  `vcu_issuable` and reports `buffer_credits` for the registry. It applies the
  rating to the carbon-stock change only, as the VCS Standard (v4.2–v4.7) says;
  Verra's Registration and Issuance Process v5.0 words the base as reductions
  and removals "generated through carbon sinks", which is worth confirming.
- **25 points where VM0032's text allows more than one reading**, two of them
  material: Eq. 19 as printed makes emission reductions lower R_t, and the
  section 9 boxes give SOC% as a proportion while Eq. 4 and 12 need a percent
  for tC/ha. The policy's readings are in
  [`methodology-notes.md`](methodology-notes.md); they want confirmation from
  Verra or the methodology developer before real issuance.
- **VVB reports.** As in the template, the VVB validates and verifies with
  approve buttons; there are no separate validation and verification report
  forms.
- **Synthetic test data.** No real project has gone through the policy yet.

## References

- [VM0032 on Verra's site](https://verra.org/methodologies/vm0032-methodology-for-the-adoption-of-sustainable-grasslands-through-adjustment-of-fire-and-grazing-v1-0/) — the methodology, the 2019 errata and the 2025 corrections
- [Hedera Guardian documentation](https://docs.hedera.com/guardian/)
