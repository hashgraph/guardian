# Evidence of the test runs

Both runs were made in one job on a fresh machine, with the policy file of this folder, in Guardian's dry-run mode on a local test network.

| Item | Value |
| --- | --- |
| Guardian | 3.8.1, branch `develop`, commit `d6421aeaf7ca703cc6ac8655f8d72a0fa4b55850` |
| Policy file | `BCarbon Soil Carbon Protocol 3.0.policy` |
| SHA-256 of the policy file | `1323c1e0cc20ea3f42f72e59f9eab05932c17ace0762c8983e896c4fb3018b15` |
| Data | the invented projects in [Tests](Tests) |

## What was done

1. **Browser run:** the forms of project A were filled in and submitted through the web interface by a scripted browser (Playwright), from the registration of the VVB to the issue of the True-up and buffer credits. All roles take part and 1 faulty document is refused on the screen. All fields were set with the controls of the page and the tables were uploaded as CSV files. The interface was not tested by hand.
2. **API run:** the documents of projects A and B were sent through the Guardian API. This run also covers 36 faulty documents that must be refused, drafts, a refused VVB, returned and corrected documents, and a second True-up Period.
3. **Schema template:** the template file was imported and applied to an empty policy.
4. **Comparison:** the numbers calculated by Guardian were compared with `Tests/independent_calculation.py`, for each sub-area.

| Proof | File |
| --- | --- |
| Pictures of the browser run | [USER_GUIDE.md](USER_GUIDE.md) |
| Video of the browser run, 9 times faster | [walkthrough.webm](Assets/walkthrough.webm) |
| Documents stored by Guardian, browser run | [browser run - documents.json](<Tests/dry-run/browser run - documents.json>) |
| Documents stored by Guardian, API run | [API run - documents.json](<Tests/dry-run/API run - documents.json>) |

## Steps of the browser run

63 steps, all passed.

| No. | Step | Result |
| --- | --- | --- |
| 1 | Dry run restarted: no users and documents left |  |
| 2 | Role chosen: Project Developer |  |
| 3 | Role chosen: VVB |  |
| 4 | Form filled in: vvb | 16 fields filled in, 0 read-only, 0 not shown; 15 of 15 required answered |
| 5 | Form submitted in the browser: vvb |  |
| 6 | Button pressed: Approve |  |
| 7 | VVB approved |  |
| 8 | Form filled in: preliminary | 21 fields filled in, 0 read-only, 0 not shown; 18 of 18 required answered |
| 9 | Form submitted in the browser: preliminary |  |
| 10 | Form filled in: application | 170 fields filled in, 0 read-only, 0 not shown; 156 of 156 required answered |
| 11 | Refused on screen: statistical-power-below-60 | Value 50 is not greater than or equal to "60" |
| 12 | Form submitted in the browser: application |  |
| 13 | Button pressed: Reviewed |  |
| 14 | Button pressed: Complete |  |
| 15 | VVB chosen from the list |  |
| 16 | Form filled in: validation | 29 fields filled in, 0 read-only, 0 not shown; 29 of 29 required answered |
| 17 | Form submitted in the browser: validation |  |
| 18 | Button pressed: Accept |  |
| 19 | Project validated and accepted |  |
| 20 | Form filled in: interim | 27 fields filled in, 0 read-only, 0 not shown; 20 of 20 required answered |
| 21 | Form submitted in the browser: interim |  |
| 22 | Button pressed: Complete |  |
| 23 | VVB chosen from the list |  |
| 24 | Form filled in: review | 24 fields filled in, 0 read-only, 0 not shown; 24 of 24 required answered |
| 25 | Form submitted in the browser: review |  |
| 26 | Button pressed: Issue |  |
| 27 | Year 1: Interim Credits issued | 369 |
| 28 | Form filled in: interim | 27 fields filled in, 0 read-only, 0 not shown; 20 of 20 required answered |
| 29 | Form submitted in the browser: interim |  |
| 30 | Button pressed: Complete |  |
| 31 | VVB chosen from the list |  |
| 32 | Form filled in: review | 24 fields filled in, 0 read-only, 0 not shown; 24 of 24 required answered |
| 33 | Form submitted in the browser: review |  |
| 34 | Button pressed: Issue |  |
| 35 | Year 2: Interim Credits issued | 700 |
| 36 | Form filled in: interim | 27 fields filled in, 0 read-only, 0 not shown; 20 of 20 required answered |
| 37 | Form submitted in the browser: interim |  |
| 38 | Button pressed: Accept |  |
| 39 | Year 3: accepted without a request |  |
| 40 | Form filled in: interim | 28 fields filled in, 0 read-only, 0 not shown; 21 of 21 required answered |
| 41 | Form submitted in the browser: interim |  |
| 42 | Button pressed: Complete |  |
| 43 | VVB chosen from the list |  |
| 44 | Form filled in: review | 24 fields filled in, 0 read-only, 0 not shown; 24 of 24 required answered |
| 45 | Form submitted in the browser: review |  |
| 46 | Button pressed: Issue |  |
| 47 | Year 4: Interim Credits issued | 453 |
| 48 | Form filled in: final | 44 fields filled in, 0 read-only, 0 not shown; 41 of 41 required answered |
| 49 | Form submitted in the browser: final |  |
| 50 | Final Report calculated | 937 credits in the list, equal to the independent calculation |
| 51 | Button pressed: Complete |  |
| 52 | VVB chosen from the list |  |
| 53 | Form filled in: verification | 36 fields filled in, 0 read-only, 0 not shown; 36 of 36 required answered |
| 54 | Form submitted in the browser: verification |  |
| 55 | Button pressed: Issue |  |
| 56 | Form filled in: buffer | 2 fields filled in, 3 read-only, 0 not shown; 1 of 1 required answered |
| 57 | Form submitted in the browser: buffer |  |
| 58 | True-up and buffer credits issued | 937 and 105 |
| 59 | Trust chain shown |  |
| 60 | Form filled in: disturbance | 11 fields filled in, 0 read-only, 0 not shown; 10 of 10 required answered |
| 61 | Form submitted in the browser: disturbance |  |
| 62 | Credits shown to the developer | 937 |
| 63 | Documents of the browser run saved | 30 entries |

## Steps of the API run

99 steps, all passed.

| No. | Step | Result |
| --- | --- | --- |
| 1 | Standard Registry is ready |  |
| 2 | Policy file imported | BCarbon - Soil Carbon Protocol v3.0 |
| 3 | Policy validates without errors | 309 blocks, 215 warnings |
| 4 | Dry run started |  |
| 5 | User with the role Project Developer |  |
| 6 | User with the role VVB |  |
| 7 | Refused: VVB that also gives advice | Error: Field "no_consulting": got "No", expected "Yes" |
| 8 | VVB refused by BCarbon and registered again |  |
| 9 | VVB registered and approved |  |
| 10 | Preliminary Report sent and reviewed |  |
| 11 | Refused: activity required by law | Error: Field "no_legal_requirement": got "No", expected "Yes" |
| 12 | Refused: no Minimal Disturbance Commitment | Error: Field "disturbance_commitment": got "No", expected "Yes" |
| 13 | Refused: practice already used by half of the region | Custom logic error: Please correct the document: a practice used by 50 % or more is common practice (Additionality Framework, step 3). |
| 14 | Refused: samples in another order | Custom logic error: Please correct the document: Samples, row 1 must be point North-01, layer 1 (sort the rows like the table of points). |
| 15 | Refused: bulk density in kg/m3 | Custom logic error: Please correct the document: Samples, row 1: bulk density must be between 0.05 and 2.65; Samples, row 2: bulk density must be between 0.05 and 2.65; Samples, row 3: bulk density must be between 0.05 and 2.65; Samples, row 4: bulk density must be between 0.05 and 2.65; Samples, row 5: bulk density must be betw |
| 16 | Refused: point with the name 1.10, which is the same number as 1.1 | Custom logic error: Please correct the document: Sampling points, 1.10: the name "1.10" would be read as the number 1.1; add a letter, for example P1.10. |
| 17 | Refused: sub-area with an accented name | Custom logic error: Please correct the document: Sub-areas, Norté: the name "Norté" has other signs than plain letters, digits, space, dot and hyphen. |
| 18 | Refused: carbon content written with a leading zero | Custom logic error: Please correct the document: Samples, row 1: total carbon must be a number such as 1.5. |
| 19 | Refused: two points at the same place | Custom logic error: Please correct the document: Sampling points, North-02 has the same place as point North-01. |
| 20 | Refused: sampling plan approved after the sampling | Custom logic error: Please correct the document: the sampling plan is approved before the sampling (p. 38). |
| 21 | Initial Application saved as a draft |  |
| 22 | A Initial Application: results equal the independent calculation | 18 values |
| 23 | Returned application corrected and sent again; the old version is marked as revised |  |
| 24 | Refused: positive opinion although one item does not conform | Custom logic error: Please correct the document: the opinion is positive although these items do not conform: laboratory. |
| 25 | Example Prairie Soil Project: validated and accepted |  |
| 26 | Refused: request above the limit of the year | Custom logic error: Please correct the document: the request of 370 is above the limit of 369 credits for this year (p. 56). |
| 27 | Refused: second year before the first | Custom logic error: Please correct the document: the report of year 1 is missing. |
| 28 | A interim 1.1: results equal the independent calculation | 8 values |
| 29 | A interim 1.1: linked to the accepted application |  |
| 30 | Refused: next year while a report is open | Custom logic error: Please correct the document: finish the other open report of this project first; the report of year 1 is missing. |
| 31 | Refused: positive review with every item "Not applicable" | Custom logic error: Please correct the document: a positive opinion needs a result for these items: completeness, management, accrual estimate, bau, emissions, interim limits, safeguards. |
| 32 | A interim 1.1, corrected: results equal the independent calculation | 8 values |
| 33 | A interim 1.1: returned by the VVB, corrected and sent again; still linked to the application |  |
| 34 | A interim 1.1: Interim Credits issued | 369 |
| 35 | Refused: larger issuance that ignores the reduction | Custom logic error: Please correct the document: the request of 2100 is above the limit of 1116 credits for this year (p. 56). |
| 36 | A interim 1.2: results equal the independent calculation | 8 values |
| 37 | A interim 1.2: linked to the accepted application |  |
| 38 | A interim 1.2: Interim Credits issued | 700 |
| 39 | A interim 1.3: results equal the independent calculation | 8 values |
| 40 | A interim 1.3: linked to the accepted application |  |
| 41 | A interim 1.3: yearly report without a request accepted |  |
| 42 | A interim 1.4: results equal the independent calculation | 8 values |
| 43 | A interim 1.4: linked to the accepted application |  |
| 44 | A interim 1.4: Interim Credits issued | 453 |
| 45 | Refused: True-up Sampling in another season | Custom logic error: Please correct the document: the True-up Sampling must be 5 years after the baseline, at the same time of year (p. 7, 47); a True-up Period cannot be longer than 5 years (p. 7); Sampling points, North-01: the date is outside the sampling campaign; Sampling points, North-02: the date is outside the sampling ca |
| 46 | Refused: sampling point 11 m from its place | Custom logic error: Please correct the document: Sampling points, North-01 is 11.1 m from its place in the baseline (p. 40); Sampling points, North-01 was moved by 11 m: more than 10 m needs an agreement with BCarbon (p. 40, 42). |
| 47 | Refused: other laboratory without a discount | Custom logic error: Please correct the document: another laboratory needs a discount (p. 43, 61). |
| 48 | Refused: a third of the points left out with a discount of 0.001 % | Custom logic error: Please correct the document: 13 point(s) of the baseline were not sampled again and the removed land does not explain it: add a discount for lost points of at least 32.5 % (p. 40, 42, 61); 13 point(s) of the baseline were not sampled again: fewer points need an agreement with BCarbon (p. 41, 42). |
| 49 | Refused: practices no longer in effect | Custom logic error: Please correct the document: land without the practices must be taken out of the table of sub-areas; then answer for the remaining area (p. 24, 47). |
| 50 | Refused: BAU scenario no longer valid, old values kept | Custom logic error: Please correct the document: the Business-as-Usual changes in the table must follow the new scenario (p. 18). |
| 51 | Refused: practice used by 90 % of the region without a discount | Custom logic error: Please correct the document: a practice used by 50 % or more needs a discount for common practice (p. 18, 26). |
| 52 | Refused: sampling after heavy rain without a discount | Custom logic error: Please correct the document: sampling after heavy rain or disturbance needs a discount (p. 25, 61). |
| 53 | Refused: almost no carbon of the spread compost taken off | Custom logic error: Please correct the document: the products brought in 130.6 tC (quantity x carbon content), the report takes off 0.001: correct it or say why less is taken off (p. 28). |
| 54 | Refused: lost points with a discount but without an agreement | Custom logic error: Please correct the document: 10 point(s) of the baseline were not sampled again: fewer points need an agreement with BCarbon (p. 41, 42). |
| 55 | Refused: points moved by 330 km with a discount of 0.001 % | Custom logic error: Please correct the document: Sampling points, North-01 was moved by 333960 m: more than 10 m needs an agreement with BCarbon (p. 40, 42); Sampling points, North-02 was moved by 333960 m: more than 10 m needs an agreement with BCarbon (p. 40, 42); Sampling points, North-03 was moved by 333960 m: more than 10 m |
| 56 | Refused: diesel waived like a product | Custom logic error: Please correct the document: Emissions since the baseline, row 1: only products can be waived (p. 28); Emissions since the baseline, row 1: waiver reason must be one of Used before the project, Insignificant. |
| 57 | Refused: other depth layers than the baseline | Error: Field "same_depth": got "No", expected "Yes" |
| 58 | A final 1: results equal the independent calculation | 45 values |
| 59 | A final 1: earlier issues are taken off | issued before 1522, credits 937, buffer 105, shortfall 0 |
| 60 | A final 1, corrected: results equal the independent calculation | 45 values |
| 61 | A final 1: returned by BCarbon, corrected and sent again; the same earlier credits are taken off |  |
| 62 | Refused: verification without a site visit | Custom logic error: Please correct the document: a verification needs a site visit (p. 17). |
| 63 | Refused: positive opinion with every item "Not applicable" | Custom logic error: Please correct the document: a positive opinion needs a result for these items: completeness, management, bau, additionality, stratification, sampling, laboratory, calculations, emissions, permanence, safeguards, uniqueness. |
| 64 | Refused: positive opinion with an open finding called Major | Custom logic error: Please correct the document: the material finding 1 is not closed (VVB Policy, 6). |
| 65 | Refused: positive opinion although the VVB found 500 t | Custom logic error: Please correct the document: the VVB found 500 t, the report has 2564.31 t of creditable carbon: the difference is above the materiality (VVB Policy, 6). |
| 66 | A final 1: True-up Credits issued to the developer | 937 |
| 67 | Refused: buffer record with another number | Error: "Readonly preset field (buffer_credits) can not be modified." |
| 68 | A final 1: buffer credits issued to the registry | 105 |
| 69 | Example Prairie Soil Project: report of the Minimal Disturbance Commitment accepted |  |
| 70 | Example Prairie Soil Project: trust chain of every issue | Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interi |
| 71 | Example Prairie Soil Project: documents are signed by their authors | 16 documents |
| 72 | B Initial Application: results equal the independent calculation | 18 values |
| 73 | Example Two Period Soil Project: validated and accepted |  |
| 74 | B interim 1.1: results equal the independent calculation | 8 values |
| 75 | B interim 1.1: linked to the accepted application |  |
| 76 | B interim 1.1: Interim Credits issued | 558 |
| 77 | B interim 1.2: results equal the independent calculation | 8 values |
| 78 | B interim 1.2: linked to the accepted application |  |
| 79 | B interim 1.2: Interim Credits issued | 558 |
| 80 | B final 1: results equal the independent calculation | 45 values |
| 81 | B final 1: earlier issues are taken off | issued before 1116, credits 0, buffer 0, shortfall 199.5901349688712 |
| 82 | B final 1: closed without credits, shortfall shown | 199.5901349524507 |
| 83 | Refused: year that the last Final Report already settled | Custom logic error: Please correct the document: the time before 2030-04-05 is settled by the last Final Report; the year begins on or after that day (p. 7, 47). |
| 84 | B interim 2.1: results equal the independent calculation | 8 values |
| 85 | B interim 2.1: linked to the accepted application |  |
| 86 | B interim 2.1: Interim Credits issued | 358 |
| 87 | B interim 2.2: results equal the independent calculation | 8 values |
| 88 | B interim 2.2: linked to the accepted application |  |
| 89 | B interim 2.2: reviewed request of 0 credits closed |  |
| 90 | B final 2: results equal the independent calculation | 45 values |
| 91 | B final 2: earlier issues are taken off | issued before 1474, credits 845, buffer 121, shortfall 0 |
| 92 | B final 2: True-up Credits issued to the developer | 845 |
| 93 | B final 2: buffer credits issued to the registry | 121 |
| 94 | Example Two Period Soil Project: trust chain of every issue | Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interim or Final Report, VVB review or verification, Initial Application, VVB / Soil Carbon Credits, Interi |
| 95 | Example Two Period Soil Project: documents are signed by their authors | 31 documents |
| 96 | Policy and document schemas exported | BCarbon Soil 3.0 Disturbance Report, BCarbon Soil 3.0 Verification Report, BCarbon Soil 3.0 Buffer Record, BCarbon Soil 3.0 Final Report, BCarbon Soil 3.0 Interim Review, BCarbon Soil 3.0 Interim Report, BCarbon Soil 3.0 Validation Report, BCarbon Soil 3.0 Preliminary Report, BCarbon Soil 3.0 VVB Registration, BCarbon Soil 3.0 I |
| 97 | Dry-run transactions saved | 143 entries |
| 98 | Dry-run artifacts saved | 66 entries |
| 99 | A draft of every main form is stored and issues nothing | final_report, interim_report, interim_review, project, validation_report, verification_report |

## Schema template

| No. | Step | Result |
| --- | --- | --- |
| 1 | Schema template imported | 41 forms, status DRAFT |
| 2 | Empty draft policy made |  |
| 3 | Template applied: all forms are in the policy | 41 forms |
