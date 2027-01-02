# Gold Standard: Animal manure management and biogas use for thermal energy generation (AWMS) v2.0

Guardian policy for the Gold Standard methodology **GS4GG PAA M400-10, version 2.0, published 05/05/2026**.

- Policy file: [AWMS v2.0.policy](<AWMS v2.0.policy>)
- The equations, values and conditions used, each with its page: [trace.md](trace.md)
- Step-by-step guide with pictures for each role: [USER_GUIDE.md](USER_GUIDE.md)
- Video of a run from registration to token: [walkthrough.webm](Assets/walkthrough.webm)
- Test runs, stored documents and checksum: [EVIDENCE.md](EVIDENCE.md)
- Test projects with expected results: [Tests](Tests)
- The five signed documents as schema files: [Schemas](Schemas)
- Table of the 17 monitored parameters, ready to upload: [monitoring-parameters.csv](monitoring-parameters.csv)

## What the methodology covers

Manure that is kept in pits, lagoons or slurry systems releases methane. The activity treats the manure in biodigesters and uses the biogas for cooking or heating. Reductions come from two parts:

- **Manure (AWMS):** the methane that the old manure system would have released.
- **Thermal energy:** the fuelwood, charcoal or fossil fuel that the biogas replaces.

## Roles

| Role | Tasks |
| --- | --- |
| Project Developer | Writes the design document and the monitoring reports, chooses the VVB, corrects returned documents |
| VVB | Registers once, validates design documents, verifies monitoring reports |
| Gold Standard (owner of the policy) | Approves VVBs, lists projects, registers validated projects, approves the issue of GSVERs |

## Workflow

```mermaid
flowchart TD
    V[VVB registers] --> VA[Gold Standard approves the VVB]
    A[Developer sends the design document] --> B[Policy checks and calculates the estimate]
    B --> C{Gold Standard: listing}
    C -- return --> A
    C -- list --> D[Developer chooses an approved VVB]
    D --> E{VVB: validation report}
    E -- not positive --> A
    E -- positive --> F{Gold Standard: registration}
    F -- return --> A
    F -- register --> G[Developer sends a monitoring report]
    G --> H[Policy checks and calculates the reductions]
    H --> I[Developer chooses an approved VVB]
    I --> J{VVB: verification report}
    J -- not positive --> G
    J -- positive --> K{Gold Standard: issue}
    K -- return --> G
    K -- approve --> L[GSVERs are issued once for this report]
    L --> M[Trust chain]
```

- The listing is the preliminary review of Gold Standard. The validation of the VVB comes after it, the registration comes last.
- A monitoring report can only be made for a registered project, and only for days inside the crediting period.
- Reports are sent in the order of time. An earlier report must be finished before the next one, because its open amounts are carried over.
- New design documents, monitoring reports and VVB reports can be saved as a draft. A correction is sent in one go.
- A returned document opens again with all answers filled in. The old version stays visible as "Revised".
- A positive opinion is refused while an item does not meet the requirements, has no conclusion, or a request is open, and when the misstatement is above the materiality threshold.

## Calculation

One math block calculates the design document and one the monitoring report, with the same formulas. All 41 equations of the methodology are used. Baseline values of a monitoring report are read from the registered design document.

- **Tables:** areas, livestock, manure systems, fuels, age cohorts and years are tables (CSV upload or typed in). Rows are joined by the name of the area, the livestock type and the year.
- **Calendar years:** each calendar year is calculated on its own.
- **From sample to total:** surveys give a mean per unit (animals, manure shares, fuel per household and day). The policy multiplies these means by the technology-days of all units in the activity database. Shares of manure are shares of the manure of the target population; usage rates are shares of the surveyed units of a cohort.
- **Sampling:** the policy tests the 90/10 rule and uses the conservative 90 % bound when it is not met. The usage rate is tested for each calendar year and technology. Student t is exact for up to 10 samples; above that a series is used.
- **Carry-over:** a negative balance and the embodied emissions already deducted are taken from the last report by the policy. Nobody types them again.
- **Checks:** misspelled names, missing rows and years, rows listed twice, numbers written like 01.5, negative values, shares above 1, missing standard deviations and fuel values that differ from Annex 2 without a source are found. The document is refused with a message that names the table and the row.
- **Scripts:** short scripts look up the downward adjustment factor, check the tables, carry open amounts from one report to the next, link documents and set a status. They contain no equation of the methodology.

| Choice in the methodology | In the policy |
| --- | --- |
| AWMS Method 1 and 2 | Both |
| Thermal Method 1 and 2 | Both |
| Baseline fuel Option A, B and C | All three |
| Physical leakage Option 1 and 2 | Both; for Option 2 the monitored result of TOOL14 is entered |
| Digestate Tier 1, 2 and 3 | All three |
| Hawthorne effect: default, stove use monitors, no correction | All three |

## Token

GSVER, a fungible token without decimals. One token is one tonne of CO2e. The amount is the total of whole tonnes of the approved monitoring report.

## Forms

The design document follows the Gold Standard template "Project Design Document" V2.0, sections A to I. The monitoring report follows the template "Monitoring Report" V2.0, sections A to L. The validation and verification reports follow the VVB templates V1.0. Sections that do not apply to this methodology (non-permanence, planned emission reductions, land use) say so and are read-only.

## Schemas

| Schema | Type | Purpose |
| --- | --- | --- |
| AWMS Baseline Data | Section | Data for the baseline emissions of manure management and thermal energy (Section 7.3 and 7.4). |
| AWMS Expected Activity Data | Section | Data of the activity scenario: usage, digester, fuels and leakage (Sections 8 to 10); expected values. |
| AWMS Monitored Activity Data | Section | Data of the activity scenario: usage, digester, fuels and leakage (Sections 8 to 10); monitored values. |
| AWMS Emission Reductions | Section | Results of the calculation, written by the policy (Sections 7 to 10). |
| AWMS PDD Key Information | Section | Key project information of the design document. |
| AWMS PDD Activity Description | Section | Sections A.1 to A.3 of the design document. |
| AWMS PDD Finance, Ownership and Eligibility | Section | Sections A.4 to A.7 of the design document. |
| AWMS PDD Applicability | Section | Applicability conditions of the methodology (Section 3.2). A condition answered with No excludes the activity. |
| AWMS PDD Boundary and Baseline Scenario | Section | Sections B.3 and B.4 of the design document (Sections 5 and 7.2). |
| AWMS PDD Additionality | Section | Demonstration of additionality (Section 6, template B.5). |
| AWMS PDD Non-Permanence | Section | Section B.6 of the design document. |
| AWMS PDD Fixed Parameters | Section | Parameters fixed for the crediting period (template B.7, methodology Section 14). Constants of the methodology are read-only. |
| AWMS PDD Monitoring Plan | Section | Monitoring plan (template B.8, methodology Sections 12 and 14). |
| AWMS PDD Safeguarding Principles | Section | Section C of the design document. |
| AWMS PDD Gender Equality | Section | Section D of the design document. |
| AWMS PDD Sustainable Development | Section | Section E of the design document. |
| AWMS PDD Stakeholder Consultation | Section | Section F of the design document. |
| AWMS PDD Contact and Appendices | Section | Sections G to I of the design document. |
| AWMS v2.0 Project Design Document | Document | Project Design Document for GS4GG PAA M400-10 version 2.0, in the order of the Gold Standard template V2.0. |
| AWMS MR Key Information | Section | Key information of the monitoring report. |
| AWMS MR Description and Implementation | Section | Sections A to C of the monitoring report. |
| AWMS MR Data and Parameters | Section | Section D of the monitoring report. |
| AWMS MR Comparison with the Estimate | Section | Sections E.5 and E.6 of the monitoring report. |
| AWMS MR Safeguards and Benefits | Section | Sections F to L of the monitoring report. |
| AWMS v2.0 Monitoring Report | Document | Monitoring report for GS4GG PAA M400-10 version 2.0, in the order of the Gold Standard template V2.0. |
| AWMS Assessment Item | Section | Assessment of one section: means, findings and conclusion. |
| AWMS v2.0 Validation Report | Document | Validation report of the VVB on the design document. |
| AWMS v2.0 Verification Report | Document | Verification report of the VVB on a monitoring report. |
| VVB Registration | Document | Registration of a Validation and Verification Body. |

"Document" schemas are signed and stored. "Section" schemas are parts of a document.

## Not included

| Item | Reason |
| --- | --- |
| Calculation of TOOL14 for monitored leakage (Option 2) | The method depends on the measuring equipment; the result is entered with its evidence and checked by the VVB |
| Upstream emissions of fuels (Table A2.3) | The equations of the methodology have no term for them. This also leaves out the upstream part of LPG, kerosene or coal that is still used in the activity |
| AWMS Method 1 and Method 2 in one design document (3.2.5.3) | Use one design document for each user group; the methodology asks for separate monitoring in any case |
| Electricity or mechanical power from biogas (3.2.6.1) | Needs another approved methodology |
| Several efficiencies or Hawthorne options in one design document | Technologies that differ by more than 5 % (8.1.4) are separate target areas with their own technology number under Thermal Method 1, and their usage surveys are tested separately; under Thermal Method 2 each needs its own design document |
| Monitored animal numbers in place of Eq. 5 (optional) | The baseline survey fixes the animal numbers for the crediting period |
| Revision of a VVB report | A report is final. A returned document gets a new report after it was corrected and assigned again |
| Several activities in one programme (PoA) | Each activity has its own design document and its own crediting period |
| Transfer, retirement and cancellation of GSVERs | Tasks of the registry after the issue |

## Checked by the VVB, not by the policy

- Sample sizes, means and standard deviations are typed in from the survey records. The policy does not see the records.
- Technology-days and units commissioned come from the activity database. The policy refuses more commissioned units, or more digesters in use, than the table of embodied emissions has, but not fewer. After a renewal or transition older units may be missing in the table; the VVB checks them.
- The reason and its evidence when the fuel still used has a lower fNRB than the baseline.
- Transport above 200 km with AWMS Method 1 is a declaration of the developer (5.2.3.2).
- An overlap with another carbon project and legal disputes (A.5.1) are described in the design document; the methodology does not forbid them.
- The materiality threshold itself; the methodology names no value.
- Dates are compared with each other, not with the date of today, because the invented test projects end after today.
- The validity of a positive list and the age of the data on common practice (6.7.2) are described in the design document.

## How open points of the methodology were read

1. Hawthorne index (Eq. 40): it reduces the thermal part only when that part is positive. A loss is never made smaller.
2. Cap (Eq. 17): with several fuels, the consumption is added up by energy as fuelwood or charcoal equivalent. With one fuel this is Eq. 17 exactly. For Thermal Method 2 the consumption is calculated back from the metered biogas.
3. Non-CO2 emission factor of biogas: Annex 2 gives it per TJ, Eq. 31 uses GJ. The policy converts once.
4. Eq. 26 calls its result PE_transp. It is the term AE_transport of Eq. 24.
5. Eq. 35 gives the embodied emissions of one digester above 20 m3. The policy multiplies by the number of units.
6. A calendar year with a negative result is set off against the other years of the same report. A rest is carried to the next report.
7. Durable units (9.3.5): one fifth of the embodied emissions per year, pro rata to the days of the period, until the total is deducted.
8. Consistency check (7.3.2): a value up to 20 % below the design value scales the baseline down; a higher observed value does not raise it. The design shares are registered in Table 1 of the baseline data, and a report with other design shares is refused. The fuel share is the share of cooking events with the primary fuel (7.3.2.2 b).
9. Technology-days (Eq. 3, 4, 25): the equations use yearly animal numbers, so the technology-days are divided by 365.
10. The emission factor of Eq. 3 is entered in kg CH4 per kg. Table 10.14 (IPCC) gives it in g per kg, so the user divides by 1000 before entering it. The 1000 in Eq. 3 turns kg into tonnes.
11. Storage before digestion (Eq. 27) is scaled by the technology-days without the usage rate, because manure is stored on days without use too.
12. Upstream emission factors (Table A2.3) are left out on both sides, as neither Eq. 8 nor Eq. 28 has a term for them.
13. Eq. 14 uses the upper bound of the baseline efficiency, because a higher efficiency gives a lower baseline (7.4.1.3 b ii).
14. The 90/10 rule for the fuel consumption of the activity (Eq. 29, 30) is tested per area and fuel. Age cohorts are used for the usage rate. The kitchen test needs devices of all ages (14.4.3.5) and, like the usage survey, at least 50 households per age cohort, or all units when there are fewer (14.4.3.4). Its table has no cohorts, so the policy compares the sample with the sum over the cohorts of a year and technology.
15. Usage rate (BGTA 32): the 90/10 rule is tested for each calendar year and technology, over the areas and age cohorts with that technology (8.1.4).
16. Shared digesters: the unit of all equations is one digester. When households share a digester, persons, animals and fuel are entered per digester.
17. Share of the primary fuel (90 %): measured by the energy of the fuels, or by the share of cooking for Thermal Method 2.
18. Charcoal: Section 2 (p. 7) and BGTA 20 (p. 71) give the 6:1 ratio for Sub-Saharan Africa and LDCs and 4:1 for all others. Table A2.2 (p. 100) also names LMICs for 6:1. The policy follows Section 2 and BGTA 20, which give fewer credits, and the VVB checks the class of the country. The class is asked for in every design document, because charcoal can also appear in a later report.
19. Embodied emissions of units installed later in the crediting period: what is still open is deducted in the report that ends the period, so that nothing is left at a renewal.
20. Cap for Thermal Method 2: the consumption is calculated back for each area and calendar year, and the cap is applied to each year, because the cap is given per person and year.
21. Tier 2 for the digestate (Eq. 38): the methane is the measured value, or the largest methane production of the manure when nothing is measured. It is multiplied by the storage factor that TOOL14 gives for the digester type. With co-digestion the methane must be measured, because the maximum of the manure does not cover the other material.
22. N2O of the old manure system (Table 3): the methodology includes it in Method 2 but has no equation for it. The policy leaves it out, which lowers the baseline and is conservative.
23. Net leakage effects (9.5.2) are not below zero: positive leakage can offset negative leakage, but not embodied emissions or activity emissions.
24. Usage survey and kitchen test (BGTA 32, 14.4.3.4): with fewer than 50 units in a cohort, all units are surveyed. The methodology names no exception; this is our reading.
25. Fewer reductions than zero in a whole report: nothing is issued, and the negative balance is taken from the next report.
26. Recorded emergency venting (3.2.11.1) is added as GWP x mass of methane, on top of the default leakage.
27. Renewal (17.3.3.2): the 5 % shift is applied as a factor of 0.95 to the fuel consumption of Option A and to the anaerobic manure shares.
28. The downward adjustment factor is one value per host country, fixed for the crediting period. A country that is not in Table 3 of Tool 05 gets the floor of 1.25 %.
29. Fuel still used in the activity (Eq. 28): the methodology does not say which fNRB it has. The policy compares it with the baseline of the same area. A lower fNRB lowers the activity emissions, so it is refused unless the document gives a reason with evidence, for example a new inventory of the forests. This is a choice of the policy, not a sentence of the methodology.

## Tests

The folder [Tests](Tests) has two complete, invented projects:

| Project | Methods | Estimate for the crediting period | First monitoring report, 366 days | Second monitoring report, 365 days |
| --- | --- | --- | --- | --- |
| A: household biogas | AWMS Method 1, Thermal Method 1, Option A | 14009 GSVERs | 2648 GSVERs | 2225 GSVERs |
| B: pig farm | AWMS Method 2, Thermal Method 2 | 3083 GSVERs | 592 GSVERs | none |

Project A has two digester models, which are two technologies in the policy. In its second report the usage survey of one technology misses the 90/10 rule, so its lower bound is used. In project B the metered biogas is above the cap in the first calendar year and below it in the second, and the report has charcoal that the design document did not have.

The policy was tested in two ways, both in Guardian's dry-run mode:

- **Browser run:** the forms of project A were filled in and submitted through the web interface by a scripted browser, from the registration of the VVB to the issue of GSVERs.
- **API run:** both projects were sent through the Guardian API, with 46 faulty documents that must be refused.

[EVIDENCE.md](EVIDENCE.md) lists every step, the version of Guardian and the checksum of the policy file. The numbers calculated by Guardian are equal to the independent calculation.

`Tests/options.json` has the data and results of five more cases for the options that A and B do not use: Options B and C, monitored leakage, Tier 3, stove use monitors, no Hawthorne correction, an imprecise usage survey, two technologies in one design document, and a cap that applies in one year only. The renewal of a crediting period has no complete example. The cases hold only the data that the formulas read and are not complete documents. The five cases were compared with the formulas of the policy outside Guardian, in the public math library that Guardian uses.

`Tests/independent_calculation.py` calculates the same results in plain Python, without the formulas of the policy. Run it with `python3 independent_calculation.py`.

## Credits and licence

Apache License 2.0. The form layout and the use of math blocks follow the Guardian policy for the Gold Standard MECD v2.0 methodology. The workflow follows the Guardian policy for the Gold Standard RECH v5.0 methodology. The table of downward adjustment factors is taken from the GS4GG Tool 05 implementation. These works are in the Guardian Methodology Library under the Apache License 2.0; the RECH and Tool 05 implementations are by Climate-Solutions.
