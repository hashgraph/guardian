# CLEAR — Comprehensive Lowered Emission Assessment and Reporting methodology for cooking energy transitions (revised August 2025)

## Table of contents

<!-- TOC -->

- [What this is](#what-this-is)
- [What's in this folder](#whats-in-this-folder)
- [CLEAR in plain English](#clear-in-plain-english)
- [How the policy calculates](#how-the-policy-calculates)
- [Method options](#method-options)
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

A Hedera Guardian policy that implements the **Comprehensive Lowered Emission
Assessment and Reporting (CLEAR) Methodology for Cooking Energy Transitions**,
developed by the **Clean Cooking and Climate Consortium (4C)** in collaboration
with Atmosphere Alternative, in its **August 2025 revision**, which includes the
downward adjustment for Article 6.4 crediting.

The policy reuses the workflow of the library's Gold Standard MECD v2.0 policy —
accounts, project design, emission reduction document, VVB validation and
verification reports, registry approvals, mint — with CLEAR's own schemas,
calculation and VVB reports.

## What's in this folder

```text
Candidate 1/
├── CLEAR-Aug2025.policy      ← import this into Guardian (built and tested on 3.8.0)
├── readme.md                 ← you are here
├── guide.md                  ← step-by-step walkthrough of a dry run, with screenshots
├── images/                   ← the guide's screenshots
├── methodology-notes.md      ← how the policy reads CLEAR where its text allows more than one reading
├── test-curls/               ← sanitised cURL requests: a project design and seven emission reduction documents
│   └── readme.md
└── test-fixtures/            ← seven hand-worked test cases and a Node helper that runs them without Guardian
    ├── *.json
    ├── run-fixture.js
    └── readme.md
```

## CLEAR in plain English

A clean cooking project replaces cooking on open fires or inefficient stoves
with cleaner technology — LPG, electric, biogas, improved biomass stoves — and
earns credits for the emissions avoided.

CLEAR counts emission reductions as **baseline emissions minus project
emissions, adjusted for leakage**. Both sides count how much fuel is burned,
whether the wood is harvested non-renewably (fNRB), and the upstream emissions
of getting each fuel to the kitchen. CLEAR asks for direct, in-situ
measurement of fuel or energy use; stove usage alone is not enough.

It has two kinds of project:

- **CTEC** (continuously tracked energy consumption) — energy is tracked on
  every project stove in every household, by meters or fuel sales records. The
  baseline is either back-calculated from the tracked energy and the specific
  consumption of baseline and project stoves, or taken from a baseline
  kitchen performance test (KPT). The **downward adjustment** applies to the
  back-calculation option.
- **Non-CTEC** — energy is measured at a subset of households with a project
  KPT. The baseline is a baseline KPT or CLEAR's conservative global default,
  and the result is adjusted for the Hawthorne effect, either measured by usage
  monitoring or as a flat 75%.

## How the policy calculates

| What | CLEAR | Where in the policy |
|---|---|---|
| Energy from fuel quantities | Eq. 1 | Applied before data entry: every energy field is in TJ |
| CTEC: back-calculated baseline | Eq. 2, 3, 27 | `pp_er_calcs` — custom logic block on the emission reduction document |
| CTEC: tracked project emissions and electricity | Eq. 7–11, 28 | `pp_er_calcs` |
| CTEC: KPT option | Eq. 12–15, 29, 30 | `pp_er_calcs` |
| Downward adjustment, first and later crediting years | Eq. 4–6 | `pp_er_calcs` |
| Non-CTEC: baseline and project emissions | Eq. 17–24, 27, 28 | `pp_er_calcs` |
| Non-CTEC: Hawthorne adjustment | Eq. 25, 26 | `pp_er_calcs` |
| Emission reductions ER_y, after leakage | Eq. 16 | `pp_er_calcs` |

A validator (`pp_er_validator`) checks the document's schema and owner before
the calculation runs. The calculation refuses a document instead of guessing:
a value an applicable equation needs is missing, a share lies outside 0–1, the
options do not fit together (the downward adjustment outside the CTEC
back-calculation option, off-grid electricity without its sources, not exactly
one project technology among the project fuels), or a downward-adjustment year
comes after the second while Eq. 6's reading is open.

Where CLEAR's text allows more than one reading (Eq. 6's year factor, fNRB in
the project sums, and four smaller points), the reading the policy uses is in
[`methodology-notes.md`](methodology-notes.md).

## Method options

| Option | Values | What it selects |
|---|---|---|
| `project_type` | ctec, non_ctec | CTEC (energy tracked continuously on all project stoves) or non-CTEC |
| `ctec_baseline` | back_calculation, kpt | CTEC baseline: back-calculated from specific consumption, or a baseline KPT |
| `ctec_project` | tracked, kpt | CTEC project emissions: tracked energy, or a project KPT |
| `electricity` | none, grid, offgrid, both | Electricity used by project stoves |
| `downward_adjustment` | not_required, required | The downward adjustment (Article 6.4), CTEC back-calculation only |
| `non_ctec_baseline` | kpt, global_default | Non-CTEC baseline energy: a baseline KPT, or the section 9 global default |
| `hawthorne` | usage_monitoring, kpt_and_survey_only | Non-CTEC Hawthorne adjustment: measured by usage monitoring, or the flat 75% |

Fields an option does not use are hidden on the forms.

## Roles

- **Standard Registry** — owns the policy, approves accounts, project designs,
  emission reduction documents and VVB reports, and mints.
- **VVB** — reviews the project design and the emission reduction document,
  and files the validation and verification reports.
- **Project Proponent** — submits the project design and the emission
  reduction documents, assigns a VVB, and receives the credits.

## Workflow at a glance

1. The **proponent and the VVB register accounts**; the registry approves both.
2. The **proponent submits the project design** (method options and the 20
   applicability conditions; `validate_project_applicability` refuses a design
   with any condition unconfirmed) and an **emission reduction document** for a
   monitoring period; `pp_er_validator` and `pp_er_calcs` run on the document.
3. The **proponent assigns both to a VVB**, which approves them and files a
   **validation report**.
4. The **registry approves** the project design, the emission reduction
   document and the validation report.
5. The **VVB files a verification report** for the monitoring period. When the
   **registry approves it**, `admin_mint_check` first confirms that the project
   and period have a Registry-approved emission reduction document whose ER_y
   comes to at least one VER, and that no other verification report for them is
   approved already. Only then is the report marked approved, and
   `admin_mint_amount` **mints** that ER_y, rounded down, to the project's
   proponent.

## Important schemas

| Schema | What it holds |
|---|---|
| CLEAR Project Design | Project details, the seven method options, and the 20 applicability conditions, all of which must be confirmed |
| CLEAR Emission Reduction | One monitoring period's inputs — baseline fuels, project fuels, off-grid sources, household and electricity data — and the calculated BE_y, PE_y and ER_y |
| CLEAR Baseline Fuel, CLEAR Project Fuel, CLEAR Off-grid Source | Table rows of the emission reduction document |
| CLEAR Validation Report, CLEAR Verification Report | The VVB's reports, with findings tables; the verification report carries the VVB's `verified_emission_reductions` and, once the registry approves it, `ver_issuable`, the mint amount |
| Project Proponent / VVB Account Registration | Onboarding (from the MECD policy) |

Every quantity carries its unit; shares are fractions from 0 to 1.

## Token

**VER** — non-fungible, 0 decimals: one token per whole tCO2e. Minted to the
project's proponent when the registry approves a verification report. The
amount is always the calculated one: `admin_mint_amount` finds the
Registry-approved emission reduction document for the report's project and
monitoring period and writes its ER_y, rounded down, to `ver_issuable`, which
the mint reads. With no such document, two that disagree, or an ER_y under one
VER, `admin_mint_check` stops the approval before the report is marked approved,
and nothing is minted. Each project and monitoring period is minted once: the
approval of a second verification report for them is refused the same way. The
VVB's `verified_emission_reductions` stays on the report as their statement.

## Importing the policy

Import `CLEAR-Aug2025.policy` from file into Guardian (built and tested on
3.8.0), then publish it as the Standard Registry. The file is an export of the
tested policy in dry-run mode; it has not been published.

[`guide.md`](guide.md) walks through the policy step by step, with screenshots
from a dry run.

## Testing

### Test cases

Seven synthetic test cases, worked by hand from the equations, cover both CTEC
baseline options, the downward adjustment in its first and second crediting
year, grid and off-grid electricity for CTEC and non-CTEC projects (Eq. 11
included), the global default baseline, and both Hawthorne options. See [`test-fixtures/readme.md`](test-fixtures/readme.md).

| Case | Options | BE_y (tCO2e) | PE_y (tCO2e) | ER_y (tCO2e) |
|---|---|---:|---:|---:|
| `ctec-back-calculation-lpg` | project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=none, downward_adjustment=not_required | 344.4800 | 142.5400 | 191.8430 |
| `ctec-downward-adjustment-year-1` | project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=none, downward_adjustment=required | 344.4800 | 142.5400 | 159.1174 |
| `ctec-downward-adjustment-year-2` | project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=none, downward_adjustment=required | 344.4800 | 142.5400 | 156.1721 |
| `ctec-kpt-grid-electric` | project_type=ctec, ctec_baseline=kpt, ctec_project=kpt, electricity=grid, downward_adjustment=not_required | 775.0800 | 543.9049 | 226.5516 |
| `ctec-tracked-offgrid-electric` | project_type=ctec, ctec_baseline=back_calculation, ctec_project=tracked, electricity=offgrid, downward_adjustment=not_required | 620.0640 | 100.0000 | 494.0608 |
| `non-ctec-electric-survey-only` | project_type=non_ctec, non_ctec_baseline=global_default, hawthorne=kpt_and_survey_only, electricity=both | 14.4857 | 4.4610 | 9.0223 |
| `non-ctec-kpt-hawthorne` | project_type=non_ctec, non_ctec_baseline=kpt, hawthorne=usage_monitoring, electricity=none | 2,325.2400 | 1,550.1600 | 775.0800 |

The cases are synthetic. BE_y is before the downward adjustment where it applies.

### What was checked

- **Calculation**: on all seven cases the custom logic block agrees with an
  independent Python implementation of the equations, and with the
  hand-worked values.
- **In Guardian**: all seven cases sent through the emission reduction form of
  the policy in dry-run mode on Guardian 3.8.0 gave the hand-worked values.
- **Dry run, accounts to mint**: the project design form refused a design with
  one applicability condition unconfirmed; the VVB approved the complete project
  design and the emission reduction document and filed a validation report; the
  registry approved all three; the VVB filed a verification report typing 150
  VERs, and the registry's approval minted 191 VER tokens to the proponent, the
  first case's calculated ER_y of 191.843 rounded down, not the typed figure (20
  mint and 20 transfer transactions).
- **Refused approvals**: the registry's approval of a second verification report
  for the same project and period, and of a report for a period with no approved
  emission reduction document, stopped before either report was marked approved;
  nothing more was minted.

## Known gaps and open decisions

- **Eq. 6** as printed multiplies by the year difference; the text asks for a
  1% annual reduction. The policy refuses downward-adjustment years after the
  second until the reading is settled.
- **A refused approval shows no reason on screen.** Guardian 3.8.0 keeps the
  report waiting and writes the reason to the policy service's log; the registry
  then rejects the report.
- **Six open points in all** — see [`methodology-notes.md`](methodology-notes.md).
- **Synthetic test data.** No real project has gone through the policy yet.

## References

- [CLEAR methodology, revised August 2025 (PDF)](https://cleancooking.org/wp-content/uploads/2025/12/CLEAR-methodology-Aug2025-DA-included.pdf)
- [Hedera Guardian documentation](https://docs.hedera.com/guardian/)
