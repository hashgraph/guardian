# Gold Standard – Reduced Emissions from Cooking and Heating (RECH) v5.0

Guardian policy for the Gold Standard for the Global Goals methodology **GS4GG PAA M400-08, "Reduced Emissions from Cooking and Heating (RECH)", Version 5.0** (published 05/05/2026; formerly TPDDTEC), with three Gold Standard methodology tools built in: **Tool 05 – Downward Adjustment Factor Determination** (MT400-05, V1.0), **Tool 06 – Common Practice Analysis** (MT400-06, V1.0) and the optional **Tool 07 – D-SMART** (MT400-07, V1.0).

Status: **candidate**. The bundle passes Guardian's policy validator, its calculations are verified against three independent implementations, and the whole workflow has been run in Guardian 3.8.0 on a local Hedera network, as a dry run and as a published policy, and checked in the web interface. It is published on Hedera testnet (see [Importing the policy](#importing-the-policy)), not on mainnet. See [Verification](#verification) and [Known limitations](#known-limitations).

## Contents

- [What is in this folder](#what-is-in-this-folder)
- [The methodology in brief](#the-methodology-in-brief)
- [How emission reductions are calculated](#how-emission-reductions-are-calculated)
- [Roles](#roles)
- [Workflow](#workflow)
- [Schemas](#schemas)
- [Token](#token)
- [Importing the policy](#importing-the-policy)
- [Step by step](#step-by-step)
- [Screenshots](#screenshots)
- [Test data](#test-data)
- [Verification](#verification)
- [Differences from TPDDTEC v4.0](#differences-from-tpddtec-v40)
- [Known limitations](#known-limitations)
- [References](#references)

## What is in this folder

```
RECH v5.0/
├── RECH-v5.0.policy                         ← import this into Guardian
├── RECH-v5.0-schemas.xlsx                   ← all schemas in Guardian's Excel schema format
├── RECH-v5.0-reference-calculation.xlsx     ← spreadsheet implementation of Eq. 1–24 and Tools 05, 06 and 07 for the test cases
├── policy.yml                               ← Methodology Library manifest
├── readme.md
├── calculation/                             ← the scripts embedded in the policy, readable
│   ├── calculate_project_fields.js          ← design document: checks and ex-ante estimate
│   ├── calculate_report_fields.js           ← monitoring report: Eq. 1–24 and Tool 07
│   ├── find_mint_by_vintage.js              ← issuance: checks and issuance record of one vintage
│   ├── set_issuance_recipient.js            ← issuance: the owner of the report receives the tokens
│   └── mark_report_issued.js                ← issuance: report status "Partly issued" / "Issued"
├── screenshots/                             ← the policy in Guardian's web interface
└── test-fixtures/                           ← inputs with expected results
    ├── case-1 … case-4 (*.input.json, *.expected.json)   ← synthetic
    ├── real-1 … real-5 (*.input.json, *.expected.json)   ← built from public documents of real projects
    ├── run-fixture.js                       ← runs a script on a fixture without Guardian
    └── readme.md
```

## The methodology in brief

RECH covers technologies and practices that reduce greenhouse gas emissions from the thermal energy use of households and of residential, institutional, commercial or industrial facilities: improved biomass cookstoves, ovens, dryers, space and water heaters, heat retention cookers and solar thermal devices. It applies to **non-metered** devices; metered devices use the MECD methodology.

Fuel savings are measured in the field with Kitchen Performance Tests (KPTs): a Baseline KPT before the activity and a Project KPT every two years. Usage is surveyed every year by age cohort of the devices. Version 5.0 aligns the methodology with Paris Agreement Article 6 requirements and adds several safeguards against over-crediting:

| Safeguard | What it does | Where |
|---|---|---|
| 90/10 rule | If the sampled fuel consumption is not within ±10% at 90% confidence, the lower bound of the one-sided 90% confidence interval is used for the baseline and the upper bound for the activity | Sections 7.4.2, 8.2.4 |
| Per-capita cap | Baseline consumption is limited to 1.25 t of fuelwood or 0.40 t of charcoal per person per year; a baseline with a secondary fuel is compared with the charcoal value in useful-energy terms. For space heating the developer may ask that the cap is not applied, with a justification and subject to the approval of the VVB | Section 7.4.2.3, Eq. 4 |
| Use period | A technology used for part of the year (a heating season) may declare its days of use; no technology-days are credited outside them. Needs a justification and the approval of the VVB | ICS 19, Annex 2 A2.3.6 |
| Suppressed demand discount | A Minimum Service Level baseline is reduced by 5% | Eq. 6 |
| Downward Adjustment Factor | The baseline is reduced each year by the factor of GS4GG Tool 05 for the host country, which the policy takes from the tool's table | Eq. 9, Tool 05 |
| Hawthorne effect index | Emission reductions are multiplied by 0.90 (2026–27), 0.85 (2028–29) or 0.75 (from 2030) unless usage is measured by sensors | Table 9, Eq. 22–24 |
| Embodied emissions | 0.017 tCO2e per device is deducted as leakage | Section 9.2 |
| Market leakage | 2% of the reductions unless shown to be negligible or assessed in detail | Section 9.3 |
| Usage rate cap | Claimable usage is capped at 75% or 90% depending on the monitoring level; no cap with the digital monitoring of Tool 07 | ICS 22 |

**Tool 07 D-SMART** is an optional add-on that replaces manual KPT logging and usage surveys with data-logging scales, a digital sales database and Continuous Stove Monitors. It supplies the fuel consumption, usage rate and technology-days to the same equations and, under its full application, removes the Hawthorne deduction.

## How emission reductions are calculated

For each pair of a baseline scenario *b* and an activity scenario *p*, each fuel, and each vintage (calendar year) of the monitoring period:

```
baseline fuel per household-day (B-KPT, default or Minimum Service Level)
      │  90/10 rule on all fuels together → lower bound          Eq. 2–3
      │  consistency check: household size, fuel prevalence      Sec. 7.3.2
      │  per-capita cap                                          Eq. 4
      ▼
P_b,adj  × NCV × (EF_CO2 × fNRB + EF_non-CO2)  × technology-days N × usage rate U
      ▼
BE_unc   uncertainty-adjusted baseline emissions                 Eq. 8
      │  × (1 − DAF)                                             Eq. 9
      ▼
BE       crediting baseline = MIN(BE_adj, BAU)                   Eq. 10–11

activity fuel per household-day (P-KPT, all stoves in the household)
      │  90/10 rule on all fuels together → upper bound          Eq. 14–15
      ▼
AE       activity emissions                                      Eq. 16

ER = (BE − AE) × HE_ind − (LE_embodied + LE_market)              Eq. 17–22
```

A monitoring report can cover several calendar years. It holds one row per vintage (`vintages`) with every step of that year: `be_unadj_t`, `be_unc_t`, `be_adj_t`, `bau_t`, `be_t`, `delta_t`, `ae_unadj_t`, `ae_t`, `le_embodied_t`, `le_market_t`, `le_t`, `he_ind`, `er_t` and `er_issuable`, as Section 7.7.1 requires, and the totals of the period (`be_unadj_y` … `er_y`, `er_y_issuable`). Each script also returns the adjustments it applied (`calculation_notes`), points for the VVB (`calculation_warnings`) and blocking problems (`calculation_errors`). Nothing can be issued while a blocking problem remains.

**Tool 05.** The host country is chosen from the 199 countries of Table 3 of Tool 05. For each vintage the calculation applies the default Downward Adjustment Factor of that country for 2026 to 2030 and shows it on the vintage row with its basis (`daf_tool05`, `daf_applied`, `daf_basis`). No factor is applied to a vintage before 2026. A higher factor may be entered; a lower one is a blocking error. For a vintage after 2030 the factor of the next version of the tool has to be entered. A country that is not in the table takes the Absolute DAF Floor of 1.25%.

**Tool 06.** The section *Demonstration of additionality* of the design document holds the common practice analysis as a Tool 06 document. The calculation applies the parameters RECH prescribes (Section 6.7): stock-based approach, count-based indicator, data not older than five years and a threshold of 25%.

Where the methodology text is open (how the 90/10 rule is applied, the consistency check, the cap for mixed baselines, the Option B default, fossil fuels, statistics), the rules were decided with the methodology developer; each is described in the comments of the calculation scripts (`calculation/`).

The full mapping of equations and parameters to schema fields is in the `docs/` folder of https://github.com/Climate-Solutions/RECH_v5-Tool7: `equation-map.md`, `parameter-map.md` and `data-dictionary.md`.

## Roles

| Role | Who | Does |
|---|---|---|
| Standard Registry (policy owner) | Gold Standard | Approves VVBs, lists and approves design documents, approves verified monitoring reports, issues GSVERs |
| Project_Proponent | Activity developer or Coordinating/Managing Entity | Submits design documents and monitoring reports, assigns the VVB |
| VVB | Validation and Verification Body | Registers, validates design documents, verifies monitoring reports |
| Technical Advisory Committee, NGO Supporters | Reviewers | Read design documents and monitoring reports and add comments |

## Workflow

The workflow is derived from the Gold Standard TPDDTEC v4.0.1 policy in the Guardian Methodology Library, the methodology that RECH V5.0 supersedes. Approval by the Standard, issuance and the trust chain were corrected after a run on a live Guardian instance; see [Differences from TPDDTEC v4.0](#differences-from-tpddtec-v40).

1. The **VVB** registers; **Gold Standard** approves the registration.
2. The **Project Proponent** submits a design document (PDD or VPA-DD). The script checks applicability and additionality and calculates the ex-ante estimate. Status: *Waiting to be Listed*.
3. **Gold Standard** lists the activity. Status: *Waiting for Validation*.
4. The **Project Proponent** assigns a VVB.
5. The **VVB** validates or rejects. A validated document is re-issued under the VVB's signature. Status: *Validated*.
6. **Gold Standard** approves or rejects the validated design document, which is re-issued under its signature. Status: *Approved*.
7. The **Project Proponent** adds a monitoring report from the approved design document. The form is pre-filled with the registered scenario pairs and options. The report covers one or several calendar years, with one row per vintage; the script calculates the emission reductions of each vintage. Status: *Waiting for Verification*.
8. The **VVB** verifies or rejects the monitoring report. Status: *Verified*.
9. **Gold Standard** approves or rejects the verified report, which is re-issued under its signature. Status: *Approved*.
10. **Gold Standard** chooses *Issue* on the approved report and enters the vintage year to issue. The script refuses the issuance if the report has no such vintage, if that vintage was already issued, or if the report has blocking errors or no issuable emission reductions for it. Otherwise an issuance record (vintage, part of the monitoring period, quantity) is signed and published, the mint block issues that quantity of GSVERs to the Project Proponent, and the report's status becomes *Partly issued*, or *Issued* once every vintage has been issued.
11. Every issued token links back through the trust chain to its issuance record, the approved monitoring report, the verification, the calculated and the submitted report, the approved, validated, calculated and submitted design document, and the VVB's approval.

**Review and revision.** Reviewers raise their findings (CARs, CLs) in Guardian's *Discussions*: the speech-bubble button next to *View Document* in every grid opens the discussions of a document, which can be tied to a field, kept to some roles or users, and carry attachments. The button is not shown in a dry run. A document the VVB or Gold Standard rejects shows *Revise* in the Project Proponent's grid: the form opens pre-filled with the rejected document, and the correction is recalculated and saved as a new version that refers to the rejected one. The rejected version is marked *Revised* and is no longer listed; the VVB keeps its rejection record. Discussions stay on the version they were written on: the VVB answers on the revision in a new discussion and can link the earlier one under *Related documents*. A revised design document returns to *Waiting for Validation*, and the Project Proponent assigns the VVB again; a revised monitoring report returns to *Waiting for Verification*. The calculation records in every monitoring report the identifier of its registered design document (the one it was added to, or the one of the report a revision replaces), so a revision stays attached to its activity in the filters and the trust chain.

```mermaid
flowchart TD
    V1[VVB registers] --> G1[Gold Standard approves the VVB]
    P1[Project Proponent submits the design document] --> C1[[Script: applicability, additionality, ex-ante estimate]]
    C1 --> G2[Gold Standard lists the activity]
    G2 --> P2[Project Proponent assigns the VVB]
    G1 --> P2
    P2 --> V2{VVB validates}
    V2 -- rejected --> R1[Project Proponent revises: pre-filled, new version]
    R1 --> P2
    V2 -- validated --> G3{Gold Standard approves}
    G3 -- rejected --> R1
    G3 -- approved --> P3[Project Proponent adds a monitoring report for one vintage]
    P3 --> C2[[Script: Eq. 1 to 24 and Tool 07]]
    C2 --> V3{VVB verifies}
    V3 -- rejected --> R2[Project Proponent revises: pre-filled, new version]
    R2 --> C2
    V3 -- verified --> G4{Gold Standard approves}
    G4 -- rejected --> R2
    G4 -- approved --> G5[Gold Standard selects a vintage to issue]
    G5 --> C3{{Script: vintage in the report, valid, not yet issued}}
    C3 -- refused --> G5
    C3 -- accepted --> R[Issuance record of the vintage, signed by Gold Standard]
    R --> M[Mint GSVER = issuable emission reductions of the vintage, to the Project Proponent]
    M --> I{Vintages left?}
    I -- yes: Partly issued --> G5
    I -- no: Issued --> T[Trust chain]
```

## Schemas

| Schema | Type | Content |
|---|---|---|
| RECH Key Information, RECH Monitoring Report Information, RECH Hawthorne Effect and Market Leakage Options, RECH Monitoring Plan and Supporting Information, RECH Monitoring Quality Assurance and Evidence | Sub-schemas | The sections of the two main documents. Guardian's form shows each sub-schema of a document as a named section |
| RECH v5.0 Project Design Document | Credential | Key information, applicability (Section 3.2), additionality (Section 6), scenario pairs, ex-ante estimate by vintage, monitoring plan |
| RECH v5.0 Monitoring Report | Credential | Monitoring period (one or several vintages), DAF per vintage, Hawthorne and leakage options, monitored data per scenario pair and year, results |
| RECH Scenario Pair | Sub-schema | Baseline scenario, activity scenario, ex-ante forecast (design), technology-days, usage, consistency check, leakage inputs and optional Tool 07 data (monitoring) |
| RECH Baseline Scenario | Sub-schema | Baseline option A/B/C, household size, fNRB, cap category, baseline fuels |
| RECH Activity Scenario | Sub-schema | Technology, thermal efficiency, technical life, embodied emissions, activity fuels |
| RECH Fuel Consumption Line | Sub-schema | One fuel: consumption with its statistics, NCV, emission factors |
| RECH Applicability Conditions, RECH Additionality | Sub-schemas | Declarations, evidence and automatic checks |
| RECH Vintage Year: DAF and Results | Sub-schema | DAF of GS4GG Tool 05 and results of one vintage year (ex-ante in the design document, monitored in the monitoring report) |
| RECH Monitoring Data by Vintage Year | Sub-schema | Technology-days, units disseminated and results of one scenario pair in one vintage |
| RECH Usage Survey Cohort, Activity Database Batch, RECH Market Leakage Source, RECH Ex-ante Forecast Row | Sub-schemas | Repeating rows |
| Tool 06 Common Practice Analysis and its Attribute Matrix row | Sub-schemas | Common practice analysis in the additionality section of the design document (see the Tool 06 folder) |
| Tool 07 D-SMART and its five sub-schemas | Sub-schemas | Field tests, households, fuels, CSM cohorts (see the Tool 07 folder) |
| VVB Registration | Credential | VVB details |
| RECH v5.0 Issuance (Vintage) | Credential | Issuance record of one vintage: activity, part of the monitoring period and quantity issued |

`RECH-v5.0-schemas.xlsx` contains the same schemas in Guardian's Excel format. It was written by Guardian's own exporter and can be imported with *Schemas → Import → From Excel*.

## Token

**GSVER** – fungible, no decimals, one token per tCO2e. Issued to the Project Proponent, vintage by vintage, when Gold Standard issues a vintage of an approved monitoring report. The amount is `er_issuable` of that vintage: its net emission reductions rounded down to whole tonnes.

## Importing the policy

1. Log in as a Standard Registry.
2. *Policies → Import → From file*, select `RECH-v5.0.policy`.
3. Open the policy, choose *Dry Run* to try it with virtual users, or *Publish*.

<!-- publication:begin -->
The policy is published on Hedera testnet as version 1.0.0: message timestamp `1796916038.796129083`, policy topic `0.0.11821010`. To import that publication, choose *Policies → Import → From IPFS* and enter the timestamp.
<!-- publication:end -->

The policy needs Guardian 3.8.0 or later. It has no external tool dependencies: it carries the table and rules of Tool 05 and the schemas and calculations of Tools 06 and 07.

On a published policy the Standard Registry assigns the policy to each user (*Policies → Users*). Before the first issuance the Project Proponent associates the GSVER token with its account (*Tokens → Associate*) and the Standard Registry grants KYC for it.

## Step by step

**VVB** – choose the role *VVB*, fill in the registration and wait for approval. Afterwards the tabs *Projects* and *Monitoring Reports* list the documents assigned to you, with the buttons *Validate* / *Verify* and *Reject*. Raise findings in the document's discussions (speech-bubble button next to *View Document*, not shown in a dry run), and reject with a reason when the Project Proponent has to change the document: it comes back as a revised version.

**Project Proponent** – choose the role *Project_Proponent*.

1. *Projects → New design document*. Enter one scenario pair for each combination of baseline scenario and activity scenario. In each scenario add one fuel line per fuel. For wood and charcoal choose *Methodology default* and the NCV and emission factors are filled in. Under Options A and C enter the B-KPT household records (one line per household: identifier, days measured, kg of each fuel; for a household that was provided with fuel during the KPT, add `yes` and the kg provided of each fuel at the end of its line, answer the question on fuel provision with *Yes* and enter the share of households that collect fuel daily and cannot store it: its consumption is discounted by 20%, Annex 2 A2.3.2); if the B-KPT will be conducted before the first verification instead, leave them empty and enter the expected baseline consumption in each fuel line. For the activity enter the expected consumption in each fuel line. A KPT conducted in several seasons gets a season table (`dry; 245`, `wet; 120`) and the season as second value of every household line (`HH-003; wet; 4; 22.1`): the results are weighted by the days of each season, and, when every season meets 90/10 on its own, the report says whether the seasons differ significantly (Welch test) and whether the next KPT may be conducted in a single season (Annex 2, A2.3.6).
2. After listing by Gold Standard, pick the VVB in the *Assign* column.
3. After approval, use *Add Report* on the project row. A report covers one or several calendar years: add one row per year under *Vintage years* (the DAF is left empty: the calculation takes it from Tool 05 for the host country and the year) and, in each scenario pair, one row per year under *Data and results by vintage year* (technology-days, units disseminated). For each pair also enter the P-KPT household records (one line per household: identifier, days measured, kg of each fuel), from which the mean consumption and the 90/10 test are calculated, and, if the design document had none, the B-KPT records in the baseline scenario (the same records in every later report; their checksum is shown for the VVB), the commissioning batches if technology-days are computed from them, and the usage survey by age cohort and year. With Tool 07, select its application and fill in the D-SMART section instead of the usage survey.
4. Open the saved report with *View Document*. The results of each vintage are in the section *Vintage years*; the totals, the calculation notes and any errors are in the section *Other details*; the results of each scenario pair are in the pair. Fix any blocking error and resubmit.
5. If the VVB or Gold Standard rejects a design document or a report, read the findings in the document's discussions (speech-bubble button), choose *Revise* on the rejected row, correct the form, which is pre-filled with the rejected version, and submit. A revised design document needs the VVB assigned again.

**Gold Standard** – *Approve VVB*, *Project Pipeline* (List, then Approve or Reject after validation), *Monitoring Reports* (Approve or Reject after verification, then *Issue* and enter the vintage year), *Token History* and *Trust Chain*. A report with vintages left to issue is listed as *Partly issued* and keeps the *Issue* action; once all are issued it is listed as *Issued*. A vintage cannot be issued twice.

## Screenshots

Taken in Guardian 3.8.0 with the published policy and the synthetic test data.

| | |
|---|---|
| ![Design document form](screenshots/02-design-document-form.png) | **Design document.** The form is divided into sections: key information, applicability, additionality, scenario pairs, vintage years, adjustment options, monitoring plan |
| ![Key information](screenshots/03-design-document-key-information.png) | **A section of the form** |
| ![Common practice analysis](screenshots/15-design-document-common-practice.png) | **Tool 06 in the design document.** The common practice analysis is a sub-section of *Demonstration of additionality* |
| ![Proponent's projects](screenshots/01-proponent-projects.png) | **Project Proponent.** The validated design document and the version approved by Gold Standard, which offers *Add Report* |
| ![Monitoring report, pre-filled](screenshots/04-monitoring-report-prefilled.png) | **New monitoring report.** Scenario pairs, adjustment options and identification are pre-filled from the approved design document |
| ![Monitoring report document](screenshots/06-monitoring-report-document.png) | **A calculated monitoring report** covering two vintages, in the document view |
| ![Results per vintage](screenshots/07-monitoring-report-vintages.png) | **Results of each vintage** (section *Vintage years*), with the Downward Adjustment Factor taken from Tool 05 and its basis |
| ![Totals](screenshots/08-monitoring-report-totals.png) | **Totals, notes and errors** of the report (section *Other details*) |
| ![Registry's monitoring reports](screenshots/05-registry-monitoring-reports.png) | **Gold Standard.** A report with one of two vintages issued, which keeps the *Issue* action, and a fully issued report |
| ![Issuance](screenshots/09-issuance-vintage.png) | **Issuance.** The registry enters the vintage year to issue |
| ![Refused issuance](screenshots/10-issuance-refused.png) | **A refused issuance** (here: a vintage that was already issued) with its reason |
| ![Proponent's reports](screenshots/11-proponent-monitoring-reports.png) | **Project Proponent.** Own reports and Gold Standard's decision: *Approved*, *Partly issued*, *Issued* |
| ![Token history](screenshots/12-token-history.png) | **Token history.** One issuance per vintage |
| ![Trust chain](screenshots/13-trust-chain.png) | **Trust chain** of an issuance: token, recipient, amount |
| ![Trust chain documents](screenshots/14-trust-chain-documents.png) | **Trust chain documents**, from the registry's account to the issuance |

## Test data

`test-fixtures/` holds four synthetic cases with inputs and expected results, and five cases built from public documents of real Gold Standard projects (India, Mongolia, Uganda twice, Ghana), with the project names changed and stated assumptions where those documents do not hold what V5.0 asks for. See [test-fixtures/readme.md](test-fixtures/readme.md); the table below lists the synthetic cases.

| Case | Covers |
|---|---|
| 1 | Type A, Baseline KPT, usage survey, defaults; design document and monitoring report |
| 2 | Type C fuel switch over two vintages (2028 and 2029) in one report: charcoal baseline above the cap, lower bound, consistency adjustment, batches, usage cohorts by year, Hawthorne Option 2, leakage Option 3, amortized embodied emissions |
| 3 | Type B, suppressed demand (Minimum Service Level), micro scale, 2030 vintage |
| 4 | Tool 07 full application with household-level dKPT records and two fuels (a mixed baseline): 90/10 on useful energy with the households as the sample (ratio estimator of Eq. 2), digital usage rate, Hawthorne exemption |

All numbers are invented to exercise the calculation paths. Each case names a host country only so that its Downward Adjustment Factor is taken from Tool 05: Kenya (3.45%, case 1), Togo (2.76%, case 2), Benin (1.25%, case 3) and Cambodia (3.45%, case 4). The fNRB values are placeholders, not MoFuSS values.

## Verification

| Check | Result |
|---|---|
| Guardian `PolicyValidator` (policy-service, v3.8.0) on the bundle, normal and dry-run mode | valid, no errors |
| Guardian 3.8.0 on a local Hedera network: import, validation, dry run and published policy, full workflow with all fixtures | calculations equal the expected files; 5,067 GSVER issued to the proponent for Case 1, and 31,859 and 42,722 for the two vintages of Case 2; an unknown vintage, a repeated issuance and an invalid report refused; trust chain complete |
| Guardian 3.8.0 web interface: forms, pre-filling, grids, document view, issuance, trust chain | as shown under [Screenshots](#screenshots) |
| Excel workbook written by Guardian's exporter and re-imported by Guardian's importer | identical schemas |
| Scripts extracted from the bundle and run in a replica of Guardian's script sandbox on all fixtures | results equal the expected files and validate against the output schemas |
| Hand-calculated unit tests of each equation and rule | all pass |
| Independent Python implementation written from the methodology text | agrees on all compared values |
| Spreadsheet implementation (`RECH-v5.0-reference-calculation.xlsx`), recalculated with LibreOffice | agrees on all compared values |

## Differences from TPDDTEC v4.0

| | TPDDTEC v4.0 policy | RECH v5.0 policy |
|---|---|---|
| Quantification | Methods 1–3 with per-method schemas | One calculation chain per scenario pair with a list of fuels (Eq. 1–24) |
| Uncertainty | Entered by the user | 90/10 rule evaluated by the script on the total of all fuels, from the KPT household records or the Tool 07 field-test households |
| Baseline cap, MSL discount | Not applied | Per-capita cap (Eq. 4), 5% MSL discount (Eq. 6) |
| Downward Adjustment Factor, BAU comparison | Not applied | Eq. 9–12 |
| Hawthorne effect | Not applied | Table 9 defaults, SUMs ratio or exemption |
| Embodied emissions | Not applied | Upfront or amortized deduction with true-up |
| Usage rate | Entered | Cohort-weighted, 90/10, capped by monitoring level |
| Digital MRV | – | Tool 07 D-SMART embedded |
| Downward Adjustment Factor and common practice | – | Taken from Tool 05 by host country and year; analysed with Tool 06 |
| Applicability and additionality | Free text and CDM tool schemas | Declarations with automatic checks (efficiency thresholds, positive list, common practice, lock-in risk) |
| Monitoring report | Several years in one report | One or several vintages per report, each calculated on its own; pre-filled from the design document |
| Issuance | Vintage selected from the report's annual rows | By vintage: the amount is the calculated `er_issuable` of the vintage; signed issuance record; tokens credited to the Project Proponent; a vintage can be issued once |
| Approval of the design document | The VVB's validation registers the design | The VVB validates, then the Standard approves or rejects |
| Trust chain | Nine entries | Eleven entries, including the issuance record and the VVB's approval |
| Rejected documents | A new design document or report from scratch; *Renew* blocks for reports not reachable from any grid | *Revise*: the rejected document opens pre-filled and is saved as a new version that refers to the rejected one (Guardian's edit mode); the rejected version is marked *Revised* and no longer listed |
| Other workflow blocks | – | Unchanged apart from schemas, field references, scripts, token and grid column titles |

## Known limitations

- **On testnet, not on mainnet.** The policy was run in Guardian 3.8.0 on a local network and is published on Hedera testnet. Documents were submitted through the REST API; the web interface was used to check forms, grids, the document view, the issuance dialog and the trust chain. Filling in a complete form by hand, revocation and the comment roles were not exercised.
- **Totals are shown under *Other details*.** Guardian names a section of a document after the sub-schema that ends it and puts the remaining fields under *Other details*. The calculated totals, notes and errors are such fields, because a calculation script cannot create a sub-document. The results of each vintage are in the section *Vintage years*.
- **One row per vintage has to be added by hand.** The report needs a vintage row, and each scenario pair a data row, for every calendar year of the monitoring period; a script cannot add rows. A missing row is reported as a blocking error.
- **Verification by the design document's VVB.** A monitoring report is verified by the VVB assigned to the design document; it cannot be assigned to another VVB.
- **Reports with blocking errors** can be submitted and reviewed; they carry the error texts and zero issuable emission reductions, and issuance is refused.
- **Methodology interpretation.** Where the methodology text is open, what is implemented follows the decisions of the methodology developer and is described in the comments of the calculation scripts (`calculation/`).
- **Inputs from other tools.** fNRB (MoFuSS or the A6.4 tool) and investment analysis results are entered with their source; they are not calculated by the policy. The market figures of the common practice analysis (P_all, P_sim) are entered; the policy calculates the factor and applies the threshold.
- **Downward Adjustment Factor after 2030.** Tool 05 V1.0 gives values for 2026 to 2030. A later vintage needs the factor of the next version entered, until the policy is updated with the new table.
- **Raw sensor data.** Scale traces and stove-monitor traces are processed before submission; the policy starts from household-level results.
- **Tools 06 and 07 are embedded.** When the stand-alone tools are published, the embedded sections can be replaced by references to them.

## References

- Gold Standard, *Reduced Emissions from Cooking and Heating (RECH)*, GS4GG PAA M400-08, Version 5.0, 05/05/2026.
- Gold Standard, *Methodology Tool 05 – Downward Adjustment Factor Determination*, GS4GG PAA MT400-05, Version 1.0, 22/12/2025.
- Gold Standard, *Methodology Tool 06 – Common Practice Analysis*, GS4GG PAA MT400-06, Version 1.0, 22/12/2025.
- Gold Standard, *Methodology Tool 07 – Digital Stove Monitoring, Analysis and Reporting Tool (D-SMART)*, GS4GG PAA MT400-07, Version 1.0, 05/05/2026.
- Gold Standard standard documents: https://globalgoals.goldstandard.org/
- Guardian Methodology Digitization Handbook: https://guardian.hedera.com/docs/develop/methodology-digitalization/methodology-digitization-handbook
- This policy, the three tools and their reference documents: https://github.com/Climate-Solutions/RECH_v5-Tool7
