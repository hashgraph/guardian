# Methodology Library

This folder contains one sub folder per standard body or contributor, each holding the Methodologies they provide. Each Methodology has a corresponding Policy (digital version of a Methodology, `.policy` file) and Schema (data definitions within a Policy).

Other top-level meta files:

- [.markdownlint-cli2.jsonc](<.markdownlint-cli2.jsonc>) - Markdown lint check configuration, also picked up by editor integrations; it extends the rules file below
- [.markdownlint-rules.jsonc](<.markdownlint-rules.jsonc>) - Markdown lint rules; the script that checks and fixes the Markdown files is described in [utils/methodology-library](<../utils/methodology-library/README.md>)
- [MANIFEST_SPEC.md](<MANIFEST_SPEC.md>) - specification of the `policy.yml` manifest that accompanies a policy
- [policy.schema.json](<policy.schema.json>) - JSON Schema used to validate the manifest
- [TAG_TAXONOMY.md](<TAG_TAXONOMY.md>) - allowed tags for the manifest

## Best practices

Guidelines for digitizing a Methodology as a Policy are summarized below.

Please also check the official documentation for [Methodology Digitalization Best Practices](https://guardian.hedera.com/methodology-digitalization/methodology-digitalization-best-practices) and the [Methodology Digitalization Handbook](https://guardian.hedera.com/methodology-digitalization/methodology-digitization-handbook).

### Designing the forms

1. **Follow the standard's templates.** Base every form on the standard's official documents, keeping their structure, wording and sections. Add custom fields only where the template allows them, typically for methodology-specific data.
2. **Use advisory text, not help text.** Give fields advisory text and use help text sparingly, since it creates extra fields and bloats the schema.
3. **Make main sections collapsible.** This lets the table of contents generate correctly.
4. **Use tables for data.** Treat each parameter as a table that project developers fill in or upload as a CSV.
5. **Let answers drive the calculation.** Conditional logic and repeatable links mean project developers only see and calculate what applies to their project.
6. **Block clear errors with validations.** For example, a form can't be submitted if the end date is earlier than the start date. This is configured at the policy level.
7. **Preset values where possible.** At the form (schema) level, set a read-only default value. At the policy level, a preset can fill fields that reference other VCs.

### Calculation, workflow and testing

1. **Use math blocks for all methodology calculations.** Combined with the table format, they keep the calculations visible and readable, so auditors can follow how the result is reached.
2. **Check results against a known reference.** When we test policies we reference a validated workbook's emission reductions.
3. **Let users resubmit when issues are flagged.** When an admin or VVB raises an issue, the developer should be allowed to correct those items without filling the whole form again.
4. **Enable Save draft in the policy configuration.** This allows project developers to pause and continue later.
5. **Display all calculation results in the correct section of the form.** This includes intermediate outputs and the final ERR results.
6. **Test manually in the UI, always.** Automated and offline checks are not enough. Someone must walk through the forms to review what only the interface shows, such as which fields appear, what is required, and how calculations behave. Start with the simplest project case, then add emission sources one at a time.

## Climate offsets/removals Policies

1. [African Clean Energy (ACE)](<African Clean Energy (ACE)/README.md>)
2. [Clean Development Mechanism (CDM)](<Clean Development Mechanism (CDM)/README.md>)
   - [CDM ACM0001](<Clean Development Mechanism (CDM)/CDM ACM0001/README.md>)
   - [CDM ACM0002](<Clean Development Mechanism (CDM)/CDM ACM0002/README.md>)
   - [CDM ACM0006](<Clean Development Mechanism (CDM)/CDM ACM0006/README.md>)
   - [CDM ACM0007](<Clean Development Mechanism (CDM)/CDM ACM0007/README.md>)
   - [CDM ACM0018](<Clean Development Mechanism (CDM)/CDM ACM0018/README.md>)
   - [CDM AMS-I.A](<Clean Development Mechanism (CDM)/CDM AMS-I.A/README.md>)
   - [CDM AMS-I.C](<Clean Development Mechanism (CDM)/CDM AMS-I.C/README.md>)
   - [CDM AMS-I.D](<Clean Development Mechanism (CDM)/CDM AMS-I.D/README.md>)
   - [CDM AMS-I.E](<Clean Development Mechanism (CDM)/CDM AMS-I.E/README.md>)
   - [CDM AMS-I.F](<Clean Development Mechanism (CDM)/CDM AMS-I.F/README.md>)
   - [CDM AMS-II.G](<Clean Development Mechanism (CDM)/CDM AMS-II.G/README.md>)
   - [CDM AMS-II.J](<Clean Development Mechanism (CDM)/CDM AMS-II.J/README.md>)
   - [CDM AMS-III.AR](<Clean Development Mechanism (CDM)/CDM AMS-III.AR/README.md>)
   - [CDM AMS-III.AV](<Clean Development Mechanism (CDM)/CDM AMS-III.AV/README.md>)
   - [CDM AMS-III.BB](<Clean Development Mechanism (CDM)/CDM AMS-III.BB/README.md>)
   - [CDM AMS-III.D](<Clean Development Mechanism (CDM)/CDM AMS-III.D/README.md>)
   - [CDM AMS-III.F](<Clean Development Mechanism (CDM)/CDM AMS-III.F/README.md>)
   - [CDM AMS-III.H](<Clean Development Mechanism (CDM)/CDM AMS-III.H/README.md>)
   - [CDM AR-ACM0003](<Clean Development Mechanism (CDM)/CDM AR-ACM0003/README.md>)
   - [Tools](<Clean Development Mechanism (CDM)/Tools/README.md>)
     - [AR Tool 03](<Clean Development Mechanism (CDM)/Tools/AR Tool 03/README.md>)
     - [AR Tool 04](<Clean Development Mechanism (CDM)/Tools/AR Tool 04/README.md>)
     - [Tool 01](<Clean Development Mechanism (CDM)/Tools/Tool 01/README.md>)
     - [Tool 02](<Clean Development Mechanism (CDM)/Tools/Tool 02/README.md>)
     - [Tool 03](<Clean Development Mechanism (CDM)/Tools/Tool 03/README.md>)
     - [Tool 04](<Clean Development Mechanism (CDM)/Tools/Tool 04/README.md>)
     - [Tool 05](<Clean Development Mechanism (CDM)/Tools/Tool 05/README.md>)
     - [Tool 06](<Clean Development Mechanism (CDM)/Tools/Tool 06/README.md>)
     - [Tool 07](<Clean Development Mechanism (CDM)/Tools/Tool 07/README.md>)
     - [Tool 08](<Clean Development Mechanism (CDM)/Tools/Tool 08/README.md>)
     - [Tool 09](<Clean Development Mechanism (CDM)/Tools/Tool 09/README.md>)
     - [Tool 10](<Clean Development Mechanism (CDM)/Tools/Tool 10/README.md>)
     - [Tool 11](<Clean Development Mechanism (CDM)/Tools/Tool 11/README.md>)
     - [Tool 12](<Clean Development Mechanism (CDM)/Tools/Tool 12/README.md>)
     - [Tool 13](<Clean Development Mechanism (CDM)/Tools/Tool 13/README.md>)
     - [Tool 14](<Clean Development Mechanism (CDM)/Tools/Tool 14/README.md>)
     - [Tool 16](<Clean Development Mechanism (CDM)/Tools/Tool 16/README.md>)
     - [Tool 19](<Clean Development Mechanism (CDM)/Tools/Tool 19/README.md>)
     - [Tool 21](<Clean Development Mechanism (CDM)/Tools/Tool 21/README.md>)
     - [Tool 22](<Clean Development Mechanism (CDM)/Tools/Tool 22/README.md>)
     - [Tool 30](<Clean Development Mechanism (CDM)/Tools/Tool 30/README.md>)
     - [Tool 32](<Clean Development Mechanism (CDM)/Tools/Tool 32/README.md>)
     - [Tool 33](<Clean Development Mechanism (CDM)/Tools/Tool 33/README.md>)
3. [Climate Action Reserve (CAR)](<Climate Action Reserve (CAR)/README.md>)
   - [US Landfill](<Climate Action Reserve (CAR)/US Landfill/README.md>)
4. [Dovu](<Dovu/README.md>)
   - [MMCM](<Dovu/MMCM/README.md>)
   - [MRV Policies](<Dovu/policies/README.md>)
     - [Agrecalc MRV](<Dovu/policies/Agrecalc MRV>)
     - [Agricultural soils of Western Australia MRV](<Dovu/policies/Agricultural soils of Western Australia MRV/README.md>)
     - [Carbon Space MRV](<Dovu/policies/Carbon Space MRV/README.md>)
     - [Cool Farm Tool MRV](<Dovu/policies/Cool Farm Tool MRV>)
     - [Document Templates](<Dovu/policies/Document Templates>) - shared `create-application` and `ecological-project` documents
     - [Geotree MRV](<Dovu/policies/Geotree MRV/README.md>)
     - [GHG Assessment Guideline Soil MRV](<Dovu/policies/GHG Assessment Guideline Soil MRV/README.md>)
     - [Grain Data Solution MRV](<Dovu/policies/Grain Data Solution MRV/README.md>)
     - [Microbial-Mineral Carbon Stabilization (MIMICS) MRV](<Dovu/policies/Microbial-Mineral Carbon Stabilization (MIMICS) MRV/README.md>)
     - [RothC MRV](<Dovu/policies/RothC MRV/README.md>)
     - [Soil Carbon Coalition MRV](<Dovu/policies/Soil Carbon Coalition MRV/README.md>)
5. [EUDR Precheck](<EUDR Precheck/README.md>)
6. [Global Carbon Council (GCC)](<Global Carbon Council (GCC)/README.md>)
   - [GCC - Amana](<Global Carbon Council (GCC)/GCC - Amana/README.md>)
   - [GCCM001](<Global Carbon Council (GCC)/GCCM001/README.md>)
7. [Gold Standard](<Gold Standard/README.md>)
   - [Clean Cooking](<Gold Standard/Clean Cooking>)
     - [Metered Energy Cooking](<Gold Standard/Clean Cooking/Metered Energy Cooking/README.md>)
       - [MECD v1.2](<Gold Standard/Clean Cooking/Metered Energy Cooking/MECD v1.2/README.md>)
       - [MECD v2.0](<Gold Standard/Clean Cooking/Metered Energy Cooking/MECD v2.0/README.md>)
     - [RECH v5.0](<Gold Standard/Clean Cooking/RECH v5.0/README.md>)
     - [TPDDTEC v3.1 (contributed by Global Carbon Registry)](<Gold Standard/Clean Cooking/TPDDTEC v3.1/README.md>)
     - [TPDDTEC v4.0](<Gold Standard/Clean Cooking/TPDDTEC v4.0>)
     - [TPDDTEC v5.0](<Gold Standard/Clean Cooking/TPDDTEC v5.0/README.md>)
   - [Emission Reductions from Safe Drinking Water v1.0](<Gold Standard/Emission Reductions from Safe Drinking Water v1.0/README.md>)
   - [Gold Standard Carbon Sequestration](<Gold Standard/Gold Standard Carbon Sequestration/README.md>)
   - [GoldStandard AR](<Gold Standard/GoldStandard AR/README.md>)
   - [Methane Emission Reduction by Adjusted Water Management Practice in Rice Cultivation](<Gold Standard/Methane Emission Reduction by Adjusted Water Management Practice in Rice Cultivation/README.md>)
   - [Tools](<Gold Standard/Tools/readme.md>)
     - [Tool 05 Downward Adjustment Factor](<Gold Standard/Tools/Tool 05 Downward Adjustment Factor/readme.md>)
     - [Tool 06 Common Practice Analysis](<Gold Standard/Tools/Tool 06 Common Practice Analysis/readme.md>)
     - [Tool 07 D-SMART](<Gold Standard/Tools/Tool 07 D-SMART/readme.md>)
8. [International Renewable Energy Certificate (iREC)](<International Renewable Energy Certificate (iREC)/README.md>)
   - [Policies](<International Renewable Energy Certificate (iREC)/Policies>)
   - [Schema](<International Renewable Energy Certificate (iREC)/Schema>)
9. [Living Income Price (LIP)](<Living Income Price (LIP)/README.md>)
10. [Other](<Other>)
    - [CET & CRU (Tymlez)](<Other/CET & CRU/Tymlez/README.md>)
    - [Improved CookStove](<Other/Improved CookStove/README.md>)
11. [Tolam Digitization of Analog Assets Policy](<Tolam Digitization of Analog Assets Policy/README.md>)
12. [Verified Farmer Payments](<Verified Farmer Payments/README.md>)
13. [Verified Premium Payments](<Verified Premium Payments/README.md>)
14. [Verra](<Verra/README.md>)
    - [Plastic Waste Reduction Standard (PWRM)](<Verra/Plastic Waste Reduction Standard (PWRM)/README.md>)
      - [PWRM0001](<Verra/Plastic Waste Reduction Standard (PWRM)/PWRM0001/README.md>)
      - [PWRM0002](<Verra/Plastic Waste Reduction Standard (PWRM)/PWRM0002/README.md>)
    - [Tools](<Verra/Tools/README.md>)
      - [VT0001](<Verra/Tools/VT0001/README.md>)
    - [Verified Carbon Standard (VCS)](<Verra/Verified Carbon Standard (VCS)/README.md>)
      - [VM0003](<Verra/Verified Carbon Standard (VCS)/VM0003/README.md>)
      - [VM0007](<Verra/Verified Carbon Standard (VCS)/VM0007/README.md>)
      - [VM0017](<Verra/Verified Carbon Standard (VCS)/VM0017/README.md>)
      - [VM0033](<Verra/Verified Carbon Standard (VCS)/VM0033/README.md>)
      - [VM0041](<Verra/Verified Carbon Standard (VCS)/VM0041/README.md>)
      - [VM0042](<Verra/Verified Carbon Standard (VCS)/VM0042/README.md>)
        - [VM0042 Discontinued](<Verra/Verified Carbon Standard (VCS)/VM0042/VM0042 Discontinued/README.md>)
        - [VM0042 V2.1](<Verra/Verified Carbon Standard (VCS)/VM0042/VM0042 V2.1/README.md>)
      - [VM0044](<Verra/Verified Carbon Standard (VCS)/VM0044/README.md>)
      - [VM0047 v1.0](<Verra/Verified Carbon Standard (VCS)/VM0047 v1.0/README.md>)
      - [VM0047 v1.1](<Verra/Verified Carbon Standard (VCS)/VM0047 v1.1/README.md>)
      - [VM0048](<Verra/Verified Carbon Standard (VCS)/VM0048/README.md>)
    - [VMR0006](<Verra/VMR0006/README.md>)

## Emission Policies

[Greenhouse Gas (GHG)](<Greenhouse Gas (GHG)/README.md>)

1. [GHG Protocol Corporate Standard v2](<Greenhouse Gas (GHG)/GHG Protocol Corporate Standard v2/README.md>)
2. [GHG Protocol Corporate Standard v3](<Greenhouse Gas (GHG)/GHG Protocol Corporate Standard v3/README.md>)
3. [GHG Protocol Product Standard (atma Cradle-to-Gate)](<Greenhouse Gas (GHG)/GHG Protocol Product Standard (atma Cradle-to-Gate)/README.md>)
4. [GHG Protocol Product Standard (atma Electricity)](<Greenhouse Gas (GHG)/GHG Protocol Product Standard (atma Electricity)/README.md>)
5. [Korean Fixed Combustion](<Greenhouse Gas (GHG)/Korean Fixed Combustion>)
6. [Korean Indirect Emissions (Electricity)](<Greenhouse Gas (GHG)/Korean Indirect Emissions (Electricity)>)
7. [Korean Indirect Emissions (Heat&Steam)](<Greenhouse Gas (GHG)/Korean Indirect Emissions (Heat&Steam)>)
8. [Korean Mineral Industry (Cement Production)](<Greenhouse Gas (GHG)/Korean Mineral Industry (Cement Production)>)
9. [Korean Mobile Combustion](<Greenhouse Gas (GHG)/Korean Mobile Combustion>)
10. [Korean Waste Disposal](<Greenhouse Gas (GHG)/Korean Waste Disposal>)
11. [Remote Work Policy (Scope 3)](<Greenhouse Gas (GHG)/Remote Work Policy (Scope 3)/README.md>)

Also see CET & CRU (Tymlez) under [Other](<Other>) and US Landfill under [Climate Action Reserve (CAR)](<Climate Action Reserve (CAR)/README.md>).

## Work In Progress

[Work In Progress](<Work In Progress/README.md>)

1. [Deloitte ESI Mangrove](<Work In Progress/Deloitte ESI Mangrove/README.md>)
2. [hydropower-mrv](<Work In Progress/hydropower-mrv/README.md>)

## Modules

[Modules](<Modules/README.md>) - reusable policy modules:

- [Registration Module](<Modules/Registration Module (1677851599.493646003).module>)

## DLT Earth Methodology Bounty Programme

[DLT Earth Methodology Bounty Programme](<DLT Earth Methodology Bounty Programme/README.md>)

- [BCarbon](<DLT Earth Methodology Bounty Programme/BCarbon/README.md>)
  - [Soil Protocol 3.0](<DLT Earth Methodology Bounty Programme/BCarbon/Soil Protocol 3.0/README.md>)
- [Gold Standard](<DLT Earth Methodology Bounty Programme/Gold Standard/README.md>)
  - [Animal manure management and biogas use for thermal energy generation (AWMS) v.2.0](<DLT Earth Methodology Bounty Programme/Gold Standard/Animal manure management and biogas use for thermal energy generation (AWMS) v.2.0/README.md>)
  - [Comprehensive Lowered Emission Assessment and Reporting (CLEAR) Methodology for Cooking Energy Transitions](<DLT Earth Methodology Bounty Programme/Gold Standard/Comprehensive Lowered Emission Assessment and Reporting (CLEAR) Methodology for Cooking Energy Transitions/README.md>)
    - [Candidate 1](<DLT Earth Methodology Bounty Programme/Gold Standard/Comprehensive Lowered Emission Assessment and Reporting (CLEAR) Methodology for Cooking Energy Transitions/Candidate 1/readme.md>)
  - [Emission Reductions from Safe Drinking Water Supply](<DLT Earth Methodology Bounty Programme/Gold Standard/Emission Reductions from Safe Drinking Water Supply/README.md>)
    - [Candidate 1](<DLT Earth Methodology Bounty Programme/Gold Standard/Emission Reductions from Safe Drinking Water Supply/Candidate 1/Gold Standard Methodology – Emission Reductions from Safe Drinking Water V2.0/README.md>)
  - [Methodology for Metered & Measured Energy Cooking Devices 2.0](<DLT Earth Methodology Bounty Programme/Gold Standard/Methodology for Metered & Measured Energy Cooking Devices 2.0/README.md>)
  - [Simplified Methodology for Clean and Efficient Cookstoves (SMEC) 4.0](<DLT Earth Methodology Bounty Programme/Gold Standard/Simplified Methodology for Clean and Efficient Cookstoves (SMEC) 4.0/README.md>)
    - [Candidate 1](<DLT Earth Methodology Bounty Programme/Gold Standard/Simplified Methodology for Clean and Efficient Cookstoves (SMEC) 4.0/Candidate 1/readme.md>)
    - [Candidate 2](<DLT Earth Methodology Bounty Programme/Gold Standard/Simplified Methodology for Clean and Efficient Cookstoves (SMEC) 4.0/Candidate 2/README.md>)
- [Verra](<DLT Earth Methodology Bounty Programme/Verra/README.md>)
  - [ACM0010 GHG emission reductions from manure management systems](<DLT Earth Methodology Bounty Programme/Verra/ACM0010 GHG emission reductions from manure management systems/README.md>)
    - [Candidate 1](<DLT Earth Methodology Bounty Programme/Verra/ACM0010 GHG emission reductions from manure management systems/Candidate 1/README.md>)
  - [ACM0014 Treatment of wastewater](<DLT Earth Methodology Bounty Programme/Verra/ACM0014 Treatment of wastewater/README.md>)
    - [Candidate 1](<DLT Earth Methodology Bounty Programme/Verra/ACM0014 Treatment of wastewater/Candidate 1>)
  - [AMS-III.AV Low greenhouse gas emitting safe drinking water production systems](<DLT Earth Methodology Bounty Programme/Verra/AMS-III.AV Low greenhouse gas emitting safe drinking water production systems/README.md>)
    - [Candidate 1](<DLT Earth Methodology Bounty Programme/Verra/AMS-III.AV Low greenhouse gas emitting safe drinking water production systems/Candidate 1/README.md>)
  - [VM0010 Methodology for Improved Forest Management: Conversion from Logged to Protected Forest v1.4](<DLT Earth Methodology Bounty Programme/Verra/VM0010 Methodology for Improved Forest Management: Conversion from Logged to Protected Forest v1.4/README.md>)
    - [Candidate 1](<DLT Earth Methodology Bounty Programme/Verra/VM0010 Methodology for Improved Forest Management: Conversion from Logged to Protected Forest v1.4/Candidate 1/README-slice.md>)
  - [VM0032 Methodology for the Adoption of Sustainable Grasslands through Adjustment of Fire and Grazing v1.0](<DLT Earth Methodology Bounty Programme/Verra/VM0032 Methodology for the Adoption of Sustainable Grasslands through Adjustment of Fire and Grazing v1.0/README.md>)
  - [VM0046 Methodology for Reducing Food Loss and Waste v1.0](<DLT Earth Methodology Bounty Programme/Verra/VM0046 Methodology for Reducing Food Loss and Waste v1.0/README.md>)
  - [VM0047 Afforestation, Reforestation, and Revegetation v1.1](<DLT Earth Methodology Bounty Programme/Verra/VM0047 Afforestation, Reforestation, and Revegetation v1.1/README.md>)
  - [VMR0017 Grid-connected electricity generation from renewable sources (ACM0002 Revision) v1.0](<DLT Earth Methodology Bounty Programme/Verra/VMR0017 Grid-connected electricity generation from renewable sources (ACM0002 Revision) v1.0/README.md>)
    - [Candidate 1](<DLT Earth Methodology Bounty Programme/Verra/VMR0017 Grid-connected electricity generation from renewable sources (ACM0002 Revision) v1.0/Candidate 1/Readme.md>)

## Community Contributions

[Community Contributions](<Community Contributions/README.md>)

### [2024 Hackathon](<Community Contributions/2024-Hackathon/README.md>)

1. [Agrify Regenerative Agriculture Methodology](<Community Contributions/2024-Hackathon/Agrify Regenerative Agriculture Methodology/README.md>)
2. [AM0124 -Hydrogen Production from Electrolysis of water](<Community Contributions/2024-Hackathon/AM0124 -Hydrogen Production from Electrolysis of water/README.md>)
3. [AMS-3.C - Emission reduction by electric and hybrid vehicles](<Community Contributions/2024-Hackathon/AMS-3.C - Emission reduction by electric and hybrid vehicles/README.md>)
4. [AMS-3.Z](<Community Contributions/2024-Hackathon/AMS-3.Z/README.md>)
5. [Carbon Forward Issuance Based on the Verra VM0047 Methodology](<Community Contributions/2024-Hackathon/Carbon Forward Issuance Based on the Verra VM0047 Methodology/README.md>)
6. [CDM ACM0014](<Community Contributions/2024-Hackathon/CDM ACM0014/README.md>)
7. [Chain Assurance](<Community Contributions/2024-Hackathon/Chain Assurance/README.md>)
8. [Eco-Trace](<Community Contributions/2024-Hackathon/Eco-Trace>)
9. [EcoRegenPolicy](<Community Contributions/2024-Hackathon/EcoRegenPolicy/README.md>)
10. [ESG verifier](<Community Contributions/2024-Hackathon/ESG verifier/README.md>)
11. [Food-Loss-Waste-International-Policy](<Community Contributions/2024-Hackathon/Food-Loss-Waste-International-Policy/README.md>)
12. [GF0001](<Community Contributions/2024-Hackathon/GF0001/README.md>)
13. [Greentrace](<Community Contributions/2024-Hackathon/Greentrace/README.md>)
14. [IWCSH](<Community Contributions/2024-Hackathon/IWCSH/README.md>)
15. [MCE-R01](<Community Contributions/2024-Hackathon/MCE-R01/README.md>)
16. [Puro.earth Biochar](<Community Contributions/2024-Hackathon/Puro.earth Biochar/README.md>)
17. [SaniChain](<Community Contributions/2024-Hackathon/SaniChain/README.md>)
18. [SDVM001 - Improved Cookstoves (ICS)](<Community Contributions/2024-Hackathon/SDVM001 - Improved Cookstoves (ICS)/README.md>)
19. [Sector-Specific-Food-Loss-Waste-GHG-Reduction-Policy](<Community Contributions/2024-Hackathon/Sector-Specific-Food-Loss-Waste-GHG-Reduction-Policy/README.md>)
20. [solar_positive_household_policy](<Community Contributions/2024-Hackathon/solar_positive_household_policy/README.md>)
21. [UNFCCC_ACM0007](<Community Contributions/2024-Hackathon/UNFCCC_ACM0007/README.md>)
22. [UrbanO2asis-main](<Community Contributions/2024-Hackathon/UrbanO2asis-main/README.md>)
23. [Verra SDVista](<Community Contributions/2024-Hackathon/Verra SDVista/README.md>)
24. [VM0015](<Community Contributions/2024-Hackathon/VM0015/README.md>)
25. [VM0019](<Community Contributions/2024-Hackathon/VM0019/README.md>)
26. [VM0038](<Community Contributions/2024-Hackathon/VM0038/README.md>)
27. [VM0038_by_pbkompasz](<Community Contributions/2024-Hackathon/VM0038_by_pbkompasz/README.md>)
28. [VM0048](<Community Contributions/2024-Hackathon/VM0048/README.md>)
29. [ZEV](<Community Contributions/2024-Hackathon/ZEV/README.md>)

### [2025 Hackathon](<Community Contributions/2025-Hackathon/README.md>)

1. [Earthrectify - Carbon Sequestration](<Community Contributions/2025-Hackathon/Earthrectify - Carbon Sequestration/README.md>)
2. [Nature-Backers-Indexer](<Community Contributions/2025-Hackathon/Nature-Backers-Indexer/README.md>)

### [2026 Hackathon](<Community Contributions/2026-Hackathon/README.md>)

1. [Eggologic](<Community Contributions/2026-Hackathon/Eggologic>)

## Tutorials

[Tutorials](<Tutorials>)

1. [Hello-World](<Tutorials/Hello-World>)
