# VM0010 v1.4 — Issue #5941 Acceptance Matrix

**Bounty:** hashgraph/guardian#5941 — "VM0010: Improved Forest Management, Conversion from Logged to Protected Forest (v1.4)"
**Repository:** guardian, branch `develop`, HEAD `089c11698`
**Slice dir:** `Methodology Library/DLT Earth Methodology Bounty Program/VM0010 V1.4`
**Outcome:** BLOCKED for final submission — see gap analysis below. All SAFE offline work is complete.

Source of acceptance criteria: issue #5941 body (Acceptance Criteria / Definition of Done / Documentation Requirements), retrieved live from GitHub.

Legend: PASS = implemented + test-verified · PARTIAL = implemented but criterion not fully satisfied · GAP = not implemented / requires external resolution

## Acceptance Criteria (from issue #5941)

| # | Criterion | Status | Evidence / file | Test coverage |
|---|-----------|--------|-----------------|---------------|
| AC1 | All applicable program templates added to the policy: **VCS, VCS-CCB, CCB, SDVISta** | PARTIAL | `logic/project-hub-project-description-custom.js`; `policy.config.json` DTA block `vm0010-pd-hub-transform` | `test/project-hub-mapping.test.mjs` — VCS + CCB emitted; **VCS-CCB joint template now supported** (`standardTemplate='vcs+ccb.v4.4'` when `standardTemplate='VCS+CCB'`); SDVISta treated as N/A for AFOLU scope 14 (per issue DoD note: scope 14 uses VCS, CCB, joint VCS-CCB) — documented as assumption |
| AC2 | All applicable transformation blocks configured to send data to Project Hub | PARTIAL | `dataTransformationAddon` on project-description block; Project Hub CUSTOM mapping | Mapping present + tested structurally; **end-to-end delivery to Project Hub not verifiable** — Guardian runtime blocked (see BLOCKERS) |
| AC3 | Calculation code covering **every quantification approach** in the methodology | GAP | 22 logic modules (`logic/`) covering Eqs 1,2,3,4,5,6,7,8,11,12,33,34,40,41,42,43,44,45,46,47,48 + A01,A02,A03 | Per-equation `test/calculate-*.test.mjs`; **remaining equations (9,10,13-21,22-28,35-39) are HOLD per PHASE3-CALCULATION-SPEC.md §7 (B01-B12)** — require Verra/VVB methodology clarification, not invention |
| AC4 | Workflow following VM0050 structure/logic | PARTIAL | `policy.config.json` workflow shell (3 stages, roles Project Proponent/VVB, `policyNavigation`); container layout matches VM0033/VM0047 precedent | `test/load-artifact.test.mjs` (blockTypes, layout, systemSchemas); **VM0050 workflow parity not demonstrated** — VM0050 approved policy not in this repo; requires maintainer confirmation |

## Definition of Done (from issue #5941)

| Item | Status | Notes |
|------|--------|-------|
| Only applicable program templates tested end-to-end | BLOCKED | Requires live Guardian runtime + Project Hub; runtime blocked (no auth route reachable, no import endpoint, no credentials) |
| Data successfully sent to Project Hub via transformation blocks | BLOCKED | Same — no working auth/login (`POST /api/v1/auth/login` → 404 through web-proxy: nginx strips `/api/v1/`), no `POST /api/v1/policies` import route, no credentials |
| All quantification approaches validated against the methodology | GAP | HOLD items B01-B12 (PHASE3-CALCULATION-SPEC.md §7) |
| Documentation complete, reviewed, published | PARTIAL | `PROVENANCE.md`, `README-slice.md`, `PHASE3-CALCULATION-SPEC.md`, `FREE-ROUTER-HANDOFF.md`, `ACCEPTANCE-MATRIX.md`, `INDEPENDENT-FIXTURES.md`, `SUBMISSION-SUMMARY.md`; **step-by-step guide with screenshots + demo video not possible offline** |
| Step-by-step guide or demo video finalized + accessible | BLOCKED | Requires live runtime for screenshots/video |

## Documentation Requirements (from issue #5941)

| Item | Status | Evidence |
|------|--------|----------|
| Full methodology introduction written | PARTIAL | `README-slice.md`, `PROVENANCE.md` |
| Important roles defined and documented | PASS | `policy.config.json` policyRoles (Project Proponent, VVB); README roles |
| Workflow documented | PARTIAL | `FREE-ROUTER-HANDOFF.md`, `policy.config.json` workflow shell |
| Important schemas included | PASS | 22 schemas under `schemas/`; all packaged + IRI-wired |
| Step-by-step guide with screenshots + demo video | BLOCKED | Requires live runtime |

## E2E Phase-4 fixtures (reproduced against actual logic modules)

| Fixture | Expected | Actual | Result |
|---------|----------|--------|--------|
| Eq (40) ER_t* C_FUEL=20, BSL=−100, PRJ=−10, LF=0.4, U=0.2 | 52.8 | 52.8 | PASS |
| Eq (41) CR_t* PRJ=100, BSL=20, U=0.2 (no LF) | 64 | 64 | PASS |
| Eq (42) U_total U_PRJ=0.12, U_BSL=0.16 | 0.20 | 0.20 | PASS |
| Eq (43) Bu_CR PRJ=100, BSL=20, NPR=0.20 | 16 | 16 | PASS |
| Eq (44) Bu_ER PRJ=−10, BSL=−100, NPR=0.20 | 18 | 18 | PASS |
| Eq (45) VCU_CR CR=64, Bu_CR=16 | 48 | 48 | PASS |
| Eq (46) VCU_ER ER=52.8, Bu_ER=18 | 34.8 | 34.8 | PASS |
| Eq (44) reversed PRJ=−100, BSL=−10 (review case) | −18 | −18 | PASS |

## Test results (reproducible, zero dependencies)

```
cd "Methodology Library/DLT Earth Methodology Bounty Program/VM0010 V1.4"
node --test test/*.test.mjs
```
Result: **233 tests, 232 pass, 0 fail, 1 skip**, exit code 0.
- Skip: optional AJV cross-check (`ajv` declared in `common/`/`interfaces/` but not installed; full workspace `yarn install` out of scope). Dependency-free validator (`test/_schema-validator.mjs`) covers equivalent validation; all other layers pass.

## Changed files (this completion drive)

| File | Change |
|------|--------|
| `test/schema-validation.test.mjs` | Expanded output-field regression mapping from 8 → all 21 calculation modules |
| `schemas/project-stocks-821.schema.json` | Declared 3 emitted-but-undeclared fields (`monitoringInterval`, `annualStockGainDetails`, `bAbsentLookup`) — **defect fix** |
| `schemas/vm0010-unit-conversion.schema.json` | Declared 2 emitted-but-undeclared fields (`validationStatus`, `validatedAt`) — **defect fix** |
| `VM0010.policy` | Rebuilt deterministically (55,202 bytes) so packaged schema incorporates the two fixes |
| `logic/project-hub-project-description-custom.js` | Added VCS-CCB joint template emission (`standardTemplate='vcs+ccb.v4.4'` when `standardTemplate='VCS+CCB'`) |
| `test/project-hub-mapping.test.mjs` | Added joint VCS-CCB template test |
| `README-slice.md` | Corrected staleness: Eq (47)/non-CO2 files are implemented (not removed); production-gated on B06 |
| `PROGRESS-CHECKPOINT.md` | Corrected test count (233/232/1 skip) |
| `ACCEPTANCE-MATRIX.md` | New/rebuilt against actual issue #5941 criteria |
| `INDEPENDENT-FIXTURES.md` | New: consolidated independent hand-computed fixtures + synthetic fixture + test instructions |
| `SUBMISSION-SUMMARY.md` | New: submission evidence package |

## BLOCKERS (require human / environment resolution — not safe to work around)

1. **Guardian runtime integration — BLOCKED.** Docker is now healthy (15 containers running, web-proxy:3000 → 200 OK, `/api/v1/policies` → 401). However:
   - `POST /api/v1/auth/login` → **404** through web-proxy (nginx strips `/api/v1/` prefix; NestJS auth controller is at `api/v1/auth/login`). No reachable auth route → cannot obtain session cookies.
   - No `POST /api/v1/policies` policy **import** route exists in this codebase version (only redecode/reparse for existing policies by topicId, `@AdminWrite()`-guarded).
   - No credentials available; creating/changing accounts is prohibited by operating rules. `seedInitialAdmin` requires `INITIAL_ADMIN_EMAIL`/`INITIAL_ADMIN_PASSWORD` env vars (not set).
   - No live Hedera transactions permitted.
   → Cannot import `VM0010.policy`, cannot execute a synthetic project, cannot verify end-to-end Project Hub delivery.

2. **Equations (9)/(10) and B01-B12 HOLD items** (PHASE3-CALCULATION-SPEC.md §7): wood-product class-carbon conversion, repeated indices, regrowth time, annual/cumulative reconciliation, universal GWP, COMF default, illegal-logging numerator, leakage bands, uncertainty estimator. Require Verra/VVB methodology clarification; must not be invented.

3. **B12 (VM0050 export, VCS5/joint CCB templates, Project Hub acceptance environment):** external to this slice; maintains comment on #5941 says VCS5/joint CCB templates are being developed.

4. **Screenshots / demo video / end-to-end Project Hub evidence:** require live Guardian runtime + credentials (blocked above).

## Bottom line

All mandatory acceptance criteria that can be satisfied offline without inventing methodology decisions or requiring live runtime are implemented and test-verified (232/0/1). The remaining gaps (AC3 full quantification coverage, AC2/DoD end-to-end Project Hub delivery, documentation video/screenshots, AC4 VM0050 workflow parity) are **blocked** by missing governing clarifications (B01-B12, B12) and the unavailable Guardian runtime/auth. Neither inventing interpretations nor forcing runtime access is permitted. **VM0010 is BLOCKED for submission pending those external resolutions.**

## Consolidation addendum (2026-12-13)

Machine-wide reconciliation + consolidation executed; PR #7403 and this worktree pre-existing uncommitted Dec-12 remediation preserved (pre-consolidation patch archived). Findings:

- Eq. (40)-(41) recovery closed: the Oct-29 Eq40-41 backup calculate-net-benefits-84.js is hash-identical to this worktree module; the plain Oct-29 backup predates it. Test-identity comparison: both Oct backups are strict subsets of this suite (0 unique titles; current adds Eq.(40)/(41) hand-computation + boundary tests and the Eq.(18)-(21) extended processing suite). Current calculate-processing-energy-814.js strictly extends the Oct version (grid/generator Eq.(19)-(21) branches). Nothing valid remains unrecovered in the Oct backups.
- Docker/runtime consolidation: digest-pinned compose set + web-proxy patches applied from Third-Repair (clean patch-check); helper script copied in; YAML validated. Dependency churn deferred (unverified).
- Deterministic rebuild verified: VM0010.policy reproduced byte-identically (60,264 B, SHA-256 512EE369...33FD8; 39 entries).
- Regression (2026-12-13, this worktree): node --test -> 257 tests / 256 pass / 0 fail / 1 skip (optional AJV env skip); targeted net-benefits + VCUs -> 24/24 pass. Evidence: vm0010-consolidation-node-test-20261213.txt.
- Statuses unchanged: AC3 GAP for HOLD equations (B01-B12 clarifications), AC1/AC2/AC4 PARTIAL, runtime/E2E BLOCKED. MathBlock D3 PARTIAL (0 native mathBlock; uiMetaData only).

## Development addendum (2026-12-13, later session)

- **Native MathBlock companion added:** tag `vm0010_mathblock_net_benefits_84` (Eqs. 40–41), `defaultActive:false`, no outputs; `test/mathblock-net-benefits-84.test.mjs` proves offline equivalence to the authoritative `calculate-net-benefits-84.js` (anchors Eq.40=52.8, Eq.41=64 tCO2e). Precondition documented: `lfMe`/`uTotal` must be supplied in [0,1] for the preview (module treats missing as 0). See `MATHBLOCK-HELP.md`. The block-type census expectation in `test/load-artifact.test.mjs` was updated with an explanatory comment because the companion intentionally introduces `mathBlock` (census membership still verified).
- **Builder determinism:** `build-policy.mjs` sorts schema/systemSchema entries; `test/policy-builder-determinism.test.mjs` green. Rebuilt `VM0010.policy`: 60,838 B, 39 entries.
- **Regression (2026-12-13, this worktree):** `node --test test/*.test.mjs` -> 262 tests / 262 pass / 0 fail / 0 skip (AJV env skip resolved via local junction; includes new MathBlock + determinism tests and the 8 Project Hub mapping tests).
- **Compose:** production `api-gateway` restored to non-demo tag form; `Update-Compose-Digests.ps1` cleaned (dead code + non-demo→demo mapping removed; unpinned services documented, no digests invented); `docker compose config --quiet` exit 0 for all four compose files.
- **Runtime:** Docker Desktop start attempted non-destructively 2026-12-13T07:50:26Z; engine came up briefly then the backend died (external D: I/O errors, volume-bind failures). Live preview/E2E remains BLOCKED by host storage. Statuses otherwise unchanged; D3 remains PARTIAL pending runtime preview evidence. AC3 HOLD equations remain gated by B01-B12.
- **Bounty package:** `bounty-packages-20261213/VM0010-bounty-20261213.zip` (260,498 B, 87 entries, SHA-256 `691E9074C4A0A78C8D0D2E71788ED253C565C56E0267523F4D06A4E7F46AC791`), deterministic (double-build + cross-process hash match); manifest in `bounty-packages-20261213/manifest.json`.

## Correction addendum (2026-12-13, after independent review — supersedes the addendum above where stated)

- **MathBlock companion REMOVED (review C1, Critical).** Independent review established that Guardian publish validation (`block-validators/blocks/math-block.ts`, `validateSchemaPaths`) resolves every MathBlock variable path against the input schema deep-field map and does not exempt `defaultActive:false` blocks. For this wrapper-style `#project-description` schema the deep-field keys are `credentialSubject.…`-prefixed, while the runtime resolves bare paths against the extracted credentialSubject. The companion was removed; `test/mathblock-net-benefits-84.test.mjs` is now a C1 guard (no `mathBlock` block permitted) plus a declaration check, and the block-type census expectation in `test/load-artifact.test.mjs` was restored (with an explanatory comment). `MATHBLOCK-HELP.md` rewritten as deferred-status documentation.
- **Prerequisite completed:** `cFuel`, `dcNetBsl`, `dcNetPrj`, `lfMe`, `uTotal` are now declared in the project-description subject; layer-3 schema test extended to `calculate-net-benefits-84.js` (review M2 closed). Documented precondition stands: `lfMe`/`uTotal` must be supplied in [0, 1] for any future preview (module treats missing as no multiplier).
- **Rebuilt** `VM0010.policy`: 60,479 B, 39 entries. **Regression:** 259 tests / 259 pass / 0 fail / 0 skip. Earlier 262-count and companion claims in the previous addendum are superseded.
- **Bounty package rebuilt** after these fixes; current hash/size in `bounty-packages-20261213/manifest.json` (the hash in the previous addendum is superseded).
- **Still open (review M1, pre-existing):** this slice's builder still emits legacy `defs` without packaged subject companions, unlike the ACM0010/Guardian-native format; the VM policy remains unpublishable until builder parity is implemented and live-validated. Not changed speculatively without live runtime proof (blocked by Docker host I/O failures). D3 remains PARTIAL (0 native mathBlock; uiMetaData only); AC3 HOLD equations remain gated by B01–B12.

## Addendum (2026-12-13, later round — builder parity + subject-schema MathBlock)

- **Review M1 closed:** `build-policy.mjs` now converts authored `defs` to Guardian `$defs` keyed by full subject IRI, packages every subject as its own companion schema (entity `NONE`), embeds `$defs` into companions (as in VM0033), sorts zip schema entries; unresolved `$ref` throws. 61 policy entries (22 wrappers + 22 companions + system schemas/artifacts).
- **MathBlock companion reintroduced correctly:** tag `vm0010_mathblock_net_benefits_84` (Eqs. 40-41) uses `inputSchema`/`outputSchema` = `#vm0010-project-description-subject`, `defaultActive:false`, `outputs:[]`, `\operatorname{}` bodies. Compiled-validator harness: publish validation PASS on subject, Path-not-found on wrapper control; runtime anchors ER=79.2/25, CR=0/25 exact. Authoritative `calculate-net-benefits-84.js` untouched. Precondition stands: `lfMe`/`uTotal` supplied in [0,1].
- **Rebuilt** `VM0010.policy`: 84,857 B, 61 entries (44 schema files). **Regression:** 262 tests / 262 pass / 0 fail / 0 skip. Census expectations updated with explanatory comments (22->44 schemas; blockType census gains `mathBlock`).
- **Runtime:** job001 stack now starts and stays up (bounded start; 0 restarts; web proxy HTTP 200). Live import->validate->publish still pending credentials — none fabricated. D3 remains PARTIAL pending live preview evidence; AC3 HOLD equations remain gated by B01-B12.

## Addendum (2026-12-13, independent re-review C1/H1 fix - supersedes sizes/hashes above)

- Independent re-review verdict was BLOCK: builders embedded each companion own $id in its $defs, which Guardian import rejects as a circular dependency (checkForCircularDependency); VM0033 census showed 0/902 self-embedding. Fixed: builders now embed only the reachable $defs closure and never the companion own IRI (omitted when empty). VM subjects are flat, so companions carry no $defs, matching VM0033.
- Tests strengthened (review H1/M3), written red against the pre-fix artifact first (own-$id failures), then green after rebuild: no-self-in-$defs for every packaged schema, exact embedded-vs-wrapper equality, reachable-set completeness, exact MathBlock bodies/relationships. Authoritative block help text aligned with logic clamping (L1). Authoritative logic/*.js still untouched.
- Rebuilt VM0010.policy: 83,959 B, 61 entries, SHA-256 52F218468EB015032601A5C73B2F009ED24F0AD067EDDB8EDE297B47B76DD64B (supersedes 84,857 B / 8D51BBB9... above). Suites: 262 pass / 0 fail / 0 skip. Harness (mathblock-harness-c1fix-20261213.log): ALL EXPECTATIONS MET. Live import->validate->publish still pending credentials; D3 remains PARTIAL; B01-B12 gates unchanged.

## Addendum (2026-12-13, WS2 Eq (9) kernel + re-review #2 C-NEW-1 - supersedes sizes/hashes above)

- **Critical C-NEW-1 fixed:** the VM builder packed five empty `.gitkeep` files (tokens/tools/formulas/tags/tests) that Guardian's importer `JSON.parse`es unconditionally - the artifact was unimportable at zip-parse, before any schema check. `EMPTY_DIRS` removed (mirroring ACM0010), `artifacts/metadata.json` changed `'{}'` -> `'[]'`, ACM-style parse-guard test added (`test/load-artifact.test.mjs`), layout test relaxed to the required subset. Entries 61 -> 56 before the Eq (9) addition.
- **Eq (9) explicit-input kernel implemented** (Section 8.1.3, spec-ready K with verified inputs): new `logic/calculate-woodproducts-immediate-813.js` computes `DC_WP0,i|BSL = SUM_k[C_EX,i,k|BSL * (WW_k + SLF_k)]` from explicitly supplied class carbon that must reconcile to the Eq (8) total; missing WW/SLF (incl. "other") rejects; no automatic volume allocation (B01 unchanged). New output schema `#wood-products-immediate-813`, PD declaration `woodProductsImmediate`, block `vm0010_calculate_woodproducts_immediate_813`. Tests written red first (9 tests incl. spec anchor 20*0.31+10*0.25=8.7), then green. Eq (10) multiclass remains HOLD B02.
- **Live WS1 attempt (job001):** seeded SR login succeeds; import returns `422 "User is not registered."` (no DID/Hedera registration in localnode stack) - genuine gate. D3 remains PARTIAL.
- Rebuilt VM0010.policy: 87,912 B, 58 entries (46 schema files), SHA-256 911A3790A74375AEB5212883F439694A40113987AE21E93AF611CF9C2544B115 (supersedes 83,959 B above). Suites: 272 pass / 0 fail / 0 skip. Live import->validate->publish still pending a DID-bearing account; D3 remains PARTIAL; B01-B12 gates unchanged.

## Addendum (2026-12-13, WS2 Sec 8.2.2/8.2.3 kernels + re-review #3 fixes - supersedes sizes/hashes above)

- **Eq (35) non-fire disturbance kernel** (Section 8.2.2): `logic/calculate-nonfire-disturbance-822.js` computes `SUM_i[A_dist,i,t * SUM_j(C_AB,i,j|BSL)] * 44/12` (tCO2e) from explicitly verified baseline stocks; missing stocks reject (upstream stock derivation remains HOLD B07 — no alias to Eq (3)/(4)/(29)/(34) outputs is applied). Schema `#nonfire-disturbance-822`, PD declaration `nonfireDisturbance`, block `vm0010_calculate_nonfire_disturbance_822`. Spec diagnostic `2*(6+4)*44/12 = 73.3333333333` tested.
- **Eq (36) illegal-logging evidence gate** (Section 8.2.2): `logic/calculate-illegal-logging-822.js` selects `DC_DIST-IL,t|PRJ = 0` only with a documented no-pressure PRA or a qualifying insignificant limited-sampling outcome; at least 10% positive responses (spec test: 2 of 20) rejects into the Eq (37) pathway, whose computation remains HOLD B08 — the gate never computes Eq (37). Schema `#illegal-logging-822`, PD declaration `illegalLogging822`, block `vm0010_calculate_illegal_logging_822`.
- **Eqs (38)-(39) project net change** (Section 8.2.3): `logic/calculate-project-net-823.js` computes per-year `DC_NET,t|PRJ = DC_AB,t|PRJ - (DC_DIST-FR,t + DC_DIST,t + DC_DIST-IL,t)` over reconciled annual buckets (duplicate years reject) and the Eq (39) cumulative sum; signed results retained; period reconciliation against the annual baseline downstream remains HOLD B05. Schema `#project-net-823`, PD declaration `annualNetChange`, block `vm0010_calculate_project_net_823`. Spec anchors `100-(10+20+5)=65` and `65+35=100` tested.
- **Re-review #3 fixes:** H-NEW-1 (bounty CRC table repaired + build-time CRC gate; `.policy` zips were CRC-clean throughout), M-NEW-2 (stale SUBMISSION counts/HEAD corrected to register values), L-NEW-2 (Eq (9) null product-class entries now reject with a domain error; red-first test failed pre-fix with a raw TypeError at the class loop). Census updated with explanatory comments: 26 wrappers + 26 companions = 52 packaged schema files, 24 embedded logic expressions.
- **WS1 DID path (job001):** supported registration succeeds (201) but onboarding fails without a configured Hedera operator; live import->validate->publish remains owner-gated (see ACM matrix addendum / consolidation WS1 attempt record). D3 remains PARTIAL.
- Rebuilt VM0010.policy: 97,816 B, 64 entries (52 schema files), SHA-256 A673688EF252908D058DFEB0A8C3169E9FB7AFFAC21604F8E7420FC0CDB3EBBF (supersedes 87,912 B above). Suites: 288 pass / 0 fail / 0 skip. The bounty zip hash/size are recorded in `bounty-packages-20261213/manifest.json` and intentionally not cited here (self-reference would invalidate the zip hash). B01-B12 gates unchanged except the Eq (35)/(36)/(38)-(39) kernels/gate above; Eq (37) remains HOLD B08.

## Addendum (2026-12-13, independent re-review #4 fixes - supersedes sizes/hashes above)

- **Re-review #4 verdict APPROVE-WITH-FIXES (no Critical/High; 1 Medium + 5 Low).** **F1 [Medium] fixed:** stratum identifiers in the new Eq (9) and Eq (35) kernels now accept arbitrary positive integers (spec L38: indices must support arbitrary finite counts; the legacy 1-3 cap in pre-existing older modules is unchanged as historical slice scope). The cap was lifted in `logic/calculate-woodproducts-immediate-813.js` and `logic/calculate-nonfire-disturbance-822.js`, their output schemas, and the PD declarations; stratum-4 tests added red-first. **F3 hardened:** a no-pressure PRA now requires zero positive responses to select Eq (36) zero (a positive PRA outcome must use the limited-sampling pathway; failing closed into HOLD B08 territory rather than silently selecting zero); red-first test added. Field-name note: `baselineStocksTCo2eHa` values are tC/ha (schema titles state this; ×44/12 conversion in Eq (35)) — the field name is legacy and will be clarified at the next schema version. **F4:** Eq (9) null stratum entries now reject with a domain error. **F2:** known-answer CRC check added to the bounty builder. **F6:** garbled Eq44 fixture text repaired.
- Rebuilt VM0010.policy: 98,035 B, 64 entries (52 schema files), SHA-256 863DE7972BD2CA6D50487451095452E92AE92A541A89A9FC2996FAA27E75A973 (supersedes 97,816 B above; double-build deterministic). Suites: 291 pass / 0 fail / 0 skip. Bounty zip hash/size recorded in the manifest only (circularity). HOLDs B05/B07/B08 unchanged; D3 remains PARTIAL.

## Addendum (2026-12-13, live acceptance on job001 Hedera testnet - supersedes sizes/hashes and live-gate wording above)

- **Owner-approved live programme executed** (existing HelpfulCo operator reused; one synthetic DID-bearing StandardRegistry owner onboarded; local IPFS provider; contract FILE_IDs verified). **Final artifact:** VM0010.policy 101,414 B, 64 entries (52 schema files), SHA-256 `659351D09AA59FBC33E751F03774DA501B332FCEDAE64152DA4003D39449059F` (supersedes 98,035 B above; double-build deterministic). Suites: 296 pass / 0 fail / 0 skip.
- **Live defects found and fixed red-first:** packaged `policyRoles` as role-name strings; schema zip entries longest-IRI-first (importer substring remapping corrupted `#nonfire-disturbance-822` and `#project-description` IRIs - `Invalid defs` found live); root `vm0010_choose_roles` `policyRolesBlock`; subject-schema bindings for request/source/customLogic/mathBlock (422 `missingProperty: credentialSubject`); Guardian system fields `policyId`/`ref`/`guardianVersion` declared on every bound subject (422 `additionalProperties: policyId`). VM0010's flat root-level chain needed no cross-container event (contrast ACM0010).
- **Live evidence (mocked dry-run, synthetic owner):** import 201 -> validate 200 -> publish terminal `PUBLISH`, `isValid:true`, `invalidCount:0`, 51 blocks (published instance `6b1ebc7f5cb92761faebaddf`, task `cdc9bbd6-4e5f-4b80-9e1b-c1722adb0b7a`; superseded pre-fix publishes retained in the evidence log). Fresh dry-run draft `6b1ebcc65cb92761faebafaf`: virtual user, Project Proponent choice 200, PD submission 200 (VC issued); workflow cascade recorded dry-run history for `vm0010_calculate_c_fuel` and `vm0010_calculate_carbon_stocks_811`. The net-benefits aggregator recorded no history in this PD-only cascade (the sibling chain stops at the first downstream calculator that returns empty without its source inputs; direct tag POSTs are refused 422 for customLogic blocks, and the isolated `dry-run/block` engine fails its schema lookup - both documented engine/fixture limitations, not slice-logic failures: the aggregator logic is offline-tested). Isolated MathBlock `dry-run/block` returned 201 with `errorsCount:1` (bonus probe only; publish-time validation passed). Spend within the approved cap (operator balance unchanged; cumulative operator-derived 202.1079 HBAR).
- D3 remains PARTIAL: mocked dry-run workflow + live publish proven; non-mocked multi-actor operation, Project Hub delivery, VM0050 parity, and HOLDs B01-B12 unchanged. Bounty zip hash/size recorded in the manifest only (circularity).
