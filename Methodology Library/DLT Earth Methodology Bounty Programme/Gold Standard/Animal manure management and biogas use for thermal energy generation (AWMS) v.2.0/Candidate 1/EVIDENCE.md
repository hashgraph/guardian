# Evidence of the test runs

Both runs were made in one job on a fresh machine, with the policy file of this folder, in Guardian's dry-run mode on a local test network.

| Item | Value |
| --- | --- |
| Guardian | 3.8.1, branch `develop`, commit `d6421aeaf7ca703cc6ac8655f8d72a0fa4b55850` |
| Policy file | `AWMS v2.0.policy` |
| SHA-256 of the policy file | `f9bab903a8cdc2766d0bd3dcf9d5a07269398f8cdd87d15b98352831cfaae2a7` |
| Data | the invented projects in [Tests](Tests) |

## What was done

1. **Browser run:** the forms of project A were filled in and submitted through the web interface by a scripted browser (Playwright), from the registration of the VVB to the issue of GSVERs. All roles take part and 2 faulty documents are refused on the screen. All fields were set with the controls of the page and the tables were uploaded as CSV files. The interface was not tested by hand.
2. **API run:** the documents of projects A and B were sent through the Guardian API. This run also covers 32 faulty documents that must be refused, a draft, a returned and corrected report, and a second monitoring period.
3. **Comparison:** the numbers calculated by Guardian were compared with `Tests/independent_calculation.py`, year by year.

| Proof | File |
| --- | --- |
| Pictures of the browser run | [USER_GUIDE.md](USER_GUIDE.md) |
| Video of the browser run, 7 times faster | [walkthrough.webm](Assets/walkthrough.webm) |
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
| 8 | Form filled in: design | 234 fields filled in, 0 read-only, 0 not shown; 222 of 222 required answered |
| 9 | Refused on screen: thermal-efficiency-below-40 | Value 35 is not greater than or equal to "40" |
| 10 | Form submitted in the browser: design |  |
| 11 | Design document calculated | 14009 GSVERs in the list, equal to the independent calculation |
| 12 | Button pressed: List |  |
| 13 | VVB chosen from the list |  |
| 14 | Form filled in: validation | 86 fields filled in, 0 read-only, 0 not shown; 85 of 85 required answered |
| 15 | Form submitted in the browser: validation |  |
| 16 | Button pressed: Register |  |
| 17 | Form filled in: monitoring | 70 fields filled in, 4 read-only, 0 not shown; 68 of 68 required answered |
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

74 steps, all passed.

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
| 14 | Refused: technology is common practice | Custom logic error: Please correct the document: the technology is common practice: P_sim / P_all must be below 25 % (6.7.2.1). |
| 15 | Refused: no correction for the Hawthorne effect without evidence | Custom logic error: Please correct the document: no correction for the Hawthorne effect needs a reason and its evidence (10.1.4.1, 10.1.5.3). |
| 16 | Refused: area misspelled in a table | Custom logic error: Please correct the document: 6 table row(s) are missing or do not fit together: check that areas, livestock types and years are spelled as in their first table, that every area and livestock type has its rows, and that the shares of an area add up correctly. |
| 17 | Refused: baseline fuels listed twice | Custom logic error: Please correct the document: Table 4 (baseline data), row 4 has the same Target area, Fuel as an earlier row and would be counted twice: add the amounts up in one row, or give the rows different names; Table 4 (baseline data), row 5 has the same Target area, Fuel as an earlier row and would be counted twice:  |
| 18 | Refused: fuel row twice under an area name that only looks the same | Custom logic error: Please correct the document: Table 4 (baseline data), row 4 has the same Target area, Fuel as an earlier row and would be counted twice: add the amounts up in one row, or give the rows different names. |
| 19 | Refused: a tenth of the digesters in the table of embodied emissions | Custom logic error: Please correct the document: the technology-days of 2027 need more digesters than the 85 of the table of embodied emissions (Table 14, 9.3); the technology-days of 2028 need more digesters than the 85 of the table of embodied emissions (Table 14, 9.3); the technology-days of 2029 need more digesters than the  |
| 20 | Refused: same technology and shared assets as another project | Custom logic error: Please correct the document: the same technology with shared assets belongs to the other project at this location; units of another project are excluded (A.3.3; 3.2.9.1 e). |
| 21 | Refused: renewal without the Gold Standard ID | Custom logic error: Please correct the document: a renewal needs the Gold Standard ID of the activity and the second or third crediting period (17.1). |
| 22 | Design document saved as a draft |  |
| 23 | Changed constant of the methodology is put back | sent 1.5, stored 28 |
| 24 | Synthetic example: Household biogas from animal manure: design document submitted |  |
| 25 | Design document A: results equal the independent calculation | 208 values |
| 26 | Returned design document corrected and sent again; the old version is marked as revised |  |
| 27 | Synthetic example: Household biogas from animal manure: listed and assigned to the VVB |  |
| 28 | Refused: positive opinion although one item is not met | Custom logic error: Please correct the report: the opinion is positive although 1 item(s) do not meet the requirements and 0 request(s) are open. |
| 29 | Refused: positive validation with every item "Not applicable" | Custom logic error: Please correct the report: a positive opinion needs a conclusion for these items: project information, eligibility ownership, technology, applicability, boundary, baseline scenario, regulatory surplus, additionality, baseline survey, baseline fuel, emission factors, uncertainty, activity emissions, leakage, e |
| 30 | Refused: positive validation with an open request in the table | Custom logic error: Please correct the report: the table of findings has 1 open request(s) (status not "Closed"), the report counts 0. |
| 31 | Synthetic example: Household biogas from animal manure: validated and registered |  |
| 32 | Refused: renewal that starts inside the earlier crediting period | Custom logic error: Please correct the document: the crediting period starts before the end of the earlier one, 2032-06-30. |
| 33 | Refused: usage survey listed twice, with a reason for the higher result | Custom logic error: Please correct the document: Table 2 (activity data), row 5 has the same Calendar year, Target area, Age cohort as an earlier row and would be counted twice: add the amounts up in one row, or give the rows different names; Table 2 (activity data), row 6 has the same Calendar year, Target area, Age cohort as a |
| 34 | Refused: replaced fertiliser listed twice | Custom logic error: Please correct the document: Table 16 (activity data), row 3 has the same Calendar year, Digestate used (t), Synthetic fertiliser replaced (t per t of digestate), EF of the fertiliser (tCO2e/t) as an earlier row and would be counted twice: add the amounts up in one row, or give the rows different names; Table |
| 35 | Refused: fuel consumption written with an extra zero in front | Custom logic error: Please correct the document: Table 11 (activity data), row 1, Mean consumption (t, or m3 for biogas, per household and day) must be a number of at least 0, written like 1.5; Table 11 (activity data), row 2, Mean consumption (t, or m3 for biogas, per household and day) must be a number of at least 0, written l |
| 36 | Refused: other stoves in use, but no other fuel in the kitchen test | Custom logic error: Please correct the document: households still use other stoves (D.4), but Table 11 has no other fuel than biogas (BGTA 39, 46). |
| 37 | Refused: data excluded after the calibration, but no gap described | Custom logic error: Please correct the document: data were excluded because of the calibration: describe in section D.4 which data are missing and how they were replaced. |
| 38 | Refused: monitoring period outside the crediting period | Error: Validation failed: Checked 1 condition across 1 source: |
| 39 | Refused: usage survey with 30 households for one of two technologies | Custom logic error: Please correct the document: the usage survey of cohort Age 0-1, 2027, technology 2 has 30 households; at least 50, or all units, are needed (BGTA 32); the usage survey of cohort Age 0-1, 2028, technology 2 has 30 households; at least 50, or all units, are needed (BGTA 32). |
| 40 | Refused: own values for coal with a source for charcoal | Custom logic error: Please correct the document: Table 11 (activity data), row 3: the values of Coal are not those of Annex 2; name this fuel and state the source of its values; the reductions are above the estimate of the design document: give the reasons in section E.6. |
| 41 | Synthetic example: Household biogas from animal manure, report 1: submitted |  |
| 42 | Monitoring report A: results equal the independent calculation | 80 values |
| 43 | Synthetic example: Household biogas from animal manure, report 1: linked to the registered design document |  |
| 44 | Refused: positive verification with every item "Not applicable" | Custom logic error: Please correct the report: a positive opinion needs a conclusion for these items: implementation, monitoring system, activity database, usage, consistency, manure, fuel use, leakage, digestate, calculation, comparison, safeguards, stakeholders, sdg, double issuance. |
| 45 | Refused: positive verification with a misstatement of 60 % | Custom logic error: Please correct the report: the misstatement of 60 % is above the materiality threshold of 5 %. |
| 46 | Refused: verified amount differs from the monitoring report | Error: Validation failed: Checked 1 condition across 1 source: |
| 47 | Refused: corrected report with units that are not in the table | Custom logic error: Please correct the document: the units commissioned in the period (BGTA 33, 34) are not all in the table of embodied emissions. |
| 48 | Corrected monitoring report A: results equal the independent calculation | 80 values |
| 49 | Synthetic example: Household biogas from animal manure, report 1: returned, corrected and sent again; the old version is marked as revised |  |
| 50 | Synthetic example: Household biogas from animal manure, report 1: GSVERs issued | 2648 from the report; issued so far: 2648 |
| 51 | Synthetic example: Household biogas from animal manure, report 1: issued amount equals the independent calculation | 2648 |
| 52 | Refused: second report for the same days | Custom logic error: Please correct the document: another report of this project already covers days of this period. |
| 53 | Refused: batch of embodied emissions left out in the second report | Custom logic error: Please correct the document: batch B1 of the last report is missing in the table of embodied emissions. |
| 54 | Synthetic example: Household biogas from animal manure, report 2: submitted |  |
| 55 | Monitoring report A 2: results equal the independent calculation | 80 values |
| 56 | Synthetic example: Household biogas from animal manure, report 2: linked to the registered design document |  |
| 57 | Synthetic example: Household biogas from animal manure, report 2: GSVERs issued | 2225 from the report; issued so far: 2648, 2225 |
| 58 | Synthetic example: Household biogas from animal manure, report 2: issued amount equals the independent calculation | 2225 |
| 59 | Synthetic example: Household biogas from animal manure: documents are signed by their authors | 9 documents |
| 60 | Synthetic example: Household biogas from animal manure: trust chain | GSVERs: found; Monitoring report: found; Verification report: found; Project design document: found; Validation report: found; VVB: found |
| 61 | Synthetic example: Biogas from pig manure on a farm: design document submitted |  |
| 62 | Design document B: results equal the independent calculation | 208 values |
| 63 | Synthetic example: Biogas from pig manure on a farm: listed and assigned to the VVB |  |
| 64 | Synthetic example: Biogas from pig manure on a farm: validated and registered |  |
| 65 | Synthetic example: Biogas from pig manure on a farm, report 1: submitted |  |
| 66 | Monitoring report B: results equal the independent calculation | 80 values |
| 67 | Synthetic example: Biogas from pig manure on a farm, report 1: linked to the registered design document |  |
| 68 | Synthetic example: Biogas from pig manure on a farm, report 1: GSVERs issued | 592 from the report; issued so far: 2648, 2225, 592 |
| 69 | Synthetic example: Biogas from pig manure on a farm, report 1: issued amount equals the independent calculation | 592 |
| 70 | Synthetic example: Biogas from pig manure on a farm: documents are signed by their authors | 13 documents |
| 71 | Synthetic example: Biogas from pig manure on a farm: trust chain | GSVERs: found; Monitoring report: found; Verification report: found; Project design document: found; Validation report: found; VVB: found |
| 72 | Policy and document schemas exported | VVB Registration, AWMS v2.0 Verification Report, AWMS v2.0 Validation Report, AWMS v2.0 Monitoring Report, AWMS v2.0 Project Design Document |
| 73 | Dry-run transactions saved | 58 entries |
| 74 | Dry-run artifacts saved | 26 entries |
