# Trace table

The equations, values and conditions of the BCarbon Soil Carbon Protocol 3.0 (February 2026) that the policy uses, and the place where it uses them. Page numbers are those of the PDF.

Formula names are the names in the math blocks `application_calculation`, `interim_calculation` and `final_calculation`.

## 1. Equations

| Equation | Page | Formula | Note |
| --- | --- | --- | --- |
| Eq. 1 | 46 | `smSoil`, `smSoc`, `fsSoil`, `fsSoc` | Organic carbon of a layer. Inorganic carbon is taken off the total first. The concentration is in %, the density in g/cm3, the length in cm; the factor 100 gives t/ha |
| Eq. 2 | 46 | `ptScc`, `fpScc` | Organic carbon of a point, sum over the layers |
| Eq. 3 | 59 | `avgZero`, `avgEnd` | Mean stock of a sub-area, start and end, over the points that were sampled both times |
| Eq. 4 | 59 | `devZero`, `devEnd`, `pooled` | Standard deviations and the pooled deviation |
| Eq. 5 | 59 | `crit`, `cutOff`, `change` | Change less the deduction for the sampling error; z, or Student t below 30 points |
| Eq. 6 | 60 | `carbon` | Times the net area of the sub-area |
| Eq. 7 | 60 | `sCarbon` | Sum over the sub-areas |
| Eq. 8 | 61 | `sDisc`, `credit` | Discounts and net project emissions |
| Table 1 | 40 | `need`, `needLow`, `needHigh` | Number of points for a statistical power of 60 and 80 %; the formula gives all six values of the table |

## 2. Fixed values

| Value | Used in the policy | Formula | Source |
| --- | --- | --- | --- |
| Interim limit per acre | 1 tCO2e per acre and year | `byAcre` | 9.5 a, p. 56 |
| Share for literature only | 50 % | `share` | 9.5 b, p. 56 |
| Share for partial resampling with literature | 51 to 74 %, entered | `share` | 9.5 c, p. 56 |
| Share for full resampling | 75 % | `share` | 9.5 d, p. 56 |
| z for 50 % confidence, two-sided | 0.6745 | `crit` | Eq. 5, p. 59 and 60 |
| Student t for 1 to 60 degrees of freedom | table in the math block | `tTab` | Eq. 5, p. 60 |
| Change of bulk density that needs equal soil mass | more than 5 % | `esmOn` | 8.4.2.1, p. 48 |
| Smallest buffer | 10 % of the True-up Credits | `buffer` | 6.3, p. 30 |
| Carbon to CO2 | 44/12 | `sGain` | ratio of the molar masses; one credit is one ton of CO2 (p. 4) |
| Acres in a hectare | 2.47105 | `hect` | unit conversion |

## 3. Conditions

| Condition | Source | What the policy does |
| --- | --- | --- |
| True-up Period of 3, 4 or 5 years; Project Period at least 5 years and a multiple of it | p. 9, 47 | Choice in the form; the script refuses other periods |
| Baseline measurements not before 2019 | p. 51 | Refused |
| A sampling campaign takes less than a month | p. 4 | Refused when it takes more than 30 days |
| The application is sent after the Baseline Sampling | p. 14 | Refused |
| Practice not required by law | p. 17, 18 | "Yes" is required in the application. Each yearly report and Final Report asks again. A law that starts later: see the readings below |
| Credits considered before the start, common practice, barriers | p. 17, 18; Additionality Framework 1.0, steps 1 to 4 | Refused at 50 % or more; reason needed between 20 and 50 %; at least one barrier |
| Notice, meeting and comment time | Consultation Standard 1.0, 4 and 5 | Comments open for at least 15 days after the meeting; the application is sent after the comments have closed; notice at least 30 days before the validation |
| Depth of at least 30 cm in layers without gaps | p. 32, 42 | Refused |
| Same layers at the end | p. 42 | "Yes" is required; the layers are read from the application |
| GPS survey, practices that keep or improve soil health, only soil carbon, coarse fragments recorded, sieve of 2 mm | p. 8, 9, 32, 43, 45 | "Yes" or the value 2 is required |
| Composite of 5 to 10 cores | p. 44 | Refused outside the range |
| Flail grinder: at least 10 % of the samples tested again | p. 43 | Refused |
| Statistical power of at least 60 % | p. 39 | Refused, unless BCarbon agreed to fewer points in the application or in the Final Report (p. 41) |
| Statistical power below 80 % at the end | p. 39 | Needs a discount |
| Large change of the herd counted in the emissions | p. 29 | Refused |
| Commitment to 10 years of minimal disturbance | p. 5, 15, 27 | "Yes" is required; reports after the project, only for a Final Report that ended it, for the years 1 to 10 and after the end of the reported period |
| First Interim Credits one year after the application | p. 51 | Refused |
| One report for each year, in order, without overlap | p. 14, 16, 51 | Refused |
| Request not above the limit of the year | p. 56 | Refused; the message shows the limit. With an agreement of BCarbon for a larger issuance (p. 51) the projected gain is the limit; this needs measured data, so it is refused with "Literature only" |
| Practices remain in effect | p. 24 | Certified each year; a request is refused without it |
| Interim Credits only for the time after the Baseline Sampling | p. 5 | Refused |
| True-up Sampling on the anniversary, at the same time of year | p. 7, 8, 47 | Within 31 days of the anniversary, or another season with a reason; never more than 5 years or less than 3 years, with a margin of 31 days |
| Further True-up Periods, also after the planned Project Period | p. 15, 26, 27 | Refused when the last Final Report ended the project |
| Same points, within 1 m | p. 40, 42 | More than 1.5 m away (1 m and rounding of the coordinates) is refused, unless the report names the moved points and has a discount for them; more than 10 m also needs an agreement with BCarbon |
| Points that were not sampled again | p. 40, 42, 47, 61 | Need an agreement with BCarbon (p. 41) and a discount of at least their share of the points, weighted by area. Without both, only as many points can go with removed land as the share of the land. Their baseline values are left out as well |
| Other laboratory | p. 43, 61 | Needs a reason and a discount |
| Land with erosion or deposition | p. 48 | Taken out of the area, or corrected with approval of BCarbon |
| Buffer of at least 10 % | p. 30 | Refused below 10 %, or below the share that the VVB recommends |
| Other methods, other season, sampling after a major event | p. 25, 43, 48, 61 | Each needs its own discount |
| Common practice of 50 % or more at the end | p. 18, 26 | Needs a discount |
| Business-as-Usual scenario no longer valid | p. 18 | Allowed only with the new scenario and new values in the table |
| Land without the practices | p. 24, 47 | Refused in the Final Report until it is taken out of the table of sub-areas |
| Settled time is not credited again | p. 7, 47 | After a Final Report the next yearly report begins on or after the start of the last True-up Sampling |
| Literature for the region, or historical test results that BCarbon accepted | p. 51 | One of the two is required for Interim Credits |
| Waived emissions | p. 28 | Only products, with a reason: used before the project (and not more than before), or insignificant |
| Carbon in spread products | p. 28 | At least quantity x carbon content is taken off, or a reason is given; the content is not below that of the products in the application |
| Names of sub-areas and points | Guardian | Only plain letters, digits, space, dot and hyphen, because the formulas treat some different signs as equal |
| Emissions of the Final Report below those of the earlier reports | p. 29 | Needs a reason |
| Sources named in the application | p. 29, 30 | Each category (products, leakage and natural sources included) needs a row in the table of emissions, with the quantity 0 if there was none |
| Carbonates in the baseline | p. 45 | Measured again at the end; a reason is needed when the inorganic carbon of a sub-area is more than 10 % lower at the same points |
| Samples dried at 60 °C or more | p. 45 | Refused below |
| Sampling plan | p. 38, 41 | If BCarbon approved it, the date is before the sampling; without approval BCarbon decides whether it accepts the results (p. 38); a change to detect above 1.5 tC/ha needs a reason |
| Baseline more than a year older than the project start | p. 4 | Needs a reason |
| Items of a positive VVB report | VVB Policy 1.0, 6 and Annexes B and C (p. 5, 6, 11 to 14) | Each item needs a result; "Not applicable" is possible only for co-benefits and, at a verification, for the consultation. No open material finding (level Material or Major); the status is Open or Closed; the carbon found by the VVB is not more than 5 % below the report |
| Team, signature, accreditation and conflict of interest in each VVB report | VVB Policy 1.0, 2 to 4 and Annex B (p. 2, 3, 4, 13) | Refused when the second member is the team leader, when another person than the team leader signs, when the accreditation has ended or its yearly proof is missing, or when the disclosure is later than the contract |
| Another VVB, suspension of a VVB | VVB Policy 1.0, 4 and 7 (p. 4, 6) | BCarbon takes a document back from the VVB, or suspends an approved VVB, each with a reason |
| Identified risks | Risk Policy 1.0, 3 (p. 5) | Each topic that is not rated "No risk identified" needs a row with risk, likelihood and severity |
| Reasons and agreements | pages of the fields | At least three words; "-", "n/a" and "not needed" do not count |
| Forecast for Interim Credits | p. 16, 23, 53 | A rate above 0, its data, its uncertainty and the report are required |
| Methane of included wetlands | p. 33 | Refused without an account |
| Removed land | p. 47 | Compared for each sub-area with the earlier reports; land that comes back needs a reason |
| Business-as-Usual gain below that of the last Final Report | p. 18 | Needs a reason |
| Project of at least 5 years | p. 6, 8 | The Final Report of year 3 or 4 must continue the project |
| Law named in a yearly report or in the last Final Report | Additionality Framework 1.0, p. 3, 7 | No Interim Credits from that day; the next Final Report repeats the date |
| Laboratory in the United States certified by NAPT | p. 42 | Refused without it |
| Earlier credits taken off | p. 7, 11, 14 | Read from the issued reports; nobody types them |
| Site visit at a verification | p. 17 | A positive opinion is refused without it |
| Independent VVB, materiality of 5 %, at most five years in a row | VVB Policy 1.0, 4 and 6 | "Yes" is required; refused above the limits |

## 4. All formulas

### Initial Application, `application_calculation`

| Formula | Part | Meaning and source |
| --- | --- | --- |
| `smSoil` | Carbon stock per point, baseline | Fine soil of the layer, t/ha: bulk density (g/cm3) x length (cm) x 100 (Eq. 1, p. 46) |
| `smSoc` | Carbon stock per point, baseline | Organic carbon of the layer, tC/ha: total minus inorganic carbon, times the fine soil (Eq. 1, p. 46) |
| `ptScc` | Carbon stock per point, baseline | SCC, organic carbon of the point, tC/ha, sum over the layers (Eq. 2, p. 46) |
| `ptSoil` | Carbon stock per point, baseline | Fine soil of the point, t/ha, sum over the layers |
| `numZero` | Mean and deviation per sub-area, baseline | Number of points of the sub-area |
| `avgZero` | Mean and deviation per sub-area, baseline | Mean stock of the sub-area, tC/ha (Eq. 3, p. 59) |
| `devZero` | Mean and deviation per sub-area, baseline | Standard deviation of the stocks (Eq. 4, p. 59) |
| `net` | Area | Net area of the sub-area, acres (7.2.1.1, p. 32-33) |
| `hect` | Area | Net area, hectares |
| `need` | Number of points needed (power analysis) | Points for a two-sided paired test with alpha 0.05; gives all six values of Table 1 (p. 40) |
| `needLow` | Number of points needed (power analysis) | Points for a power of 60 %, the minimum (8.3.1.2, p. 39) |
| `needHigh` | Number of points needed (power analysis) | Points for a power of 80 %, strongly preferred (8.3.1.2, p. 39) |
| `sAcres` | Totals | Net project area, acres |
| `sStock` | Totals | Organic carbon in the project area at the start, tC |
| `sVolume` | Totals | Soil volume of the accrual zone, m3: net hectares x 10,000 x depth in m (5.1, p. 20) |

### Interim Report, `interim_calculation`

| Formula | Part | Meaning and source |
| --- | --- | --- |
| `netEm` | Project emissions | Net project emissions, tCO2e: project minus baseline, never below zero (6.2, p. 28-29) |
| `net` | Area | Net area of the sub-area in the year, acres (7.2.1.1, p. 32-33; 8.4.1, p. 47) |
| `byAcre` | Limits | Limit a: one tCO2e per acre and year (9.5, p. 56) |
| `gain` | Limits | Projected gain of the year above the BAU scenario, tCO2e (9.5, p. 56; 4.1, p. 18) |
| `share` | Limits | Share of the projected gain, %: 50, 51 to 74 or 75 (9.5 b to d, p. 56) |
| `byShare` | Limits | Limit b, c or d: share of the projected gain, tCO2e (9.5, p. 56) |
| `available` | Credits | The lower limit, less a reduction by BCarbon (9.5, p. 56) and the net project emissions (6.2, p. 29), tCO2e |
| `interim` | Credits | Interim Credits of the year, less an open shortfall of the last True-up Period (9.4, p. 56), whole tonnes |
| `openLeft` | Credits | Shortfall that stays open for the next year, tCO2e |

### Final Report, `final_calculation`

| Formula | Part | Meaning and source |
| --- | --- | --- |
| `smSoil` | Carbon stock per point, baseline | Fine soil of the layer, t/ha: bulk density (g/cm3) x length (cm) x 100 (Eq. 1, p. 46) |
| `smSoc` | Carbon stock per point, baseline | Organic carbon of the layer, tC/ha: total minus inorganic carbon, times the fine soil (Eq. 1, p. 46) |
| `ptScc` | Carbon stock per point, baseline | SCC, organic carbon of the point, tC/ha, sum over the layers (Eq. 2, p. 46) |
| `ptSoil` | Carbon stock per point, baseline | Fine soil of the point, t/ha, sum over the layers |
| `netEm` | Project emissions | Net project emissions, tCO2e: project minus baseline, never below zero (6.2, p. 28-29) |
| `net` | Area | Net area of the sub-area at the end, acres (7.2.1.1, p. 32-33; 8.4.1, p. 47) |
| `fsSoil` | Carbon stock per point, end of the period | Fine soil of the layer, t/ha: bulk density (g/cm3) x length (cm) x 100 (Eq. 1, p. 46) |
| `fsSoc` | Carbon stock per point, end of the period | Organic carbon of the layer, tC/ha: total minus inorganic carbon, times the fine soil (Eq. 1, p. 46) |
| `fpScc` | Carbon stock per point, end of the period | SCC, organic carbon of the point, tC/ha, sum over the layers (Eq. 2, p. 46) |
| `fpSoil` | Carbon stock per point, end of the period | Fine soil of the point, t/ha, sum over the layers |
| `rank` | Points and equal soil mass | Row numbers of the baseline points |
| `pos` | Points and equal soil mass | Row of the same point in the baseline (same locations, 8.3.2, p. 42) |
| `rankEnd` | Points and equal soil mass | Row numbers of the end points |
| `useZero` | Points and equal soil mass | 1 for a baseline point that was sampled again (same points, 8.3.1.2, p. 40), 0 for other points and for land that left the project area (8.4.1, p. 47; 8.4.2.2, p. 48) |
| `useEnd` | Points and equal soil mass | The same for the end points |
| `soilZero` | Points and equal soil mass | Mean fine soil of the sub-area at the start, t/ha |
| `soilEnd` | Points and equal soil mass | Mean fine soil of the sub-area at the end, t/ha |
| `dens` | Points and equal soil mass | Change of the mean bulk density, % (8.4.2.1, p. 48) |
| `esmOn` | Points and equal soil mass | 1 when it is more than 5 %: compare equal soil mass (8.4.2.1, p. 48) |
| `surplus` | Points and equal soil mass | Fine soil above (or below) the mass of the baseline, t/ha |
| `endScc` | Points and equal soil mass | Stock at the end for the same soil mass, tC/ha: surplus taken off with the carbon of the deepest layer, missing soil added with the carbon measured below the layers, but not more than in the deepest layer of the point (8.4.2.1, p. 48) |
| `numZero` | Mean and deviation per sub-area, baseline | Number of points of the sub-area |
| `avgZero` | Mean and deviation per sub-area, baseline | Mean stock of the sub-area, tC/ha (Eq. 3, p. 59) |
| `devZero` | Mean and deviation per sub-area, baseline | Standard deviation of the stocks (Eq. 4, p. 59) |
| `fpArea` | Points and equal soil mass | Number of the sub-area of the end point |
| `numEnd` | Mean and deviation per sub-area, end | Number of points of the sub-area |
| `avgEnd` | Mean and deviation per sub-area, end | Mean stock of the sub-area, tC/ha (Eq. 3, p. 59) |
| `devEnd` | Mean and deviation per sub-area, end | Standard deviation of the stocks (Eq. 4, p. 59) |
| `pooled` | Change of the stock | Pooled standard deviation (Eq. 4, p. 59) |
| `tTab` | Change of the stock | Student t for 50 % two-sided confidence and 1 to 60 degrees of freedom (p. 60) |
| `crit` | Change of the stock | z for 50 % confidence, or Student t when a campaign has fewer than 30 points (Eq. 5, p. 60) |
| `cutOff` | Change of the stock | Deduction for the sampling error, tC/ha (Eq. 5, p. 59) |
| `change` | Change of the stock | Conservative change of the stock, tC/ha (Eq. 5, p. 59) |
| `bauChg` | Change of the stock | Gain in the BAU scenario, tC/ha; a loss is not counted (4.1, p. 18; True-up Carbon Credit, p. 7) |
| `carbon` | Change of the stock | Net carbon mass of the sub-area, tC (Eq. 6, p. 60) |
| `pdiff` | Paired comparison | Change at each point, tC/ha (paired test, 8.3.1.2, p. 40) |
| `avgDiff` | Paired comparison | Mean change of the points |
| `devDiff` | Paired comparison | Standard deviation of the changes |
| `tPair` | Paired comparison | t statistic of the paired test |
| `need` | Number of points needed (power analysis) | Points for a two-sided paired test with alpha 0.05; gives all six values of Table 1 (p. 40) |
| `needLow` | Number of points needed (power analysis) | Points for a power of 60 %, the minimum (8.3.1.2, p. 39) |
| `needHigh` | Number of points needed (power analysis) | Points for a power of 80 %, strongly preferred (8.3.1.2, p. 39) |
| `sCarbon` | Credits | Net carbon mass of the project area, tC (Eq. 7, p. 60), less the carbon brought in with products or sediment (6.1, p. 28; 8.4.2.2, p. 48) |
| `sGain` | Credits | Net carbon gains, tCO2e |
| `sDisc` | Credits | Sum of the uncertainty discounts, % (Eq. 8, p. 61) |
| `credit` | Credits | Creditable carbon, tCO2e (Eq. 8, p. 61); a loss is not made smaller by a discount |
| `trueUp` | Credits | True-up credits: total less all credits issued before (p. 7, 11), whole tonnes |
| `buffer` | Credits | Buffer credits, at least 10 % (6.3, p. 30) |
| `toDev` | Credits | Credits for the developer |
| `short` | Credits | Credits issued before that the measurement does not support, tCO2e |

## 5. Fields with their pages

### BCarbon Soil 3.0 Project and Developer

| Field | Rule and source |
| --- | --- |
| Project name | The name used for the project in all later submissions. (p. 15) |
| Project developer | The person or organization that designs, runs and answers for the project. (p. 6) |
| Role of the developer | The developer may own the land or work with the landowners. (p. 6) |
| Contact person | The person that BCarbon and the validator write to. (p. 5) |
| Contact email | Contact information is part of the basic project data. (p. 5) |
| Date of submission of the application | The day the application goes to BCarbon. It is compared with the start date for additionality. (p. 17) |
| Project description | Describe the project, its land and its planned management. (p. 15) |
| Country | Projects outside the United States may need other laboratory certificates. (p. 42) |
| States or regions | Project areas should lie in neighbouring states or regions with similar soils, rain and land use. (p. 9) |
| Project areas are in neighbouring states or regions with similar conditions | If the areas are not in neighbouring states or regions, BCarbon may expect separate submissions. (p. 9) |
| Total project acreage | All acres of the project before exclusions. (p. 15) |
| Number of landowners | Number of landowners whose land is enrolled. (p. 21) |
| Project boundary set by a GPS survey | The boundary is set by a GPS survey and drawn on a scaled map. (p. 32) |
| Property map (PDF) | Scaled property map as a PDF file. (p. 17) |
| Property boundaries (shapefile) | The same boundaries as a shapefile, packed in one archive. (p. 17) |
| A Preliminary Report was submitted | The Preliminary Report is optional. Without it, regional soil estimates with evidence are needed for the power analysis. (p. 15) |
| Regional soil estimates and evidence | Give variance estimates from pilot or historical data and their source. (p. 15) |

### BCarbon Soil 3.0 Eligibility and Project Period

| Field | Rule and source |
| --- | --- |
| Project start date | First day of the project activities and of the Project Period. (p. 20) |
| True-up Period | A True-up Period lasts 3 to 5 years, 5 by default. (p. 8) |
| Project Period | At least 5 years; a 4-year True-up Period needs 8 years and a 3-year one needs 6. (p. 9) |
| Planned end date of the Project Period | Planned last day of the Project Period. (p. 20) |
| Main practices | Any practice with field evidence of an effect on soil organic carbon can apply. (p. 8) |
| Planned management activities | Describe the management activities that are meant to add soil carbon. (p. 28) |
| Evidence that the practices change soil organic carbon | Cite studies or field data that show the practice changes soil organic carbon. (p. 8) |
| The practices keep or improve soil health | The practice must keep or improve soil health. (p. 8) |
| Credits are asked for soil organic carbon only | Only soil organic carbon is credited, not inorganic carbon or biomass above ground. (p. 7, 9) |
| The project is to be combined with another BCarbon protocol | Tell BCarbon if the project is to be combined with another BCarbon protocol. (p. 10) |
| Other protocol | Name the other protocol and what it would cover. (p. 10) |
| Alternative methods are proposed | Other methods need comparison data and BCarbon approval before use. (p. 9) |
| Alternative methods and approval | Describe the method, the supporting evidence and the approval. (p. 9) |
| Land use and management history | Past management decides the strata and the business-as-usual case. (p. 35) |
| Other land management information | Other land management information that the project needs to show. (p. 16) |

### BCarbon Soil 3.0 Partners and Laboratory

| Field | Rule and source |
| --- | --- |
| Sampling provider | Use one sampling partner for the whole project where possible. (p. 9) |
| Stratification partner | Who defines the sub-areas. (p. 15) |
| Other partners | Any other partner of the project. (p. 15) |
| Laboratory | The same laboratory is used for all measurements of the project. (p. 43) |
| The laboratory is certified by NAPT | Laboratories for United States projects need NAPT certification. (p. 42) |
| Equivalent certification | Give the equivalent certificate. (p. 42) |
| One laboratory and one sampling provider for the project | More than one laboratory or sampler normally means separate projects. (p. 9) |
| Reason for more than one | Explain why the project cannot be split; extra discounting may apply. (p. 9) |
| Laboratory operating procedures | Standard operating procedures for sample preparation and analysis. (p. 43) |
| Laboratory quality documents | Accreditation, methods, calibration logs, reference materials, replicates and custody rules. (p. 43) |
| The laboratory stores archived samples | Keeping archived samples for new analysis is strongly suggested. (p. 43) |

### BCarbon Soil 3.0 Group Project

| Field | Rule and source |
| --- | --- |
| This is a group project | Several properties can form one project if soils and management are comparable. (p. 35) |
| Properties of the group | One row per property in the group. (p. 36) |
| Why the properties can be pooled | Give the reasons, criteria and results used to pool the properties. (p. 36) |
| Date of pre-approval by BCarbon | A group project needs BCarbon review and approval in advance. (p. 35) |
| Map of the group sub-areas | Scaled map of the sub-areas across all properties. (p. 36) |

### BCarbon Soil 3.0 Additionality

| Field | Rule and source |
| --- | --- |
| Date carbon credits were first considered | When carbon revenue was first considered. Needed if the application comes more than two years after the start. (p. 17) |
| Type of proof of prior consideration | What shows that carbon revenue was part of the decision. (p. 17) |
| Proof of prior consideration | Letter of intent, contract, consultation record or similar proof. (Additionality Framework p. 2) |
| No law or rule requires the project activities | No law or rule may require the project activities. (p. 17) |
| Signed attestation of regulatory surplus | Signed statement of the developer that no legal duty exists. (p. 17) |
| Related laws that are not enforced | Name any related law that exists but is not enforced, with proof. (Additionality Framework p. 3) |
| Common practice: share already using the practices | Share of comparable land already using the practice. Up to 20 % passes and 50 % or more fails. (Additionality Framework p. 4) |
| Region and sector of the share | The region and sector that the share refers to. (p. 18) |
| Data source | Published data or regional farm surveys behind the share. (p. 18) |
| Adoption analysis | Short analysis of the adoption of comparable practices. (p. 18) |
| Justification for a share between 20 and 50 % | Required when the share is between 20 % and 50 %. (Additionality Framework p. 4) |
| Financial barrier | At least one financial, technological or institutional barrier is needed. (p. 18) |
| Type of investment analysis | Use a comparison or a benchmark analysis. (Additionality Framework p. 4) |
| Financial barrier and analysis | Show that the project is not viable enough without carbon revenue. (Additionality Framework p. 4) |
| Technological barrier | Examples are unproven technology, missing trained staff or missing infrastructure. (Additionality Framework p. 5) |
| Description of the technological barrier | Describe the constraint and how carbon revenue helps. (Additionality Framework p. 5) |
| Institutional barrier | Examples are organizational, cultural or social barriers. (Additionality Framework p. 5) |
| Description of the institutional barrier | Describe the barrier and how carbon revenue helps. (Additionality Framework p. 5) |
| Evidence for the barriers | Documents from credible sources; anecdotes alone are not enough. (Additionality Framework p. 5) |

### BCarbon Soil 3.0 Business as Usual

| Field | Rule and source |
| --- | --- |
| Approach | Control sites are preferred. Other approaches are judged case by case. (p. 18) |
| Most likely management without the project | The most likely land management without carbon revenue. (p. 18) |
| Why the approach fits the project area | Explain why the chosen approach represents this project area. (p. 18) |
| Assumptions, data sets and references | List assumptions, data sets and references of any model or literature estimate. (p. 18) |
| Uncertainty of the approach | State how uncertain the approach is. (Additionality Framework p. 6) |
| Supporting records or data | Management records, soil results, remote sensing or control site data. (p. 18) |

### BCarbon Soil 3.0 Amendments and Products

| Field | Rule and source |
| --- | --- |
| Amendments, treatments or other products will be used | Amendments, sprays and other products applied to soil or plants must be documented. (p. 27) |
| Products | One row per product. Footprints under 1 % of the expected rate or products used before the start may be waived. (p. 28) |
| Purpose and mechanism | Why the product is used and how it adds soil carbon. (p. 27) |
| Published field evidence | Published field evidence for this region and soil type. (p. 27) |
| Carbon footprint documents | Product carbon footprint sheets, proxies or estimates. (p. 29) |
| Safety data, permits and risk studies | Safety data sheet, chemical profile, permits or risk studies, if available. (p. 28) |

### BCarbon Soil 3.0 Emission Plan and Leakage

| Field | Rule and source |
| --- | --- |
| Product, transport and operation emissions are assessed for both cases | Products, transport and field operations must be assessed for both cases. (p. 29) |
| Planned yearly sources | Expected yearly sources in the project and in the business-as-usual case. (p. 28) |
| Source of emission factors | Fuel factors come from the current EPA Emission Factors Hub. (p. 29) |
| Natural emissions such as cattle digestion are reported | Changes of natural emissions such as cattle digestion are optional unless required. (p. 29) |
| A large change of herd size is expected | With large changes of herd size BCarbon may require accounting of these emissions. (p. 29) |
| Leakage is a substantial source | Leakage is usually very small. A large source is handled case by case. (p. 30) |
| Leakage and how it is counted | Describe the displaced activity and how it is counted. (p. 30) |

### BCarbon Soil 3.0 Permanence and Buffer

| Field | Rule and source |
| --- | --- |
| The developer accepts the 10-year Minimal Disturbance Commitment | No major soil disturbance for 10 years after the last credit issue. (p. 27) |
| Planned soil operations | Say which field operations are planned; disturbing ones need consultation with BCarbon. (p. 27) |
| Reversal risks and measures | Avoidable and unavoidable events that could release the carbon, and how they are limited. (p. 30) |
| The developer accepts the buffer of at least 10 % | At least 10 % of True-up Credits go to the buffer account; higher risk can raise this. (p. 30) |

### BCarbon Soil 3.0 Local Consultation

| Field | Rule and source |
| --- | --- |
| Direct notice to affected people | Directly affected people are told by phone, meeting or letter. (Consultation Standard p. 3) |
| Public notice | Others are told by newspaper, radio, television or notice boards. (Consultation Standard p. 3) |
| Date of the notice | Notice goes out at least 30 days before validation. (Consultation Standard p. 3) |
| Languages used | Use the local languages, including those of affected indigenous communities. (Consultation Standard p. 3) |
| Project Information Document | Plain summary of design, benefits, risks and monitoring. (Consultation Standard p. 3) |
| Date of the public meeting | At least one public meeting is required for local consultation. (Consultation Standard p. 4) |
| Form of the meeting | The meeting can be in person or online. (Consultation Standard p. 4) |
| Place or platform | An in-person meeting is held in or within 100 miles of the project area. (Consultation Standard p. 4) |
| End of the comment period | Comments stay open at least 15 days after the meeting. (Consultation Standard p. 4) |
| Response matrix | One row per comment with the answer and follow-up; write "none" if there was no comment. (Consultation Standard p. 4, 7) |
| Feedback changed the project | Say if feedback changed the project, its safeguards or monitoring. (Consultation Standard p. 4) |
| Changes made | Describe the changes. (Consultation Standard p. 4) |
| Stakeholder register | Record of affected and interested parties and of all outreach. (Consultation Standard p. 3) |
| Notices, minutes and attendance | Notices, proof of sending, minutes, attendance and feedback. (Consultation Standard p. 4) |
| How complaints can be made | People must know how to complain about the consultation or the project. (Consultation Standard p. 5) |

### BCarbon Soil 3.0 Environmental and Social Risks

| Field | Rule and source |
| --- | --- |
| Air quality | Rate the risk to air quality. (p. 31; Risk Policy p. 5) |
| Water quality | Rate the risk to water quality. (p. 31) |
| Soil quality | Rate the risk to soil health. (p. 31) |
| Waste and hazardous materials | Rate the risk from waste and hazardous materials. (p. 31; Risk Policy p. 5) |
| Biodiversity and ecosystems | Rate the risk to biodiversity and habitats. (p. 31) |
| Protected endangered species | Rate the risk to protected endangered species. (p. 31; Risk Policy p. 5) |
| Protected natural resources | Rate the risk to protected natural resources. (p. 31; Risk Policy p. 5) |
| Health and safety of participants | Rate the health and safety risk for people working on the project. (p. 31; Risk Policy p. 5) |
| Gender equality | Rate the risk to gender equality. (p. 31; Risk Policy p. 5) |
| Human rights | Rate the risk to human rights. (p. 31; Risk Policy p. 5) |
| Local communities | Rate the risk to access and livelihoods of local communities. (p. 31) |
| Indigenous peoples and cultural sites | Rate the risk to indigenous peoples, including cultural and archaeological sites. (p. 31; Risk Policy p. 5) |
| Marginalized or vulnerable groups | Rate the risk to marginalized or vulnerable groups. (p. 31; Risk Policy p. 5) |
| Other risks | Any further risk of this project. (p. 31; Risk Policy p. 5) |
| Identified risks | One row for each topic that is not rated "No risk identified", with the name of the topic as above, term, likelihood, severity, measures and monitoring; write "none" if there is none. (p. 31; Risk Policy p. 5) |
| Consent or grievance route | Record consent of affected indigenous peoples or offer a project grievance mechanism. (p. 31; Risk Policy p. 5) |
| Process and result | Describe the consent process and result, or how complaints are received and answered. (Risk Policy p. 5) |
| Risk monitoring and records | How risks are checked and recorded during the project. (Risk Policy p. 5) |
| Reassessment and controls | When risks are assessed again, with controls for contractors and emergencies. (Risk Policy p. 4, 5) |
| Safeguard systems assessment form | Completed safeguard systems assessment form. (p. 31; Risk Policy p. 4) |

### BCarbon Soil 3.0 Co-benefits

| Field | Rule and source |
| --- | --- |
| Expected co-benefits | Optional. Co-benefits can raise the value of the credits. (p. 30) |
| Description | Optional description, including avoided emissions that are not credited. (p. 30) |

### BCarbon Soil 3.0 Stratification

| Field | Rule and source |
| --- | --- |
| Excluded parts | Unmanaged parts such as roads, water, buildings or corrals, at least 0.25 acre mapping units. (p. 32, 33) |
| A 5 m strip around excluded parts is also excluded | Excluded parts are removed together with a 5 m strip around them. (p. 33) |
| Wetlands | Excluding wetlands that emit much methane is advised. Endangered coastal wetlands are excluded. (p. 33) |
| Methane accounting for included wetlands | Included methane-emitting wetlands need a full accounting of these emissions. (p. 33) |
| Soil is at least as deep as the sampled depth everywhere | The whole project area should have soil at least as deep as the sampled depth. (p. 32) |
| Factors used to stratify | Sub-areas group land with similar soil, plants, terrain and management. (p. 33) |
| Published sources used | Published soil maps and images used; maps alone may not be enough. (p. 34) |
| Soil classes were checked in the field | Field checks of soil classes are usually needed, especially on larger projects. (p. 34) |
| Stratification report | Method, reasons and results of the stratification. (p. 33) |
| Sub-area map | Scaled map of sub-areas, excluded parts and wetlands. (p. 33) |
| Sub-areas | One row per sub-area with all acres, excluded acres and management. Each sub-area is sampled. A name such as 1.10 would be read as the number 1.1: use P1.10. (p. 33) |

### BCarbon Soil 3.0 Sampling Plan

| Field | Rule and source |
| --- | --- |
| Pilot sampling was done | Pilot sampling is recommended to find the variation and the number of samples. (p. 39) |
| Pilot results | Pilot results per sub-area. (p. 39) |
| Change the sampling must detect | The smallest change in carbon stock that the sampling must detect. (p. 41) |
| Reason for a change above 1.5 tC/ha | Needed above 1.5 tC/ha, the example of the protocol: a larger change needs fewer points. (p. 41) |
| Planned statistical power | Power of at least 60 % is required; below 80 % credits are discounted. (p. 39) |
| Power analysis with inputs | Paired two-sided power analysis with all inputs so it can be repeated. (p. 41) |
| Fewer samples than the analysis gives | A lower sample number than the analysis gives must be agreed with BCarbon. (p. 41) |
| Agreed number and reason | Give the agreed number and the reason. (p. 41) |
| Method to choose points | Points must represent the variation of each sub-area and avoid tracks, wet spots and compacted places. (p. 41, 42) |
| Evidence of spatial variability | Evidence of spatial variability, which may be asked for with advanced designs. (p. 42) |
| BCarbon approved the sampling plan before sampling | Without prior approval BCarbon decides whether to accept the results and may ask for resampling. (p. 38) |
| Date of approval | Day BCarbon approved the sampling plan. (p. 38) |
| Depth layers | One row per depth layer from the top. The total depth is at least 30 cm and stays the same at true-up. (p. 42) |
| Cores reach at least 5 cm below the credited depth | Sampling at least 5 cm below the credited depth is recommended. (p. 42) |
| Composite samples are used | Cores of one point may be mixed by depth layer. (p. 44) |
| Cores per composite | Use 5 to 10 cores within a 2 m radius. (p. 44) |
| Bulk density method | An undisturbed core or another listed method, taken at each point before the carbon core. (p. 44) |
| Sample collection and handling | Describe collection, cooling, transport and storage of samples. (p. 44) |
| Chain of custody forms | Chain of custody forms. (p. 48) |

### BCarbon Soil 3.0 Baseline Results

| Field | Rule and source |
| --- | --- |
| Baseline sampling start date | First day of baseline sampling; results before 2019 cannot be used. (p. 51) |
| Baseline sampling end date | Last day of baseline sampling, within less than a month of the first. (p. 4) |
| Reason for a baseline more than a year before the project start | Gains before the project start are not caused by the project. (p. 4) |
| Carbon analysis method | Total carbon by dry combustion or another method approved in advance. Loss on ignition and Walkley-Black are not accepted. (p. 45) |
| Other method and approval | Name the method and the BCarbon approval. (p. 45) |
| Inorganic carbon | Inorganic carbon is measured where carbonates are present and is taken off. (p. 45) |
| Grinding method | Controlled grinding is preferred over flail grinders. (p. 43) |
| Share of samples retested | With flail grinders, retesting at least 10 % of samples may be required. (p. 43) |
| Sieve size | Only soil that passes a 2 mm sieve is analyzed. (p. 45) |
| Drying temperature | Samples are air-dried before analysis; the protocol names at least 60 °C. (p. 45) |
| Sample storage temperature | Samples are kept cool before analysis. (p. 44) |
| Coarse fragments were removed and recorded | Rocks and coarse fragments are removed and their removal is recorded. (p. 43) |
| Date of the laboratory results | Day the results arrived. Send the application when the results are there; until then keep it as a draft. (p. 16) |
| Laboratory report and logs | Raw field and laboratory results with test logs. (p. 48) |
| Sampling points | One row per sampling point with GPS position and date. A name such as 1.10 would be read as the number 1.1: use P1.10. (p. 42) |
| Samples | One row per point and layer, in the order of the points, layers from the top. (p. 46) |

### BCarbon Soil 3.0 Accrual Forecast

| Field | Rule and source |
| --- | --- |
| Interim Credits will be requested | Interim Credits are optional and need a projected yearly rate. (p. 16) |
| Projected yearly accrual | Conservative projected yearly accrual above business as usual. (p. 16) |
| Expected Interim Credits per year | Expected Interim Credits per year. (p. 15) |
| Forecast method | Modeling, performance indicators, literature or resampling. (p. 23) |
| Peer-reviewed rates exist for the region and practice | Peer-reviewed rates for a similar climate and practice must exist for the region. (p. 51) |
| BCarbon accepted historical test results instead of literature | Older test results made in a similar way can replace the literature if BCarbon agrees. (p. 51) |
| Supporting data and references | Literature, test results and field data behind the rate. (p. 51) |
| Uncertainty and conservative choice | Quantify the uncertainty and show that the estimate is low. (p. 23) |
| Forecast report | Projection report with model inputs and sensitivity study. (p. 53) |

### BCarbon Soil 3.0 Monitoring Plan

| Field | Rule and source |
| --- | --- |
| Record keeping and yearly certification | How management is recorded and yearly certified. (p. 24) |
| Performance indicators to follow | Optional signs of accrual to follow. Using them for Interim Credits needs approval in advance. (p. 54) |

### BCarbon Soil 3.0 Initial Application

| Field | Rule and source |
| --- | --- |
| Results | Calculated by the policy. (application p. 40, 46, 59; yearly report p. 56; Final Report p. 59 to 61) |

### BCarbon Soil 3.0 VVB Registration

| Field | Rule and source |
| --- | --- |
| Name of the body | The validation and verification body. (p. 17) |
| Contact email | Contact information is part of the basic project data. (p. 5) |
| Accreditation | ISO 14065 or an equal accreditation is needed. (VVB Policy p. 2) |
| Accreditation body | Who granted or is assessing the accreditation. (VVB Policy p. 2) |
| Accreditation or application number | Accreditation or application number. (VVB Policy p. 2) |
| Accreditation valid until | The accreditation must stay valid for the whole job. (VVB Policy p. 2) |
| Grounds for a conditional approval | An open accreditation application may get a conditional approval from BCarbon. (VVB Policy p. 3) |
| Audit team leader | A team has a leader and a separate validator, verifier or reviewer. (VVB Policy p. 3) |
| Second team member | The second person of the team; sole proprietors are not allowed. (VVB Policy p. 3) |
| Sector competence | Experience with soil carbon projects and methods. (VVB Policy p. 3) |
| BCarbon onboarding completed | New bodies attend the BCarbon onboarding training. (VVB Policy p. 3) |
| Complaints process | Public complaints process of the body. (VVB Policy p. 3) |
| Declaration of impartiality | The body is independent and has no unresolved conflict of interest. (VVB Policy p. 4) |
| No financial interest in BCarbon or assessed projects | No financial interest in BCarbon or in a project it assesses. (VVB Policy p. 4) |
| No consulting or design work for assessed projects | No consulting or design work for projects it assesses. (VVB Policy p. 4) |
| No family ties to credit promotion or dealing | No family members of auditors deal in or promote the credits. (VVB Policy p. 4) |
| VVB rules accepted | The body agrees to the VVB rules, including 5 % materiality and site visits. (VVB Policy p. 8) |

### BCarbon Soil 3.0 Preliminary Report

| Field | Rule and source |
| --- | --- |
| Project name | The name used for the project in all later submissions. (p. 15) |
| Project developer | The person or organization that designs, runs and answers for the project. (p. 6) |
| Contact email | Contact information is part of the basic project data. (p. 5) |
| Total project acreage | All acres of the project before exclusions. (p. 15) |
| Country | Projects outside the United States may need other laboratory certificates. (p. 42) |
| States or regions | Project areas should lie in neighbouring states or regions with similar soils, rain and land use. (p. 9) |
| Planned management activities | Management activities planned in the project areas. (p. 15) |
| Business-as-Usual activities | What would happen without the project. (p. 15) |
| Additionality rationale | Why the project goes beyond business as usual. (p. 14) |
| Proposed laboratory | The same laboratory is used for all measurements of the project. (p. 43) |
| Proposed sampling provider | Use one sampling partner for the whole project where possible. (p. 9) |
| Proposed stratification partner | Who defines the sub-areas. (p. 15) |
| Proposed stratification method | Proposed way to define sub-areas. (p. 15) |
| Proposed samples | Proposed number and spread of samples. (p. 15) |
| Intended True-up Period | A True-up Period lasts 3 to 5 years, 5 by default. (p. 8) |
| Resampling frequency | How often full sampling is repeated, at least every 5 years. (p. 8, 15) |
| Wanted Interim Credits per year | Optional: wanted Interim Credits per year. (p. 15) |
| Evidence for the volume | Evidence for the wanted volume. (p. 15) |
| Pilot sampling | Pilot results come with this report or before baseline sampling. (p. 15) |
| Pilot results | Pilot sampling results. (p. 15) |
| Pilot sampling plan | Planned pilot sampling and its date. (p. 15) |
| Other preliminary data | Optional earlier soil data. (p. 14) |

### BCarbon Soil 3.0 Validation Assurance

| Field | Rule and source |
| --- | --- |
| Materiality | Errors and omissions must not exceed 5 %. (VVB Policy p. 5) |
| Procedure | Objective, scope, criteria, activities and sampling approach. (VVB Policy p. 5, 10, 11) |
| Years of this body on this project | At most 5 years in a row for one project, and 5 of 7 years. (VVB Policy p. 4) |
| Projects in a row for this developer, this one included | No more than 10 projects in a row for the same developer. (VVB Policy p. 4) |
| Accreditation valid until | The accreditation must be valid on the day of the report. Empty only with a conditional approval. (VVB Policy p. 2, 3) |
| Yearly proof of good standing | Proof of good standing of the accreditation, not older than one year. Empty only with a conditional approval. (VVB Policy p. 2, 3) |
| Conflict of interest disclosure | Conflict of interest disclosure for this project. (VVB Policy p. 4) |
| Date of the disclosure | The disclosure is sent before the contract for the project. (VVB Policy p. 4) |
| Date of the contract | Day the contract for this project was signed. (VVB Policy p. 4) |
| A site visit was made | At least one site visit is required for verification. (p. 17) |
| Date of the site visit | Day of the site visit. (p. 17) |
| What was checked on site | Sampling points, boundaries, records, interviews and permanence checks. (VVB Policy p. 15) |

### BCarbon Soil 3.0 Validation Checks

| Field | Rule and source |
| --- | --- |
| Completeness | All items of the submission are present. (p. 17) |
| Eligibility and project period | Practice, periods, depth and scope meet the protocol. (p. 9) |
| Additionality | The four additionality steps are met. (p. 17) |
| Business-as-Usual scenario | The business-as-usual case is credible. (p. 18) |
| Stratification and maps | Maps, exclusions and sub-areas are sound. (p. 17) |
| Sampling | Sample numbers, places, depth and handling follow the protocol. (p. 38) |
| Laboratory and methods | Laboratory, procedures and quality control are acceptable. (p. 42) |
| Calculations | Stocks, statistics and credits were recalculated independently. (p. 17; VVB Policy p. 12) |
| Project emissions and leakage | Project emissions, products and leakage are assessed. (p. 28) |
| Permanence and buffer | Reversal risks, buffer and commitment are adequate. (p. 30) |
| Environmental and social risks | Environmental and social risks are identified and handled. (p. 31) |
| Real and not double counted | Removals are real and not counted twice. (VVB Policy p. 12) |
| Co-benefits | Claimed co-benefits are supported. (VVB Policy p. 12) |
| Local consultation | Notice and consultation duties were met. (Consultation Standard p. 5) |
| Findings on local consultation | Separate findings on consultation and on the answers given. (Consultation Standard p. 5) |
| Findings | All findings, each Material or Immaterial, with cause and action. The status is Open or Closed; a positive opinion needs every material finding closed. Write "none" as number if there is none. (VVB Policy p. 6) |

### BCarbon Soil 3.0 Validation Report

| Field | Rule and source |
| --- | --- |
| Validation and verification body | The validation and verification body. (p. 17) |
| Audit team leader | A team has a leader and a separate validator, verifier or reviewer. (VVB Policy p. 3) |
| Second team member | The second person of the team; sole proprietors are not allowed. (VVB Policy p. 3) |
| Date of the report | Day the report is submitted. (p. 14) |
| Opinion | Positive accepts, Return for corrections sends it back, Negative rejects. (p. 17) |
| Statement | State the conclusion and its grounds against ISO 14064-3 and this protocol. (VVB Policy p. 13) |
| Signed by | Audit team leader who signs the statement. (VVB Policy p. 13) |
| Signed report | Full signed report, redacted copy for publication. (VVB Policy p. 6) |

### BCarbon Soil 3.0 Interim Credit Request

| Field | Rule and source |
| --- | --- |
| Basis of the estimate | Literature, or a model without resampling, allows 50 % of the projected gain, partial resampling 51 to 74 %, full resampling 75 % (p. 56). Choose No credits requested for a yearly report without a request. |
| Share for partial resampling | A share of 51 to 74 % decided by BCarbon for partial resampling. (p. 56) |
| Reduction agreed with BCarbon | Further reduction by BCarbon for quality or risk, 0 if none. (p. 56) |
| Sub-areas in this year | One row per sub-area with removed acres and yearly rates of the project and of business as usual. (p. 56) |
| Emissions of the year | One row per source for project and business-as-usual cases; categories: Product, Transport, Operation, Natural, Leakage or Other. Waive only a product, with BCarbon agreement and a reason: Used before the project, or Insignificant. (p. 28, 29) |
| Credits requested | Credits asked for this year. (p. 14) |
| BCarbon agreed to a larger issuance | In exceptional cases, when project data show larger gains, BCarbon may issue more on request (p. 51). The projected gain stays the limit. |
| Agreement and data for the larger issuance | Name the measured data and the agreement of BCarbon. Not possible with "Literature only". (p. 51) |
| Accrual estimate report | Model, inputs, rationale, limits and sensitivity, or the basis of the indicators, showing a low estimate. (p. 56) |
| Model used | Model used; stand-alone proprietary models are not reviewed. (p. 51) |
| Resampling report | Sampling and laboratory report if the site was sampled again. (p. 23) |
| Support for the Business-as-Usual rates | Support for the business-as-usual rates. (p. 18) |

### BCarbon Soil 3.0 Interim Activities

| Field | Rule and source |
| --- | --- |
| The practices remain in effect in the full project area | Each year the developer confirms in writing that the practices remain in the whole area. (p. 24) |
| No law or rule requires the practices | New laws are reported at once. From the date of the duty the project earns no credits. (Additionality Framework p. 3, 7) |
| Date from which the practices are required | Credits stop on this day. (Additionality Framework p. 3) |
| Management choices | Describe the management choices of the year. (p. 16) |
| Photographs | Photographs of fields or pastures. (p. 16) |
| Management details by field | Details by field such as stocking, crops and treatments. (p. 16) |
| Field notes | Field notes or reports on management choices. (p. 16) |
| Satellite imagery | Images showing management changes. (p. 16) |
| Management map | Map of where practices were used, if relevant. (p. 16) |
| Receipts | Receipts for supplies bought for management. (p. 16) |
| Products applied | Say what products were applied in the year, or "none". (p. 27) |
| There are relevant changes | Report relevant changes such as drought or other management choices. (p. 16) |
| Changes | Describe the changes and their effect. (p. 16) |
| Indicator observations | Optional observations by sub-area. (p. 55) |
| Risks, incidents and complaints | Incidents, complaints, new risks and actions taken, or "none". (Risk Policy p. 5) |

### BCarbon Soil 3.0 Interim Report

| Field | Rule and source |
| --- | --- |
| Date of the report | Day the report is submitted. (p. 14) |
| True-up Period number | Which True-up Period of the project this belongs to, starting at 1. (p. 9) |
| Report year within the True-up Period | Year within the True-up Period, 1 to 4. The fifth year is covered by the Final Report. (p. 52) |
| Start of the reported year | First day covered by this report. (p. 16; during the commitment p. 27) |
| End of the reported year | Last day covered by this report. (p. 16; during the commitment p. 27) |
| Emissions of the year and Interim Credit request (9.5) | Data for the Interim Credit of this year. (p. 56) |
| Results | Calculated by the policy. (application p. 40, 46, 59; yearly report p. 56; Final Report p. 59 to 61) |
| Project name | The name used for the project in all later submissions. (p. 15) |

### BCarbon Soil 3.0 Interim Assurance

| Field | Rule and source |
| --- | --- |
| Materiality | Errors and omissions must not exceed 5 %. (VVB Policy p. 5) |
| Procedure | Objective, scope, criteria, activities and sampling approach. (VVB Policy p. 5, 10, 11) |
| Years of this body on this project | At most 5 years in a row for one project, and 5 of 7 years. (VVB Policy p. 4) |
| Projects in a row for this developer, this one included | No more than 10 projects in a row for the same developer. (VVB Policy p. 4) |
| Accreditation valid until | The accreditation must be valid on the day of the report. Empty only with a conditional approval. (VVB Policy p. 2, 3) |
| Yearly proof of good standing | Proof of good standing of the accreditation, not older than one year. Empty only with a conditional approval. (VVB Policy p. 2, 3) |
| Conflict of interest disclosure | Conflict of interest disclosure for this project. (VVB Policy p. 4) |
| Date of the disclosure | The disclosure is sent before the contract for the project. (VVB Policy p. 4) |
| Date of the contract | Day the contract for this project was signed. (VVB Policy p. 4) |
| A site visit was made | At least one site visit is required for verification. (p. 17) |
| Date of the site visit | Day of the site visit. (p. 17) |
| What was checked on site | Sampling points, boundaries, records, interviews and permanence checks. (VVB Policy p. 15) |

### BCarbon Soil 3.0 Interim Checks

| Field | Rule and source |
| --- | --- |
| Completeness | All items of the submission are present. (p. 17) |
| Management documentation | Records show that the practices remain in place. (p. 24) |
| Accrual estimate | The estimate is supported and conservative. (p. 56) |
| Business-as-Usual rates | The business-as-usual case is credible. (p. 18) |
| Project emissions | Project emissions, products and leakage are assessed. (p. 28) |
| Interim limits | The volume stays within the limits for the basis used. (p. 56) |
| Environmental and social risks | Environmental and social risks are identified and handled. (p. 31) |
| Findings | All findings, each Material or Immaterial, with cause and action. The status is Open or Closed; a positive opinion needs every material finding closed. Write "none" as number if there is none. (VVB Policy p. 6) |

### BCarbon Soil 3.0 Interim Review

| Field | Rule and source |
| --- | --- |
| Validation and verification body | The validation and verification body. (p. 17) |
| Audit team leader | A team has a leader and a separate validator, verifier or reviewer. (VVB Policy p. 3) |
| Second team member | The second person of the team; sole proprietors are not allowed. (VVB Policy p. 3) |
| Date of the report | Day the report is submitted. (p. 14) |
| True-up Period number | Which True-up Period of the project this belongs to, starting at 1. (p. 9) |
| Report year reviewed | Year within the True-up Period, 1 to 4. The fifth year is covered by the Final Report. (p. 52) |
| Credit vintage | Year or years the removals belong to. (VVB Policy p. 6) |
| Opinion | Positive accepts, Return for corrections sends it back, Negative rejects. (p. 17) |
| Statement | State the conclusion and its grounds against ISO 14064-3 and this protocol. (VVB Policy p. 13) |
| Confirmed Interim Credits | Whole credits confirmed for issue, 0 without a positive opinion. (p. 14) |
| Signed by | Audit team leader who signs the statement. (VVB Policy p. 13) |
| Signed report | Full signed report, redacted copy for publication. (VVB Policy p. 6) |

### BCarbon Soil 3.0 Final Summary

| Field | Rule and source |
| --- | --- |
| Summary of the period | Summary of the whole period, drawing on the yearly reports. (p. 16) |
| Changes since the last yearly report | Relevant changes since the last yearly report, or "none". (p. 16) |
| Practices and monitoring data | Practices and monitoring data over the period. (p. 26) |
| The practices remained in effect in the full project area, without removed land | Each year the developer confirms in writing that the practices remain in the whole area. (p. 24) |
| Products applied in the period | Say what products were applied in the year, or "none". (p. 27) |
| Land was removed from the project area | Land no longer under the practice is taken out of the area. (p. 47) |
| Which land was removed and why | Only land that can no longer follow the practices is taken out, for example after flooding or building. (p. 47) |
| Erosion or deposition affected the area | Land with erosion or deposits is excluded or corrected with BCarbon approval. (p. 48) |
| How the affected land is handled | Affected land is taken out, or the gain is corrected with approval of BCarbon. (p. 48) |
| Events and handling | Describe the events, the land affected and how it was handled. (p. 48) |
| Sub-area boundaries should change | The calculation keeps the sub-areas and points of the application. New boundaries need an agreement with BCarbon and a new application. (p. 46) |
| Reason and approval | Give the reason and the new spread of samples. (p. 47) |
| Forecasts compared with measurements | Compare earlier forecasts with the measurements, which prevail. (p. 56) |
| Risks, incidents and complaints | Incidents, complaints, new risks and actions taken, or "none". (Risk Policy p. 5) |

### BCarbon Soil 3.0 Final BAU Update

| Field | Rule and source |
| --- | --- |
| The Business-as-Usual scenario is still valid | The business-as-usual case is checked again at each true-up. (p. 18) |
| New Business-as-Usual scenario | What would happen now without the project, and from which date. (p. 18) |
| The Business-as-Usual changes in the table follow the new scenario | The changes per sub-area in the next part must come from the new scenario. (p. 18) |
| Re-evaluation | Cover common practice, adoption, technology and legal duties or incentives. (p. 26) |
| No law or rule requires the practices | New legal duties must be reported (p. 26; Additionality Framework p. 7). From the date of the duty the project earns no credits (Additionality Framework p. 3). |
| Date from which the practices are required | Credits stop on this day. The share of the time after it is taken off with the discount New legal requirement. (Additionality Framework p. 3) |
| Updated common practice share | Share of comparable land already using the practice. Up to 20 % passes and 50 % or more fails. (Additionality Framework p. 4) |
| Business-as-Usual results | Counterfactual samples, model output or literature for the business-as-usual rates. (p. 16) |

### BCarbon Soil 3.0 Final Sampling

| Field | Rule and source |
| --- | --- |
| True-up sampling start date | First day of true-up sampling, in the same month as the baseline. (p. 47) |
| True-up sampling end date | Last day of true-up sampling. (p. 47) |
| Same time of year as the baseline sampling, within a month | Yes when the sampling starts within a month of the anniversary of the baseline. (p. 47) |
| Reason for another season | Explain the difference; extra discounting may apply. (p. 47) |
| Sampled after heavy rain or disturbance | Sampling should not follow heavy rain or disturbance. (p. 25) |
| Same points as the baseline, within 1 m | The same points are sampled again, ideally within 1 m. (p. 40) |
| BCarbon agreed to a statistical power below 60 % | The minimum power is 60 % (p. 39). BCarbon can agree to fewer samples (p. 41); a discount for statistical power is then needed. |
| Agreement on fewer points: date, number and reason | Date and content of the agreement with BCarbon, and the reason. (p. 41) |
| Points that moved and why | Name each point that is not at its old place, and why. Resampling should be within about 1 m (p. 40, 42). |
| BCarbon agreed to lost points, or to points moved by more than 10 m | The points must be the same as in the baseline (p. 42); BCarbon can agree to a lower number (p. 41). A discount is needed as well. |
| Same depth layers as the baseline | The same depth layers are used at both samplings. (p. 42) |
| Same sampling and analysis methods | Sampling and analysis methods match the baseline; changes are disclosed. (p. 43) |
| Changes of methods | Describe every change and why. (p. 43) |
| Carbon analysis method | Total carbon by dry combustion or another method approved in advance. Loss on ignition and Walkley-Black are not accepted. (p. 45) |
| Same laboratory as the baseline | The same laboratory is used unless that is not possible. (p. 43) |
| Reason for another laboratory | Justify the change; extra discounting may apply. (p. 43) |
| Laboratory used | The laboratory used at true-up. (p. 43) |
| It uses the same preparation and analysis methods | The other laboratory must be shown to use the same methods. (p. 43) |
| Why the inorganic carbon is more than 10 % lower than in the baseline | Needed when the inorganic carbon of a sub-area is more than 10 % lower than in the baseline. (p. 45) |
| Bulk density and soil mass | A change of mean bulk density above 5 % needs a correction for equal soil mass. (p. 48) |
| Sampling and laboratory report | Numbers and locations, handling, custody, methods, equipment and raw results. (p. 48) |

### BCarbon Soil 3.0 Final Data

| Field | Rule and source |
| --- | --- |
| Sub-areas at the end | One row per sub-area with removed acres and the business-as-usual change since the baseline. (p. 60) |
| Sampling points | One row per resampled point; give the carbon just below the last layer or 0; at most the carbon of the deepest layer of the point is used. (p. 42, 48) |
| Samples | One row per point and layer, in the order of the points, layers from the top. (p. 46) |
| Removed points | Points on removed land, with the reason; write "none" if there are none. More points than the removed share of the land explains need the discount for lost points. (p. 42, 47) |

### BCarbon Soil 3.0 Final Accounting

| Field | Rule and source |
| --- | --- |
| Emissions since the baseline | Totals since the baseline for project and business-as-usual cases; categories and waivers as in the yearly reports. (p. 28, 29) |
| Uncertainty discounts | One row per discount; reasons: Statistical power, Other laboratory, Season, Lost or moved points, New legal requirement, BAU method, Common practice, Other methods, Sampling after a major event, Other or None. The sum is used in Equation 8 (p. 61). |
| Carbon brought in with products or sediment | Carbon brought in with products or, after an approved correction, with sediment. It is taken off the gain; 0 if none. (p. 28, 48) |
| Quantity of products with carbon since the baseline | All products with carbon spread since the baseline, in metric tonnes. Needed when the application names such products. (p. 28) |
| Mean carbon content of these products | Weighted by quantity. Quantity x content is the carbon to take off. (p. 28) |
| Why less carbon of the products is taken off | Needed when the application names products with carbon and less than quantity x carbon content is taken off. (p. 28) |
| Difference to the earlier reports in emissions, area or business as usual | Needed when the net emissions or the business-as-usual gain are lower, or a sub-area is larger, than in the earlier reports. (p. 18, 24, 29) |
| Buffer share | At least 10, higher for higher risk. (p. 30) |
| Statistics report | Measurements, calculations, results and any adjustment, per sub-area. (p. 61) |
| Other statistical methods were used | Other statistical methods need BCarbon approval in advance. (p. 58) |
| Method and approval | Name the method and the approval. (p. 58) |

### BCarbon Soil 3.0 Final Report

| Field | Rule and source |
| --- | --- |
| Date of the report | Day the report is submitted. (p. 14) |
| True-up Period number | Which True-up Period of the project this belongs to, starting at 1. (p. 9) |
| The project continues with a new period | A project may continue with a new period; the first baseline stays (p. 26). After 3 or 4 years it must continue, because a project lasts at least 5 years (p. 6, 8). |
| Start of the 10-year commitment | Planned date. The 10 years begin after the last issue of credits. (p. 5, 15, 27) |
| Results | Calculated by the policy. (application p. 40, 46, 59; yearly report p. 56; Final Report p. 59 to 61) |
| Project name | The name used for the project in all later submissions. (p. 15) |

### BCarbon Soil 3.0 Buffer Record

| Field | Rule and source |
| --- | --- |
| Date of the record | Day on which the registry sets the credits aside (p. 30). |
| Project name | The name used for the project in all later submissions. (p. 15) |
| True-up Period number | Which True-up Period of the project this belongs to, starting at 1. (p. 9) |
| Credits for the Buffer Account | Number shown in the results of the Final Report. At least 10 % of the True-up Credits are held back (p. 30). |
| Note | Reason for a share above the minimum, if any (p. 30). |

### BCarbon Soil 3.0 Verification Assurance

| Field | Rule and source |
| --- | --- |
| Materiality | Errors and omissions must not exceed 5 %. (VVB Policy p. 5) |
| Procedure | Objective, scope, criteria, activities and sampling approach. (VVB Policy p. 5, 10, 11) |
| Years of this body on this project | At most 5 years in a row for one project, and 5 of 7 years. (VVB Policy p. 4) |
| Projects in a row for this developer, this one included | No more than 10 projects in a row for the same developer. (VVB Policy p. 4) |
| Accreditation valid until | The accreditation must be valid on the day of the report. Empty only with a conditional approval. (VVB Policy p. 2, 3) |
| Yearly proof of good standing | Proof of good standing of the accreditation, not older than one year. Empty only with a conditional approval. (VVB Policy p. 2, 3) |
| Conflict of interest disclosure | Conflict of interest disclosure for this project. (VVB Policy p. 4) |
| Date of the disclosure | The disclosure is sent before the contract for the project. (VVB Policy p. 4) |
| Date of the contract | Day the contract for this project was signed. (VVB Policy p. 4) |
| A physical site visit was made | At least one site visit is required for verification. (p. 17; VVB Policy p. 7) |
| Date of the site visit | Day of the site visit. (p. 17) |
| What was checked on site | Sampling points, boundaries, records, interviews and permanence checks. (VVB Policy p. 15) |

### BCarbon Soil 3.0 Verification Checks

| Field | Rule and source |
| --- | --- |
| Completeness | All items of the submission are present. (p. 17) |
| Management documentation | Records show that the practices remain in place. (p. 24) |
| Business-as-Usual re-evaluation | The business-as-usual case is credible. (p. 18) |
| Additionality still met | The four additionality steps are met. (p. 17) |
| Sub-areas and exclusions | Maps, exclusions and sub-areas are sound. (p. 17) |
| True-up sampling | Sample numbers, places, depth and handling follow the protocol. (p. 38) |
| Laboratory and methods | Laboratory, procedures and quality control are acceptable. (p. 42) |
| Calculations | Stocks, statistics and credits were recalculated independently. (p. 17; VVB Policy p. 12) |
| Project emissions, products and leakage | Project emissions, products and leakage are assessed. (p. 28) |
| Permanence and buffer | Reversal risks, buffer and commitment are adequate. (p. 30) |
| Environmental and social risks | Environmental and social risks are identified and handled. (p. 31) |
| Local consultation and grievances | Notice and consultation duties were met. (Consultation Standard p. 5) |
| Findings on local consultation | Separate findings on consultation and on the answers given. (Consultation Standard p. 5) |
| Real and not double counted | Removals are real and not counted twice. (VVB Policy p. 12) |
| Co-benefits | Claimed co-benefits are supported. (VVB Policy p. 12) |
| Findings | All findings, each Material or Immaterial, with cause and action. The status is Open or Closed; a positive opinion needs every material finding closed. Write "none" as number if there is none. (VVB Policy p. 6) |

### BCarbon Soil 3.0 Verification Report

| Field | Rule and source |
| --- | --- |
| Validation and verification body | The validation and verification body. (p. 17) |
| Audit team leader | A team has a leader and a separate validator, verifier or reviewer. (VVB Policy p. 3) |
| Second team member | The second person of the team; sole proprietors are not allowed. (VVB Policy p. 3) |
| Date of the report | Day the report is submitted. (p. 14) |
| True-up Period number | Which True-up Period of the project this belongs to, starting at 1. (p. 9) |
| Credit vintage | Year or years the removals belong to. (VVB Policy p. 6) |
| Creditable carbon found by the VVB, since the baseline | Creditable carbon since the baseline as recalculated by the body. A loss is below 0. It may be at most the materiality below the number of the report. (VVB Policy p. 5, 6) |
| Recommended buffer share | The buffer share may be raised for higher risk. (p. 30) |
| Opinion | Positive accepts, Return for corrections sends it back, Negative rejects. (p. 17) |
| Statement | State the conclusion and its grounds against ISO 14064-3 and this protocol. (VVB Policy p. 13) |
| Confirmed credits | Whole credits confirmed for issue, 0 without a positive opinion. (p. 14) |
| Signed by | Audit team leader who signs the statement. (VVB Policy p. 13) |
| Signed report | Full signed report, redacted copy for publication. (VVB Policy p. 6) |

### BCarbon Soil 3.0 Disturbance Report

| Field | Rule and source |
| --- | --- |
| Date of the report | Day the report is submitted. (p. 15, 27) |
| Report number | Number of this periodic report. (p. 27) |
| Start of the commitment | The 10 years begin after the last issue of credits. (p. 5, 15, 27) |
| Year of the commitment | Year of the 10-year commitment covered. (p. 27) |
| Start of the period | First day covered by this report. (p. 16; during the commitment p. 27) |
| End of the period | Last day covered by this report. (p. 16; during the commitment p. 27) |
| Land use and operations | Land use and field operations in the period. (p. 27) |
| The commitment was kept (5.7) | The developer confirms that the commitment is kept. (p. 15) |
| Evidence | Photos, records or images as proof. (p. 27) |
| A disturbing activity is planned | Ask BCarbon before any activity that could disturb the soil. (p. 27) |
| Activity and answer of BCarbon | Describe the activity and the answer of BCarbon. (p. 27) |
| A disturbance happened | Report any event that disturbed or inverted the soil. (p. 27) |
| Date of the disturbance | Day or first day of the event. (p. 27) |
| Area affected | Area affected. (p. 27) |
| What happened | What happened and how deep the soil was disturbed. (p. 27) |
| Type of reversal | Avoidable if the developer or landowner caused it on purpose. (p. 4) |
| Investigation of the release | The developer reports the reversal and pays for finding its extent. (p. 27) |

## 6. How the text of the protocol was read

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
