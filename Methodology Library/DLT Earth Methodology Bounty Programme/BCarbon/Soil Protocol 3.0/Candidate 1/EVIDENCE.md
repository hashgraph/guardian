# Evidence of the test runs

Both runs were made in one job on a fresh machine, with the policy file of this folder, in Guardian's dry-run mode on a local test network.

| Item | Value |
| --- | --- |
| Guardian | 3.8.1, branch `develop`, commit `d6421aeaf7ca703cc6ac8655f8d72a0fa4b55850` |
| Policy file | `BCarbon Soil Carbon Protocol 3.0.policy` |
| SHA-256 of the policy file | `697cada7ad33ee01bd9f45522f3f6bda8768760815bc2302988e9cae812d0062` |
| Data | the invented projects in [Tests](Tests) |

## What was done

1. **Browser run:** the forms of project A were filled in and submitted through the web interface by a scripted browser (Playwright), from the registration of the two VVBs to the issue of the True-up and buffer credits. All roles take part and 1 faulty document is refused on the screen. All fields were set with the controls of the page and the tables were uploaded as CSV files. The interface was not tested by hand.
2. **API run:** the documents of projects A and B were sent through the Guardian API. This run also covers 68 faulty documents that must be refused, drafts, a refused VVB, returned and corrected documents, the change to another VVB for each kind of document, the suspension of a VVB, and a second True-up Period.
3. **Schema template:** the template file was imported and applied to an empty policy.
4. **Comparison:** the numbers calculated by Guardian were compared with `Tests/independent_calculation.py`, for each sub-area.

| Proof | File |
| --- | --- |
| Pictures of the browser run | [USER_GUIDE.md](USER_GUIDE.md) |
| Video of an earlier browser run, before the corrections of 1 January 2027: with one VVB and without the new fields | [walkthrough.webm](Assets/walkthrough.webm) |
| Documents stored by Guardian, browser run | [browser run - documents.json](<Tests/dry-run/browser run - documents.json>) |
| Documents stored by Guardian, API run | [API run - documents.json](<Tests/dry-run/API run - documents.json>) |

## Steps of the browser run

68 steps, all passed.

| No. | Step | Result |
| --- | --- | --- |
| 1 | Dry run restarted: no users and documents left |  |
| 2 | Role chosen: Project Developer |  |
| 3 | Role chosen: VVB |  |
| 4 | Form filled in: vvb | 16 fields filled in, 0 read-only, 0 not shown; 15 of 15 required answered |
| 5 | Form submitted in the browser: vvb |  |
| 6 | Role chosen: VVB |  |
| 7 | Form filled in: vvb | 16 fields filled in, 0 read-only, 0 not shown; 15 of 15 required answered |
| 8 | Form submitted in the browser: vvb |  |
| 9 | Button pressed: Approve |  |
| 10 | VVB approved | Example Verification Services |
| 11 | Button pressed: Approve |  |
| 12 | VVB approved | Example Second Verification Services |
| 13 | Form filled in: preliminary | 21 fields filled in, 0 read-only, 0 not shown; 18 of 18 required answered |
| 14 | Form submitted in the browser: preliminary |  |
| 15 | Form filled in: application | 170 fields filled in, 0 read-only, 0 not shown; 156 of 156 required answered |
| 16 | Refused on screen: statistical-power-below-60 | Value 50 is not greater than or equal to "60" |
| 17 | Form submitted in the browser: application |  |
| 18 | Button pressed: Reviewed |  |
| 19 | Button pressed: Complete |  |
| 20 | VVB chosen from the list | Example Verification Services |
| 21 | Form filled in: validation | 34 fields filled in, 0 read-only, 0 not shown; 32 of 32 required answered |
| 22 | Form submitted in the browser: validation |  |
| 23 | Button pressed: Accept |  |
| 24 | Project validated and accepted |  |
| 25 | Form filled in: interim | 28 fields filled in, 0 read-only, 0 not shown; 21 of 21 required answered |
| 26 | Form submitted in the browser: interim |  |
| 27 | Button pressed: Complete |  |
| 28 | VVB chosen from the list | Example Verification Services |
| 29 | Form filled in: review | 30 fields filled in, 0 read-only, 0 not shown; 28 of 28 required answered |
| 30 | Form submitted in the browser: review |  |
| 31 | Button pressed: Issue |  |
| 32 | Year 1: Interim Credits issued | 369 |
| 33 | Form filled in: interim | 28 fields filled in, 0 read-only, 0 not shown; 21 of 21 required answered |
| 34 | Form submitted in the browser: interim |  |
| 35 | Button pressed: Complete |  |
| 36 | VVB chosen from the list | Example Verification Services |
| 37 | Form filled in: review | 30 fields filled in, 0 read-only, 0 not shown; 28 of 28 required answered |
| 38 | Form submitted in the browser: review |  |
| 39 | Button pressed: Issue |  |
| 40 | Year 2: Interim Credits issued | 700 |
| 41 | Form filled in: interim | 28 fields filled in, 0 read-only, 0 not shown; 21 of 21 required answered |
| 42 | Form submitted in the browser: interim |  |
| 43 | Button pressed: Accept |  |
| 44 | Year 3: accepted without a request |  |
| 45 | Form filled in: interim | 29 fields filled in, 0 read-only, 0 not shown; 22 of 22 required answered |
| 46 | Form submitted in the browser: interim |  |
| 47 | Button pressed: Complete |  |
| 48 | VVB chosen from the list | Example Verification Services |
| 49 | Form filled in: review | 30 fields filled in, 0 read-only, 0 not shown; 28 of 28 required answered |
| 50 | Form submitted in the browser: review |  |
| 51 | Button pressed: Issue |  |
| 52 | Year 4: Interim Credits issued | 453 |
| 53 | Form filled in: final | 44 fields filled in, 0 read-only, 0 not shown; 41 of 41 required answered |
| 54 | Form submitted in the browser: final |  |
| 55 | Final Report calculated | 937 credits in the list, equal to the independent calculation |
| 56 | Button pressed: Complete |  |
| 57 | VVB chosen from the list | Example Second Verification Services |
| 58 | Form filled in: verification | 41 fields filled in, 0 read-only, 0 not shown; 39 of 39 required answered |
| 59 | Form submitted in the browser: verification |  |
| 60 | Button pressed: Issue |  |
| 61 | Form filled in: buffer | 2 fields filled in, 3 read-only, 0 not shown; 1 of 1 required answered |
| 62 | Form submitted in the browser: buffer |  |
| 63 | True-up and buffer credits issued | 937 and 105 |
| 64 | Trust chain shown |  |
| 65 | Form filled in: disturbance | 11 fields filled in, 0 read-only, 0 not shown; 10 of 10 required answered |
| 66 | Form submitted in the browser: disturbance |  |
| 67 | Credits shown to the developer | 937 |
| 68 | Documents of the browser run saved | 26 documents in the file |

## Steps of the API run

143 steps, all passed.

| No. | Step | Result |
| --- | --- | --- |
| 1 | Standard Registry is ready |  |
| 2 | Policy file imported | BCarbon Soil Carbon Protocol v3.0 |
| 3 | Policy validates without errors | 321 blocks, 225 warnings |
| 4 | Dry run started |  |
| 5 | User with the role Project Developer |  |
| 6 | User with the role VVB |  |
| 7 | User with the role VVB | second VVB |
| 8 | Refused: VVB that also gives advice | Error: Field "no_consulting": got "No", expected "Yes" |
| 9 | VVB refused by BCarbon and registered again |  |
| 10 | VVB registered and approved |  |
| 11 | Second VVB registered and approved |  |
| 12 | Preliminary Report sent and reviewed |  |
| 13 | Refused: activity required by law | Error: Field "no_legal_requirement": got "No", expected "Yes" |
| 14 | Refused: no Minimal Disturbance Commitment | Error: Field "disturbance_commitment": got "No", expected "Yes" |
| 15 | Refused: practice already used by half of the region | Custom logic error: Please correct the document: a practice used by 50 % or more is common practice (Additionality Framework, step 3); a share between 20 and 50 % needs a justification (Additionality Framework, step 3). |
| 16 | Refused: samples in another order | Custom logic error: Please correct the document: Samples, row 1 must be point North-01, layer 1 (sort the rows like the table of points). |
| 17 | Refused: bulk density in kg/m3 | Custom logic error: Please correct the document: Samples, row 1: bulk density must be between 0.05 and 2.65; Samples, row 2: bulk density must be between 0.05 and 2.65; Samples, row 3: bulk density must be between 0.05 and 2.65; Samples, row 4: bulk density must be between 0.05 and 2.65; Samples, row 5: bulk density must be betw |
| 18 | Refused: point with the name 1.10, which is the same number as 1.1 | Custom logic error: Please correct the document: Sampling points, 1.10: the name "1.10" would be read as the number 1.1; add a letter, for example P1.10. |
| 19 | Refused: sub-area with an accented name | Custom logic error: Please correct the document: Sub-areas, Norté: the name "Norté" has other signs than plain letters, digits, space, dot and hyphen. |
| 20 | Refused: carbon content written with a leading zero | Custom logic error: Please correct the document: Samples, row 1: total carbon must be a number such as 1.5. |
| 21 | Refused: two points at the same place | Custom logic error: Please correct the document: Sampling points, North-02 has the same place as point North-01. |
| 22 | Refused: sampling plan approved after the sampling | Custom logic error: Please correct the document: the sampling plan is approved before the sampling (p. 38). |
| 23 | Refused: change to detect of 20 tC/ha with the reason "-" | Custom logic error: Please correct the document: a change to detect above 1.5 tC/ha lowers the number of points: give the reason (p. 41). |
| 24 | Refused: Interim Credits with a projected rate of 0 | Custom logic error: Please correct the document: Interim Credits need a forecast: a rate above 0, its data, its uncertainty and the report (p. 16, 23, 53). |
| 25 | Refused: application sent before the end of the comment period | Custom logic error: Please correct the document: the application is sent after the comment period, with all comments and answers (Consultation Standard, p. 4). |
| 26 | Refused: rated risk without a row in the table of risks | Custom logic error: Please correct the document: Identified risks: add a row with risk, likelihood and severity for the topic "Soil quality" (Risk Policy, p. 5). |
| 27 | Refused: Baseline Sampling of 30 days | Custom logic error: Please correct the document: the Baseline Sampling must take less than a month (p. 4). |
| 28 | Refused: financial barrier with the description "-" | Custom logic error: Please correct the document: describe in a sentence the financial barrier (Additionality Framework, p. 4). |
| 29 | Refused: second laboratory with the reason "-" | Custom logic error: Please correct the document: describe in a sentence why more than one laboratory or sampling provider is used (p. 9). |
| 30 | Initial Application saved as a draft |  |
| 31 | A Initial Application: results equal the independent calculation | 19 values |
| 32 | Returned application corrected and sent again; the old version is marked as revised |  |
| 33 | Refused: Initial Application: report of the VVB that was replaced | Custom logic error: Please correct the document: the assessed document is not assigned to this VVB. |
| 34 | Initial Application: BCarbon appoints another VVB | the document went back to "Complete" with the reason, and the developer chose the other VVB |
| 35 | Refused: positive opinion although one item does not conform | Custom logic error: Please correct the document: the opinion is positive although these items do not conform: laboratory. |
| 36 | Refused: VVB report with the same person as leader and second member | Custom logic error: Please correct the document: the second team member must be another person than the audit team leader (VVB Policy, 3). |
| 37 | Refused: VVB report signed by another person than the team leader | Custom logic error: Please correct the document: the audit team leader signs the report (VVB Policy, Annex B, p. 13). |
| 38 | Refused: VVB report after the end of the accreditation | Custom logic error: Please correct the document: the accreditation must be valid on the day of the report (VVB Policy, 2). |
| 39 | Refused: disclosure of conflicts of interest after the contract | Custom logic error: Please correct the document: the conflict of interest disclosure comes before the contract, and the contract before the report (VVB Policy, 4). |
| 40 | Refused: accreditation without the yearly proof of good standing | Custom logic error: Please correct the document: the yearly proof of good standing is missing (VVB Policy, 2). |
| 41 | Report of a VVB with a conditional approval accepted, without the date and the proof of an accreditation | the application was returned, corrected and sent again |
| 42 | Example Prairie Soil Project: validated and accepted |  |
| 43 | Refused: request above the limit of the year | Custom logic error: Please correct the document: the request of 370 is above the limit of 369 credits for this year (p. 56). |
| 44 | Refused: second year before the first | Custom logic error: Please correct the document: the report of year 1 is missing. |
| 45 | Refused: larger issuance with literature only | Custom logic error: Please correct the document: a larger issuance needs measured data of the project, so not "Literature only", and the agreement of BCarbon in words (p. 51). |
| 46 | Refused: compost of the application missing in the emissions | Custom logic error: Please correct the document: Emissions of the year: the application announced the source "Product"; add a row for it, with the quantity 0 if there was none (p. 29, 30). |
| 47 | A interim 1.1: results equal the independent calculation | 8 values |
| 48 | A interim 1.1: linked to the accepted application |  |
| 49 | Refused: next year while a report is open | Custom logic error: Please correct the document: finish the other open report of this project first; the report of year 1 is missing. |
| 50 | Refused: Interim Report: report of the VVB that was replaced | Custom logic error: Please correct the document: the assessed document is not assigned to this VVB. |
| 51 | Interim Report: BCarbon appoints another VVB | the document went back to "Complete" with the reason, and the developer chose the other VVB |
| 52 | Refused: positive review with every item "Not applicable" | Custom logic error: Please correct the document: a positive opinion needs a result for these items: completeness, management, accrual estimate, bau, emissions, interim limits, safeguards. |
| 53 | A interim 1.1, corrected: results equal the independent calculation | 8 values |
| 54 | A interim 1.1: returned by the VVB, corrected and sent again; still linked to the application |  |
| 55 | A interim 1.1: Interim Credits issued | 369 |
| 56 | Refused: yearly report with a new law but without its date | Error: {"type":"JSON_SCHEMA_VALIDATION_ERROR","details":[{"instancePath":"/activities","schemaPath":"#/allOf","message":"Field \\"requirement_date\\" is required.","keyword":"conditionFields","params":{}}]} |
| 57 | Refused: request for a year after a new law that requires the practices | Custom logic error: Please correct the document: the practices are required by law since 2028-01-01: no credits from that day (Additionality Framework, p. 3). |
| 58 | Refused: larger issuance that ignores the reduction | Custom logic error: Please correct the document: the request of 2100 is above the limit of 1116 credits for this year (p. 56). |
| 59 | A interim 1.2: results equal the independent calculation | 8 values |
| 60 | A interim 1.2: linked to the accepted application |  |
| 61 | A interim 1.2: Interim Credits issued | 700 |
| 62 | A interim 1.3: results equal the independent calculation | 8 values |
| 63 | A interim 1.3: linked to the accepted application |  |
| 64 | A interim 1.3: yearly report without a request accepted |  |
| 65 | A interim 1.4: results equal the independent calculation | 8 values |
| 66 | A interim 1.4: linked to the accepted application |  |
| 67 | A interim 1.4: Interim Credits issued | 453 |
| 68 | Refused: True-up Sampling in another season | Custom logic error: Please correct the document: the True-up Sampling must be 5 years after the baseline, at the same time of year (p. 7, 47); a True-up Period cannot be longer than 5 years (p. 7); Sampling points, North-01: the date is outside the sampling campaign; Sampling points, North-02: the date is outside the sampling ca |
| 69 | Refused: sampling point 11 m from its place | Custom logic error: Please correct the document: Sampling points, North-01 is 11.1 m from its place in the baseline (p. 40); Sampling points, North-01 was moved by 11 m: more than 10 m needs an agreement with BCarbon (p. 40, 42). |
| 70 | Refused: other laboratory without a discount | Custom logic error: Please correct the document: another laboratory needs a discount (p. 43, 61); describe in a sentence the other laboratory (p. 43). |
| 71 | Refused: a third of the points left out with a discount of 0.001 % | Custom logic error: Please correct the document: 13 point(s) of the baseline were not sampled again and the removed land does not explain it: add a discount for lost points of at least 32.5 % (p. 40, 42, 61); 13 point(s) of the baseline were not sampled again: fewer points need an agreement with BCarbon (p. 41, 42). |
| 72 | Refused: practices no longer in effect | Custom logic error: Please correct the document: land without the practices must be taken out of the table of sub-areas; then answer for the remaining area (p. 24, 47). |
| 73 | Refused: BAU scenario no longer valid, old values kept | Custom logic error: Please correct the document: describe in a sentence the new Business-as-Usual scenario (p. 18); the Business-as-Usual changes in the table must follow the new scenario (p. 18). |
| 74 | Refused: practice used by 90 % of the region without a discount | Custom logic error: Please correct the document: a practice used by 50 % or more needs a discount for common practice (p. 18, 26). |
| 75 | Refused: sampling after heavy rain without a discount | Custom logic error: Please correct the document: sampling after heavy rain or disturbance needs a discount (p. 25, 61). |
| 76 | Refused: almost no carbon of the spread compost taken off | Custom logic error: Please correct the document: the products brought in 130.6 tC (quantity x carbon content), the report takes off 0.001: correct it or say why less is taken off (p. 28). |
| 77 | Refused: lost points with a discount but without an agreement | Custom logic error: Please correct the document: 10 point(s) of the baseline were not sampled again: fewer points need an agreement with BCarbon (p. 41, 42). |
| 78 | Refused: points moved by 330 km with a discount of 0.001 % | Custom logic error: Please correct the document: describe in a sentence the moved points (p. 40, 42); Sampling points, North-01 was moved by 333960 m: more than 10 m needs an agreement with BCarbon (p. 40, 42); Sampling points, North-02 was moved by 333960 m: more than 10 m needs an agreement with BCarbon (p. 40, 42); Sampling p |
| 79 | Refused: diesel waived like a product | Custom logic error: Please correct the document: Emissions since the baseline, row 1: only products can be waived (p. 28); Emissions since the baseline, row 1: waiver reason must be one of Used before the project, Insignificant. |
| 80 | Refused: carbonates of the baseline left out, reason "-" | Custom logic error: Please correct the document: the baseline had carbonates in sub-area North; the inorganic carbon of its points is now 100 % lower: measure it again or give the reason (p. 45); the baseline had carbonates in sub-area South; the inorganic carbon of its points is now 100 % lower: measure it again or give the rea |
| 81 | Refused: carbon of the compost not taken off, reason "-" | Custom logic error: Please correct the document: the products brought in 130.6 tC (quantity x carbon content), the report takes off 0: correct it or say why less is taken off (p. 28). |
| 82 | Refused: land taken out with the reason "-" | Custom logic error: Please correct the document: describe in a sentence which land was removed and why (p. 47). |
| 83 | Refused: True-up Sampling of 30 days | Custom logic error: Please correct the document: the True-up Sampling must take less than a month (p. 4). |
| 84 | Refused: other statistical method with the description "-" | Custom logic error: Please correct the document: describe in a sentence the other statistical method and its approval (p. 58). |
| 85 | Refused: other depth layers than the baseline | Error: Field "same_depth": got "No", expected "Yes" |
| 86 | A final 1: results equal the independent calculation | 45 values |
| 87 | A final 1: earlier issues are taken off | issued before 1522, credits 937, buffer 105, shortfall 0 |
| 88 | A final 1, corrected: results equal the independent calculation | 45 values |
| 89 | A final 1: returned by BCarbon, corrected and sent again; the same earlier credits are taken off |  |
| 90 | Refused: Final Report: report of the VVB that was replaced | Custom logic error: Please correct the document: the assessed document is not assigned to this VVB. |
| 91 | Final Report: BCarbon appoints another VVB | the document went back to "Complete" with the reason, and the developer chose the other VVB |
| 92 | Refused: verification without a site visit | Custom logic error: Please correct the document: a verification needs a site visit (p. 17). |
| 93 | Refused: positive opinion with every item "Not applicable" | Custom logic error: Please correct the document: a positive opinion needs a result for these items: completeness, management, bau, additionality, stratification, sampling, laboratory, calculations, emissions, permanence, safeguards, uniqueness. |
| 94 | Refused: positive opinion with an open finding called Major | Custom logic error: Please correct the document: the material finding 1 is not closed (VVB Policy, 6). |
| 95 | Refused: positive opinion although the VVB found 500 t | Custom logic error: Please correct the document: the VVB found 500 t, the report has 2564.31 t of creditable carbon: the difference is above the materiality (VVB Policy, 6). |
| 96 | A final 1: True-up Credits issued to the developer | 937 |
| 97 | Refused: buffer record with another number | Error: "Readonly preset field (buffer_credits) can not be modified." |
| 98 | A final 1: buffer credits issued to the registry | 105 |
| 99 | Refused: commitment report for an eleventh year | Custom logic error: Please correct the document: the commitment lasts 10 years (p. 27). |
| 100 | Refused: commitment that begins before the date in the Final Report | Custom logic error: Please correct the document: the commitment does not begin before 2032-11-02, the date in the Final Report (p. 5, 15, 27). |
| 101 | Refused: commitment report before the end of its period | Custom logic error: Please correct the document: the report comes after the end of its period (p. 15). |
| 102 | Refused: commitment report for a period before the commitment | Custom logic error: Please correct the document: the period begins before the commitment. |
| 103 | Refused: yearly report after a Final Report that ended the project | Custom logic error: Please correct the document: the last Final Report ended the project and the 10-year commitment has begun (p. 15, 27). |
| 104 | Example Prairie Soil Project: report of the Minimal Disturbance Commitment accepted |  |
| 105 | Example Prairie Soil Project: trust chain of every issue | Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interi |
| 106 | Example Prairie Soil Project: the trust chains show the VVB of each report | first VVB, first VVB, first VVB, second VVB, second VVB |
| 107 | Example Prairie Soil Project: documents are signed by their authors | 18 documents |
| 108 | B Initial Application: results equal the independent calculation | 19 values |
| 109 | Example Two Period Soil Project: validated and accepted |  |
| 110 | B interim 1.1: results equal the independent calculation | 8 values |
| 111 | B interim 1.1: linked to the accepted application |  |
| 112 | B interim 1.1: Interim Credits issued | 558 |
| 113 | B interim 1.2: results equal the independent calculation | 8 values |
| 114 | B interim 1.2: linked to the accepted application |  |
| 115 | B interim 1.2: Interim Credits issued | 558 |
| 116 | Refused: project that ends after 3 years | Custom logic error: Please correct the document: a project lasts at least 5 years, this report ends year 3: the project continues with a new period (p. 6, 8). |
| 117 | B final 1: results equal the independent calculation | 45 values |
| 118 | B final 1: earlier issues are taken off | issued before 1116, credits 0, buffer 0, shortfall 199.5901349688712 |
| 119 | B final 1: closed without credits, shortfall shown | 199.5901349524507 |
| 120 | Refused: commitment report for a project that continues | Custom logic error: Please correct the document: the commitment begins when a Final Report has ended the project (p. 15). |
| 121 | Refused: year that the last Final Report already settled | Custom logic error: Please correct the document: the time before 2030-04-05 is settled by the last Final Report; the year begins on or after that day (p. 7, 47). |
| 122 | B interim 2.1: results equal the independent calculation | 8 values |
| 123 | B interim 2.1: linked to the accepted application |  |
| 124 | B interim 2.1: Interim Credits issued | 358 |
| 125 | B interim 2.2: results equal the independent calculation | 8 values |
| 126 | B interim 2.2: linked to the accepted application |  |
| 127 | B interim 2.2: reviewed request of 0 credits closed |  |
| 128 | Refused: lower Business-as-Usual gain than in the last Final Report | Custom logic error: Please correct the document: Sub-areas at the end, West: the business-as-usual gain since the baseline was 0.2 tC/ha in the last Final Report and is now 0: give the reason (p. 18); Sub-areas at the end, Hill: the business-as-usual gain since the baseline was 0.1 tC/ha in the last Final Report and is now 0: gi |
| 129 | B final 2: results equal the independent calculation | 45 values |
| 130 | B final 2: earlier issues are taken off | issued before 1474, credits 845, buffer 121, shortfall 0 |
| 131 | B final 2: True-up Credits issued to the developer | 845 |
| 132 | B final 2: buffer credits issued to the registry | 121 |
| 133 | Example Two Period Soil Project: trust chain of every issue | Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interi |
| 134 | Example Two Period Soil Project: the trust chains show the VVB of each report | first VVB, first VVB, first VVB, second VVB, second VVB, first VVB, first VVB, first VVB, second VVB, second VVB |
| 135 | Example Two Period Soil Project: documents are signed by their authors | 33 documents |
| 136 | VVB suspended by BCarbon | the developer can choose: Example Second Verification Services |
| 137 | Both projects: trust chain of every issue, after the suspension of the VVB | Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interi |
| 138 | Both projects: the trust chains show the VVB of each report, after the suspension of the VVB | first VVB, first VVB, first VVB, second VVB, second VVB, first VVB, first VVB, first VVB, second VVB, second VVB |
| 139 | Suspended VVB registered again and approved | the developer can choose: Example Second Verification Services, Example Verification Services |
| 140 | Policy and document schemas exported | BCarbon Soil 3.0 Disturbance Report, BCarbon Soil 3.0 Verification Report, BCarbon Soil 3.0 Buffer Record, BCarbon Soil 3.0 Final Report, BCarbon Soil 3.0 Interim Review, BCarbon Soil 3.0 Interim Report, BCarbon Soil 3.0 Validation Report, BCarbon Soil 3.0 Preliminary Report, BCarbon Soil 3.0 VVB Registration, BCarbon Soil 3.0 I |
| 141 | Dry-run transactions saved | 159 entries |
| 142 | Dry-run artifacts saved | 65 documents in the file |
| 143 | A draft of every main form is stored and issues nothing | final_report, interim_report, interim_review, project, validation_report, verification_report |

## Schema template

| No. | Step | Result |
| --- | --- | --- |
| 1 | Schema template imported | 41 forms, status DRAFT |
| 2 | Empty draft policy made |  |
| 3 | Template applied: all forms are in the policy | 41 forms |
