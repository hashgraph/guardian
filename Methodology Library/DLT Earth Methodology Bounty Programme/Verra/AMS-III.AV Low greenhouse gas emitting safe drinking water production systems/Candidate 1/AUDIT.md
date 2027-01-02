# VMR0015 Rigorous Audit & Issue #7707 Compliance Matrix

Standards-grade compliance audit for the VMR0015 Safe Drinking Water dMRV policy pair (`VMR0015_v4.2.2_VCS-v5.0A.policy` and `VMR0015_v4.2.3_VCS-v5.0B.policy`) against GitHub issue [#7707](https://github.com/hashgraph/guardian/issues/7707) and Verra VMR0015 v1.0 / CDM AMS-III.AV v09.0 / TOOL30 v04.0 / TOOL03 / VT0010 v1.1 / VT0008 / CDM Sampling Standard.

## Final Published Testnet Pair (Hedera Testnet — Guardian 3.8.1)

| Variant | Applicability | Policy Version | Policy ID | Topic ID | Instance Topic ID | Message ID | Token ID (NFT) | Mirror-Node Supply | PP `0.0.12099949` Balance |
|---|---|---|---|---|---|---|---|---:|---:|
| **VCS v5.0A** | Project start date `< 2027-07-01` | `4.2.2` | `6b38e1c8aac1fe9952e949c1` | [`0.0.12135486`](https://hashscan.io/testnet/topic/0.0.12135486) | [`0.0.12135496`](https://hashscan.io/testnet/topic/0.0.12135496) | `1798889956.187494157` | [`0.0.12135495`](https://hashscan.io/testnet/token/0.0.12135495) | `793` | `793` |
| **VCS v5.0B** | Project start date `>= 2027-07-01` | `4.2.3` | `6b38e4daaac1fe9952e96032` | [`0.0.12135597`](https://hashscan.io/testnet/topic/0.0.12135597) | [`0.0.12135605`](https://hashscan.io/testnet/topic/0.0.12135605) | `1798890738.192749104` | [`0.0.12135604`](https://hashscan.io/testnet/token/0.0.12135604) | `793` | `793` |

- **Standard Registry account:** `0.0.12046651`
- **Project Proponent account:** `0.0.12099949` (holds `83` ex-post Charcoal VCUs + `710` VCS 5771 VCUs = `793` NFTs on BOTH `0.0.12135495` and `0.0.12135604`)
- **Token standard:** `NON_FUNGIBLE_UNIQUE` (`VCU VMR0015`, symbol `VCU`)

## Issue #7707 Compliance Matrix (18 / 18 Met)

| # | Severity | Requirement | Status | Live Evidence (Guardian 3.8.1 Dry-Run & Testnet) |
|---:|---|---|---|---|
| 1 | Blocker | Non-fossil biomass without section 9.2 fNRB determination must enforce `fNRB = 0` and flag | **Met** | Verified live on both `4.2.2` and `4.2.3`: Year-1 charcoal without s9.2 determination yields `BE = 84.8514194352`, `PE = 5.666666667`, `ER = 79.184752769` (not `397.569499272`); matching TOOL33 `0.62` yields `BE = 278.736628934`, `ER = 273.069962267`. |
| 2 | Blocker | Single clean version pair, zero stale folders or dead references | **Met** | `policy/` contains strictly `VMR0015_v4.2.2_VCS-v5.0A.policy` and `VMR0015_v4.2.3_VCS-v5.0B.policy`. Zero stale folders (`reference/`, `tools/`, `v3.2_fNRB_input_checks/` absent). |
| 3 | Blocker | Revise path for rejected PD, MR, Validation Report, and Verification Report | **Met** | Revise forms (`pp_project_description_revise`, `pp_monitoring_report_revise`, `vb_validation_report_revise`, `vb_verification_report_revise`) preserve values, bypass self-duplicate ID check, and re-run `pp_project_description_input_check` and VVB ID checks. |
| 4 | Major | Draft save (`DraftEvent`) on PD, MR, and Validation Report without locking ERR/VCU | **Met** | `DraftEvent` configured on PD, MR, and Validation Report; intentionally omitted on Verification Report and VCU Request. |
| 5 | Major | Valid `policy.yml` manifest | **Met** | `policy.yml` present at folder root with `version: 4.2.2`, `guardian_version_min: 3.8.1`, official Verra/CDM methodology links, and valid taxonomy tags. |
| 6 | Major | 1 July 2027 (`2027-07-01`) cutover enforced at runtime and across all docs | **Met** | Runtime guard in `pp_project_description_input_check` (runs on initial submit and revision): `4.2.2` (v5.0A) rejects `projectStartDate = 2027-07-01` (`pdSaved: false, errSaved: false`); `4.2.3` (v5.0B) rejects `startDate = 2027-06-30` (`pdSaved: false, errSaved: false`). Zero `Jan 2027` references remain. |
| 7 | Major | Verra template sections nested in PD/MR and blocked when empty without justification | **Met** | 12 official Verra VCS v5.0 templates in `verra-templates/`; 11 `requestVcDocumentBlock` forms (zero standalone section documents); section-completeness guards block empty sections across PD, MR, Validation, and Verification. |
| 8 | Major | PD Section 3.5.1 Regulatory Surplus has all 3 selections | **Met** | All 3 selections (`lawOrRegulatory`, `highIncomeCountry`, `systematicallyEnforced`) present in both v5.0A and v5.0B schemas and verified in `docs/ui/`. |
| 9 | Major | Quantification results written back to PD (4.1, 4.2, 4.5.2) and MR (5.1–5.5) | **Met** | `pp_pd_results_writeback` and `pp_mr_results_writeback` write calculated baseline, project, leakage, and vintage summary rows back onto PD/MR in schema-declared types. |
| 10 | Major | Methodology equations declared in `mathBlock` formulas with zero JS calculation fallback | **Met** | 58 declared formulas in PD `mathBlock` and 63 in MR `mathBlock` across 5 formula groups each; `FX`, `SV`, `keepDeclared`, and `declaredTotal` throw on any missing, non-finite, or mismatched declared output. |
| 11 | Major | Sampling `n` and attained precision derived from sampled records | **Met** | Monitoring calculation derives `n` from `functionalityChecks` and registered PD `baselineSurvey` rows and evaluates `fnAttPrec`; confirmed live when missing baseline-survey rows zeroed section credit with explicit `dataQualityFlags`. |
| 12 | Major | Registry listing step before VVB validation | **Met** | `admin_pp_pd_list_guard` enforces `Listed` status before VVB visibility; `admin_pp_pd_register_check` blocks registration until a Registry-approved Positive Validation Report (`validationConclusionText == "Validated"`) exists. |
| 13 | Major | CSV uploadable table fields for repeated record lists | **Met** | 21 Guardian `customType: table` fields across both policy files for water quantity, functionality checks, sampling, fuels, devices, grid loads, and baseline survey rows. |
| 14 | Major | Screenshots, demo videos, and schema documentation | **Met** | 90 UI evidence artifacts in `docs/ui/` (including `walkthrough.mp4` and `vmr0015-testnet-walkthrough.mp4`), plus `README.md`, `docs/FORM_FILLING_GUIDE.md`, `docs/BEST_PRACTICES.md`, and `docs/SUBCALCULATIONS.md`. |
| 15 | Major | End-to-end UI and API walkthrough evidence | **Met** | Dry-run records in `evidence/`, 90 screenshots/videos in `docs/ui/`, and live Hedera testnet execution verified on mirror node (`793/793` NFTs on both `4.2.2` and `4.2.3`). |
| 16 | Minor | Invalid inputs blocked before save, including crediting-period date order | **Met** | `pp_project_description_input_check` and `pp_monitoring_report_input_check` run before save and reject inverted crediting/monitoring dates, out-of-range parameters, duplicate IDs, and overlapping monitoring periods. |
| 17 | Minor | Zero unused schemas; clean policy name, version, and tag | **Met** | `743 / 743` schemas used in `4.2.2` (0 unused); `668 / 668` schemas used in `4.2.3` (0 unused); clean tags `VMR0015-v4.2.2-v5.0A` and `VMR0015-v4.2.3-v5.0B`. |
| 18 | Minor | Advisory text and collapsible MR sections | **Met** | 988 `advisoryText` fields across schemas and 9 collapsible root sections on Monitoring Report. |

All four contributor questions on issue #7707 are answered in full in [ANSWERS.md](ANSWERS.md).

## Side-by-Side Methodology Comparison (Zero JS Fallback)

| Source Paragraph / Equation | Declared `mathBlock` Formula | Live Guardian 3.8.1 Dry-Run Result (`4.2.2` & `4.2.3`) |
|---|---|---|
| VMR0015 v1.0 Eq.(1) — Baseline emissions `BE_y` with `Adj_LE` | `fnBE` / `creditedBE` | Year-1 Charcoal (`fNRB=0`): `84.8514194352`; Ex-post: `89.3083518876`; `fNRB=0.62`: `278.736628934`; Multi-section: `289.022298134`; Fossil LPG: `119.621006208`; VCS 5771: `710.949788145` |
| VMR0015 v1.0 s9.2 & TOOL30 v04.0 — `fNRB` (Option 1 / Option 2 `x 0.74` / Option 3 TOOL33 / fossil `1` / missing `0`) | `fnFNRB2` / `fnFNRB` | Missing determination -> `0` enforced; TOOL30 `0.6789 x 0.74 = 0.502386` (VCS 5771); TOOL33 `0.62` -> `278.736628934`; Fossil LPG -> `1.0` |
| VMR0015 v1.0 s8.1 footnote 3 — Usage-weighted `eta_wb` | `fnEtaWB` | Weekly-boil usage-weighted average across households; `0.15` (`SEC = 2383.2 kJ/L`) and `0.10` (`SEC = 3574.8 kJ/L`) |
| AMS-III.AV v09.0 Eq.(5) — Specific energy consumption `SEC` | `eqSEC` / `fnSEC5` | `357.48 / 0.15 = 2383.2 kJ/L`; `357.48 / 0.10 = 3574.8 kJ/L` |
| AMS-III.AV v09.0 Eq.(2)-(3) — `Q_PW,y` (Opt 1, Opt 2.1, Opt 2.2 with `5.5 L/p/d` cap) | `fnQ21` / `fnQ22` / `fnCap` / `fnQPWpp` | Opt 1 `1,000,000 L` / `999,900 L` / `3,185,064.5 L` (VCS 5771); Opt 2.2 capped at `5.5 L/person/day` |
| TOOL03 Eq.(1), (4) & VT0010 v1.1 Eq.(5)-(9) — Project emissions `PE_y` | `eqPEFF` / `fnPEFFB` / `eqPEEC` / `projectPE` | Reference case `PE = 5.666666667 tCO2e`; VCS 5771 `PE = 0 tCO2e` |
| VMR0015 v1.0 — Net emission reductions `ER_y = BE_y - PE_y` | `emissionReduction` | Year-1 `79.184752769`; Ex-post `83.641685221` (mint `83`); `fNRB=0.62` `273.069962267`; Multi-section `283.355631468`; Fossil LPG `113.954339541`; VCS 5771 `710.949788145` (mint `710`) |
| CDM Sampling Standard Eq.(1) — Required `n` and attained precision | `fnSampN` / `fnAttPrec` | Derived from sampled records; fails closed when sample size is insufficient |

## Live Runtime Gates Verified on Both `4.2.2` (v5.0A) and `4.2.3` (v5.0B)

| Gate | Test Performed | Observed Outcome (`4.2.2` & `4.2.3`) |
|---|---|---|
| **Start-Date Cutover Guard** | Submit PD with `2027-07-01` on v5.0A (`4.2.2`) and `2027-06-30` on v5.0B (`4.2.3`) | Rejected before save (`pdSaved: false, errSaved: false`) |
| **Positive Validation Gate** | Attempt SR registration after VVB PD approval but before Positive Validation Report | Blocked (status remained `Third-party verifier approved`); reached `Registered` only after Positive Validation Report approval |
| **Overlap & Duplicate MR Rejection** | Submit overlapping MR (`2028-01-01..2028-12-31`) and duplicate MR ID | Both rejected before save; ex-post ERR count unchanged; mint gate `0` |
| **Positive Verification Gate** | Attempt VCU issuance before Positive Verification Report approval | Blocked (`mintedVpsBeforeVerification: 0`); issued only after Positive Verification Report approval |
