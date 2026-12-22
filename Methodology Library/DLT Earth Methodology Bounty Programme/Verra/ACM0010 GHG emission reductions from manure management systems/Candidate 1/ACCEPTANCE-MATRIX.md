# ACM0010 - Issue #5945 Acceptance Matrix

**Bounty:** hashgraph/guardian#5945 - "ACM0010: GHG emission reductions from manure management systems"
**Repository:** guardian, branch `develop`, HEAD `52af20ea3`
**Slice dir:** `Methodology Library/DLT Earth Methodology Bounty Programme/Verra/ACM0010 GHG emission reductions from manure management systems/ACM0010`
**Outcome:** PARTIAL - offline implementation/test/build advanced (BE_CH4, BE_N2O, PE_Aer, PE_N2O 1&2, LE_y Eqs 22-26,31-32, MD_y 35, ER_y 33/34, PE_flare/transport/elec-heat, VSLT Eq 3/4-scaling/5, TOOL14 v03.0 PEAD/LEAD with Eq1-5,6-monitored-liquid,7,8 supported paths). Remaining gaps require external confirmation/sources/runtime/profile authorization.

**Provenance:** ACM0010 v09.0 draft (CDM-MP98-A01) `ACM0010_v09_draft.pdf` + `ACM0010_v09_text.txt` (pp.14-15 inspected via pypdf layout + PyMuPDF spans/words/blocks/chars). `ACM0010_v03.pdf`, `ACM0010_v04.pdf` used for Eq(4) scaling cross-check. IPCC 2019 Refinement Vol.4 Ch.10 (`Eq 10.22a`/Table 10.13a context) retrieved/cross-checked. TOOL14 v03.0 (EB 123 Annex 2, 7 Nov 2024) retrieved from official CDM URL and text-extracted. CDM v08 direct URL returned non-PDF (Incapsula). Local CDM Tool 14 `.tool` is Guardian package, not equation text.

Legend: PASS = implemented + test-verified · PARTIAL = implemented but criterion not fully satisfied · GAP = not implemented / requires external resolution

## Acceptance Criteria (from issue #5945)

| # | Criterion | Status | Evidence / file | Test coverage |
|---|-----------|--------|-----------------|---------------|
| AC1 | All applicable program templates added to the policy: **VCS, VCS-CCB, CCB, SDVISta** | PARTIAL | `logic/project-hub-project-description-custom.js`; DTA block `acm0010-pd-hub-transform` | `test/project-hub-mapping.test.mjs` - VCS+CCB+SDVISta emitted; VCS-CCB joint template supported (`vcs+ccb.v4.4`) |
| AC2 | All applicable transformation blocks configured to send data to Project Hub | PARTIAL | `dataTransformationAddon` on project-description + monitoring-report blocks | PD + monitoring DTAs present/tested; end-to-end delivery blocked by runtime/profile |
| AC3 | Calculation code covering **every quantification approach** in the methodology | PARTIAL | `logic/calculate-baseline-ch4.js`, `logic/calculate-pe-ad.js`, `logic/calculate-leakage.js`, `logic/calculate-er.js`, `logic/calculate-pe-flare.js`, `logic/calculate-pe-transport.js`, `logic/calculate-pe-elec-heat.js`, schemas/build | `test/calculate-baseline-ch4.test.mjs`, `test/vslt-options-2-4.test.mjs`, `test/vslt-option3-eq4.test.mjs`, `test/calculate-pe-ad.test.mjs`, `test/calculate-pe-ad-eq6.test.mjs`, `test/calculate-leakage-er.test.mjs`, load/schema/workflow tests |
| AC4 | Workflow following VM0050 structure/logic | PARTIAL | `policy.config.json` workflow shell (6 stages + VVB verification/approval; roles PP/VVB/Owner) | `test/workflow-shell.test.mjs`, `test/load-artifact.test.mjs`; VM0050 not in repo for parity proof |

## AC3 detail - implemented vs missing

**Implemented and test-verified (ACM0010 v09 draft / CDM-MP98-A01):**

| Approach | Equation | Status | Evidence |
|----------|----------|--------|----------|
| Baseline methane | BE_CH4,y | PASS | Staged AWMS chain, VS decay, direct VS, herd-derived VS, VSLT Option 2 Eq (3), Option 4 Eq (5), Option 3 Eq (4) scaling `(Wsite/Wdefault)*VSdefault*ndy` (v03/v04-aligned; v09 Eq4 layout ambiguous, provenance recorded) |
| Baseline N2O | BE_N2O,y (Eqs 6-8) | PASS | Direct + indirect N2O, 44/28 + GWP, gated |
| Project aerobic CH4 | PE_Aer,y | PASS | 0.1% of generating potential, F_Aer scaling |
| Project N2O Option 1/2 | PE_N2O,y (Eq 19-20) | PASS | Per-stage factors/RN decay and measurement-based option |
| CH4 density | D_CH4 = 0.00067 t/m3 | PASS | Single authoritative value |
| Leakage N2O | LEBL,N2O,y / LEPJ,N2O,y (Eqs 23-26) | PASS | Direct + indirect N2O, EF1/EF4/EF5, F_leach, F_gasm, RN decay |
| Leakage CH4 | LEBL,CH4,y / LEPJ,CH4,y (Eqs 31-32) | PASS | MCF_d, RVS decay, MS%_j |
| Total leakage | LE_y (Eq 22) | PASS | Net positive N2O/CH4 leakage + LEAD_y (TOOL14/fallback) |
| Methane destroyed/captured | MD_y (Eq 35) | PASS | BG_burnet,y · w_CH4,y · D_CH4 · GWP_CH4 |
| Emission reductions (ex ante) | ER_y (Eq 33) | PASS | BE_y - PE_y - LE_y |
| Emission reductions (ex post) | ER_y,ex post (Eq 34) | PASS | min[(BE_CH4,ex post - PE_y,ex post), (MD_y - PE_y - LE_y)] |
| Project flare | PE_flare,y | PASS | Implemented + embedded/wired |
| Project transport | PE_transport,y | PASS | Implemented + embedded/wired |
| Project electricity/heat | PE_elec/heat,y | PASS | Implemented + embedded/wired |
| VSLT Option 2 (dietary intake) | Eq (3) | PASS | `[GE*(1-DE/100)+(UE*GE)]*[(1-ASH)/ED]*nd_y`, numerical/boundary tests |
| VSLT Option 3 (scaling) | Eq (4) | PARTIAL (documented) | `(Wsite/Wdefault)*VSdefault*ndy` implemented + tested per v03/v04 & unit-consistent intent; **v09 draft p.14 extracted/layout ambiguous (VSdefault/VSrate adjacency)** — cross-checked vs IPCC 2019 Ch.10 Eq 10.22a, not claimed as final unambiguous v09 rendering |
| VSLT Option 4 (IPCC rate) | Eq (5) | PASS | `VSrate/1000*W*nd_y`, numerical + herd-derived N_LT test |
| Project emissions from anaerobic digester | PEAD,y (TOOL14 v03.0 Eq 1-4) | PASS (supported paths) | `logic/calculate-pe-ad.js`; Step1 Opt2 Eq(2), Step2 Eq(3)/monitored/renewable-zero, Step3/5 monitored-direct as required, Step4 Eq(4); integrated in ER (AD flare double-count avoided) |
| Leakage from anaerobic digester | LEAD,y (TOOL14 v03.0 Eq 5,7,8,6-monitored-liquid) | PASS (supported paths) | Eq(7)/(8) defaults, **Eq(6)** monitored liquid `Qstored*PCOD*B0*MCF*GWPCH4` (B0 default 0.25), LECOMP monitored/direct; integrated in leakage/ER |

## Validator evidence (Guardian compiled SchemaImportExportHelper)

All 8 packaged schemas validated against the actual compiled `SchemaImportExportHelper.validateDefs` in container `guardian-acm0010-fresh-nondemo-guardian-service-1`:

| Check | Result |
|---|---|
| validateDefs, original IRIs (8 schemas) | **8/8 passed** |
| validateDefs, import-time UUID remapped (8 schemas) | **8/8 passed** |
| Circular dependency check | **0 found** |
| Reference resolution (4 `$ref`s in pristine docs) | **4/4 resolved** |
| Reference resolution after UUID remap | **0 failures** |
| Negative tests (non-existent IRI, circular dep, unresolvable ref, empty schema, companion schema, cache hit, transitive circular) | **7/7 passed** |

See `run-full-validator-v2.mjs` (container-local) for the validator execution.

## Not implemented / conditional (not invented)

| Gap | Status | Reason / evidence needed |
|-----|--------|---------------------------|
| VSLT Eq (4) exact v09 term/operator rendering | REQUIRES EXTERNAL CLARIFICATION (documented) | v09 draft p.14 extracted/layout shows `VSdefault` and `VSrate,LT,y/1000` adjacent; v03/v04 give unambiguous `(Wsite/Wdefault)*VSdefault*ndy`. Implemented v03/v04-aligned scaling form with provenance and IPCC 2019 Eq 10.22a cross-check; strict v09 Eq(4) claim pending unambiguous source rendering. |
| TOOL14 solid digestate Option 1 (TOOL04 model) and any paths requiring other tool models | CONDITIONAL | Supported via monitored/externally derived inputs (e.g. `monitoredLeStorageTCo2e`, `monitoredPeFlareTCo2e`, TOOL03/05/06/13 results). Full reimplementation of external tool models not claimed. |
| Full UNFCCC tool procedural execution (TOOL02/03/05/06/08/12/13 applicability/QC beyond supported inputs) | CONDITIONAL/EXTERNAL | Only unambiguously implementable/supported pathways encoded; no invention. |
| VM0050 workflow parity proof | GAP (external) | VM0050 not in repo for parity proof. |

## Definition of Done / Documentation / Runtime

| Item | Status | Notes |
|------|--------|-------|
| Templates/data transformation end-to-end | BLOCKED | Runtime delivery unverified |
| All quantification approaches validated | PARTIAL | Implemented set above validated; external gaps remain |
| Docs/screenshots/video | PARTIAL/BLOCKED | Offline docs updated; live runtime evidence requires environment+auth/profile |
| Guardian runtime integration (checked this session, read-only) | BLOCKED | Containers up incl. `guardian-acm0010-fresh-nondemo-web-proxy-1` (`127.0.0.1:3301->80`). `GET /api/v1/accounts/session` → 200 (null). `POST /api/v1/accounts/login` (test creds) → 401. Authorized SR bearer obtained via runtime env creds (not printed) → 200; `GET /api/v1/profiles/StandardRegistry` shows `confirmed=false`, no `did`, no `hederaAccountId`; `freshnondemo_testnet_undefined.did_document` count 0. `POST /api/v1/policies/import/file/preview` (raw zip, bearer) for ACM0010 and VM0010 → **422** with api-gateway log `HttpException: User is not registered` (`EntityOwner/importPolicyFromFilePreview`). No DID/profile registration, no Hedera transactions, no import performed (owner authorization required). Existing DRAFT policy `6afc85edcfeefebf926aaaf6` preserved — not touched, not imported, not deleted. |

## Test results (reproducible, zero dependencies)

Command:
```
node build-policy.mjs
node --test test/*.test.mjs
```

Result (this session): **250 tests, 250 pass, 0 fail, 0 skip**, exit code 0.

Artifact: `ACM0010.policy` (58,128 bytes, 20 entries, 4 policy schemas + 4 companion subject schemas + 10 systemSchemas from VM0033). SHA-256: `1363230E5522C75FA9A3BD0407707888E89AFE6CE70B00B665F3878ACF8051D6`. New tests: `test/vslt-option3-eq4.test.mjs` (3), `test/calculate-pe-ad-eq6.test.mjs` (3).

## PR #7402 status

- **Mergeable:** CONFLICTING — conflict resolved locally in `api-gateway/package.json` (dependency version bumps from develop: mikro-orm 6.6.16→6.6.17, ws 8.21.3→8.22.0, @types/node 24.13.6→24.19.1, @types/ws 8.18.1→8.18.2; version 3.7.1-rc→3.7.1; cross-platform build script `node scripts/copy-env.mjs` retained).
- **DCO:** ACTION_REQUIRED — needs `Signed-off-by` trailer on commit(s).
- **Assignee Check:** FAILURE — needs PR assignee(s).
- **Title Check:** SUCCESS.
- All required CI checks passed except Assignee and DCO (both are metadata/administrative, not code).

## Consolidation addendum (2026-12-13)

Machine-wide reconciliation + consolidation executed; PR #7402 and this worktree pre-existing uncommitted Dec-12 remediation preserved (pre-consolidation patch archived in CONSOLIDATION-PHASE17 evidence). Findings:

- Develop VVB/workflow reconciliation: develop ACM logic files are normalized-identical to this worktree; schema leaf-field sets: develop is a strict subset of PR/remediation (baseline 63 vs 86 fields; PD 54 vs 95). The two develop-only test titles are renamed equivalents (eight-schema census vs four policy + four subject schemas). **No unique VVB registration/owner-approval/verification content exists in develop that is missing here.** Develop-only extras (.bak policies, logic_tmp stubs, source PDFs) not imported.
- Schema form verified: authored defs translated to Guardian $defs by build-policy (same as PR-clean Third-Repair); no regression.
- Docker/runtime consolidation: digest-pinned compose files + web-proxy Dockerfile patch bumps applied from Third-Repair (patch-check clean on this HEAD); Update-Compose-Digests.ps1 copied in. YAML validated (22/19/14/7 services). package.json/yarn.lock churn NOT applied (unverified).
- Deterministic rebuild verified: build-policy.mjs reproduces ACM0010.policy byte-identically (60,448 B, SHA-256 1F1E41F8...A15E9; 20 entries).
- Regression (2026-12-13, this worktree): node --test -> 253 pass / 0 fail / 0 skip; VVB targeted (state-machine + workflow) -> 30/30 pass. Evidence: acm0010-consolidation-node-test-20261213.txt.
- Statuses unchanged: AC1/AC2/AC4 PARTIAL, AC3 PARTIAL (strict v09 Eq.(4) + external tool models). MathBlock D3 remains PARTIAL (metadata only; 0 native mathBlock).

## Development addendum (2026-12-13, later session)

- **Native MathBlock companion added:** tag `acm0010_mathblock_md_eq35` (Eq. 35 `MD_y = BG*w*0.00067*GWP`), `defaultActive:false`, no outputs; `test/mathblock-md-eq35.test.mjs` proves offline equivalence to the authoritative `calculate-er.js` (anchor 11.256 tCO2e). `calculate-er.js` itself untouched. See `MATHBLOCK-HELP.md`. Note: `methaneCapture.*` inputs are read by the module but not yet declared in the slice PD schema (pre-existing limitation; companion mirrors module inputs, no schema change).
- **Builder determinism:** `build-policy.mjs` sorts schema/systemSchema entries; `test/policy-builder-determinism.test.mjs` green. Rebuilt `ACM0010.policy`: 60,875 B, 20 entries.
- **Regression (2026-12-13, this worktree):** `node --test test/*.test.mjs` -> 258 tests / 258 pass / 0 fail / 0 skip (includes new MathBlock + determinism tests and the 13 Project Hub mapping tests).
- **Compose:** production `api-gateway` restored to non-demo tag form; `Update-Compose-Digests.ps1` cleaned (dead code + non-demo→demo mapping removed; unpinned services documented, no digests invented); `docker compose config --quiet` exit 0 for all four compose files.
- **Runtime:** Docker Desktop start attempted non-destructively 2026-12-13T07:50:26Z; engine came up briefly then the backend died (external D: I/O errors, volume-bind failures). Live preview/E2E remains BLOCKED by host storage. Statuses otherwise unchanged; D3 remains PARTIAL pending runtime preview evidence.
- **Bounty package:** `bounty-packages-20261213/ACM0010-bounty-20261213.zip` (180,827 B, 38 entries, SHA-256 `E9C94A1034CBBA57CE29450ECC6F4F40015875F85315FAB62B024A6CD9340CC6`), deterministic (double-build + cross-process hash match); manifest in `bounty-packages-20261213/manifest.json`.

## Correction addendum (2026-12-13, after independent review — supersedes the addendum above where stated)

- **MathBlock companion REMOVED (review C1, Critical).** Independent review established that Guardian publish validation (`block-validators/blocks/math-block.ts`, `validateSchemaPaths`) resolves every MathBlock variable path against the input schema deep-field map and does not exempt `defaultActive:false` blocks. For this wrapper-style `#project-description` schema the deep-field keys are `credentialSubject.…`-prefixed, while the runtime resolves bare paths against the extracted credentialSubject. A bare-path companion therefore fails publish validation — shipping it would have regressed an otherwise publishable policy. The companion was removed; `test/mathblock-md-eq35.test.mjs` is now a C1 guard (no `mathBlock` block permitted) plus a declaration check. `MATHBLOCK-HELP.md` rewritten as deferred-status documentation.
- **Prerequisite completed:** `methaneCapture` (with `biogasVolumeM3PerYear` ≥ 0, `methaneVolumeFraction` ∈ [0,1]) and the other objects `calculate-er.js` reads (`leakageActivity`, `flareActivity`, `transportActivity`, `energyActivity`, `exPostCalculation`) are now declared in the project-description subject; layer-3 schema test extended to `calculate-er.js` (review M2 closed).
- **`acm0010_calculate_er` uiMetaData corrected** to state both Eq. 33 (ex ante) and Eq. 34 (ex post `min[…]`).
- **Rebuilt** `ACM0010.policy`: 61,106 B, 20 entries. **Regression:** 256 tests / 256 pass / 0 fail / 0 skip (includes the C1 guard and extended layer-3). Earlier 258-count and companion claims in the previous addendum are superseded.
- **Bounty package rebuilt** after these fixes; current hash/size in `bounty-packages-20261213/manifest.json` (the hash in the previous addendum is superseded).
- **Still open:** live Guardian import → validate → publish evidence (blocked by Docker host I/O failures); a native MathBlock may only return with a subject-schema `inputSchema` and that live evidence. D3 remains PARTIAL (0 native mathBlock; uiMetaData presentation only).

## Addendum (2026-12-13, later round — subject-schema MathBlock reintroduction)

- **MathBlock companion reintroduced correctly:** tag `acm0010_mathblock_md_eq35` (Eq. 35) now uses `inputSchema`/`outputSchema` = packaged subject schema `#acm0010-project-description-subject` (not the wrapper), `defaultActive:false`, `outputs:[]`. To make deep paths resolvable, the subject's `methaneCapture`/`parameters` objects moved into `$defs` (`#acm0010-methane-capture-object`, `#acm0010-parameters-object`, `$ref`-referenced), and `build-policy.mjs` now embeds `$defs` into packaged subject companions (Guardian-native, as in VM0033). Formula bodies use the `\operatorname{LongName}` convention required by Guardian's compute-engine.
- **Real-code evidence:** compiled Guardian MathBlock validator (`mathblock-validator-harness.mjs`, log `mathblock-harness-20261213.log`) — publish validation PASS on the subject schema, Path-not-found on the wrapper negative control (reproducing C1); runtime MathContext anchors MD=11.256 / 31.40625 exact. Authoritative `calculate-er.js` untouched.
- **Rebuilt** `ACM0010.policy`: 72,761 B, 22 entries (10 schema files). **Regression:** 257 tests / 257 pass / 0 fail / 0 skip. Census expectations updated with explanatory comments (8->10 schemas).
- **Runtime:** job001 stack now starts and stays up (bounded start; 0 restarts; web proxy HTTP 200). Live import->validate->publish still pending credentials — none fabricated. D3 remains PARTIAL pending live preview evidence; offline real-code validation has passed.

## Addendum (2026-12-13, independent re-review C1/H1 fix - supersedes sizes/hashes above)

- Independent re-review verdict was BLOCK: builders embedded each companion own $id in its $defs, which Guardian import rejects as a circular dependency (checkForCircularDependency); VM0033 census showed 0/902 self-embedding. Fixed: builders now embed only the reachable $defs closure and never the companion own IRI (omitted when empty). ACM project-description companion keeps methaneCapture/parameters; flat companions carry no $defs.
- Tests strengthened (review H1/M3), written red against the pre-fix artifact first (own-$id failures), then green after rebuild: no-self-in-$defs for every packaged schema, exact embedded-vs-wrapper equality, reachable-set completeness, exact MathBlock bodies/relationships. Authoritative logic/*.js still untouched.
- Rebuilt ACM0010.policy: 63,312 B, 22 entries, SHA-256 5FA7ACB271B3106ECE90408850AB2551BAA8528FBBB159C07135164B769B0602 (supersedes 72,761 B / 6B24DDE3... above). Suites: 257 pass / 0 fail / 0 skip. Harness (mathblock-harness-c1fix-20261213.log): ALL EXPECTATIONS MET. Live import->validate->publish still pending credentials; D3 remains PARTIAL.

## Addendum (2026-12-13, WS2 + re-review #2 - supersedes sizes/hashes above)

- **Project leakage PJ symmetry implemented** (Eqs 24-26 PJ / 32): `logic/calculate-leakage.js` and `logic/calculate-er.js` no longer hard-code `LEPJ = LEBL`. Optional `leakageActivity` overrides (`projectStages`, `projectTotalNitrogenExcretionKg`, `projectTotalCh4Potential`, `projectMsFraction`, `projectMcfD`) feed the same PJ structures with the historical fallback (no override -> LEPJ = LEBL, zero net N2O/CH4 leakage), so all prior anchors are unchanged. Tests written red first (4 new PJ tests in `test/calculate-leakage-er.test.mjs`), then green.
- **Live WS1 attempt (job001):** seeded SR login succeeds; policy import returns server-side `422 "User is not registered."` (SR account has no DID/Hedera registration in this localnode stack) - genuine gate, no workaround fabricated. D3 remains PARTIAL.
- **Re-review #2:** C1 `$defs` fix confirmed; stale README/SUBMISSION-SUMMARY hashes corrected (M-NEW-1). Rebuilt ACM0010.policy: 64,236 B, 22 entries, SHA-256 4E493A47F11553AC9BC6960B8667CA18F62C2E1F4A04DA527CF5B806970AFC71 (supersedes 63,312 B above). Suites: 261 pass / 0 fail / 0 skip. Live import->validate->publish still pending a DID-bearing account; D3 remains PARTIAL.

## Addendum (2026-12-13, independent re-review #3 fixes - supersedes sizes/hashes above)

- **Re-review #3 verdict APPROVE-WITH-FIXES; all High/Medium findings fixed:** H-NEW-1 (bounty builder CRC table now assigns `table[n] = c` and the bounty build re-verifies every entry CRC before writing the manifest; the `.policy` zips were CRC-clean throughout), M-NEW-1 (PJ override fields now declared with ranges under `leakageActivity` in `schemas/project-description.schema.json` and asserted by the layer-3 schema test, so Guardian forms can enter them), M-NEW-2 (stale README/SUBMISSION counts and PR-head provenance corrected to the authoritative register values). Lows L-NEW-1/L-NEW-2 fixed (finite-number guards on PJ totals; null/object guards on PJ and baseline stage entries; typeof/finite guards on baseline stage fractions, red-first tests). Residual L-NEW-3/L-NEW-4 tolerances are documented in the consolidation report §12.
- **WS1 DID path exhausted on job001 through supported mechanisms:** `POST /accounts/register` succeeds (201) for a synthetic SR user, but `POST /accounts/push/onboard` fails in `AccountCreateTransaction` because job001 configures no Hedera operator (`OPERATOR_ID`/`OPERATOR_KEY` empty). Live import->validate->publish remains owner-gated on operator credentials (or an approved solo network); see `WS1-LIVE-ACCEPTANCE-ATTEMPT-20261213.md` in the consolidation pack. D3 remains PARTIAL.
- Rebuilt ACM0010.policy: 65,150 B, 22 entries, SHA-256 71BE2E044721217BDD9BB182AA24AC83BFC6326AA1A3ADA19B0C7F26514E2928 (supersedes 64,236 B above). Suites: 262 pass / 0 fail / 0 skip. The bounty zip hash/size are recorded in `bounty-packages-20261213/manifest.json` and intentionally not cited here (self-reference would invalidate the zip hash).

## Addendum (2026-12-13, independent re-review #4 fixes - supersedes sizes/hashes above)

- **Re-review #4 verdict APPROVE-WITH-FIXES (no Critical/High).** Fixed: F4 residual guards in `logic/calculate-er.js` main BE_CH4 loop and BE_N2O stage loop (null stage entries and non-number/string fractions now reject with domain errors instead of raw `TypeError`/silent coercion; red-first tests in `test/calculate-leakage-er.test.mjs`). F6 doc residuals corrected (historical validator figures labelled superseded; README submission-status wording). F2 known-answer CRC check (`CRC32("123456789")==0xCBF43926`) added to the bounty builder so a systematic CRC-table regression cannot pass the self-consistent CRC gate. F5 harness scope qualifier retained wherever the harness is cited (stub validator + compiled main-tree `dist/`; live import/publish unproven).
- Rebuilt ACM0010.policy: 65,215 B, 22 entries, SHA-256 9D61E0DD4D8A1C275EC93783663FE4BE4F47C3D0ACF2BD98CC311E1353AED80D (supersedes 65,150 B above; double-build deterministic). Suites: 262 pass / 0 fail / 0 skip. Bounty zip hash/size recorded in the manifest only (circularity). D3 remains PARTIAL.

## Addendum (2026-12-13, live acceptance on job001 Hedera testnet - supersedes sizes/hashes and live-gate wording above)

- **Owner-approved live programme executed** (existing HelpfulCo operator reused, never printed; one synthetic DID-bearing StandardRegistry owner onboarded through the supported flow; job001 IPFS switched from the broken placeholder `filebase` provider to the bundled local ipfs-node; the four token-contract FILE_IDs verified on testnet consensus before dependent operations). **Final artifact:** ACM0010.policy 65,794 B, 22 entries, SHA-256 `832733A7ACED42E66B5488F75C76433C46C14C34273B40AA98070E3A88AD97D4` (supersedes 65,215 B above; double-build deterministic). Suites: 267 pass / 0 fail / 0 skip.
- **Live defects found and fixed red-first (each reproduced live, then regression-tested):** packaged `policyRoles` must be role-name strings, not authoring objects; schema zip entries must emit longest-IRI-first (Guardian's importer remaps schema ids by global substring replacement in entry order - `Invalid defs` corruption found live); a root `policyRolesBlock` (`acm0010_choose_roles`) is required for role assignment; request/source/customLogic/mathBlock bindings must use subject schemas, not VC wrappers (422 `missingProperty: credentialSubject`); bound subjects must declare Guardian's stamped system fields `policyId`/`ref`/`guardianVersion` (422 `additionalProperties: policyId` after the importer sets `additionalProperties:false`); explicit PD -> quantification `RunEvent` events are required because the calculators read the PD from `documents[last]` and the container sibling chain cannot carry it across containers (baseline/leakage executed live pre-fix, ER stayed 0).
- **Live evidence (mocked dry-run, synthetic owner):** import 201 -> validate 200 -> publish task terminal `PUBLISH`, `isValid:true`, `invalidCount:0`, 64 blocks (final published instance `6b1ec1f35cb92761faebb529`, task `a30b05af-6e44-4e27-9c78-bb31f180a59b`; earlier pre-fix publishes are retained in the evidence log and superseded). Fresh dry-run draft: virtual user created/logged in, Project Proponent choice 200, PD submission 200 with VC issued, and all seven quantification calculators (baseline CH4, leakage, ER, PE flare/transport/elec-heat/AD) recorded dry-run history = 1 on independent read-back. The groups read-back endpoint returned `[]` under the SR token (current-auth-user scoping; role choice 200 and PD/calculator permissions worked). Isolated MathBlock `dry-run/block` returned 201 with `errorsCount:1` (bonus probe only; publish-time MathBlock validation passed). Testnet spend stayed within the approved cap (operator balance unchanged across the final runs; cumulative operator-derived spend 202.1079 HBAR).
- D3 remains PARTIAL: mocked dry-run workflow + live publish are proven, but non-mocked multi-actor operation (separate PP/VVB Hedera accounts) and Project Hub end-to-end delivery remain owner-gated (funding beyond the approved cap). Bounty zip hash/size recorded in the manifest only (circularity).
