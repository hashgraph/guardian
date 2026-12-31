# Evidence of the test runs

Both runs were made in one job on a fresh machine, with the policy file of this folder, in Guardian's dry-run mode on a local test network.

| Item | Value |
| --- | --- |
| Guardian | 3.8.1, branch `develop`, commit `d6421aeaf7ca703cc6ac8655f8d72a0fa4b55850` |
| Policy file | `AWMS v2.0.policy` |
| SHA-256 of the policy file | `f72ad27d4e068f798314c1b2534d44a76df4ccf7996b176c5cefa7c197b0306f` |
| Data | the invented projects in [Tests](Tests) |

## What was done

1. **Browser run:** the forms of project A were filled in and submitted through the web interface by a scripted browser (Playwright), from the registration of the VVB to the issue of GSVERs. All roles take part and 2 faulty documents are refused on the screen. All fields were set with the controls of the page and the tables were uploaded as CSV files. The interface was not tested by hand.
2. **API run:** the documents of projects A and B were sent through the Guardian API. This run also covers 36 faulty documents that must be refused, a draft, a returned and corrected report, and a second monitoring period.
3. **Comparison:** the numbers calculated by Guardian were compared with `Tests/independent_calculation.py`, year by year.

| Proof | File |
| --- | --- |
| Pictures of the browser run | [USER_GUIDE.md](USER_GUIDE.md) |
| Video of the browser run, 6 times faster | [walkthrough.webm](Assets/walkthrough.webm) |
| Documents stored by Guardian, browser run | [browser run - documents.json](<Tests/dry-run/browser run - documents.json>) |
| Documents stored by Guardian, API run | [API run - documents.json](<Tests/dry-run/API run - documents.json>) |

## Steps of the browser run

28 steps, all passed.

| No. | Step | Result |
| --- | --- | --- |
| 1 | Dry run restarted: no users and documents left |  |
| 2 | Role chosen: Project Developer |  |
| 3 | Role chosen: VVB |  |
| 4 | Form filled in: vvb | 6 fields filled in, 0 read-only, 0 not shown; 5 of 5 required answered |
| 5 | Form submitted in the browser: vvb |  |
| 6 | Button pressed: Approve |  |
| 7 | VVB approved |  |
| 8 | Form filled in: design | 235 fields filled in, 0 read-only, 0 not shown; 222 of 222 required answered |
| 9 | Refused on screen: thermal-efficiency-below-40 | Value 35 is not greater than or equal to "40" |
| 10 | Form submitted in the browser: design |  |
| 11 | Design document calculated | 14009 GSVERs in the list, equal to the independent calculation |
| 12 | Button pressed: List |  |
| 13 | VVB chosen from the list |  |
| 14 | Form filled in: validation | 86 fields filled in, 0 read-only, 0 not shown; 85 of 85 required answered |
| 15 | Form submitted in the browser: validation |  |
| 16 | Button pressed: Register |  |
| 17 | Form filled in: monitoring | 71 fields filled in, 4 read-only, 0 not shown; 68 of 68 required answered |
| 18 | Form submitted in the browser: monitoring |  |
| 19 | Monitoring report calculated | 2648 GSVERs in the list, equal to the independent calculation |
| 20 | VVB chosen from the list |  |
| 21 | Form filled in: verification | 80 fields filled in, 0 read-only, 0 not shown; 79 of 79 required answered |
| 22 | Refused on screen: verified-amount-differs | AWMS v2.0 Monitoring Report · verified_reductions |
| 23 | Form submitted in the browser: verification |  |
| 24 | Button pressed: Issue |  |
| 25 | GSVERs issued | 2648 |
| 26 | Trust chain shown |  |
| 27 | GSVERs shown to the developer | 2648 |
| 28 | Documents of the browser run saved | 12 entries |

## Steps of the API run

78 steps, all passed.

| No. | Step | Result |
| --- | --- | --- |
| 1 | Standard Registry is ready |  |
| 2 | Policy file imported | Gold Standard - Animal manure management and biogas use for thermal energy generation (AWMS) v2.0 |
| 3 | Policy validates without errors | 180 blocks, 125 warnings |
| 4 | Dry run started |  |
| 5 | User with the role Project Developer |  |
| 6 | User with the role VVB |  |
| 7 | Refused: VVB that does not confirm its independence | Error: Field "impartiality": got "No", expected "Yes" |
| 8 | VVB registered and approved |  |
| 9 | Refused: crediting period ends before it starts | Error: Field "crediting_end": Value "2026-06-30" is not greater than "2027-07-01" |
| 10 | Refused: thermal efficiency below 40 % | Error: Field "thermal_efficiency": Value 35 is not greater than or equal to "40" |
| 11 | Refused: developer does not own the reductions | Error: Field "developer_owns": got "No", expected "Yes" |
| 12 | Refused: safeguard risk without mitigation | Error: Field "principle_3": Value "Risk identified, not mitigated" must not equal "Risk identified, not mitigated" |
| 13 | Refused: years do not add up to the crediting period | Custom logic error: Please correct the document: the calendar years of the period 2027-07-01 to 2032-05-31 must have these days: 2027: 184, 2028: 366, 2029: 365, 2030: 365, 2031: 365, 2032: 152. |
| 14 | Refused: positive list at large scale | Custom logic error: Please correct the document: large-scale activities cannot use the positive list (6.2.1). |
| 15 | Refused: more standard adults than persons | Custom logic error: Please correct the document: Table 1 (baseline data), row 1: there cannot be more standard adults than persons (7.3.6.7 c); Table 1 (baseline data), row 2: there cannot be more standard adults than persons (7.3.6.7 c). |
| 16 | Refused: verified LCA of the digesters without a value | Custom logic error: Please correct the document: Table 14 (activity data), row 1: the value of the verified LCA is missing (9.3.2). |
| 17 | Refused: technology is common practice | Custom logic error: Please correct the document: the technology is common practice: P_sim / P_all must be below 25 % (6.7.2.1). |
| 18 | Refused: no correction for the Hawthorne effect without evidence | Custom logic error: Please correct the document: no correction for the Hawthorne effect needs a reason and its evidence (10.1.4.1, 10.1.5.3). |
| 19 | Refused: area misspelled in a table | Custom logic error: Please correct the document: 6 table row(s) are missing or do not fit together: check that areas, livestock types and years are spelled as in their first table, that every area and livestock type has its rows, and that the shares of an area add up correctly. |
| 20 | Refused: baseline fuels listed twice | Custom logic error: Please correct the document: Table 4 (baseline data), row 4 has the same Target area, Fuel as an earlier row and would be counted twice: add the amounts up in one row, or give the rows different names; Table 4 (baseline data), row 5 has the same Target area, Fuel as an earlier row and would be counted twice:  |
| 21 | Refused: fuel row twice under an area name that only looks the same | Custom logic error: Please correct the document: Table 4 (baseline data), row 4 has the same Target area, Fuel as an earlier row and would be counted twice: add the amounts up in one row, or give the rows different names. |
| 22 | Refused: a tenth of the digesters in the table of embodied emissions | Custom logic error: Please correct the document: the technology-days of 2027 need more digesters than the 85 of the table of embodied emissions (Table 14, 9.3); the technology-days of 2028 need more digesters than the 85 of the table of embodied emissions (Table 14, 9.3); the technology-days of 2029 need more digesters than the  |
| 23 | Refused: same technology and shared assets as another project | Custom logic error: Please correct the document: the same technology with shared assets belongs to the other project at this location; units of another project are excluded (A.3.3; 3.2.9.1 e). |
| 24 | Refused: renewal without the Gold Standard ID | Custom logic error: Please correct the document: a renewal needs the Gold Standard ID of the activity and the second or third crediting period (17.1). |
| 25 | Design document saved as a draft |  |
| 26 | Changed constant of the methodology is put back | sent 1.5, stored 28 |
| 27 | Synthetic example: Household biogas from animal manure: design document submitted |  |
| 28 | Design document A: results equal the independent calculation | 208 values |
| 29 | Returned design document corrected and sent again; the old version is marked as revised |  |
| 30 | Synthetic example: Household biogas from animal manure: listed and assigned to the VVB |  |
| 31 | Refused: positive opinion although one item is not met | Custom logic error: Please correct the report: the opinion is positive although 1 item(s) do not meet the requirements and 0 request(s) are open. |
| 32 | Refused: positive validation with every item "Not applicable" | Custom logic error: Please correct the report: a positive opinion needs a conclusion for these items: project information, eligibility ownership, technology, applicability, boundary, baseline scenario, regulatory surplus, additionality, baseline survey, baseline fuel, emission factors, uncertainty, activity emissions, leakage, e |
| 33 | Refused: positive validation with an open request in the table | Custom logic error: Please correct the report: the table of findings has 1 open request(s) (status not "Closed"), the report counts 0. |
| 34 | Synthetic example: Household biogas from animal manure: validated and registered |  |
| 35 | Refused: renewal that starts inside the earlier crediting period | Custom logic error: Please correct the document: the crediting period starts before the end of the earlier one, 2032-06-30. |
| 36 | Refused: usage survey listed twice, with a reason for the higher result | Custom logic error: Please correct the document: Table 2 (activity data), row 5 has the same Calendar year, Target area, Age cohort as an earlier row and would be counted twice: add the amounts up in one row, or give the rows different names; Table 2 (activity data), row 6 has the same Calendar year, Target area, Age cohort as a |
| 37 | Refused: replaced fertiliser listed twice | Custom logic error: Please correct the document: Table 16 (activity data), row 3 has the same Calendar year, Digestate used (t), Synthetic fertiliser replaced (t per t of digestate), EF of the fertiliser (tCO2e/t) as an earlier row and would be counted twice: add the amounts up in one row, or give the rows different names; Table |
| 38 | Refused: fuel consumption written with an extra zero in front | Custom logic error: Please correct the document: Table 11 (activity data), row 1, Mean consumption (t, or m3 for biogas, per household and day) must be a number of at least 0, written like 1.5; Table 11 (activity data), row 2, Mean consumption (t, or m3 for biogas, per household and day) must be a number of at least 0, written l |
| 39 | Refused: other stoves in use, but no other fuel in the kitchen test | Custom logic error: Please correct the document: households still use other stoves (D.4), but Table 11 has no other fuel than biogas (BGTA 39, 46). |
| 40 | Refused: data excluded after the calibration, but no gap described | Custom logic error: Please correct the document: data were excluded because of the calibration: describe in section D.4 which data are missing and how they were replaced. |
| 41 | Refused: monitoring period outside the crediting period | Error: Validation failed: Checked 1 condition across 1 source: |
| 42 | Refused: usage survey with 30 households for one of two technologies | Custom logic error: Please correct the document: the usage survey of cohort Age 0-1, 2027, technology 2 has 30 households; at least 50, or all units, are needed (BGTA 32); the usage survey of cohort Age 0-1, 2028, technology 2 has 30 households; at least 50, or all units, are needed (BGTA 32). |
| 43 | Refused: own values for coal with a source for charcoal | Custom logic error: Please correct the document: Table 11 (activity data), row 3: the values of Coal are not those of Annex 2; name this fuel and state the source of its values; the reductions are above the estimate of the design document: give the reasons in section E.6. |
| 44 | Refused: lower fNRB of the charcoal still used, with "n/a" as reason | Custom logic error: Please correct the document: Table 11 (activity data), row 3: the fNRB of Charcoal is lower than in the baseline; use the value of the baseline, or give the reason and its evidence below Table 13. |
| 45 | Synthetic example: Household biogas from animal manure, report 1: submitted |  |
| 46 | Monitoring report A: results equal the independent calculation | 80 values |
| 47 | Synthetic example: Household biogas from animal manure, report 1: linked to the registered design document |  |
| 48 | Refused: positive verification with every item "Not applicable" | Custom logic error: Please correct the report: a positive opinion needs a conclusion for these items: implementation, monitoring system, activity database, usage, consistency, manure, fuel use, leakage, digestate, calculation, comparison, safeguards, stakeholders, sdg, double issuance. |
| 49 | Refused: positive verification with a misstatement of 60 % | Custom logic error: Please correct the report: the misstatement of 60 % is above the materiality threshold of 5 %. |
| 50 | Refused: verified amount differs from the monitoring report | Error: Validation failed: Checked 1 condition across 1 source: |
| 51 | Refused: corrected report with units that are not in the table | Custom logic error: Please correct the document: the units commissioned in the period (BGTA 33, 34) are not all in the table of embodied emissions. |
| 52 | Corrected monitoring report A: results equal the independent calculation | 80 values |
| 53 | Synthetic example: Household biogas from animal manure, report 1: returned, corrected and sent again; the old version is marked as revised |  |
| 54 | Synthetic example: Household biogas from animal manure, report 1: GSVERs issued | 2648 from the report; issued so far: 2648 |
| 55 | Synthetic example: Household biogas from animal manure, report 1: issued amount equals the independent calculation | 2648 |
| 56 | Refused: second report for the same days | Custom logic error: Please correct the document: another report of this project already covers days of this period. |
| 57 | Refused: batch of embodied emissions left out in the second report | Custom logic error: Please correct the document: batch B1 of the last report is missing in the table of embodied emissions. |
| 58 | Synthetic example: Household biogas from animal manure, report 2: submitted |  |
| 59 | Monitoring report A 2: results equal the independent calculation | 80 values |
| 60 | Synthetic example: Household biogas from animal manure, report 2: linked to the registered design document |  |
| 61 | Synthetic example: Household biogas from animal manure, report 2: GSVERs issued | 2225 from the report; issued so far: 2648, 2225 |
| 62 | Synthetic example: Household biogas from animal manure, report 2: issued amount equals the independent calculation | 2225 |
| 63 | Synthetic example: Household biogas from animal manure: documents are signed by their authors | 9 documents |
| 64 | Synthetic example: Household biogas from animal manure: trust chain | GSVERs: found; Monitoring report: found; Verification report: found; Project design document: found; Validation report: found; VVB: found |
| 65 | Synthetic example: Biogas from pig manure on a farm: design document submitted |  |
| 66 | Design document B: results equal the independent calculation | 208 values |
| 67 | Synthetic example: Biogas from pig manure on a farm: listed and assigned to the VVB |  |
| 68 | Synthetic example: Biogas from pig manure on a farm: validated and registered |  |
| 69 | Synthetic example: Biogas from pig manure on a farm, report 1: submitted |  |
| 70 | Monitoring report B: results equal the independent calculation | 80 values |
| 71 | Synthetic example: Biogas from pig manure on a farm, report 1: linked to the registered design document |  |
| 72 | Synthetic example: Biogas from pig manure on a farm, report 1: GSVERs issued | 592 from the report; issued so far: 2648, 2225, 592 |
| 73 | Synthetic example: Biogas from pig manure on a farm, report 1: issued amount equals the independent calculation | 592 |
| 74 | Synthetic example: Biogas from pig manure on a farm: documents are signed by their authors | 13 documents |
| 75 | Synthetic example: Biogas from pig manure on a farm: trust chain | GSVERs: found; Monitoring report: found; Verification report: found; Project design document: found; Validation report: found; VVB: found |
| 76 | Policy and document schemas exported | VVB Registration, AWMS v2.0 Verification Report, AWMS v2.0 Validation Report, AWMS v2.0 Monitoring Report, AWMS v2.0 Project Design Document |
| 77 | Dry-run transactions saved | 58 entries |
| 78 | Dry-run artifacts saved | 26 entries |
