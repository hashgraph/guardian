# Official Gold Standard templates and the Guardian forms

Each line of the four official Word templates, and where the policy's forms hold it. The headings and table rows were read from the .docx files, so a line that is not in this map would be an error in the map. `check-local.js` confirms that every field path below exists in the policy.

Guardian lists single fields of a form under *Overview*, at the top of its section list. In the VVB reports this holds the cover data and the Part VI opinion, which the approval checks read. Every other part has its own entry in the list.

In the two VVB templates, Part IV repeats one small table (means, findings, conclusions) under each heading. The form has one list for them, *Assessment by section*, where each row names the official heading it answers.

## What the forms leave out or limit

- **Land-use, removals and blue-carbon content.** SMEC is a cookstove methodology. This covers the B.6.1 risk-score table, the PDD Section I table, land titles, the no-deforestation condition, and every "removals" row.
- **Buffer tables.** SMEC section 12.1.3 rates the activity "No Control", so no buffer applies. One text field is kept in each form.
- **Options that SMEC does not allow.** Project scale offers only micro (SMEC section 3.2.1). Type of mitigation activity offers only emission reductions. Activity requirement offers community services, renewable energy and NA.
- **File-naming rules, revision history and Gold Standard contact details** of the Word documents.
- **Totals** that are sums of rows already in the form.

The forms add SMEC fields that the templates do not have. Their labels name the SMEC section or parameter.

## Project design document

Template: T-PreReview-V2.0-Project-Design-Document, version 2.0, 15 May 2026. Form: *GS PDD*. 99 headings, all covered.

| Official line | Form field | Label in the form, or reason |
|---|---|---|
| Project ID (and 1 more row of this table) | Left out | Cover page. The Gold Standard ID and project title are the first two fields of the form. |
| Submission stage / Naming format / Details (and 3 more rows of this table) | Left out | File-naming rule for the Word document. Guardian identifies documents by its own record ID. |
| Gold Standard ID | `gsid` | Gold Standard ID |
| Project title | `project_title` | Project title |
| Host country | `key_information.host_countries` | Host country |
| Project developer | `key_information.project_developer` | Project developer |
| Date of listing | `key_information.date_of_listing` | Date of listing |
| PDD version number | `key_information.pdd_version` | PDD version number |
| PDD completion date | `key_information.pdd_completion_date` | PDD completion date |
| Project scale and type / Micro scale Small Scale Large Scale | `key_information.project_scale` | Project scale and type (SMEC is limited to micro scale, section 3.2.1) |
| Project scale and type / Small-holder activity  Other  | `key_information.project_type_other` | Small-holder activity or other, if applicable |
| Project Cycle: / Regular Retroactive | `key_information.project_cycle` | Project cycle |
| Type of mitigation activity / Emission reductions activity Removals activity Emission reductions and removals activity | `key_information.mitigation_activity_type` | Type of mitigation activity |
| GS4GG Activity requirement / Renewable Energy Community Services Activity Forestry Agriculture Blue Carbon and Freshwater ... | `key_information.activity_type` | GS4GG activity requirement |
| Methodology(ies) applied | `key_information.methodology_applied` | Methodology(ies) applied |
| Product requirements applied / GHG Emissions Reduction & Sequestration Renewable Energy Label Core Carbon Principles Labelling  | `key_information.product_requirements` | Product requirements applied |
| Transition details  | `transition_details` | Transition details, if applicable |
| General information / Project title | `transition_details.title` | Project title |
| General information / Original Standard ID | `transition_details.original_id` | Original standard ID |
| General information / Original standard details / CDM / PACM - A6.4 | `transition_details.original_standard` | Original standard |
| General information / Original standard details / Other / Please Insert the name here | `transition_details.original_standard_other` | Other original standard (name) |
| General information / Project status with original standard / Active / Withdrawn / Rejected/Expired | `transition_details.original_status` | Project status with original standard |
| General information / Project weblink of original standard | `transition_details.weblink` | Project weblink of original standard |
| General information / Registration date | `transition_details.registration_date` | Registration date |
| General information / Crediting period registered with original standard / Start date | `transition_details.crediting_start` | Crediting period registered with original standard: start date |
| General information / Crediting period registered with original standard / End date | `transition_details.crediting_end` | Crediting period registered with original standard: end date |
| General information / Total monitoring period issued with original standard / Start date | `transition_details.issued_start` | Total monitoring period issued with original standard: start date |
| General information / Total monitoring period issued with original standard / End date | `transition_details.issued_end` | Total monitoring period issued with original standard: end date |
| General information / Latest monitoring period / Start date | `transition_details.latest_start` | Latest monitoring period: start date |
| General information / Latest monitoring period / End date | `transition_details.latest_end` | Latest monitoring period: end date |
| General information / Issuance status of latest monitoring period / Issuance Status / ​​ Issued / ​​ Not issued | `transition_details.latest_issuance` | Issuance status of latest monitoring period |
| General information / Issuance status of latest monitoring period / Date of Issuance, if issued. | `transition_details.latest_issuance_date` | Date of issuance, if issued |
| Declaration / The Project Developer/Representative hereby acknowledges that project developer ​​ is aware that for a given ... | `transition_details.declaration` | Declaration: for a given vintage, issuance is requested under only one standard or certification scheme |
| Emission reductions/removals | Left out | Land-use, removals or blue-carbon activities only. SMEC is a cookstove methodology. |
| Estimated annual emission reductions/ removals over the crediting period of the proposed activity / Emission reduction ... | `project_impact_summary.er_crediting_period` | Emission reductions/removals: estimate for |
| Estimated annual emission reductions/ removals over the crediting period of the proposed activity / Emission types / ... (and 1 more row of this table) | `project_impact_summary.er_annual_average` | Estimated annual average emission reductions (tCO2e per year) |
| Estimated annual emission reductions/ removals over the crediting period of the proposed activity / Removals | Left out | Land-use, removals or blue-carbon activities only. SMEC is a cookstove methodology. |
| Estimated annual emission reductions/ removals over the crediting period of the proposed activity / Buffer | Left out | No buffer applies: SMEC section 12.1.3. |
| Estimated annual emission reductions/removals per project technology or measure or appropriate units distributed/ implemented ... | `project_impact_summary.er_per_technology` | Estimated annual emission reductions per technology or measure |
| Estimated annual emission reductions/removals per project technology or measure or appropriate units distributed/ implemented ... | `project_impact_summary.er_per_technology_justification` | Justification, if calculating emissions by technology/measure is not feasible |
| Sustainable development contributions (and 1 more row of this table) | `project_impact_summary.sd_summary` | Sustainable development contributions: summary |
| Safeguarding principles and risks assessment (and 1 more row of this table) | `project_impact_summary.safeguarding_summary` | Safeguarding principles and risks assessment: summary |
| Gender Equality (and 1 more row of this table) | `project_impact_summary.gender_certification` | Gender equality certification |
| Summary of gender sensitive certification  / Does the project comply with and support the host country's gender policies and ... | `project_impact_summary.gs_policy` | Gender sensitive: Does the project comply with and support the host country's gender policies and national gender strategy? |
| Summary of gender sensitive certification  / Does the project involve or plan to involve measures to strengthen women's ... | `project_impact_summary.gs_empowerment` | Gender sensitive: Does the project involve or plan to involve measures to strengthen women's participation and empowerment? |
| Summary of gender sensitive certification  / Have specific measures been or will be implemented to prevent sexual harassment, ... | `project_impact_summary.gs_harassment` | Gender sensitive: Are measures in place or planned to prevent sexual harassment, gender-based violence and exploitation, and to avoid increased work burden or time poverty for women? |
| Summary of gender sensitive certification  / Have monitoring and reporting mechanisms been or will be established to track and ... | `project_impact_summary.gs_monitoring` | Gender sensitive: Are monitoring and reporting mechanisms in place or planned to address gender discrimination or violence, ensure equal access to resources and benefits, and protect women's ownership and inheritance rights? |
| Summary of gender sensitive certification  / Have measures been or will be implemented to ensure equitable participation and ... | `project_impact_summary.gs_fair_pay` | Gender sensitive: Are measures in place or planned for equitable participation and fair compensation, including equal pay and parental leave? |
| Summary of gender sensitive certification  / Has the project ensured, or will it ensure meaningful participation and ... | `project_impact_summary.gs_consultation` | Gender sensitive: Has the project ensured, or will it ensure, meaningful participation of women and marginalized groups in stakeholder consultations and decisions? |
| Summary of gender sensitive certification  / Have specific engagement approaches and feedback mechanisms been or will be ... | `project_impact_summary.gs_feedback` | Gender sensitive: Are engagement approaches and feedback mechanisms in place or planned to gather input from women and marginalized groups? |
| Summary of gender responsive certification  / Have you conducted a gender analysis and baseline situation assessment for your ... | `project_impact_summary.gr_analysis` | Gender responsive only: Has a gender analysis and baseline situation assessment been conducted? |
| Summary of gender responsive certification  / Have you established a monitoring framework with project actions, ... | `project_impact_summary.gr_framework` | Gender responsive only: Has a monitoring framework with actions, targets and indicators been established? |
| Summary of gender responsive certification  / Gender goal for Economic Empowerment / Gender goal for Social Empowerment Goals | `project_impact_summary.gr_social_goals` | Gender responsive only: Gender goal for Social Empowerment Goals |
| Summary of gender responsive certification  / Goal 1 Goal 2 | `project_impact_summary.gr_economic_goals` | Gender responsive only: Gender goal for Economic Empowerment |
| Stakeholder consultation | `project_impact_summary.stakeholder_summary` | Stakeholder consultation: summary |
| Summary of stakeholder consultation / Additional information (optional, maximum 500 words) >>Insert here | `project_impact_summary.stakeholder_additional` | Stakeholder consultation: additional information (optional, maximum 500 words) |
| Benefit Sharing Arrangement (If applicable) Yes No | `project_impact_summary.benefit_sharing` | Benefit sharing arrangement (if applicable) |
| Summary of Benefit sharing arrangement / Additional information (optional, maximum 500 words) >>Insert here | `project_impact_summary.benefit_sharing_additional` | Benefit sharing arrangement: additional information (optional, maximum 500 words) |
| **SECTION A. Project description** | `section_a` | Section A. Project description |
| **Project Overview** | `section_a.a1_project_overview` | A.1 Project Overview |
| **Project Location** | `section_a.a2_location` | A.2 Project Location |
| Host country | `section_a.a2_location.host_country` | Host country |
| Region(s)/State(s)/Province(s) | `section_a.a2_location.region` | Region(s)/State(s)/Province(s) |
| Cities/Towns/Communities | `section_a.a2_location.city` | Cities/Towns/Communities |
| Geographic Coordinates | `section_a.a2_location.coordinates` | Geographic coordinates |
| Map of Project Location | `section_a.a2_location.project_boundary_geojson` | Map of project location (GeoJSON) |
| **Technology/Measures** | `section_a.a3` | A.3 Technology/Measures |
| **Current technologies/measures prior to project implementation** | `section_a.a3.a31_current_technologies` | A.3.1 Current technologies/measures prior to project implementation |
| **Project technologies/measures to be implemented/deployed** | `section_a.a3.a32_project_technologies` | A.3.2 Project technologies/measures to be implemented/deployed |
| **Existing/former project declaration** | `section_a.a3.a33_existing_project` | A.3.3 Existing/former project declaration: Is there an existing or former registered project under CDM, PACM A6.4 or any other GHG crediting programme at the same location? |
| Is there an existing or former registered project under CDM, PACM A6.4, or any other carbon crediting programme or under any ... | `section_a.a3.a33_existing_project` | A.3.3 Existing/former project declaration: Is there an existing or former registered project under CDM, PACM A6.4 or any other GHG crediting programme at the same location? |
| Does the proposed activity use different measures, technologies, techniques, and/or resources compared to the existing project ... | `section_a.a3.a33_different_measures` | A.3.3 Does the activity use different measures, technologies or resources from the existing project? |
| Can you confirm that your proposed project does not share or use any assets from the existing project at the same location? | `section_a.a3.a33_no_shared_assets` | A.3.3 Can you confirm that the project does not share or use any assets of the existing project? |
| Does your proposed project utilize a different type of resource compared to the existing project at the same location? | `section_a.a3.a33_different_resource` | A.3.3 Does the project use a different type of resource from the existing project? |
| **Project Financial Structure and Ownership** | `section_a.a4` | A.4 Project Financial Structure and Ownership |
| **Project funding sources and structure** | `section_a.a4.a41_capital_secured` | A.4.1 Project funding sources and structure: Has the project developer secured source(s) of initial investment capital? |
| Has the project developer secured source(s) of initial investment capital (equity partners, debt financing, grants, etc.)? | `section_a.a4.a41_capital_secured` | A.4.1 Project funding sources and structure: Has the project developer secured source(s) of initial investment capital? |
| What is the source of funding for project implementation? (Please specify: equity, debt, grant, etc.) | `section_a.a4.a41_funding_source` | A.4.1 Source of funding (equity, debt, grant or other) |
| Is any public funding involved in the project? | `section_a.a4.a41_public_funding` | A.4.1 Is any public funding involved in the project? |
| Can the project developer confirm that this does not constitute Official Development Assistance (ODA) diversion? | `section_a.a4.a41_no_oda_diversion` | A.4.1 Can the project developer confirm that this is not a diversion of Official Development Assistance (ODA)? |
| Does the project involve any incentives or support from government such as government subsidies, tax credits, tax benefits, ... | `section_a.a4.a41_government_support` | A.4.1 Does the project involve government incentives or support (subsidies, tax benefits, tariffs, grants)? |
| Has the project developer established financial arrangements for operational funding? | `section_a.a4.a41_operational_funding` | A.4.1 Has the project developer established financial arrangements for operational funding? |
| Has the project developer developed a financial sustainability plan for the entire crediting period? | `section_a.a4.a41_sustainability_plan` | A.4.1 Is there a financial sustainability plan for the entire crediting period? |
| Does the project have expected revenue streams beyond carbon credits? If yes, please specify below | `section_a.a4.a41_other_revenue` | A.4.1 Are revenue streams expected beyond carbon credits? |
| **Product ownership** | `section_a.a4.a42_rightful_owner` | A.4.2 Product ownership: Is the project developer the rightful owner of the emission reductions? |
| Is the project developer the rightful owner of the emission reductions or removals generated by the project? | `section_a.a4.a42_rightful_owner` | A.4.2 Product ownership: Is the project developer the rightful owner of the emission reductions? |
| Does the project involve multiple participants or stakeholders with potential ownership claims to the emission ... | `section_a.a4.a42_multiple_claims` | A.4.2 Are there multiple participants with potential ownership claims? |
| For LUF and Blue Carbon projects: Are the land titles secured for all the area included in the project for the entire length ... | Left out | Land-use, removals or blue-carbon activities only. SMEC is a cookstove methodology. |
| Is the project developer's project compliant with the host country's laws and regulations regarding carbon credit ownership? | `section_a.a4.a42_law_compliance` | A.4.2 Does the project comply with host-country law on carbon credit ownership? |
| **Benefit Sharing Arrangement** | `section_a.a4.a43_benefit_sharing` | A.4.3 Benefit Sharing Arrangement |
| **Project Eligibility Conformance** | `section_a.a5` | A.5 Project Eligibility Conformance |
| **General eligibility criteria** | `section_a.a5.a51_eligible_type` | A.5.1 General eligibility criteria: Is the project one of the pre-identified eligible project types? |
| Types of the project / Is the Project activity one of the pre-identified eligible project types? | `section_a.a5.a51_eligible_type` | A.5.1 General eligibility criteria: Is the project one of the pre-identified eligible project types? |
| Types of the project / Justification: | `section_a.a5.a51_eligible_type_justification` | A.5.1 Project type: justification |
| Location of the project / Is the project activity limited to one host country? | `section_a.a5.a51_one_host_country` | A.5.1 Is the project limited to one host country? |
| Location of the project / Justification: | `section_a.a5.a51_one_host_country_justification` | A.5.1 Location: justification |
| Project area / Has the project activity clearly defined its Project area in Section A.1. & A.2, above. | `section_a.a5.a51_area_defined` | A.5.1 Is the project area clearly defined in A.1 and A.2? |
| Project boundary / Has the project activity clearly identified its Project boundary? Provide an explanation in section B.3 below. | `section_a.a5.a51_boundary_identified` | A.5.1 Is the project boundary clearly identified in B.3? |
| Project area overlaps / Does your project area overlap with any other Gold Standard or voluntary/compliance standard programme ... | `section_a.a5.a51_area_overlap` | A.5.1 Does the project area overlap with any other Gold Standard, voluntary or compliance project? Explain in A.5.3 |
| Host Country Requirements / Has the project developer secured all necessary rights, licenses, or permits required for the ... | `section_a.a5.a51_licences` | A.5.1 Are all rights, licences and permits for implementation secured? |
| Host Country Requirements - carbon credit ownership / Has the project developer secured all necessary rights, licenses, or ... | `section_a.a5.a51_credit_rights` | A.5.1 Are all rights, licences and permits for carbon credit issuance secured? |
| No deforestation condition / For LUF projects: Has the project demonstrated that the eligible area do not meet the definition ... | Left out | Land-use, removals or blue-carbon activities only. SMEC is a cookstove methodology. |
| Contact details / Has the Project Developer provided the name and contact details of all Project Participants to Gold Standard ... | `section_a.a5.a51_contacts_provided` | A.5.1 Are the contact details of all project participants provided in the cover letter and Section G? |
| Contact details / Are there any pending legal disputes, insolvency proceedings, or criminal notices related to the project ... | `section_a.a5.a51_legal_disputes` | A.5.1 Are there pending legal disputes, insolvency proceedings or criminal notices? |
| **Host country eligibility criteria** | `section_a.a5.a52_host_country_criteria` | A.5.2 Host country eligibility criteria (including SMEC section 6.3.5, Article 6 negative list) |
| **Double Counting Risks** | `section_a.a5.a53_double_counting` | A.5.3 Double Counting Risks: other carbon programmes and projects in the area (SMEC 3) |
| **Alignment with National Climate and Development Policies** | `section_a.a6_national_policies` | A.6 Alignment with National Climate and Development Policies |
| **Start date, crediting period type and duration** | `section_a.a7` | A.7 Start date, crediting period type and duration |
| **Project Start date** | `section_a.a7.a71_start_date` | A.7.1 Project Start date |
| **Expected operational lifetime of the project** | `section_a.a7.a72_operational_lifetime` | A.7.2 Expected operational lifetime of the project |
| **Project crediting period** | `section_a.a7.a73_crediting_period` | A.7.3 Project crediting period |
| Start date of crediting period / End date of crediting period / Duration / Renewal frequency | `section_a.a7.a73_crediting_period` | A.7.3 Project crediting period |
| Further details: include here | `section_a.a7.a73_crediting_period.further_details` | Further details |
| **Application of methodology (ies)** | `section_b` | Section B. Application of methodology (ies) |
| **References to the methodologies** | `section_b.b1_methodologies` | B.1 References to the methodologies |
| Methodology title / Version / Source | `section_b.b1_methodologies.title` | Methodology title |
| Gold Standard CDM A6.4 Other | `section_b.b1_methodologies.source` | Source |
| Host country criteria / Source Version (and 1 more row of this table) | `section_b.b1_host_country_references` | B.1 Host country criteria: source documents |
| **Applicability of methodologies** | `section_b.b2_applicability` | B.2 Applicability of methodologies: one row per requirement of each methodology and tool |
| Methodology/Tool Title (and 1 more row of this table) | `section_b.b2_applicability` | B.2 Applicability of methodologies: one row per requirement of each methodology and tool |
| Host country requirements (and 1 more row of this table) | `section_b.b2_host_country_requirements` | B.2 Host country requirements |
| **Project boundary, sources, sinks and GHGs** | `section_b.b3` | B.3 Project boundary, sources, sinks and GHGs |
| **Project boundary** | `section_b.b3.b31_project_boundary` | B.3.1 Project boundary |
| **Baseline emissions/removals** | `section_b.b3.b32_baseline_sources` | B.3.2 Baseline emissions/removals: sources and gases |
| Source/reservoir/pool / GHG / Justification/Explanation (and 12 more rows of this table) | `section_b.b3.b32_baseline_sources` | B.3.2 Baseline emissions/removals: sources and gases |
| **Project emissions/removals** | `section_b.b3.b33_project_sources` | B.3.3 Project emissions/removals: sources and gases |
| Source/reservoir/pool / GHG / Justification/Explanation (and 12 more rows of this table) | `section_b.b3.b33_project_sources` | B.3.3 Project emissions/removals: sources and gases |
| **Establishment and description of the baseline scenario** | `section_b.b4` | B.4 Establishment and description of the baseline scenario |
| **Identification of the baseline scenario** | `section_b.b4.b41_baseline_scenario` | B.4.1 Identification of the baseline scenario |
| **Identification of BAU scenario or reference benchmark** | `section_b.b4.b42_bau_scenario` | B.4.2 Identification of BAU scenario or reference benchmark |
| **Demonstration of additionality** | `section_b.b5` | B.5 Demonstration of additionality |
| **Prior consideration** | `section_b.b5.b51_applicability` | B.5.1 Prior consideration: applicable? |
| Is prior consideration / Applicable / Not applicable | `section_b.b5.b51_applicability` | B.5.1 Prior consideration: applicable? |
| **Regulatory surplus** | `section_b.b5.b52_regulatory_surplus` | B.5.2 Regulatory surplus (SMEC 5, section 6.3) |
| **Avoidance of lock-in** | `section_b.b5.b53_lock_in` | B.5.3 Avoidance of lock-in (SMEC section 6.4; exempt if the technical lifetime is 10 years or less) |
| **Financial additionality or performance-based approach** | `section_b.b5.b54_approach` | B.5.4 Financial additionality or performance-based approach |
| Financial additionality / Performance-based approach | `section_b.b5.b54_approach` | B.5.4 Financial additionality or performance-based approach |
| **Common practice analysis** | `section_b.b5.common_practice_f` | B.5.5 Common practice analysis: F = P_sim / P_all, 0-1; 0.25 or more is common practice (SMEC section 6.7.3) |
| **Demonstration of ongoing financial needs** | `section_b.b5.b56_ongoing_financial` | B.5.6 Demonstration of ongoing financial needs (SMEC section 6.8, at renewal) |
| **Addressing non-permanence and risk of reversals** | `section_b.b6` | B.6 Addressing non-permanence and risk of reversals |
| Applicable / Not applicable | `section_b.b6.b6_applicability` | B.6 Applicable? |
| Question / Response | Left out | Instruction in the template, not a field. |
| Is Gold Standard Risks & Capacities guidelines for Agriculture & Forestry Activities or for Blue Carbon and Freshwater ... | `section_b.b6.b6_risk_guidelines` | B.6 Are the Gold Standard Risks & Capacities guidelines for land use or blue carbon applicable? |
| **Summary of risk assessment** | `section_b.b6.b61_risk_summary` | B.6.1 Summary of risk assessment |
| Risk Sub-category / PS* / Summary risk assessment / CS* / Summary of mitigation measures (and 36 more rows of this table) | Left out | Risk scoring table for land-use and blue-carbon activities. The form has the text field B.6.1 (`section_b.b6.b61_risk_summary`) instead. |
| **Identification of risk of reversal** | `section_b.b6.b62_reversal_risk` | B.6.2 Identification of risk of reversal |
| **Reversal mitigation plan** | `section_b.b6.b63_mitigation_plan` | B.6.3 Reversal mitigation plan |
| **Calculation of emission reductions or net removals** | `section_b.b7` | B.7 Calculation of emission reductions or net removals |
| **BAU and baseline emissions/removals** | `section_b.b7.b711_bau` | B.7.1.1 BAU and baseline emissions/removals: BAU emissions/removals (SMEC Eq. 6). Group title; its parts B.7.1.1 to B.7.1.4 follow. |
| **BAU emissions/removals** | `section_b.b7.b711_bau` | B.7.1.1 BAU and baseline emissions/removals: BAU emissions/removals (SMEC Eq. 6) |
| **Baseline emissions/removals** | `section_b.b7.b712_baseline` | B.7.1.2 Baseline emissions/removals (SMEC Eq. 1 to 5 and 7) |
| **Annual difference between baseline and BAU emissions/removals** | `section_b.b7.b713_annual_difference` | B.7.1.3 Annual difference between baseline and BAU emissions/removals (SMEC Eq. 8) |
| **Factors or quantitative methods for downward adjustment of baseline** | `section_b.b7.b714_downward_adjustment` | B.7.1.4 Factors or quantitative methods for downward adjustment of baseline (SMEC 22) |
| **Project emissions/removals** | `section_b.b7.b72_project_emissions` | B.7.2 Project emissions/removals (SMEC Eq. 9 to 11) |
| **Leakage emissions accounting** | `section_b.b7.b731_leakage_sources` | B.7.3.1 Leakage emissions accounting: Sources of leakage (SMEC section 9). Group title; its parts B.7.3.1 to B.7.3.3 follow. |
| **Sources of leakage** | `section_b.b7.b731_leakage_sources` | B.7.3.1 Leakage emissions accounting: Sources of leakage (SMEC section 9) |
| **Description of how leakage is avoided, minimised or addressed** | `section_b.b7.b732_leakage_avoided` | B.7.3.2 Description of how leakage is avoided, minimised or addressed |
| **Leakage emissions** | `section_b.b7.b733_leakage_emissions` | B.7.3.3 Leakage emissions (SMEC Eq. 12 to 15) |
| **Calculation of emission reduction or net removals** | `section_b.b7.b74_calculation` | B.7.4 Calculation of emission reduction or net removals (SMEC Eq. 16 to 18) |
| **Data and parameters fixed ex ante** | `section_b.b7.b75_fixed_parameters` | B.7.5 Data and parameters fixed ex ante |
| Parameter ID | `section_b.b7.b75_fixed_parameters.parameter_id` | Parameter ID (for example SMEC 14) |
| Data/parameter | `section_b.b7.b75_fixed_parameters.parameter_name` | Data/parameter |
| Description | `section_b.b7.b75_fixed_parameters.description` | Description |
| Data Unit | `section_b.b7.b75_fixed_parameters.unit` | Data unit |
| Equations referred | `section_b.b7.b75_fixed_parameters.equations` | Equations referred |
| Purpose of data / Baseline emissions/ removals / Project emissions/ removals / Leakage emissions / Other | `section_b.b7.b75_fixed_parameters.purpose` | Purpose of data |
| Value(s) applied | `section_b.b7.b75_fixed_parameters.value` | Value(s) applied |
| Source of data / Measured / Other sources | `section_b.b7.b75_fixed_parameters.source_type` | Source of data |
| Source of data | `section_b.b7.b75_fixed_parameters.source_reference` | Source references, for other sources |
| Choice of data or measurement methods and procedures | `section_b.b7.b75_fixed_parameters.method` | Choice of data or measurement methods and procedures |
| Additional comments | `section_b.b7.b75_fixed_parameters.comments` | Additional comments |
| **Summary of ex ante estimates of Emission reductions/net removals** | `section_b.b7.b76_years` | B.7.6 Summary of ex ante estimates of Emission reductions/net removals: total number of years in the crediting period |
| Total number of years in the crediting period | `section_b.b7.b76_years` | B.7.6 Summary of ex ante estimates of Emission reductions/net removals: total number of years in the crediting period |
| Year / Baseline emissions/removals (tCO2e) / Project emissions/removals (tCO2e) / Leakage emissions (tCO2e) / Emission ... (and 5 more rows of this table) | `section_b.b7.b76_annual_estimates` | B.7.6 Annual estimates |
| Annual average over the crediting period | `section_b.b7.b76_annual_average` | B.7.6 Annual average emission reductions over the crediting period (tCO2e) |
| **Buffer contribution and vintage wise break up of GS VERs (applicable to only those projects where buffer contribution is required)** | `section_b.b7.b77_buffer` | B.7.7 Buffer contribution and vintage wise break up of GS VERs (only where a buffer is required; not required under SMEC section 12). No buffer applies: SMEC section 12.1.3 rates the activity "No Control". One text field is kept for the exception. |
| Year / Total GS VERs (tCO2e) / Buffer percentage (%) / Buffer (tCO2e) / Net GS VERs (tCO2e) (and 2 more rows of this table) | Left out | No buffer applies: SMEC section 12.1.3 rates the activity "No Control". One text field is kept for the exception. |
| **Monitoring plan** | `section_b.b8` | B.8 Monitoring plan |
| **Data and parameters to be monitored** | `section_b.b8.b81_monitored_parameters` | B.8.1 Data and parameters to be monitored |
| Parameter ID | `section_b.b8.b81_monitored_parameters.parameter_id` | Parameter ID (for example SMEC 17) |
| Data/parameter | `section_b.b8.b81_monitored_parameters.parameter_name` | Data/parameter |
| Description | `section_b.b8.b81_monitored_parameters.description` | Description |
| Data Unit | `section_b.b8.b81_monitored_parameters.unit` | Data unit |
| Equations referred | `section_b.b8.b81_monitored_parameters.equations` | Equations referred |
| Purpose of data / Baseline emissions/ removals / Project emissions/ removals / Leakage emissions / Other | `section_b.b8.b81_monitored_parameters.purpose` | Purpose of data |
| Value(s) applied | `section_b.b8.b81_monitored_parameters.value` | Value(s) applied |
| Source of data | `section_b.b8.b81_monitored_parameters.source` | Source of data |
| Measurement methods and procedures | `section_b.b8.b81_monitored_parameters.method` | Measurement methods and procedures |
| Entity/person responsible for the measurement | `section_b.b8.b81_monitored_parameters.responsible` | Entity/person responsible for the measurement |
| Measuring instrument(s) / Applicable / Not applicable | `section_b.b8.b81_monitored_parameters.instrument_applicable` | Measuring instrument(s) |
| Measuring instrument(s) / Type of instrument | `section_b.b8.b81_monitored_parameters.instrument_type` | Type of instrument |
| Measuring instrument(s) / Accuracy class | `section_b.b8.b81_monitored_parameters.instrument_accuracy` | Accuracy class |
| Measuring instrument(s) / Calibration requirements | `section_b.b8.b81_monitored_parameters.instrument_calibration` | Calibration requirements |
| Measuring instrument(s) / Calibration requirements / Required  / Months / Year (and 1 more row of this table) | `section_b.b8.b81_monitored_parameters.instrument_calibration_frequency` | Calibration frequency, or "Not required" |
| Measuring instrument(s) / Calibration requirements / Not required | `section_b.b8.b81_monitored_parameters.instrument_calibration` | Calibration requirements |
| Measuring instrument(s) / Location | `section_b.b8.b81_monitored_parameters.instrument_location` | Location of instrument |
| Measurement intervals | `section_b.b8.b81_monitored_parameters.intervals` | Measurement intervals |
| QA/QC procedures | `section_b.b8.b81_monitored_parameters.qa_qc` | QA/QC procedures |
| Additional comments | `section_b.b8.b81_monitored_parameters.comments` | Additional comments |
| **Sampling plan** | `section_b.b8.b82_sampling_plan` | B.8.2 Sampling plan (SMEC section 14.5) |
| **Monitoring management system** | `section_b.b8.b83_management_system` | B.8.3 Monitoring management system |
| **Post crediting period monitoring plan** | `section_b.b8.b84_post_crediting` | B.8.4 Post crediting period monitoring plan |
| Applicable / Not applicable | `section_b.b8.b84_applicability` | B.8.4 Post crediting period monitoring plan: applicable? |
| **Safeguarding principles and Gender Sensitivity Assessment** | `section_c` | Section C. Safeguarding principles and Gender Sensitivity Assessment |
| **Summary of Safeguarding Principles & Risks Assessment** | `section_c.c1` | C.1 Summary of Safeguarding Principles & Risks Assessment |
| Question / Response | Left out | Instruction in the template, not a field. |
| Have you identified any risks and adverse outcomes associated with your proposed project activities?  | `section_c.c1.c1_risks_identified` | C.1 Have any risks and adverse outcomes been identified? |
| If you answered Yes to question 1, have you established a mitigation strategy to avoid or minimize these identified risks? | `section_c.c1.c1_mitigation_strategy` | C.1 If yes, is there a mitigation strategy to avoid or minimize these risks? |
| Have you completed the SDG Impact Assessment using the Digital SDG Impact Tool? | `section_c.c1.c1_digital_tool` | C.1 Has the SDG impact assessment been completed with the Digital SDG Impact Tool? |
| If you answered Yes to question 3, have you downloaded the final assessment results from the Digital SDG Impact Tool? | `section_c.c1.c1_tool_downloaded` | C.1 If yes, have the final results been downloaded from the tool? |
| If you answered Yes to question 4, have you name the file using below naming convention and uploaded on to Gold Standard ... | `section_c.c1.c1_tool_uploaded` | C.1 If yes, has the file been named and uploaded to the Gold Standard Assurance Platform? |
| If you answered No to question 4, fill the Form - Annex 1: Safeguarding principles assessment questions and fill the table ... | `section_c.c1.c1_annex1_file` | C.1 If the tool was not used: Form - Annex 1, Safeguarding principles assessment questions (file) |
| Is the table below applicable to your project? If you have NOT used the Digital SDG Impact Tool for completion of safeguarding ... | `section_c.c1.c1_table_applicable` | C.1 Is the table below applicable? (Yes if the Digital SDG Impact Tool was not used) |
| Principle / Sub principle / Identified risks / Monitoring indicators (and 26 more rows of this table) | `section_c.c1.c1_risk_table.principle` | Principle or sub-principle |
| **Safeguarding Principles & Risks Mitigation and monitoring plan** | `section_c.c2` | C.2 Safeguarding Principles & Risks Mitigation and monitoring plan |
| Is this section applicable to your project? If you have NOT used the Digital SDG Impact Tool for completion of safeguarding ... | `section_c.c2.c2_applicable` | C.2 Is this section applicable? (Yes if the Digital SDG Impact Tool was not used) |
| **Data and parameters to be monitored** | `section_c.c2.c21_monitored` | C.2.1 Data and parameters to be monitored |
| Monitoring indicator | `section_c.c2.c21_monitored.indicator` | Monitoring indicator |
| Identified risk | `section_c.c2.c21_monitored.risk` | Identified risk |
| Safeguarding Principles / No. (and 1 more row of this table) | `section_c.c2.c21_monitored.principle` | Safeguarding principle or sub-principle (number and title) |
| Description of the baseline scenario | `section_c.c2.c21_monitored.baseline` | Description of the baseline scenario |
| Monitoring methods and procedures | `section_c.c2.c21_monitored.method` | Monitoring methods and procedures |
| Entity/person responsible for the measurement | `section_c.c2.c21_monitored.responsible` | Entity/person responsible for the measurement |
| Monitoring frequency | `section_c.c2.c21_monitored.frequency` | Monitoring frequency |
| QA/QC procedures | `section_c.c2.c21_monitored.qa_qc` | QA/QC procedures |
| Additional comments | `section_c.c2.c21_monitored.comments` | Additional comments |
| **Gender equality assessment** | `section_d` | Section D. Gender equality assessment |
| **Summary of Gender Equality Assessment** | `section_d.d1` | D.1 Summary of Gender Equality Assessment |
| **Gender sensitive certification** | `section_d.d1.d111_policy` | D.1.1.1 Gender sensitive certification, Basic context: How does the project comply with and support the host country's gender policies and national gender strategy?. Group title; its parts D.1.1.1 to D.1.1.3 follow. |
| **Basic context** | `section_d.d1.d111_policy` | D.1.1.1 Gender sensitive certification, Basic context: How does the project comply with and support the host country's gender policies and national gender strategy? |
| **Safeguarding principles assessment** | `section_d.d1.d112_harassment` | D.1.1.2 Safeguarding principles assessment: What measures prevent sexual harassment, gender-based violence, exploitation, and increased work burden or time poverty for women? |
| **Stakeholder consultation** | `section_d.d1.d113_participation` | D.1.1.3 Stakeholder consultation: How is meaningful participation of women and marginalized groups ensured? |
| **Gender responsive certification** | `section_d.d1.d12_applicable` | D.1.2 Gender responsive certification: Is this section applicable? |
| Is this section applicable to your project? If you are seeking Gender responsive certification, mark "Yes" and complete the ... | `section_d.d1.d12_applicable` | D.1.2 Gender responsive certification: Is this section applicable? |
| **Gender Analysis and Baseline Determination** | `section_d.d1.d121_analysis` | D.1.2.1 Gender Analysis and Baseline Determination |
| **Establish Project Goals and Measure Change** | `section_d.d1.d122_goals` | D.1.2.2 Establish Project Goals and Measure Change |
| **Summary of Gender Equality Monitoring Plan** | `section_d.d2` | D.2 Summary of Gender Equality Monitoring Plan |
| Have you established specific monitoring parameters to measure and track the gender-sensitive aspects of your project as ... | `section_d.d2.d2_parameters_established` | D.2 Have specific monitoring parameters been established for the gender-sensitive aspects in D.1.1? |
| If a project is seeking gender-responsive certification, please complete the table in section D.2.2. below. | Left out | Instruction in the template, not a field. |
| **Data and parameters to be monitored for Gender Sensitive certification** | `section_d.d2.d21_sensitive` | D.2.1 Data and parameters to be monitored for Gender Sensitive certification |
| Monitoring indicator | `section_d.d2.d21_sensitive.indicator` | Monitoring indicator |
| Relevant gender issue | `section_d.d2.d21_sensitive.issue` | Relevant gender issue |
| Description of the baseline scenario | `section_d.d2.d21_sensitive.baseline` | Description of the baseline scenario |
| Monitoring methods and procedures | `section_d.d2.d21_sensitive.method` | Monitoring methods and procedures |
| Entity/person responsible for the measurement | `section_d.d2.d21_sensitive.responsible` | Entity/person responsible for the measurement |
| Monitoring frequency | `section_d.d2.d21_sensitive.frequency` | Monitoring frequency |
| QA/QC procedures | `section_d.d2.d21_sensitive.qa_qc` | QA/QC procedures |
| How will the monitoring results be used to improve gender outcomes? | `section_d.d2.d21_sensitive.use_of_results` | How will the monitoring results be used to improve gender outcomes? |
| **Data and parameters to be monitored for Gender Responsive certification** | `section_d.d2.d22_responsive` | D.2.2 Data and parameters to be monitored for Gender Responsive certification |
| Gender responsive indicator | `section_d.d2.d22_responsive.indicator` | Gender responsive indicator |
| Gender action | `section_d.d2.d22_responsive.action` | Gender action |
| Gender goal | `section_d.d2.d22_responsive.goal` | Gender goal |
| Goal category / Economic Empowerment Goals Social Empowerment Goals | `section_d.d2.d22_responsive.goal_category` | Goal category |
| SDG target category / 1. Gender equality 2. Gender safeguarding | `section_d.d2.d22_responsive.target_category` | SDG target category |
| SDG / SDG 5: Gender Equality SDG 8: Decent Work and Economic Growth SDG 10: Reduced Inequalities | `section_d.d2.d22_responsive.sdg` | SDG |
| SDG target | `section_d.d2.d22_responsive.sdg_target` | SDG target |
| Baseline situation | `section_d.d2.d22_responsive.baseline` | Baseline situation |
| Monitoring methods and procedures | `section_d.d2.d22_responsive.method` | Monitoring methods and procedures |
| Entity/person responsible for the measurement | `section_d.d2.d22_responsive.responsible` | Entity/person responsible for the measurement |
| Monitoring frequency | `section_d.d2.d22_responsive.frequency` | Monitoring frequency |
| QA/QC procedures | `section_d.d2.d22_responsive.qa_qc` | QA/QC procedures |
| How will the monitoring results be used to improve gender outcomes? | `section_d.d2.d22_responsive.use_of_results` | How will the monitoring results be used to improve gender outcomes? |
| **Sustainable development contribution** | `section_e` | Section E. Sustainable development contribution |
| **Summary of sustainable development impact assessment** | `section_e.e1` | E.1 Summary of sustainable development impact assessment |
| Question / Response | Left out | Instruction in the template, not a field. |
| Have you identified at least three SDGs - SDG 13 and two more? | `section_e.e1.e1_three_sdgs` | E.1 Have at least three SDGs been identified: SDG 13 and two more? |
| If you answered "Yes" to question 1, have you established a monitoring plan for each monitoring indicator? | `section_e.e1.e1_monitoring_plan` | E.1 If yes, is there a monitoring plan for each indicator? |
| Have you completed the SDG Impact Assessment using the Digital SDG Impact Tool? | `section_e.e1.e1_digital_tool` | E.1 Has the SDG impact assessment been completed with the Digital SDG Impact Tool? |
| If you answered Yes to question 3, have you downloaded the final assessment results from the Digital SDG Impact Tool? | `section_e.e1.e1_tool_downloaded` | E.1 If yes, have the final results been downloaded from the tool? |
| If you answered Yes to question 4, have you name the file using below naming convention and uploaded on to Gold Standard ... | `section_e.e1.e1_tool_uploaded` | E.1 If yes, has the file been named and uploaded to the Gold Standard Assurance Platform? |
| If you answered No to question 4, fill the table below in section E.3. | Left out | Instruction in the template, not a field. |
| **Summary of SDG contribution and alignment with host country objectives** | `section_e.e2` | E.2 Summary of SDG contribution and alignment with host country objectives |
| Is the table below applicable to your project? If you have NOT used the Digital SDG Impact Tool for completion of SDG ... | `section_e.e2.e2_table_applicable` | E.2 Is the table below applicable? (Yes if the Digital SDG Impact Tool was not used) |
| **SDG contribution** | `section_e.e2.e21_sdg_contribution` | E.2.1 SDG contribution: SDG 13 and at least two more |
| Sustainable Development Goals  / Confirm the host country's objective priority alignment (and 17 more rows of this table) | `section_e.e2.e21_sdg_contribution.sdg` | Sustainable Development Goal |
| **Alignment with host country development plan** | `section_e.e2.e22_development_plan` | E.2.2 Alignment with host country development plan |
| **Summary of monitoring plan** | `section_e.e31_parameters` | E.3 Summary of monitoring plan: E.3.1 Parameters – Sustainable development contributions. Group title; its part E.3.1 follows. |
| **Parameters – Sustainable development contributions** | `section_e.e31_parameters` | E.3 Summary of monitoring plan: E.3.1 Parameters – Sustainable development contributions |
| Data/parameter | `section_e.e31_parameters.parameter_name` | Data/parameter |
| SDG | `section_e.e31_parameters.sdg` | SDG |
| SDG target | `section_e.e31_parameters.sdg_target` | SDG target |
| Description | `section_e.e31_parameters.description` | Description |
| Data Unit | `section_e.e31_parameters.unit` | Data unit |
| Equations/method applied | `section_e.e31_parameters.equations` | Equations/method applied |
| Baseline value / Year 1 / Year 2 / Year 3 / Year 4 / Year 5 / Year 6 (and 1 more row of this table) | `section_e.e31_parameters.annual_values.baseline_value` | Baseline value |
| Project value(s) applied | `section_e.e31_parameters.annual_values.project_value` | Project value(s) applied |
| Net benefit | `section_e.e31_parameters.annual_values.net_benefit` | Net benefit |
| Source of data / Measured / Other sources | `section_e.e31_parameters.source_type` | Source of data |
| Choice of data or measurement methods and procedures | `section_e.e31_parameters.method` | Choice of data or measurement methods and procedures |
| Additional comments | `section_e.e31_parameters.comments` | Additional comments |
| **Stakeholder Consultation assessment** | `section_f` | Section F. Stakeholder Consultation assessment |
| **Scope of consultations** | `section_f.f1_scope` | F.1 Scope of consultations |
| **Stakeholders invited** | `section_f.f2_invited` | F.2 Stakeholders invited |
| **Modalities for the consultation** | `section_f.f3_modalities` | F.3 Modalities for the consultation |
| **Summary of comments received** | `section_f.f4_comments` | F.4 Summary of comments received |
| **Consideration of the comments received** | `section_f.f5_consideration` | F.5 Consideration of the comments received |
| **Final continuous input/ grievance mechanism** | `section_f.f6_grievance` | F.6 Final continuous input/ grievance mechanism |
| METHOD / INCLUDE ALL DETAILS OF CHOSEN METHOD (S) SO THAT THEY MAY BE UNDERSTOOD AND, WHERE RELEVANT, USED BY READERS. (and 3 more rows of this table) | `section_f.f6_grievance.method` | Method |
| **Contact information of project developer** | `section_g` | Section G. Contact information of project developer |
| Organization name | `section_g.organization_name` | Organization name |
| Country | `section_g.country` | Country |
| Address | `section_g.address` | Address |
| Telephone | `section_g.telephone` | Telephone |
| Mobile | `section_g.mobile` | Mobile |
| E-mail | `section_g.email` | E-mail |
| Website | `section_g.website` | Website |
| Contact person | `section_g.contact_person` | Contact person |
| **APPENDICES** | `section_h` | Section H. APPENDICES |
| **Applicability of methodologies** | `section_h.h1_applicability` | H.1 Applicability of methodologies |
| **Further background on ex ante calculation of emission reductions or net removals** | `section_h.h2_ex_ante` | H.2 Further background on ex ante calculation of emission reductions or net removals |
| **Additional details on monitoring plan** | `section_h.h3_monitoring` | H.3 Additional details on monitoring plan |
| **Changes to a design certified project** | `section_h.h4_changes` | H.4 Changes to a design certified project |
| **Voluntary disclosure of intended co-benefits** | `section_h.h5_co_benefits` | H.5 Voluntary disclosure of intended co-benefits (not a certified product; not to be treated as claims) |
| **LUF additional information** | `section_i` | Section I. LUF additional information |
| Aspect / Information (and 14 more rows of this table) | Left out | Land-use, removals or blue-carbon activities only. SMEC is a cookstove methodology. Section I has one field that records "Not applicable". |
| Version / Date / Description (and 7 more rows of this table) | Left out | Revision history of the template. |

## Monitoring report

Template: T-PerfCert-V2.0-Monitoring-Report, version 2.0, 15 May 2026. Form: *Monitoring Report (Auto) GS*. 49 headings, all covered.

| Official line | Form field | Label in the form, or reason |
|---|---|---|
| Project ID (and 1 more row of this table) | Left out | Cover page. The project ID and title are fields of the form. |
| Stage of certification cycle / Naming format / Details (and 1 more row of this table) | Left out | File-naming rule for the Word document. |
| **KEY PROJECT INFORMATION** | `key_project_information` | KEY PROJECT INFORMATION |
| **Programme of Activity Information – (delete below table if N/A)** | `key_project_information.programme_information` | Programme of Activity information, if applicable: GS ID, title, POA-DD version, and fully validated VPAs |
| GS ID of Programme (and 3 more rows of this table) | `key_project_information.programme_information` | Programme of Activity information, if applicable: GS ID, title, POA-DD version, and fully validated VPAs |
| **Key Project Information** | `key_project_information` | KEY PROJECT INFORMATION |
| GS ID of Project (s) | `gs_project_id` | GS ID of Project (registered project) |
| Title of the project(s) covered by monitoring report | `key_project_information.project_title` | Title of the project(s) covered by monitoring report |
| Version number of the PDD/VPA-DD (s) applicable to this monitoring report | `key_project_information.pdd_version` | Version number of the PDD/VPA-DD applicable to this monitoring report |
| Version number of the monitoring report | `key_project_information.mr_version` | Version number of the monitoring report |
| Completion date of the monitoring report | `key_project_information.mr_completion_date` | Completion date of the monitoring report |
| Date of project design certification | `key_project_information.design_certification_date` | Date of project design certification |
| Date of Last Annual Report | `key_project_information.last_annual_report_date` | Date of last annual report |
| Monitoring period number | `key_project_information.period_number` | Monitoring period number |
| Duration of this monitoring period | `monitoring_period` | Duration of this monitoring period |
| Coordinating and Managing Entity OR Project developer | `key_project_information.project_developer` | Coordinating and managing entity or project developer |
| Host Country | `key_project_information.host_country` | Host country |
| Project scale and type / Micro scale Small Scale Large Scale | `key_project_information.project_scale` | Project scale and type |
| Project scale and type / Small-holder activity  Other  | `key_project_information.project_type_other` | Small-holder activity or other, if applicable |
| Type of mitigation activity / Emission reductions activity Removals activity Emission reductions and removals activity | `key_project_information.mitigation_activity_type` | Type of mitigation activity |
| Activity Requirements applied / Renewable Energy Community Services Land-Use & Forests Agriculture Blue Carbon and Freshwater ... | `key_project_information.activity_type` | Activity requirements applied |
| Methodology (ies) and/or standardized baseline applied and version number / Methodology title / Version No. (and 2 more rows of this table) | `key_project_information.methodology_applied` | Methodology(ies) and version number |
| Product Requirements applied / GHG Emissions Reduction & Sequestration Renewable Energy Label Core Carbon Principles Labelling  | `key_project_information.product_requirements` | Product requirements applied |
| **Table 1 - Sustainable Development Contributions** | `key_project_information.table1_sd` | Table 1 - Sustainable Development Contributions |
| SUSTAINABLE DEVELOPMENT GOALS TARGETED / SDG IMPACT / AMOUNT ACHIEVED / UNITS/ PRODUCTS (and 1 more row of this table) | `key_project_information.table1_sd` | Table 1 - Sustainable Development Contributions |
| SDG 13 / Removals | Left out | Land-use, removals or blue-carbon activities only. SMEC is a cookstove methodology. |
| SDG 5 for Gender responsive certification (Delete if not applicable). / Economic Empowerment Goals Social Empowerment Goals (and 2 more rows of this table) | `key_project_information.table1_sd.gender_goal_category` | Goal category, for gender responsive certification (SDG 5, 8 or 10) |
| **Table 2 – Product Vintages** | `key_project_information.table2_vintages` | Table 2 – Product Vintages |
| Amount Achieved (and 1 more row of this table) | `key_project_information.table2_vintages` | Table 2 – Product Vintages |
| **Table 3 – Buffer contribution and vintage wise break up of GS VERs (applicable to only those projects where buffer contribution is required)** | `key_project_information.table3_buffer` | Table 3 – Buffer contribution and vintage wise break up of GS VERs (only where a buffer is required; not required under SMEC section 12). No buffer applies: SMEC section 12.1.3 rates the activity "No Control". One text field is kept for the exception. |
| Period within the monitoring period / Total GS VERs (tCO2e) / Buffer percentage (%) / Buffer (tCO2e) / Net GS VERs (tCO2e) (and 1 more row of this table) | Left out | No buffer applies: SMEC section 12.1.3 rates the activity "No Control". One text field is kept for the exception. |
| **SECTION A. DESCRIPTION OF PROJECT** | `section_a` | Section A. Description of project |
| **A.1. General description of project** | `section_a.a1_description` | A.1 General description of project |
| **A.2. Project location** | `section_a.a2_location` | A.2 Project location |
| Host country | `section_a.a2_location.host_country` | Host country |
| Region(s)/State(s)/Province(s) | `section_a.a2_location.region` | Region(s)/State(s)/Province(s) |
| Cities/Towns/Communities | `section_a.a2_location.city` | Cities/Towns/Communities |
| Geographic Coordinates | `section_a.a2_location.coordinates` | Geographic coordinates |
| Map of Project Location  | `section_a.a2_location.project_boundary_geojson` | Map of project location (GeoJSON) |
| **A.3. Reference of applied methodology and standardized baselines** | `section_a.a3_methodology` | A.3 Reference of applied methodology and standardized baselines |
| **A.4. Crediting period of project** | `section_a.a4_crediting_period` | A.4 Crediting period of project |
| Start date of crediting period / End date of crediting period / Duration / Renewal frequency | `section_a.a4_crediting_period` | A.4 Crediting period of project |
| Further details: include here | `section_a.a4_crediting_period.further_details` | Further details |
| **SECTION B. IMPLEMENTATION OF PROJECT** | `section_b` | Section B. Implementation of project |
| **B.1. Description of implemented project** | `section_b.b1_implementation` | B.1 Description of implemented project |
| **B.1.1 Forward Action Requests** | `section_b.b11_fars` | B.1.1 Forward Action Requests [If Any] |
| **B.2. Post-Design Certification changes** | `section_b.b21_deviations` | B.2.1 Post-Design Certification changes: Temporary deviations from the approved Monitoring & Reporting Plan, methodology or standardized baseline. Group title; its parts B.2.1 to B.2.5 follow. |
| **B.2.1. Temporary deviations from the approved Monitoring & Reporting Plan, methodology or standardized baseline** | `section_b.b21_deviations` | B.2.1 Post-Design Certification changes: Temporary deviations from the approved Monitoring & Reporting Plan, methodology or standardized baseline |
| **B.2.2. Corrections** | `section_b.b22_corrections` | B.2.2 Corrections |
| **B.2.3. Changes to start date of crediting period** | `section_b.b23_start_date` | B.2.3 Changes to start date of crediting period |
| **B.2.4. Permanent changes from the Design Certified monitoring plan, applied methodology or applied standardized baseline** | `section_b.b24_permanent` | B.2.4 Permanent changes from the Design Certified monitoring plan, applied methodology or applied standardized baseline |
| **B.2.5. Changes to project design of approved project** | `section_b.b25_design` | B.2.5 Changes to project design of approved project |
| **SECTION C. DESCRIPTION OF MONITORING SYSTEM APPLIED BY THE PROJECT** | `section_c` | Section C. Description of monitoring system applied by the project |
| **SECTION D. DATA AND PARAMETERS** | `section_d` | Section D. Data and parameters |
| **D.1. Data and parameters fixed ex ante or at renewal of crediting period** | `section_d.d1_ex_ante_parameters` | D.1 Data and parameters fixed ex ante or at renewal of crediting period (SMEC 1 to 15) |
| Parameter ID | `section_d.d1_ex_ante_parameters.parameter_id` | Parameter ID (for example SMEC 14) |
| Data/parameter | `section_d.d1_ex_ante_parameters.parameter_name` | Data/parameter |
| Description | `section_d.d1_ex_ante_parameters.description` | Description |
| Data Unit | `section_d.d1_ex_ante_parameters.unit` | Data unit |
| Equations referred | `section_d.d1_ex_ante_parameters.equations` | Equations referred |
| Purpose of data / Baseline emissions/ removals / Project emissions/ removals / Leakage emissions / Other | `section_d.d1_ex_ante_parameters.purpose` | Purpose of data |
| Value(s) applied | `section_d.d1_ex_ante_parameters.value` | Value(s) applied |
| Source of data / Measured / Other sources | `section_d.d1_ex_ante_parameters.source_type` | Source of data |
| Source of data | `section_d.d1_ex_ante_parameters.source_reference` | Source references, for other sources |
| Choice of data or measurement methods and procedures | `section_d.d1_ex_ante_parameters.method` | Choice of data or measurement methods and procedures |
| Additional comments | `section_d.d1_ex_ante_parameters.comments` | Additional comments |
| **D.2 Data and parameters monitored** | `section_d.d2_monitored_parameters` | D.2 Data and parameters monitored (SMEC 16 to 23) |
| Parameter ID | `section_d.d2_monitored_parameters.parameter_id` | Parameter ID (for example SMEC 17) |
| Data/parameter | `section_d.d2_monitored_parameters.parameter_name` | Data/parameter |
| Description | `section_d.d2_monitored_parameters.description` | Description |
| Data Unit | `section_d.d2_monitored_parameters.unit` | Data unit |
| Equations referred | `section_d.d2_monitored_parameters.equations` | Equations referred |
| Purpose of data / Baseline emissions/ removals / Project emissions/ removals / Leakage emissions / Other | `section_d.d2_monitored_parameters.purpose` | Purpose of data |
| Value(s) | `section_d.d2_monitored_parameters.value` | Value(s) |
| Source of data | `section_d.d2_monitored_parameters.source` | Source of data |
| Measurement methods and procedures | `section_d.d2_monitored_parameters.method` | Measurement methods and procedures |
| Entity/person responsible for the measurement | `section_d.d2_monitored_parameters.responsible` | Entity/person responsible for the measurement |
| Measuring instrument(s) / Applicable / Not applicable | `section_d.d2_monitored_parameters.instrument_applicable` | Measuring instrument(s) |
| Measuring instrument(s) / Type of instrument | `section_d.d2_monitored_parameters.instrument_type` | Type of instrument |
| Measuring instrument(s) / Accuracy class | `section_d.d2_monitored_parameters.instrument_accuracy` | Accuracy class |
| Measuring instrument(s) / Calibration requirements | `section_d.d2_monitored_parameters.instrument_calibration` | Calibration requirements |
| Measuring instrument(s) / Calibration requirements / Required  / Months / Year (and 1 more row of this table) | `section_d.d2_monitored_parameters.instrument_calibration_frequency` | Calibration frequency, or "Not required" |
| Measuring instrument(s) / Calibration requirements / Not required | `section_d.d2_monitored_parameters.instrument_calibration` | Calibration requirements |
| Measuring instrument(s) / Location | `section_d.d2_monitored_parameters.instrument_location` | Location of instrument |
| Measurement intervals | `section_d.d2_monitored_parameters.intervals` | Measurement intervals |
| QA/QC procedures | `section_d.d2_monitored_parameters.qa_qc` | QA/QC procedures |
| Additional comments | `section_d.d2_monitored_parameters.comments` | Additional comments |
| **D.3. Comparison of monitored parameters with previous monitoring period** | `section_d.d3_comparison` | D.3 Comparison of monitored parameters with previous monitoring period |
| Data/Parameter / Value obtained in this monitoring period / Value obtained in previous monitoring period | `section_d.d3_comparison` | D.3 Comparison of monitored parameters with previous monitoring period |
| **D.4. Implementation of sampling plan** | `section_d.d4_sampling_plan` | D.4 Implementation of sampling plan (KPT and usage survey) |
| **D.5. Monitoring and addressing reversals** | `section_d.d5_reversals` | D.5 Monitoring and addressing reversals (SMEC section 12: no buffer required) |
| **D.6. Reporting of issued Planned Emission Reductions (PERs)** | `section_d.d6_pers_issued` | D.6 Reporting of issued Planned Emission Reductions (PERs): Have PERs been issued for the activity? |
| **D.6.1. Comparison of issued PERs with Ex-post carbon removals** | `section_d.d61_comparison` | D.6.1 Comparison of issued PERs with Ex-post carbon removals. Shown when D.6 is "Yes". |
| Monitoring Period / Total PERs issued (including buffer) (number) / Total Carbon removals during this monitoring period ... | `section_d.d61_comparison` | D.6.1 Comparison of issued PERs with Ex-post carbon removals |
| **D.6.2 Analysis of performance shortfall** | `section_d.d62_reason` | D.6.2 Analysis of performance shortfall: Reason for performance shortfall. Shown when D.6 is "Yes". |
| Reason for performance shortfall | `section_d.d62_reason` | D.6.2 Analysis of performance shortfall: Reason for performance shortfall |
| Was the reason identified in the Risks and Capacities report? | `section_d.d62_in_risk_report` | D.6.2 Was the reason identified in the Risks and Capacities report? |
| Were appropriate risk mitigation measures taken against the identified risk as per the certified design and Risks and ... | `section_d.d62_mitigation_taken` | D.6.2 Were appropriate risk mitigation measures taken? |
| Has the Gold Standard Secretariat been (standards@goldstandard.org) notified after identification of performance shortfall? If ... | `section_d.d62_gs_notified` | D.6.2 Has the Gold Standard Secretariat been notified of the shortfall? |
| **SECTION E. CALCULATION OF emission reduction/removal** | `section_e` | Section E. Calculation of emission reduction/removal: deduction chain (SMEC section 7.7.1). Two sections: the deduction chain copied from the approved calculation, and the explanations. |
| **E.1. Calculation of baseline emissions** | `section_e_text.e1_text` | E.1 Calculation of baseline emissions. Values are in the locked deduction chain (`section_e`). |
| **E.2. Calculation of project emissions** | `section_e_text.e2_text` | E.2 Calculation of project emissions. Values are in the locked deduction chain (`section_e`). |
| **E.3. Calculation of leakage emissions** | `section_e_text.e3_text` | E.3 Calculation of leakage emissions. Values are in the locked deduction chain (`section_e`). |
| **E.4. Calculation of net benefits** | `section_e_text.e4_text` | E.4 Calculation of net benefits. Values are in the locked deduction chain (`section_e`) and `er_y`. |
| Baseline emissions (tCO2e) / Project emissions (tCO2e) / Leakage emissions (tCO2e) / Net emissions (tCO2e) (and 1 more row of this table) | `section_e` | Section E. Calculation of emission reduction/removal: deduction chain (SMEC section 7.7.1) |
| Removals | Left out | Land-use, removals or blue-carbon activities only. SMEC is a cookstove methodology. |
| **E.5. Comparison of actual reduction/removal with estimates in approved PDD/VPA-DD** | `section_e_text.e5_estimated` | E.5 Comparison of actual reduction/removal with estimates in approved PDD/VPA-DD: value estimated ex ante for this monitoring period (tCO2e). The actual value achieved is ER_y in E.4. The actual value is the locked ER_y. |
| SDG / Values estimated in ex-ante calculation of approved PDD/VPA-DD for this monitoring period / Actual values achieved ... (and 1 more row of this table) | `section_e_text.e5_estimated` | E.5 Comparison of actual reduction/removal with estimates in approved PDD/VPA-DD: value estimated ex ante for this monitoring period (tCO2e). The actual value achieved is ER_y in E.4 |
| **E.5.1. Explanation of calculation of value estimated ex ante in approved PDD/VPA-DD for this monitoring period** | `section_e_text.e51_explanation` | E.5.1 Explanation of calculation of value estimated ex ante in approved PDD/VPA-DD for this monitoring period |
| **E.6. Remarks on increase in achieved emission reduction/removals from estimated value in approved PDD/VPA-DD** | `section_e_text.e6_remarks` | E.6 Remarks on increase in achieved emission reduction/removals from estimated value in approved PDD/VPA-DD |
| **SECTION F. SAFEGUARDS REPORTING** | `section_f` | Section F. Safeguards reporting |
| Monitoring indicator | `section_f.indicator` | Monitoring indicator |
| Identified risk | `section_f.risk` | Identified risk |
| Safeguarding Principles / No. (and 1 more row of this table) | `section_f.principle` | Safeguarding principle or sub-principle (number and title) |
| Description of the baseline scenario | `section_f.baseline` | Description of the baseline scenario |
| Description of current situation | `section_f.current_situation` | Description of current situation |
| Monitoring methods and procedures | `section_f.method` | Monitoring methods and procedures |
| Entity/person responsible for the measurement | `section_f.responsible` | Entity/person responsible for the measurement |
| Monitoring frequency | `section_f.frequency` | Monitoring frequency |
| QA/QC procedures | `section_f.qa_qc` | QA/QC procedures |
| Additional comments | `section_f.comments` | Additional comments |
| **SECTION G. GENDER REPORTING** | `section_g` | Section G. Gender reporting |
| Monitoring indicator | `section_g.g1_sensitive.indicator` | Monitoring indicator |
| Relevant gender issue | `section_g.g1_sensitive.issue` | Relevant gender issue |
| Achieved value | `section_g.g1_sensitive.achieved_value` | Achieved value |
| Monitoring methods and procedures | `section_g.g1_sensitive.method` | Monitoring methods and procedures |
| Entity/person responsible for the measurement | `section_g.g1_sensitive.responsible` | Entity/person responsible for the measurement |
| Monitoring frequency | `section_g.g1_sensitive.frequency` | Monitoring frequency |
| QA/QC procedures | `section_g.g1_sensitive.qa_qc` | QA/QC procedures |
| How will the monitoring results be used to improve gender outcomes? | `section_g.g1_sensitive.use_of_results` | How will the monitoring results be used to improve gender outcomes? |
| Gender responsive indicator | `section_g.g2_responsive.indicator` | Gender responsive indicator |
| Gender action | `section_g.g2_responsive.action` | Gender action |
| Gender goal | `section_g.g2_responsive.goal` | Gender goal |
| Goal category / Economic Empowerment Goals Social Empowerment Goals | `section_g.g2_responsive.goal_category` | Goal category |
| SDG target category / 1. Gender equality 2. Gender safeguarding | `section_g.g2_responsive.target_category` | SDG target category |
| SDG / SDG 5: Gender Equality SDG 8: Decent Work and Economic Growth SDG 10: Reduced Inequalities | `section_g.g2_responsive.sdg` | SDG |
| SDG target | `section_g.g2_responsive.sdg_target` | SDG target |
| Achieved value | `section_g.g2_responsive.achieved_value` | Achieved value |
| Monitoring methods and procedures | `section_g.g2_responsive.method` | Monitoring methods and procedures |
| Entity/person responsible for the measurement | `section_g.g2_responsive.responsible` | Entity/person responsible for the measurement |
| Monitoring frequency | `section_g.g2_responsive.frequency` | Monitoring frequency |
| QA/QC procedures | `section_g.g2_responsive.qa_qc` | QA/QC procedures |
| How will the monitoring results be used to improve gender outcomes? | `section_g.g2_responsive.use_of_results` | How will the monitoring results be used to improve gender outcomes? |
| **SECTION H. sustainable development contribution** | `section_h` | Section H. Sustainable development contribution: H.1 Summary of sustainable development impact |
| **H.1. Summary of sustainable development impact** | `section_h` | Section H. Sustainable development contribution: H.1 Summary of sustainable development impact |
| Data/parameter | `section_h.parameter_name` | Data/parameter |
| SDG | `section_h.sdg` | SDG |
| SDG target | `section_h.sdg_target` | SDG target |
| Description | `section_h.description` | Description |
| Data Unit | `section_h.unit` | Data unit |
| Equations/method applied | `section_h.equations` | Equations/method applied |
| Baseline value | `section_h.baseline_value` | Baseline value |
| Achieved value | `section_h.achieved_value` | Achieved value |
| Net benefit | `section_h.net_benefit` | Net benefit |
| Source of data / Measured / Other sources | `section_h.source_type` | Source of data |
| Choice of data or measurement methods and procedures | `section_h.method` | Choice of data or measurement methods and procedures |
| Additional comments | `section_h.comments` | Additional comments |
| **SECTION I. STAKEHOLDER INPUTS AND LEGAL DISPUTES** | `section_i` | Section I. Stakeholder inputs and legal disputes |
| **I.1. List all Inputs and Grievances which have been received via the Continuous Input and Grievance Mechanism together with their respective responses/mitigations.** | `section_i.i1_summary` | I.1 List all Inputs and Grievances received via the Continuous Input and Grievance Mechanism, with their responses/mitigations |
| Submitter of comment: | `section_i.i1_inputs.submitter` | Submitter of comment |
| Date of receipt of comment: | `section_i.i1_inputs.date_received` | Date of receipt of comment |
| How comment was received: / Project grievance mechanism / GS Assurance Platform | `section_i.i1_inputs.channel` | How comment was received |
| Link to comment (if relevant): | `section_i.i1_inputs.link` | Link to comment (if relevant) |
| Summary of comment: | `section_i.i1_inputs.summary` | Summary of comment |
| Summary of how the comment was addressed: | `section_i.i1_inputs.response` | Summary of how the comment was addressed |
| **I.2. Report on any stakeholder mitigations that were agreed to be monitored.** | `section_i.i2_mitigations` | I.2 Report on any stakeholder mitigations that were agreed to be monitored |
| **I.3. Provide details of any legal contest that has arisen with the project during the monitoring period** | `section_i.i3_legal` | I.3 Details of any legal contest that has arisen with the project during the monitoring period |
| **SECTION J. BENEFIT SHARING** | `section_j` | Section J. Benefit sharing |
| Benefit Sharing Arrangement summary | `section_j.j_summary` | Benefit Sharing Arrangement summary |
| Benefit sharing during the monitoring period | `section_j.j_this_period` | Benefit sharing during the monitoring period |
| **Section K. Voluntary disclosure of co-benefits** | `section_k` | Section K. Voluntary disclosure of co-benefits |
| **SECTION L. CONFIRMATION OF AVOIDANCE OF DOUBLE ISSUANCE** | `section_l` | Section L. Confirmation of avoidance of double issuance |
| Version / Date / Description (and 3 more rows of this table) | Left out | Revision history of the template. |

## Validation report

Template: Project Activity Validation Report (VVB), version 1.0, 15 May 2026. Form: *GS Validation Report*. 124 headings, all covered.

| Official line | Form field | Label in the form, or reason |
|---|---|---|
| Project ID (and 2 more rows of this table) | Left out | Cover page. The project ID, title and VVB name are fields of the form. |
| **Key Project information** | `key_project_information` | Key Project information: listing, transition details and VVB information |
| Gold Standard project ID | `gs_project_id` | Gold Standard project ID |
| Project activity title | `project_title` | Project activity title |
| Host country | `host_countries.country` | Country |
| Project developer | `project_developer` | Project developer |
| Date of listing | `key_project_information.date_of_listing` | Date of listing |
| PDD version number | `key_project_information.pdd_version` | PDD version number |
| PDD completion date | `key_project_information.pdd_completion_date` | PDD completion date |
| Project activity scale and type / Micro scale Small Scale Large Scale | `project_scale` | Project activity scale and type |
| Project activity scale and type / Small-holder activity  Other  | `key_project_information.project_type_other` | Small-holder activity or other, if applicable |
| Project activity cycle: / Regular Retroactive | `key_project_information.project_cycle` | Project activity cycle |
| Type of project activity / Emission reductions activity Removals activity Emission reductions and removals activity | `key_project_information.mitigation_activity_type` | Type of project activity |
| GS4GG Activity requirement / Renewable Energy Community Services Land Use and Forestry Agriculture Blue Carbon and Freshwater ... | `key_project_information.activity_type` | GS4GG Activity requirement |
| Methodology(ies) and/or standardized baseline applied | `methodology_name` | Methodology(ies) and/or standardized baseline applied |
| Product requirements applied / GHG Emissions Reduction & Sequestration Renewable Energy Label Core Carbon Principles labelling ... | `product_requirements` | Product requirements applied |
| Maximum annual emission reductions or net removals over the crediting period (tCO2e/year) | `key_project_information.maximum_annual_er` | Maximum annual emission reductions over the crediting period (tCO2e/year) |
| Transition details  | `key_project_information.transition_details` | Transition details, if applicable |
| General Information / Project activity title | `key_project_information.transition_details.title` | Project title |
| General Information / Original Standard ID | `key_project_information.transition_details.original_id` | Original standard ID |
| General Information / Original standard details / CDM / PACM - A6.4 | `key_project_information.transition_details.original_standard` | Original standard |
| General Information / Original standard details / Others | `key_project_information.transition_details.original_standard_other` | Other original standard (name) |
| General Information / Project activity status with original standard details / Active / Withdrawn / Rejected/ Expired | `key_project_information.transition_details.original_status` | Project status with original standard |
| General Information / Project activity weblink of original standard details | `key_project_information.transition_details.weblink` | Project weblink of original standard |
| General Information / Registration date | `key_project_information.transition_details.registration_date` | Registration date |
| General Information / Crediting period registered with original standard / Start date | `key_project_information.transition_details.crediting_start` | Crediting period registered with original standard: start date |
| General Information / Crediting period registered with original standard / End date | `key_project_information.transition_details.crediting_end` | Crediting period registered with original standard: end date |
| General Information / Total monitoring period issued with original standard / Start date | `key_project_information.transition_details.issued_start` | Total monitoring period issued with original standard: start date |
| General Information / Total monitoring period issued with original standard / End date | `key_project_information.transition_details.issued_end` | Total monitoring period issued with original standard: end date |
| General Information / Latest monitoring period / Start date | `key_project_information.transition_details.latest_start` | Latest monitoring period: start date |
| General Information / Latest monitoring period / End date | `key_project_information.transition_details.latest_end` | Latest monitoring period: end date |
| General Information / Issuance status of latest monitoring period / Issuance Status / Issued / Not issued | `key_project_information.transition_details.latest_issuance` | Issuance status of latest monitoring period |
| General Information / Issuance status of latest monitoring period / Date of Issuance, if issued. | `key_project_information.transition_details.latest_issuance_date` | Date of issuance, if issued |
| VVB information | `key_project_information` | Key Project information: listing, transition details and VVB information |
| Version number of completed validation report | `report_version` | Version number of completed validation report |
| Date of completion of the validation report | `issue_date` | Date of completion of the validation report |
| Name of the VVB | `vvb_name` | Name of the VVB |
| GS approval expiry date | `key_project_information.gs_approval_expiry` | GS approval expiry date |
| Is the VVB approved for the applicable sectoral scope? | `key_project_information.scope_approved` | Is the VVB approved for the applicable sectoral scope? |
| Name, position of the approver of the validation report | `key_project_information.approver` | Name, position of the approver of the validation report |
| Signature of Approver (Final version only) | `key_project_information.approver_signature` | Signature of Approver (final version only): signing reference |
| VVB contract signing date for the scope | `key_project_information.contract_date` | VVB contract signing date for the scope |
| List the FARs raised for Project Developer here. (and 3 more rows of this table) | `key_project_information.fars_raised` | FARs raised for Project Developer |
| Emission Reductions/Removals (and 1 more row of this table) | `project_impact_summary.er_crediting_period` | Emission reductions/removals: estimate for |
| Estimated Annual emission reductions/ removals over the crediting period of the proposed activity / Emission types / ... (and 2 more rows of this table) | `project_impact_summary.er_annual_average` | Estimated annual average emission reductions (tCO2e per year) |
| Estimated annual emission reductions/removals per project technology or measure or appropriate units distributed/ implemented ... | `project_impact_summary.er_per_technology` | Estimated annual emission reductions per technology or measure |
| Estimated annual emission reductions/removals per project technology or measure or appropriate units distributed/ implemented ... | `project_impact_summary.er_per_technology_justification` | Justification, if calculating emissions by technology/measure is not feasible |
| Sustainable development contributions (and 1 more row of this table) | `project_impact_summary.sd_summary` | Summary of sustainable development contributions |
| Safeguarding principles and risks assessment (and 1 more row of this table) | `project_impact_summary.safeguarding_summary` | Summary of Safeguarding Principles and Requirements assessment |
| Gender Equality (and 1 more row of this table) | `project_impact_summary.gender_certification` | Gender equality certification |
| Summary of gender sensitive certification  / Does the project activity demonstrate compliance with host country gender ... | `project_impact_summary.gs_compliant` | Gender sensitive: Does the project activity comply with host country gender policies and strategies, and include adequate measures? |
| Summary of gender sensitive certification  / Does the project activity demonstrate compliance with host country gender ... | `project_impact_summary.gs_statement` | Gender sensitive: summary statement |
| Summary of gender responsive certification  / If the project activity seeks gender-responsive certification, does it provide a ... | `project_impact_summary.gr_analysis` | Gender responsive: Does the project activity provide a robust gender analysis and baseline? |
| Summary of gender responsive certification  / If the project activity seeks gender-responsive certification, does it provide a ... | `project_impact_summary.gr_analysis_statement` | Gender responsive: summary statement on the analysis |
| Summary of gender responsive certification  / Are all the requirements for gender responsiveness fulfilled in line with GENDER ... | `project_impact_summary.gr_requirements` | Gender responsive: Are all the requirements for gender responsiveness fulfilled? |
| Summary of gender responsive certification  / Are all the requirements for gender responsiveness fulfilled in line with GENDER ... | `project_impact_summary.gr_requirements_statement` | Gender responsive: summary statement on the requirements |
| Summary of gender responsive certification  / Gender goal for Economic Empowerment / Gender goal for Social Empowerment Goals (and 1 more row of this table) | `project_impact_summary.gr_economic_goals` | Gender goal for Economic Empowerment |
| Additional information (optional, maximum 500 words) >>Insert here | `project_impact_summary.gender_additional` | Gender equality: additional information (optional, maximum 500 words) |
| Stakeholder consultation (and 1 more row of this table) | `project_impact_summary.stakeholder_summary` | Summary of stakeholder consultation |
| Benefit Sharing Arrangement (If applicable) Yes No | `project_impact_summary.benefit_sharing` | Benefit Sharing Arrangement (if applicable) |
| Summary of Benefit sharing arrangement / Additional information (optional, maximum 500 words) >>Insert here | `project_impact_summary.benefit_sharing_summary` | Summary of Benefit sharing arrangement |
| **PART I – EXECUTIVE SUMMARY** | `summary_and_scope` | PART I – EXECUTIVE SUMMARY |
| **PART II – VALIDATION TEAM, TECHNICAL REVIEW team AND APPROVER** | `team_and_quality_control` | PART II – VALIDATION TEAM, TECHNICAL REVIEW team AND APPROVER |
| No. / Role / Type of resource / Last Name / First Name / Affiliation (e.g. name of central or other office of VVB or ... | `team_and_quality_control.team_members` | Validation team member(s) |
| No. / Role / Type of resource / Last Name / First Name / Technical competences (technical expertise and GS expertise – Yes/No) ... (and 1 more row of this table) | `team_and_quality_control.technical_reviewers` | Technical Reviewer(s) and approver(s) of the validation report |
| **PART III – MEANS OF VALIDATION** | `means_of_validation` | PART III – MEANS OF VALIDATION |
| PLANNING DATE | Left out | Table title. |
| START DATE OF PROJECT ACTIVITY / DATE OF FIRST SUBMISSION / LISTING DATE / CURRENT SITE VISIT DATE / MODE OF CURRENT SITE VISIT | `means_of_validation.project_start_date` | Start date of project activity |
| Physical Site visit (and 1 more row of this table) | `means_of_validation.site_visit_mode` | Mode of current site visit |
| DURATION OF PHYSICAL SITE VISIT: DD/MM/YYYY TO DD/MM/YYYY (and 3 more rows of this table) | `means_of_validation.site_visit_rows` | Physical Site visit or Remote audit (if applicable) |
| No. / INTERVIEWEE / DATE / SUBJECT / TEAM MEMBER INVOLVED (and 1 more row of this table) | `means_of_validation.interviewees` | List of interviewees |
| Area of validation findings / No. of CLs / No. of CARs / No. of FARs (and 40 more rows of this table) | `means_of_validation.finding_counts` | Clarification requests (CLs), corrective action requests (CARs) and forward action requests (FARs) |
| TOTAL | Left out | Sum of the rows above; not typed. |
| **PART IV - VALIDATION ASSESSMENT** | `assessment` | PART IV - VALIDATION ASSESSMENT |
| **Assessment of Project activity description** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options A.1 onwards in the section list. |
| **Compliance with PDD form** | `assessment.assessment_rows.section` | Option: A.1 Compliance with PDD form |
| **Assessment of project overview and key project elements** | `assessment.assessment_rows.section` | Option: A.2 Assessment of project overview and key project elements |
| **Assessment of Technology/Measure** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: A.3.1 Assessment of Technology/Measure - Review of Current technologies/measures prior to project activity implementation |
| **Review of Current technologies/measures prior to project activity implementation** | `assessment.assessment_rows.section` | Option: A.3.1 Assessment of Technology/Measure - Review of Current technologies/measures prior to project activity implementation |
| **Review of project activity technologies/measures** | `assessment.assessment_rows.section` | Option: A.3.2 Assessment of Technology/Measure - Review of project activity technologies/measures |
| **Check for existing/former project declaration** | `assessment.assessment_rows.section` | Option: A.3.3 Assessment of Technology/Measure - Check for existing/former project declaration |
| **Project activity Financial Structure and Ownership** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: A.4.1 Project activity Financial Structure and Ownership - Review of Project Financing Structure and Funding Sources |
| **Review of Project Financing Structure and Funding Sources** | `assessment.assessment_rows.section` | Option: A.4.1 Project activity Financial Structure and Ownership - Review of Project Financing Structure and Funding Sources |
| **Compliance with Product ownership** | `assessment.assessment_rows.section` | Option: A.4.2 Project activity Financial Structure and Ownership - Compliance with Product ownership |
| **Check for Benefit Sharing Arrangement** | `assessment.assessment_rows.section` | Option: A.4.3 Project activity Financial Structure and Ownership - Check for Benefit Sharing Arrangement |
| **Project activity eligibility Conformance** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: A.5.1 Project activity eligibility Conformance - Compliance with General eligibility criteria (GS4GG) |
| **Compliance with General eligibility criteria (GS4GG)** | `assessment.assessment_rows.section` | Option: A.5.1 Project activity eligibility Conformance - Compliance with General eligibility criteria (GS4GG) |
| **Compliance to host country eligibility criteria** | `assessment.assessment_rows.section` | Option: A.5.2 Project activity eligibility Conformance - Compliance to host country eligibility criteria |
| **Confirmation of avoidance of Double Counting Risks** | `assessment.assessment_rows.section` | Option: A.5.3 Project activity eligibility Conformance - Confirmation of avoidance of Double Counting Risks |
| **Review of project activity aligned with National Climate and Development Polices** | `assessment.assessment_rows.section` | Option: A.6 Review of project activity aligned with National Climate and Development Polices |
| **Assessment of start date, crediting period type and duration** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: A.7.1 Assessment of start date, crediting period type and duration - Project activity start date |
| **Project activity start date** | `assessment.assessment_rows.section` | Option: A.7.1 Assessment of start date, crediting period type and duration - Project activity start date |
| **Expected operational lifetime of the project activity** | `assessment.assessment_rows.section` | Option: A.7.2 Assessment of start date, crediting period type and duration - Expected operational lifetime of the project activity |
| **Project activity crediting period** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: A.7.3.1 Project activity crediting period - Crediting period under GS4GG |
| **Crediting period under GS4GG** | `assessment.assessment_rows.section` | Option: A.7.3.1 Project activity crediting period - Crediting period under GS4GG |
| **Section B. Compliance with the reference of applied of methodology (ies)** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options B.1 onwards in the section list. |
| **References to the methodologies and standardised baseline** | `assessment.assessment_rows.section` | Option: B.1 References to the methodologies and standardised baseline |
| **Applicability of methodologies, tools and standardised baseline** | `assessment.assessment_rows.section` | Option: B.2 Applicability of methodologies, tools and standardised baseline |
| **Project boundary, sources, sinks and GHGs** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.3.1 Project boundary, sources, sinks and GHGs - Project boundary |
| **Project boundary** | `assessment.assessment_rows.section` | Option: B.3.1 Project boundary, sources, sinks and GHGs - Project boundary |
| **Baseline emissions/removals** | `assessment.assessment_rows.section` | Option: B.3.2 Project boundary, sources, sinks and GHGs - Baseline emissions/removals |
| **Project emissions/removals** | `assessment.assessment_rows.section` | Option: B.3.3 Project boundary, sources, sinks and GHGs - Project emissions/removals |
| **Project activity spatial boundary, including assessment of any maps or remote sense data-based layers (if applicable)** | `assessment.assessment_rows.section` | Option: B.3.4 Project boundary, sources, sinks and GHGs - Project activity spatial boundary, including assessment of any maps or remote sense data-based layers (if applicable) |
| **Establishment and description of the baseline scenario** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.4.1 Establishment and description of the baseline scenario - Identification of the baseline scenario |
| **Identification of the baseline scenario** | `assessment.assessment_rows.section` | Option: B.4.1 Establishment and description of the baseline scenario - Identification of the baseline scenario |
| **Identification of BAU scenario or reference benchmark** | `assessment.assessment_rows.section` | Option: B.4.2 Establishment and description of the baseline scenario - Identification of BAU scenario or reference benchmark |
| **Demonstration of additionality** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.5.1 Demonstration of additionality - Prior consideration |
| **Prior consideration** | `assessment.assessment_rows.section` | Option: B.5.1 Demonstration of additionality - Prior consideration |
| **Regulatory surplus** | `assessment.assessment_rows.section` | Option: B.5.2 Demonstration of additionality - Regulatory surplus |
| **Avoidance of lock-in** | `assessment.assessment_rows.section` | Option: B.5.3 Demonstration of additionality - Avoidance of lock-in |
| **Financial additionality or performance-based approach** | `assessment.assessment_rows.section` | Option: B.5.4 Demonstration of additionality - Financial additionality or performance-based approach |
| **Common practice analysis** | `assessment.assessment_rows.section` | Option: B.5.5 Demonstration of additionality - Common practice analysis |
| **Addressing non-permanence and risk of reversals** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.6.1 Addressing non-permanence and risk of reversals - Summary of risk assessment |
| **Summary of risk assessment** | `assessment.assessment_rows.section` | Option: B.6.1 Addressing non-permanence and risk of reversals - Summary of risk assessment |
| **Identification of risk of reversal** | `assessment.assessment_rows.section` | Option: B.6.2 Addressing non-permanence and risk of reversals - Identification of risk of reversal |
| **Reversal mitigation plan** | `assessment.assessment_rows.section` | Option: B.6.3 Addressing non-permanence and risk of reversals - Reversal mitigation plan |
| **Assessment of calculation of emission reductions or net removals** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.7.2 Assessment of calculation of emission reductions or net removals - Project emissions/removals |
| **BAU and baseline emissions/removals** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.7.1.1 BAU and baseline emissions/removals - BAU emissions/removals |
| **BAU emissions/removals** | `assessment.assessment_rows.section` | Option: B.7.1.1 BAU and baseline emissions/removals - BAU emissions/removals |
| **Baseline emissions/removals** | `assessment.assessment_rows.section` | Option: B.7.1.2 BAU and baseline emissions/removals - Baseline emissions/removals |
| **Annual difference between baseline and BAU emissions/removals** | `assessment.assessment_rows.section` | Option: B.7.1.3 BAU and baseline emissions/removals - Annual difference between baseline and BAU emissions/removals |
| **Factors or quantitative methods for downward adjustment of baseline** | `assessment.assessment_rows.section` | Option: B.7.1.4 BAU and baseline emissions/removals - Factors or quantitative methods for downward adjustment of baseline |
| **Project emissions/removals** | `assessment.assessment_rows.section` | Option: B.7.2 Assessment of calculation of emission reductions or net removals - Project emissions/removals |
| **Leakage emissions accounting** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.7.3.1 Leakage emissions accounting - Sources of leakage |
| **Sources of leakage** | `assessment.assessment_rows.section` | Option: B.7.3.1 Leakage emissions accounting - Sources of leakage |
| **Description of how leakage is avoided, minimised or addressed** | `assessment.assessment_rows.section` | Option: B.7.3.2 Leakage emissions accounting - Description of how leakage is avoided, minimised or addressed |
| **Leakage emissions** | `assessment.assessment_rows.section` | Option: B.7.3.3 Leakage emissions accounting - Leakage emissions |
| **Stratification and/or modelling approaches** | `assessment.assessment_rows.section` | Option: B.7.4 Assessment of calculation of emission reductions or net removals - Stratification and/or modelling approaches |
| **Calculation of emission reduction or net removals** | `assessment.assessment_rows.section` | Option: B.7.5 Assessment of calculation of emission reductions or net removals - Calculation of emission reduction or net removals |
| **Data and parameters fixed ex ante** | `assessment.assessment_rows.section` | Option: B.7.6 Assessment of calculation of emission reductions or net removals - Data and parameters fixed ex ante |
| **Summary of ex ante estimates of Emission reductions/net removals** | `assessment.assessment_rows.section` | Option: B.7.7 Assessment of calculation of emission reductions or net removals - Summary of ex ante estimates of Emission reductions/net removals |
| **Assessment of monitoring plan** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.8.1 Assessment of monitoring plan - Data and parameters to be monitored |
| **Data and parameters to be monitored** | `assessment.assessment_rows.section` | Option: B.8.1 Assessment of monitoring plan - Data and parameters to be monitored |
| **Sampling plan** | `assessment.assessment_rows.section` | Option: B.8.2 Assessment of monitoring plan - Sampling plan |
| **Monitoring management system** | `assessment.assessment_rows.section` | Option: B.8.3 Assessment of monitoring plan - Monitoring management system |
| **Post crediting period monitoring plan** | `assessment.assessment_rows.section` | Option: B.8.4 Assessment of monitoring plan - Post crediting period monitoring plan |
| **Section C. Assessment of Safeguarding principles** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options C.1 onwards in the section list. |
| **Summary of Safeguarding Principles & Risks Assessment** | `assessment.assessment_rows.section` | Option: C.1 Summary of Safeguarding Principles & Risks Assessment |
| **Safeguarding Principles & Risks Mitigation and monitoring plan** | `assessment.assessment_rows.section` | Option: C.2 Safeguarding Principles & Risks Mitigation and monitoring plan |
| **Data and parameters to be monitored** | `assessment.assessment_rows.section` | Option: C.2.1 Safeguarding Principles & Risks Mitigation and monitoring plan - Data and parameters to be monitored |
| **Section D. Gender equality assessment** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options D.1 onwards in the section list. |
| **Summary of Gender Equality Assessment** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options D.1 onwards in the section list. |
| **Gender sensitive certification** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: D.1.1.1 Gender sensitive certification - Basic context |
| **Basic context** | `assessment.assessment_rows.section` | Option: D.1.1.1 Gender sensitive certification - Basic context |
| **Safeguarding principles assessment** | `assessment.assessment_rows.section` | Option: D.1.1.2 Gender sensitive certification - Safeguarding principles assessment |
| **Stakeholder consultation** | `assessment.assessment_rows.section` | Option: D.1.1.3 Gender sensitive certification - Stakeholder consultation |
| **Gender responsive certification** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: D.1.2.1 Gender responsive certification - Gender Analysis and Baseline Determination |
| **Gender Analysis and Baseline Determination** | `assessment.assessment_rows.section` | Option: D.1.2.1 Gender responsive certification - Gender Analysis and Baseline Determination |
| **Establish project activity goals and measure change** | `assessment.assessment_rows.section` | Option: D.1.2.2 Gender responsive certification - Establish project activity goals and measure change |
| **Summary of Gender Equality Monitoring Plan** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: D.2.1 Summary of Gender Equality Monitoring Plan - Data and parameters to be monitored for Gender Sensitive certification |
| **Data and parameters to be monitored for Gender Sensitive certification** | `assessment.assessment_rows.section` | Option: D.2.1 Summary of Gender Equality Monitoring Plan - Data and parameters to be monitored for Gender Sensitive certification |
| **Data and parameters to be monitored for Gender Responsive certification** | `assessment.assessment_rows.section` | Option: D.2.2 Summary of Gender Equality Monitoring Plan - Data and parameters to be monitored for Gender Responsive certification |
| **Section E. Assessment of Sustainable development contribution** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options E.1 onwards in the section list. |
| **Summary of sustainable development impact assessment** | `assessment.assessment_rows.section` | Option: E.1 Summary of sustainable development impact assessment |
| **Summary of SDG contribution and alignment with host country objectives** | `assessment.assessment_rows.section` | Option: E.2 Summary of SDG contribution and alignment with host country objectives |
| **Summary of monitoring plan** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: E.3.1 Summary of monitoring plan - Parameters – Sustainable development contributions |
| **Parameters – Sustainable development contributions** | `assessment.assessment_rows.section` | Option: E.3.1 Summary of monitoring plan - Parameters – Sustainable development contributions |
| **Assessment of disclosure of intended co-benefits** | `assessment.assessment_rows.section` | Option: E.4 Assessment of disclosure of intended co-benefits |
| **Section F. Stakeholder Consultation assessment** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options F.1 onwards in the section list. |
| **Review of scope of consultations** | `assessment.assessment_rows.section` | Option: F.1 Review of scope of consultations |
| **Assessment of stakeholders invited** | `assessment.assessment_rows.section` | Option: F.2 Assessment of stakeholders invited |
| **Evaluation of consultation modalities** | `assessment.assessment_rows.section` | Option: F.3 Evaluation of consultation modalities |
| **Review of summary of comments received** | `assessment.assessment_rows.section` | Option: F.4 Review of summary of comments received |
| **Evaluation of consideration of the comments received** | `assessment.assessment_rows.section` | Option: F.5 Evaluation of consideration of the comments received |
| **Assessment of final continuous input/ grievance mechanism** | `assessment.assessment_rows.section` | Option: F.6 Assessment of final continuous input/ grievance mechanism |
| **Section G. Validation of design changes - IF APPLICABLE** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options G.1 onwards in the section list. |
| Type of design change applicable (and 4 more rows of this table) | `assessment.design_change_types` | Section G. Type of design change applicable, if any |
| **Compliance with PDD form** | `assessment.assessment_rows.section` | Option: G.1 Compliance with PDD form |
| **Corrections** | `assessment.assessment_rows.section` | Option: G.2 Corrections |
| **Changes to the start date of the crediting period** | `assessment.assessment_rows.section` | Option: G.3 Changes to the start date of the crediting period |
| **Update and/or permanent changes to design certified monitoring plan** | `assessment.assessment_rows.section` | Option: G.4 Update and/or permanent changes to design certified monitoring plan |
| **Changes to project activity design** | `assessment.assessment_rows.section` | Option: G.5 Changes to project activity design |
| **Section H. Validation of design certification renewal – IF APPLICABLE** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options H.1 onwards in the section list. |
| Start date and end date of the previous crediting period | `assessment.previous_period_start` | Section H. Start date of the previous crediting period, at renewal |
| Start date and end date of the renewed crediting period | `assessment.renewed_period_start` | Section H. Start date of the renewed crediting period |
| Is there a delay in the renewal of crediting period? | `assessment.renewal_delay` | Section H. Is there a delay in the renewal of crediting period? |
| **Compliance with PDD form** | `assessment.assessment_rows.section` | Option: H.1 Compliance with PDD form |
| **Assessment of changes in the project activity and relevant updates (if applicable)** | `assessment.assessment_rows.section` | Option: H.2 Assessment of changes in the project activity and relevant updates (if applicable) |
| **Evaluation of methodologies application and standardised baselines** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: H.3.1 Evaluation of methodologies application and standardised baselines - Application of methodologies |
| **Application of methodologies** | `assessment.assessment_rows.section` | Option: H.3.1 Evaluation of methodologies application and standardised baselines - Application of methodologies |
| **Application of methodological tools** | `assessment.assessment_rows.section` | Option: H.3.2 Evaluation of methodologies application and standardised baselines - Application of methodological tools |
| **Application of standardized baselines** | `assessment.assessment_rows.section` | Option: H.3.3 Evaluation of methodologies application and standardised baselines - Application of standardized baselines |
| **Application of baseline approaches and other methodological requirements specified by the host Party, if applicable** | `assessment.assessment_rows.section` | Option: H.3.4 Evaluation of methodologies application and standardised baselines - Application of baseline approaches and other methodological requirements specified by the host Party, if applicable |
| **Deviation from, or revision of, the selected methodology or methodological tool** | `assessment.assessment_rows.section` | Option: H.3.5 Evaluation of methodologies application and standardised baselines - Deviation from, or revision of, the selected methodology or methodological tool |
| **Estimation of GHG emission reductions and net GHG removals** | `assessment.assessment_rows.section` | Option: H.3.6 Evaluation of methodologies application and standardised baselines - Estimation of GHG emission reductions and net GHG removals |
| **Monitoring plan** | `assessment.assessment_rows.section` | Option: H.3.7 Evaluation of methodologies application and standardised baselines - Monitoring plan |
| **Validity of the original baseline or its update** | `assessment.assessment_rows.section` | Option: H.4 Validity of the original baseline or its update |
| **Demonstration of ongoing financial needs** | `assessment.assessment_rows.section` | Option: H.5 Demonstration of ongoing financial needs |
| **Start date and duration of the next crediting period** | `assessment.assessment_rows.section` | Option: H.6 Start date and duration of the next crediting period |
| **Project participants** | `assessment.assessment_rows.section` | Option: H.7 Project participants |
| **PART V – Internal quality control** | `internal_quality_control` | PART V – Internal quality control |
| No. / Role / Last Name / First Name / Technical competences (technical expertise and GS expertise – Yes/No) (and 1 more row of this table) | `internal_quality_control.quality_reviewers` | Internal quality control personnel |
| **PART VI – VALIDATION OPINION** | `validation_outcome` | PART VI – VALIDATION OPINION: Final opinion |
| Final opinion / Positive Negative | `validation_outcome` | PART VI – VALIDATION OPINION: Final opinion |
| Year / Estimated baseline annual GHG emissions (tCO2e) / Estimated project activity annual GHG emissions. (tCO2e) / Estimated ... (and 6 more rows of this table) | `validated_estimates` | PART VI: GHG emission reductions validated according to the PDD |
| Total estimated ERs | Left out | Sum of the rows above; not typed. |
| Total number of crediting years | `validated_years` | PART VI: Total number of crediting years |
| Annual average over the crediting period | `validated_annual_average` | PART VI: Annual average over the crediting period (tCO2e) |
| **Part VII - APPENDICES** | `findings_and_evidence` | Part VII - APPENDICES |
| **Appendix 1: Abbreviations** | `findings_and_evidence.abbreviations` | Appendix 1: Abbreviations |
| S.No / Abbreviations / Full texts | `findings_and_evidence.abbreviations` | Appendix 1: Abbreviations |
| **Appendix 2: Competence of team members and technical reviewers** | `findings_and_evidence.competence` | Appendix 2: Competence of team members and technical reviewers |
| **Appendix 3: Documents/Evidence reviewed or referenced** | `findings_and_evidence.evidence_reviewed` | Appendix 3: Documents/Evidence reviewed or referenced |
| S.No / Author / Title / Applicable version of the document / Sources / Provider (and 11 more rows of this table) | `findings_and_evidence.evidence_reviewed` | Appendix 3: Documents/Evidence reviewed or referenced |
| **Appendix 4: Findings** | `findings_and_evidence.findings_log` | Appendix 4: Findings |
| CL ID | `findings_and_evidence.findings_log.finding_id` | CL/CAR/FAR ID |
| Section no. | `findings_and_evidence.findings_log.section_no` | Section no. |
| Date | `findings_and_evidence.findings_log.date` | Date |
| Status | `findings_and_evidence.findings_log.status` | Status |
| Description of CL | `findings_and_evidence.findings_log.description` | Description of CL/CAR/FAR |
| Project developer response | `findings_and_evidence.findings_log.response` | Project developer response |
| Documentation provided by PD | `findings_and_evidence.findings_log.documentation` | Documentation provided by PD |
| VVB assessment | `findings_and_evidence.findings_log.vvb_assessment` | VVB assessment |
| CAR ID | `findings_and_evidence.findings_log.finding_id` | CL/CAR/FAR ID |
| Section no. | `findings_and_evidence.findings_log.section_no` | Section no. |
| Date | `findings_and_evidence.findings_log.date` | Date |
| Status | `findings_and_evidence.findings_log.status` | Status |
| Description of CAR | `findings_and_evidence.findings_log.description` | Description of CL/CAR/FAR |
| Project developer response | `findings_and_evidence.findings_log.response` | Project developer response |
| Documentation provided by PD | `findings_and_evidence.findings_log.documentation` | Documentation provided by PD |
| VVB assessment | `findings_and_evidence.findings_log.vvb_assessment` | VVB assessment |
| FAR ID | `findings_and_evidence.findings_log.finding_id` | CL/CAR/FAR ID |
| Section no. | `findings_and_evidence.findings_log.section_no` | Section no. |
| Date | `findings_and_evidence.findings_log.date` | Date |
| Status | `findings_and_evidence.findings_log.status` | Status |
| Description of FAR | `findings_and_evidence.findings_log.description` | Description of CL/CAR/FAR |
| Project developer response | `findings_and_evidence.findings_log.response` | Project developer response |
| Documentation provided by PD | `findings_and_evidence.findings_log.documentation` | Documentation provided by PD |
| VVB assessment | `findings_and_evidence.findings_log.vvb_assessment` | VVB assessment |
| FAR ID | `findings_and_evidence.findings_log.finding_id` | CL/CAR/FAR ID |
| Section no. | `findings_and_evidence.findings_log.section_no` | Section no. |
| Date | `findings_and_evidence.findings_log.date` | Date |
| Status | `findings_and_evidence.findings_log.status` | Status |
| Description of FAR | `findings_and_evidence.findings_log.description` | Description of CL/CAR/FAR |
| Project developer response | `findings_and_evidence.findings_log.response` | Project developer response |
| Documentation provided by PD | `findings_and_evidence.findings_log.documentation` | Documentation provided by PD |
| VVB assessment | `findings_and_evidence.findings_log.vvb_assessment` | VVB assessment |
| Version / Date / Description (and 1 more row of this table) | Left out | Revision history of the template. |

## Verification report

Template: Project Activity Verification Report (VVB), version 1.0, 15 May 2026. Form: *GS Verification Report*. 57 headings, all covered.

| Official line | Form field | Label in the form, or reason |
|---|---|---|
| Project ID (and 2 more rows of this table) | Left out | Cover page. The project ID, title and VVB name are fields of the form. |
| **KEY PROJECT INFORMATION** | `key_project_information` | KEY PROJECT INFORMATION: PDD, design changes and VVB information |
| Gold Standard project ID | `gs_project_id` | Gold Standard project ID |
| Project activity title covered by monitoring report | `poa_or_project_title` | Project activity title covered by monitoring report |
| Version number of the PDD applicable to this monitoring report | `key_project_information.pdd_version` | Version number of the PDD applicable to this monitoring report |
| Version number of the monitoring report | `monitoring_report_version` | Version number of the monitoring report |
| Completion date of the monitoring report | `key_project_information.mr_completion_date` | Completion date of the monitoring report |
| Date of project activity design certification | `key_project_information.design_certification_date` | Date of project activity design certification |
| Date of Last Annual Report | `key_project_information.last_annual_report_date` | Date of last annual report |
| Monitoring period number | `monitoring_period_number` | Monitoring period number |
| Crediting period number / 1st 2nd 3rd … | `key_project_information.crediting_period_number` | Crediting period number |
| Duration of this monitoring period | `monitoring_period_start` | Duration of this monitoring period: start date |
| Project developer | `cme_or_project_developer` | CME / project developer |
| Host Country | `host_countries.country` | Country |
| Project activity scale and type / Micro scale Small Scale Large Scale | `key_project_information.project_scale` | Project activity scale and type |
| Project activity scale and type / Small-holder activity  Other  | `key_project_information.project_type_other` | Small-holder activity or other, if applicable |
| Type of project activity / Emission reductions activity Removals activity Emission reductions and removals activity | `key_project_information.mitigation_activity_type` | Type of project activity |
| Activity Requirements applied / Renewable Energy Community Services Land-Use & Forestry Agriculture Blue Carbon and Freshwater ... | `activity_requirements` | Activity Requirements applied |
| Methodology (ies) and/or standardized baseline applied and version number / Methodology/ standardized baseline title / Version No. (and 2 more rows of this table) | `methodology_name` | Methodology(ies) and/or standardized baseline applied |
| Product Requirements applied / GHG Emissions Reduction & Sequestration Renewable Energy Label Core Carbon Principles labelling ... | `product_requirements` | Product Requirements applied |
| Post-Design Certification changes: / This request for issuance does not include post-Design Certification changes This request ... | `key_project_information.post_design_changes` | Post-Design Certification changes |
| Post-Design Certification changes: / Summary statement/description: | `key_project_information.post_design_changes_statement` | Post-Design Certification changes: summary statement |
| Emission reductions or net removals achieved by the project activity in this monitoring period (tCO2e) after considering all ... | `verified_emission_reductions` | Emission reductions achieved in this monitoring period (tCO2e), taken from the approved monitoring report |
| Estimated annual emission reductions or net removals (tCO2e) (if applicable): / Before the post-design certification change / ... (and 1 more row of this table) | `key_project_information.estimated_before_change` | Estimated annual emission reductions before the post-design certification change (tCO2e) |
| VVB information | `key_project_information` | KEY PROJECT INFORMATION: PDD, design changes and VVB information |
| Version number of completed verification report | `report_version` | Version number of completed verification report |
| Date of completion of the verification report | `completion_date` | Date of completion of the verification report |
| Name of the VVB | `vvb_name` | Name of the VVB |
| GS approval expiry date | `key_project_information.gs_approval_expiry` | GS approval expiry date |
| Is the VVB approved for the applicable sectoral scope? | `key_project_information.scope_approved` | Is the VVB approved for the applicable sectoral scope? |
| Name, position of the approver of the verification report | `key_project_information.approver` | Name, position of the approver of the verification report |
| Signature of Approver (Final version only) | `key_project_information.approver_signature` | Signature of Approver (final version only): signing reference |
| VVB contract signing date for the scope | `key_project_information.contract_date` | VVB contract signing date for the scope |
| List the FARs raised for Project Developer here (and 3 more rows of this table) | `key_project_information.fars_raised` | FARs raised for Project Developer |
| **PART I – EXECUTIVE SUMMARY** | `summary_and_scope` | PART I – EXECUTIVE SUMMARY |
| **PART II – VERIFICATION TEAM, TECHNICAL REVIEWER AND APPROVER** | `team_and_quality_control` | PART II – VERIFICATION TEAM, TECHNICAL REVIEWER AND APPROVER |
| No. / Role / Type of resource / Last Name / First Name / Affiliation (e.g. name of central or other office of VVB or ... (and 1 more row of this table) | `team_and_quality_control.team_members` | Verification team member(s) |
| No. / Role / Type of resource / Last Name / First Name / Technical competences (technical expertise and GS expertise – Yes/No) ... (and 1 more row of this table) | `team_and_quality_control.technical_reviewers` | Technical Reviewer(s) and approver(s) of the verification report |
| **PART III – MEANS OF VERIFICATION** | `means_of_verification` | PART III – MEANS OF VERIFICATION |
| DATE OF LAST SITE VISIT / DEADLINE FOR NEXT SITE VISIT / CURRENT SITE VISIT DATE / MODE OF CURRENT SITE VISIT | `means_of_verification.last_site_visit` | Date of last site visit |
| Physical Site visit (and 1 more row of this table) | `means_of_verification.site_visit_mode` | Mode of current site visit |
| DURATION OF PHYSICAL SITE VISIT: DD/MM/YYYY TO DD/MM/YYYY (and 3 more rows of this table) | `means_of_verification.site_visit_rows` | Physical Site visit or Remote audit (if applicable) |
| No. / INTERVIEWEE / DATE / SUBJECT / TEAM MEMBER INVOLVED (and 1 more row of this table) | `means_of_verification.interviewees` | List of interviewees |
| No. / Risk that could lead to material errors, omissions or misstatements / Assessment of the risk / Response to the risk in ... (and 1 more row of this table) | `means_of_verification.materiality_risks` | Consideration of materiality in planning the verification |
| Area of verification findings / No. of CLs / No. of CARs / No. of FARs (and 37 more rows of this table) | `means_of_verification.finding_counts` | Clarification requests (CLs), corrective action requests (CARs) and forward action requests (FARs) |
| TOTAL | Left out | Sum of the rows above; not typed. |
| **PART IV – VERIFICATION ASSESSMENT** | `assessment` | PART IV – VERIFICATION ASSESSMENT |
| **DESCRIPTION OF PROJECT activity** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: A.1 Compliance with MR form |
| **Compliance with MR form** | `assessment.assessment_rows.section` | Option: A.1 Compliance with MR form |
| **Compliance of general description of project activity** | `assessment.assessment_rows.section` | Option: A.2 Compliance of general description of project activity |
| **Compliance of project activity location** | `assessment.assessment_rows.section` | Option: A.3 Compliance of project activity location |
| **Compliance of reference of applied methodology and standardized baselines** | `assessment.assessment_rows.section` | Option: A.4 Compliance of reference of applied methodology and standardized baselines |
| **IMPLEMENTATION OF PROJECT activity** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options B.1 onwards in the section list. |
| **Compliance of implementation and operation of project activity with design certified PDD** | `assessment.assessment_rows.section` | Option: B.1 Compliance of implementation and operation of project activity with design certified PDD |
| **Forward Action Requests from previous certification stage** | `assessment.previous_fars` | B.2 Forward Action Requests from previous certification stage |
| FAR ID: | `assessment.previous_fars.far_id` | FAR ID |
| FAR raised at: / Validation for Design Certification Validation for renewal of the crediting period Previous verification | `assessment.previous_fars.raised_at` | FAR raised at |
| VVB that raised the FAR: | `assessment.previous_fars.raised_by` | VVB that raised the FAR |
| VVB that raised the FAR: / Validation or verification report – version and date: / Date: (and 1 more row of this table) | `assessment.previous_fars.report` | Validation or verification report: version and date |
| Description of the issue: | `assessment.previous_fars.issue` | Description of the issue |
| Description of the issue: / Requirements: | `assessment.previous_fars.requirements` | Requirements |
| Responses from project developer: | `assessment.previous_fars.response` | Responses from project developer |
| Responses from project developer: / Evidence provided: / Date: | `assessment.previous_fars.evidence` | Evidence provided, with date |
| VVB assessment and conclusion: | `assessment.previous_fars.conclusion` | VVB assessment and conclusion |
| VVB assessment and conclusion: / Date: | `assessment.previous_fars.conclusion_date` | Date of conclusion |
| **Post-Design Certification changes** | `assessment.assessment_rows.section` | Group title, no option of its own. First of its parts: B.3.1 Post-Design Certification changes - Temporary deviations from the approved Monitoring & Reporting Plan, methodology or standardized baseline |
| **Temporary deviations from the approved Monitoring & Reporting Plan, methodology or standardized baseline** | `assessment.assessment_rows.section` | Option: B.3.1 Post-Design Certification changes - Temporary deviations from the approved Monitoring & Reporting Plan, methodology or standardized baseline |
| Approval status / Already approved by GS secretariat: Date of approval: DD/MM/YYYY (Ref. number: XXXX) Date of approval: ... | `assessment.post_design_approvals.approval_status` | Approval status, with date and reference number |
| Changes to be validated | `assessment.post_design_approvals.to_validate` | Changes to be validated |
| **Corrections** | `assessment.assessment_rows.section` | Option: B.3.2 Post-Design Certification changes - Corrections |
| Approval status / Already approved by GS secretariat: Date of approval: DD/MM/YYYY (Ref. number: XXXX) Date of approval: ... | `assessment.post_design_approvals.approval_status` | Approval status, with date and reference number |
| Changes to be validated | `assessment.post_design_approvals.to_validate` | Changes to be validated |
| **Changes to start date of crediting period** | `assessment.assessment_rows.section` | Option: B.3.3 Post-Design Certification changes - Changes to start date of crediting period |
| Approval status / There were changes after the Design Certification Already approved by GS secretariat: Date of approval: ... | `assessment.post_design_approvals.approval_status` | Approval status, with date and reference number |
| **Permanent changes from the Design Certified monitoring plan, applied methodology or applied standardized baseline** | `assessment.assessment_rows.section` | Option: B.3.4 Post-Design Certification changes - Permanent changes from the Design Certified monitoring plan, applied methodology or applied standardized baseline |
| Approval status / There were changes after the Design Certification Already approved by GS secretariat: Date of approval: ... | `assessment.post_design_approvals.approval_status` | Approval status, with date and reference number |
| Changes to be validated | `assessment.post_design_approvals.to_validate` | Changes to be validated |
| **Changes to project design of project activity** | `assessment.assessment_rows.section` | Option: B.3.5 Post-Design Certification changes - Changes to project design of project activity |
| Approval status / There were changes after the Design Certification Already approved by GS secretariat: Date of approval: ... | `assessment.post_design_approvals.approval_status` | Approval status, with date and reference number |
| Changes to be validated | `assessment.post_design_approvals.to_validate` | Changes to be validated |
| **Compliance of DESCRIPTION OF MONITORING SYSTEM APPLIED BY THE PROJECT activity** | `assessment.assessment_rows.section` | Option: C Compliance of description of monitoring system applied by the project activity |
| **compliance of monitoring activities with design certified monitoring plan** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options D.1 onwards in the section list. |
| **Data and parameters fixed ex ante or at renewal of crediting period** | `assessment.assessment_rows.section` | Option: D.1 Data and parameters fixed ex ante or at renewal of crediting period |
| **Data and parameters monitored** | `assessment.assessment_rows.section` | Option: D.2 Data and parameters monitored |
| **Comparison of monitored parameters with previous monitoring period** | `assessment.assessment_rows.section` | Option: D.3 Comparison of monitored parameters with previous monitoring period |
| **Implementation of sampling plan** | `assessment.assessment_rows.section` | Option: D.4 Implementation of sampling plan |
| **Compliance and monitoring and addressing of reversals including risk mitigation** | `assessment.assessment_rows.section` | Option: D.5 Compliance and monitoring and addressing of reversals including risk mitigation |
| **Compliance of CALCULATION OF emission reduction/removals** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options E.1 onwards in the section list. |
| **Assessment of baseline emission calculation** | `assessment.assessment_rows.section` | Option: E.1 Assessment of baseline emission calculation |
| **Assessment of project emission calculation** | `assessment.assessment_rows.section` | Option: E.2 Assessment of project emission calculation |
| **Assessment of leakage emission calculation** | `assessment.assessment_rows.section` | Option: E.3 Assessment of leakage emission calculation |
| **Assessment of calculation of net benefits** | `assessment.assessment_rows.section` | Option: E.4 Assessment of calculation of net benefits |
| **Comparison of achieved benefits with estimates in approved PDD** | `assessment.assessment_rows.section` | Option: E.5 Comparison of achieved benefits with estimates in approved PDD |
| **Explanation of calculation of value estimated ex ante of approved PDD for this monitoring period** | `assessment.assessment_rows.section` | Option: E.6 Explanation of calculation of value estimated ex ante of approved PDD for this monitoring period |
| **Remarks on increase in achieved SDG impacts from estimated value in approved PDD** | `assessment.assessment_rows.section` | Option: E.7 Remarks on increase in achieved SDG impacts from estimated value in approved PDD |
| **Explanation of any shortfall of (comparison against issued PERs (if any) actual SDG impacts for the monitoring period** | `assessment.assessment_rows.section` | Option: E.8 Explanation of any shortfall of (comparison against issued PERs (if any) actual SDG impacts for the monitoring period |
| **Remarks on increase in achieved SDG Impacts from estimated value in approved PDD** | `assessment.assessment_rows.section` | Option: E.9 Remarks on increase in achieved SDG Impacts from estimated value in approved PDD |
| **ASsessment of SAFEGUARDS REPORTING** | `assessment.assessment_rows.section` | Option: F Assessment of safeguards reporting |
| **assessment of GENDER REPORTING** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options G.1 onwards in the section list. |
| **Data and parameters to be monitored for Gender Sensitive certification** | `assessment.assessment_rows.section` | Option: G.1 Data and parameters to be monitored for Gender Sensitive certification |
| **Data and parameters to be monitored for Gender Responsive certification** | `assessment.assessment_rows.section` | Option: G.2 Data and parameters to be monitored for Gender Responsive certification |
| **sustainable development contribution** | `assessment.assessment_rows.section` | Option: H Sustainable development contribution |
| **STAKEHOLDER INPUTS AND LEGAL DISPUTES** | `assessment.assessment_rows.section` | Section of the official form. Group title; its parts are options I.1 onwards in the section list. |
| **Assessment of Inputs and Grievances which have been received via the Continuous Input and Grievance Mechanism together with their respective responses/mitigations.** | `assessment.assessment_rows.section` | Option: I.1 Assessment of Inputs and Grievances which have been received via the Continuous Input and Grievance Mechanism together with their respective responses/mitigations. |
| **Assessment of any stakeholder mitigations that were agreed to be monitored.** | `assessment.assessment_rows.section` | Option: I.2 Assessment of any stakeholder mitigations that were agreed to be monitored. |
| **Assessment of any legal contest that has arisen with the project activity during the monitoring period** | `assessment.assessment_rows.section` | Option: I.3 Assessment of any legal contest that has arisen with the project activity during the monitoring period |
| **assessment of BENEFIT SHARING** | `assessment.assessment_rows.section` | Option: J Assessment of benefit sharing |
| **assessment of any other co-benefits** | `assessment.assessment_rows.section` | Option: K Assessment of any other co-benefits |
| **CONFIRMATION OF AVOIDANCE OF DOUBLE ISSUANCE** | `assessment.assessment_rows.section` | Option: L Confirmation of avoidance of double issuance |
| **COMPLIANCE WITH Annual Reports** | `assessment.assessment_rows.section` | Option: M Compliance with annual reports |
| **PART V – INTERNAL QUALITY CONTROL** | `internal_quality_control` | PART V – INTERNAL QUALITY CONTROL |
| No. / Role / Last Name / First Name / Technical competences (technical expertise and GS expertise – Yes/No) (and 1 more row of this table) | `internal_quality_control.quality_reviewers` | Internal quality control personnel |
| **PART VI – VERIFICATION OPINION AND CERTIFICATION STATEMENT** | `overall_conclusion` | PART VI: Verification opinion and certification statement |
| Period / Baseline annual GHG emissions. (tCO2e) / Project annual GHG emissions. (tCO2e) / Amount of GHG Emission reductions or ... | `verified_periods` | PART VI: GHG emission reductions verified according to the Monitoring report |
| Total ERs/Removals | Left out | Sum of the rows above; not typed. |
| **Buffer contribution and vintage wise break up of GS VERs (applicable to only those projects where buffer contribution is required)** | `buffer_contribution` | PART VI: Buffer contribution and vintage wise break up of GS VERs (only where a buffer is required; not required under SMEC section 12). No buffer applies: SMEC section 12.1.3 rates the activity "No Control". One text field is kept for the exception. |
| Period within the monitoring period / Total GS VERs (tCO2e) / Buffer percentage (%) / Buffer (tCO2e) / Net GS VERs (tCO2e) (and 1 more row of this table) | Left out | No buffer applies: SMEC section 12.1.3 rates the activity "No Control". One text field is kept for the exception. |
| PERIOD / Baseline estimates / Project estimates / Net benefits | `other_sdg_impacts` | PART VI: Other SDG impact verified according to the Monitoring report |
| Total | Left out | Sum of the rows above; not typed. |
| PERIOD / Baseline estimates / Project estimates / Net benefits | `other_sdg_impacts` | PART VI: Other SDG impact verified according to the Monitoring report |
| Total | Left out | Sum of the rows above; not typed. |
| **pART-vii - aPPENDICES** | `findings_and_evidence` | PART VII - APPENDICES |
| **Appendix 1: Abbreviations** | `findings_and_evidence.abbreviations` | Appendix 1: Abbreviations |
| S.no / Abbreviations / Full texts | `findings_and_evidence.abbreviations` | Appendix 1: Abbreviations |
| **Appendix 2: Competence of team members and technical reviewers** | `findings_and_evidence.competence` | Appendix 2: Competence of team members and technical reviewers |
| **Appendix 3: Documents/Evidence reviewed or referenced** | `findings_and_evidence.evidence_reviewed` | Appendix 3: Documents/Evidence reviewed or referenced |
| S.No / Author / Title / Applicable version of the document reference / Sources / Provider (and 11 more rows of this table) | `findings_and_evidence.evidence_reviewed` | Appendix 3: Documents/Evidence reviewed or referenced |
| **Appendix 4: Findings** | `findings_and_evidence.findings_log` | Appendix 4: Findings |
| CL ID | `findings_and_evidence.findings_log.finding_id` | CL/CAR/FAR ID |
| Section no. | `findings_and_evidence.findings_log.section_no` | Section no. |
| Date | `findings_and_evidence.findings_log.date` | Date |
| Status | `findings_and_evidence.findings_log.status` | Status |
| Description of CL | `findings_and_evidence.findings_log.description` | Description of CL/CAR/FAR |
| Project developer response | `findings_and_evidence.findings_log.response` | Project developer response |
| Documentation provided by PD | `findings_and_evidence.findings_log.documentation` | Documentation provided by PD |
| VVB assessment | `findings_and_evidence.findings_log.vvb_assessment` | VVB assessment |
| CAR ID | `findings_and_evidence.findings_log.finding_id` | CL/CAR/FAR ID |
| Section no. | `findings_and_evidence.findings_log.section_no` | Section no. |
| Date | `findings_and_evidence.findings_log.date` | Date |
| Status | `findings_and_evidence.findings_log.status` | Status |
| Description of CAR | `findings_and_evidence.findings_log.description` | Description of CL/CAR/FAR |
| Project developer response | `findings_and_evidence.findings_log.response` | Project developer response |
| Documentation provided by PD | `findings_and_evidence.findings_log.documentation` | Documentation provided by PD |
| VVB assessment | `findings_and_evidence.findings_log.vvb_assessment` | VVB assessment |
| FAR ID | `findings_and_evidence.findings_log.finding_id` | CL/CAR/FAR ID |
| Section no. | `findings_and_evidence.findings_log.section_no` | Section no. |
| Date | `findings_and_evidence.findings_log.date` | Date |
| Status | `findings_and_evidence.findings_log.status` | Status |
| Description of FAR | `findings_and_evidence.findings_log.description` | Description of CL/CAR/FAR |
| Project developer response | `findings_and_evidence.findings_log.response` | Project developer response |
| Documentation provided by PD | `findings_and_evidence.findings_log.documentation` | Documentation provided by PD |
| VVB assessment | `findings_and_evidence.findings_log.vvb_assessment` | VVB assessment |
| FAR ID | `findings_and_evidence.findings_log.finding_id` | CL/CAR/FAR ID |
| Section no. | `findings_and_evidence.findings_log.section_no` | Section no. |
| Date | `findings_and_evidence.findings_log.date` | Date |
| Status | `findings_and_evidence.findings_log.status` | Status |
| Description of FAR | `findings_and_evidence.findings_log.description` | Description of CL/CAR/FAR |
| Project developer response | `findings_and_evidence.findings_log.response` | Project developer response |
| Documentation provided by PD | `findings_and_evidence.findings_log.documentation` | Documentation provided by PD |
| VVB assessment | `findings_and_evidence.findings_log.vvb_assessment` | VVB assessment |
| Version / Date / Description (and 1 more row of this table) | Left out | Revision history of the template. |
