# BCarbon: Soil Carbon Protocol v3.0

Guardian policy for the **BCarbon Soil Carbon Protocol, version 3.0, February 2026**.

- Policy file: [BCarbon Soil Carbon Protocol 3.0.policy](<BCarbon Soil Carbon Protocol 3.0.policy>)
- Schema template with the documents of the protocol: [forms.zip](<BCarbon Soil Carbon Protocol 3.0 forms.zip>)
- The equations, values and conditions used, each with its page: [trace.md](trace.md)
- Step-by-step guide with pictures for each role: [USER_GUIDE.md](USER_GUIDE.md)
- Video of an earlier run from registration to token, with one VVB: [walkthrough.webm](Assets/walkthrough.webm)
- Test runs, stored documents and checksum: [EVIDENCE.md](EVIDENCE.md)
- Test projects with expected results: [Tests](Tests)
- The signed documents as schema files: [Schemas](Schemas)

## What the protocol covers

Better land management stores more organic carbon in the soil of grazing land, cropland and restored land. The gain is measured: soil samples are taken at the start and again at the same points after 3, 4 or 5 years (True-up Period). In the years between, a part of the expected gain can be credited in advance (Interim Credits). The Final Report settles the account.

## Roles

| Role | Tasks |
| --- | --- |
| Project Developer | Sends the application, the yearly Interim Reports and the Final Report, chooses the VVB, corrects returned documents, reports on the commitment after the project |
| VVB | Registers once, validates applications, reviews requests for Interim Credits, verifies Final Reports |
| BCarbon (owner of the policy) | Approves VVBs, checks completeness, accepts projects, issues credits, keeps the Buffer Account |

## Workflow

```mermaid
flowchart TD
    P[Preliminary Report, optional] --> A[Initial Application with the Baseline Sampling]
    A --> B[Policy checks the tables and calculates the stocks]
    B --> C{BCarbon: complete?}
    C -- return --> A
    C -- yes --> D[Developer chooses an approved VVB]
    D --> E{VVB: validation report}
    E -- corrections --> A
    E -- positive --> F{BCarbon accepts the project}
    F -- accept --> G[Interim Report for each year]
    G -- no request --> H[BCarbon accepts the yearly report]
    G -- request --> I[Complete, VVB review, issue of Interim Credits]
    H --> J[Final Report with the True-up Sampling]
    I --> J
    J --> K[Complete, VVB verification with a site visit]
    K --> L[BCarbon issues the True-up Credits]
    L --> M[Buffer record: buffer credits go to BCarbon]
    M --> N[Next True-up Period, or reports on the 10-year commitment]
```

- A project can have several True-up Periods, also after the planned Project Period. Each new period needs a Final Report that continues the project. The first baseline stays the baseline, and credits issued before are taken off.
- Reports are sent in the order of time. An open report must be finished before the next one.
- A returned application, Interim Report or Final Report opens again with all answers filled in. The old version stays visible as "Revised". A returned Preliminary Report or commitment report is sent again as a new document.
- BCarbon can suspend an approved VVB, and can take a document back from a VVB with "Appoint another VVB" (VVB Policy, p. 4 and 6). The developer then chooses another approved VVB.
- A negative opinion ends the document with the status "Refused". For a yearly report or a Final Report the developer can send a new one.
- The application, the yearly and Final Reports and the three VVB reports can be saved as a draft. A correction is sent in one go.

## Calculation

Three math blocks hold 74 formulas: one for the application, one for the Interim Report and one for the Final Report. All eight equations of the protocol are used.

- **Tables:** sub-areas, sampling points and soil samples are tables (CSV upload or typed in). The baseline is read from the accepted application; nobody types it again.
- **Sampling error:** Eq. 5 takes a deduction off the measured change. Small campaigns use Student t.
- **Bulk density:** when it changes by more than 5 %, the policy compares equal soil mass.
- **Sample size:** the number of points for a statistical power of 60 and 80 % is calculated for each sub-area from the measured spread.
- **Interim limit:** the lower of 1 tCO2e per acre and the allowed share of the projected gain.
- **Settlement:** all credits issued before are read from the reports of the project. If they are above the measured result, nothing is issued, and the shortfall is taken off the next Interim Credits.
- **Checks:** missing or misspelled names, names with other signs than plain letters, digits, space, dot and hyphen, names that Guardian would read as the same number (1.1 and 1.10), numbers written like 01.5, rows in another order or listed twice, values outside the possible range, points in another place and samples outside the campaign are found. The message names the table and the row.
- **Scripts:** short scripts check the tables, collect earlier credits, link documents and set a status. They contain no equation of the protocol.

## Tokens

BCSOIL, a fungible token without decimals. One token is one tonne of CO2e. The developer receives the Interim Credits and the True-up Credits less the buffer. The buffer credits are issued to the account of BCarbon with a separate signed record.

## Schema template

`BCarbon Soil Carbon Protocol 3.0 forms.zip` is a Guardian schema template. It holds 41 of the 43 forms, without the registration of the VVB and the buffer record, with fixed fields and help texts with page numbers. Other policies for this protocol can start from it and add their own fields. Import it under schema templates and apply it to a draft policy.

## Schemas

| Schema | Type | Purpose |
| --- | --- | --- |
| BCarbon Soil 3.0 Project and Developer | Section | Basic data of the project. |
| BCarbon Soil 3.0 Eligibility and Project Period | Section | Conditions to take part. |
| BCarbon Soil 3.0 Partners and Laboratory | Section | Sampling, stratification and laboratory partners. |
| BCarbon Soil 3.0 Group Project | Section | Only for projects that join several properties. |
| BCarbon Soil 3.0 Additionality | Section | The four steps of the BCarbon Additionality Framework. |
| BCarbon Soil 3.0 Business as Usual | Section | Proposed way to set the comparison case. |
| BCarbon Soil 3.0 Amendments and Products | Section | Products applied in the project. |
| BCarbon Soil 3.0 Emission Plan and Leakage | Section | Planned emission sources and leakage. |
| BCarbon Soil 3.0 Permanence and Buffer | Section | Keeping the carbon in the soil. |
| BCarbon Soil 3.0 Local Consultation | Section | Notice, meeting, comments and answers. |
| BCarbon Soil 3.0 Environmental and Social Risks | Section | All risk topics of the BCarbon risk policy. |
| BCarbon Soil 3.0 Co-benefits | Section | Optional co-benefits. |
| BCarbon Soil 3.0 Stratification | Section | Project area, exclusions and sub-areas. |
| BCarbon Soil 3.0 Sampling Plan | Section | Number, place, depth and handling of samples. |
| BCarbon Soil 3.0 Baseline Results | Section | Year 0 measurements. |
| BCarbon Soil 3.0 Accrual Forecast | Section | Only needed when Interim Credits are wanted. |
| BCarbon Soil 3.0 Monitoring Plan | Section | Yearly records during the project. |
| BCarbon Soil 3.0 Application Results | Section | Values calculated by the policy. |
| BCarbon Soil 3.0 Initial Application | Document | Initial Application with Baseline Sampling. |
| BCarbon Soil 3.0 VVB Registration | Document | Registration of a validation and verification body. |
| BCarbon Soil 3.0 Preliminary Report | Document | Optional report before the full application. |
| BCarbon Soil 3.0 Validation Assurance | Section | Basis of the validation. |
| BCarbon Soil 3.0 Validation Checks | Section | Result for each part of the application. |
| BCarbon Soil 3.0 Validation Report | Document | Validation of the Initial Application. |
| BCarbon Soil 3.0 Interim Credit Request | Section | Data for the Interim Credit of one year. |
| BCarbon Soil 3.0 Interim Results | Section | Values calculated by the policy. |
| BCarbon Soil 3.0 Interim Activities | Section | Documentation of management. |
| BCarbon Soil 3.0 Interim Report | Document | Yearly report between two full samplings. |
| BCarbon Soil 3.0 Interim Assurance | Section | Basis of the review. |
| BCarbon Soil 3.0 Interim Checks | Section | Result for each part. |
| BCarbon Soil 3.0 Interim Review | Document | Review of an Interim Report by the validator. |
| BCarbon Soil 3.0 Final Results | Section | Values calculated by the policy. |
| BCarbon Soil 3.0 Final Summary | Section | The whole period. |
| BCarbon Soil 3.0 Final BAU Update | Section | The comparison case at true-up. |
| BCarbon Soil 3.0 Final Sampling | Section | Conditions of the true-up sampling. |
| BCarbon Soil 3.0 Final Data | Section | Data used by the calculation. |
| BCarbon Soil 3.0 Final Accounting | Section | Emissions, discounts, buffer and earlier issues. |
| BCarbon Soil 3.0 Final Report | Document | Final Report with True-up Sampling. |
| BCarbon Soil 3.0 Buffer Record | Document | Record of BCarbon for credits placed in the Buffer Account. |
| BCarbon Soil 3.0 Verification Assurance | Section | Basis of the verification. |
| BCarbon Soil 3.0 Verification Checks | Section | Result for each part of the Final Report. |
| BCarbon Soil 3.0 Verification Report | Document | Verification of the Final Report. |
| BCarbon Soil 3.0 Disturbance Report | Document | Periodic report during the 10-year Minimal Disturbance Commitment. |

"Document" schemas are signed and stored. "Section" schemas are parts of a document.

## Not included

| Item | Reason |
| --- | --- |
| Transfer, sale and retirement of credits | Tasks of the registry after the issue |
| New sub-area boundaries during a project (p. 46) | The calculation keeps the sub-areas and points of the application. Land can be removed; other boundaries need an agreement with BCarbon and a new application |
| An application before the laboratory results are there (p. 16) | The form can be kept as a draft until the results arrive |
| Use of the buffer after a loss | A decision of BCarbon for each case |
| Growth models for the projected gain | The developer enters the yearly rate and attaches the model report; the VVB checks it |
| The application checklist and the letter of intent of BCarbon (March 2023) | The checklist names protocol versions of 2021 and 2022, and the letter is a free text before the application. The documents of the policy follow section 3.2 of version 3.0. Postal address and phone number, contacts and agreements of landowners, the kind of land ownership and the separate maps of the checklist are not fields of their own |
| Non-conformance review, Corrective Action Plan and suspension of a project (Risk Policy, p. 6 and 7) | A decision of BCarbon for each case. Until it is solved, BCarbon returns the report or does not press "Issue" |

## Checked by the VVB, not by the policy

- The laboratory results are typed in or uploaded. The policy does not see the laboratory reports.
- The boundaries of the sub-areas are attached as files. The policy checks the acres and the points, not the map.
- Emission factors and their sources, and whether a waived product is insignificant.
- The size of each discount, above the smallest values that the policy knows.
- The carbon brought in with products: quantity, carbon content, and why less is taken off.
- Why a point was lost or moved, how far it was moved, and the agreement with BCarbon.
- The reasons that the forms ask for, for example for removed land, a baseline older than the project, or fewer emissions than in the yearly reports.

## How open points of the protocol were read

1. **50 percent confidence (Eq. 5, p. 59 and 60).** Read as two-sided: z = 0.674. One-sided would give z = 0 and no deduction. Student t is used when a sampling campaign has fewer than 30 points in the sub-area, with n0 + nF - 2 degrees of freedom. Above 60 degrees of freedom the value for 60 is used.
2. **Paired or pooled (p. 40 and 59).** The protocol asks for a paired test in the sampling plan but prints a pooled formula in Eq. 5. The policy uses Eq. 5 as printed and shows the paired t value next to it.
3. **Business as usual (p. 7, 11, 14, 18).** Eq. 8 has no term for it, but the definitions count only gains above the BAU scenario. The policy takes the BAU gain off per sub-area. A BAU loss gives no credits.
4. **A sub-area that loses carbon** counts as negative in Eq. 7.
5. **Tons.** One credit is one ton of CO2 (p. 4). Metric tonnes are used, carbon times 44/12.
6. **Bulk density differs by more than 5 % (8.4.2.1, p. 48).** The protocol asks for equal soil mass and names two guides, Donovan 2012 (4.11) and VCS VMD0021 (6.2a), but no formula. The policy works like this: more fine soil than at the start is taken off with the carbon content of the deepest layer; missing soil is added only with the carbon content measured below the layers, otherwise with zero, and never with more than the deepest layer has. The rule starts above 5 %, so a density that rises by 4.9 % is not corrected; the VVB should look at changes just below the limit.
7. **Interim Credits above the measured result.** The protocol has no rule. Nothing is issued and the shortfall is shown to BCarbon. In the next True-up Period the shortfall, or a measured loss, is first taken off the Interim Credits, because these must not exceed the credits that the project will earn (9.4, p. 56).
8. **Buffer (6.3, p. 30).** At least 10 % of the True-up Credits of the Final Report, rounded up. Interim Credits have no buffer.
9. **Emissions.** Net project emissions are never below zero (p. 29). In a second True-up Period the tables hold the totals since the baseline, because the first baseline stays the baseline (p. 22, 26). Net emissions of a year are also taken off the Interim Credits, so that these are not above the later result.
10. **Points that were not sampled again.** The protocol wants the same points both times (p. 40, 42). A lost point is left out of both means and needs a discount. BCarbon must agree, because the protocol leaves a lower number of points to an agreement (p. 41). The smallest discount is the share of the lost points, weighted by the area of the sub-areas. It may not offset the loss of poor points, so the report explains why each point is missing, and BCarbon and the VVB check it. When land is removed, its points go without a discount, but not more of them than the share of the land.
11. **Points that moved (p. 40, 42).** The protocol wants the same places, "ideally within 1 meter", and names no largest distance. The policy accepts up to 1.5 m, asks for a reason and a discount above it, and for an agreement with BCarbon above 10 m. The 10 m are a choice of this policy.
12. **A law that starts during the project.** The project earns no credits from that day (Additionality Framework, p. 3). Each yearly report and each Final Report asks for such a law, and no Interim Credits are given for the time after its date. The protocol does not say how to divide a measured gain. The policy asks for a discount of at least the share of the time after that day.
13. **Confidence in Eq. 3.** The caption speaks of a 90 % margin of error (p. 59), the text of Eq. 5 of 50 percent (p. 60). Eq. 3 is only a mean, so the 50 percent of Eq. 5 are used.
14. **Estimate with a model only.** Section 9.5 (p. 56) names a share for literature, partial and full resampling, but none for a model without resampling. The lowest share, 50 %, applies.
15. **Discounts (Eq. 8, p. 61)** are not applied to a loss, because they would make it smaller. The protocol gives no scale; the developer proposes the percentage and the VVB checks it. Only lost points and a new law have a smallest value in the policy.
16. **Start of the 10-year commitment.** Page 15 starts it at the end of the final True-up, pages 5 and 27 after the last issue of credits. The later date counts: the Final Report states the planned date, and a commitment report cannot begin before it. BCarbon checks that the date is not before the last issue.
17. **Qualified opinion.** The protocol names no step for it. The VVB can choose positive, negative or corrections needed.
18. **Insignificant products (p. 28).** The protocol names 1 % as an example. The policy asks for the reason and does not compare the amount with 1 %; the VVB checks it.
19. **Paired t-test that is not significant (p. 25).** The protocol asks for the test but does not say that credits stop. The value is shown; the deduction of Eq. 5 covers the sampling error.
20. **Removing a sub-area that lost carbon (p. 47).** Land can leave the project. The developer gives the reason, and the VVB checks that the reason is not the poor result.
21. **Shortfall at the end of a project.** The protocol has no rule for it. The Final Report shows it to BCarbon.
22. **Dates in the future.** Typed dates are compared with each other, not with the date of today, because the invented test projects end after today.
23. **Accreditation of the VVB.** Each report of a VVB states the end date and has the yearly proof of good standing; the policy refuses a report after the end date. The date and the proof may be empty only with a conditional approval, which BCarbon checks. The VVB enters its years on the project and the policy refuses more than five. BCarbon compares this number, and the limit of five years within seven, with the earlier reports of the project.
24. **Carbonates (p. 45).** Inorganic carbon hardly changes, so a lower value would count as a gain of organic carbon. The policy asks for a reason when it is more than 10 % lower. The 10 % are a choice of this policy.
25. **Where BCarbon "may" ask.** The policy always asks for photographs, field sheets and field notes (p. 16), for natural emissions after a large change of the herd (p. 29), for a retest of 10 % of the samples with a flail grinder (p. 43), and for a discount for another laboratory or season (p. 43, 48).
26. **One set of depth layers.** All sub-areas use the same layers. Page 32 asks for the same depth at both samplings in each sub-area; different depths per sub-area, or samples by soil horizon (p. 44), are not possible in this version.
27. **Section numbers** follow the headings in the text; the table of contents has other numbers in some places.

## Tests

The folder [Tests](Tests) has two complete, invented projects:

| Project | True-up Period | Interim Credits | Final Reports |
| --- | --- | --- | --- |
| A: grazing land, two sub-areas, one loses carbon | 5 years | 369, 700, 0, 453 | 937 and 105 for the buffer |
| B: grazing land, two sub-areas, one of them with only two points, two True-up Periods | 3 years, twice | 558, 558, 358, 0 | none, shortfall of 200; 845 and 121 for the buffer |

A second VVB takes over after five years (VVB Policy, p. 4): for the verification of project A, and from the yearly report of 2032 in project B.

`Tests/independent_calculation.py` calculates the same results in plain Python, without the formulas of the policy. Run it with `python3 independent_calculation.py`.

## Credits and licence

Apache License 2.0. The use of math blocks and the workflow follow policies of the Guardian methodology library. The protocol is the work of BCarbon. This policy is not an official document of BCarbon.
