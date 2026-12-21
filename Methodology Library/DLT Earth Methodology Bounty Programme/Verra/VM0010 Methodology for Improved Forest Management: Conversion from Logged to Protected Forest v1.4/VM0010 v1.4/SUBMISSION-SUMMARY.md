# VM0010 v1.4 — Submission Evidence (issue #5941)

**Bounty:** hashgraph/guardian#5941 · **Repository:** guardian, branch `develop`, PR #7403 head `063cde5ee5473db40dd5b4653b7c9c87b9aaf0ee` (authoritative register value; supersedes stale `089c11698`)
**Slice dir:** `Methodology Library/DLT Earth Methodology Bounty Program/VM0010 V1.4`
**Outcome:** BLOCKED for final submission (all safe offline work complete; gaps require external resolution)

## Reproducible test results

Command (from the VM0010 V1.4 folder, zero dependencies):
```
node --test (Get-ChildItem -Path "test" -Filter "*.test.mjs" | ForEach-Object { $_.FullName })
```
Result (2026-12-13): **291 tests, 291 pass, 0 fail, 0 skip**, exit code 0 (supersedes the earlier 288/272/253-test figures; includes Eq (35)/(36)/(38)-(39) kernel tests, the Eq (9) null-class/null-stratum guards, arbitrary stratum counts, and the no-pressure-PRA zero-positive gate).

E2E Phase-4 fixtures reproduced directly against the actual logic modules: Eq40=52.8, Eq41=64, Eq42=0.20, Eq43=16, Eq44=18, Eq45=48, Eq46=34.8, reversed Eq44=18. All match exactly.

Artifact: `VM0010.policy` (98,035 bytes, 64 entries, 52 schemas = 26 wrappers + 26 subject companions, 10 systemSchemas byte-identical to VM0033). SHA-256: `863DE7972BD2CA6D50487451095452E92AE92A541A89A9FC2996FAA27E75A973` (2026-12-13; supersedes the 97,816 B / `A673688E…` artifact). Note: this artifact implements the Eq (9) explicit-input kernel (`logic/calculate-woodproducts-immediate-813.js`) with a null-class domain guard, the Section 8.2.2 Eq (35) non-fire disturbance kernel on explicitly verified baseline stocks, the Eq (36) illegal-logging evidence gate, and the Section 8.2.3 Eqs (38)-(39) project net-change kernel; it also retains the re-review #2 fix for import-blocking empty `.gitkeep` entries (C-NEW-1) - see ACCEPTANCE-MATRIX.md addenda. Embedded expressions byte-identical to source; `readme.md` untouched by build; every blockType is a real Guardian type; every schema `$ref` resolves. Processing-energy module now embeds Eqs (14)-(15),(18)-(21) (grid/generator branches) per VM0010 v1.4 §8.1.4 pp.31-33.

## Changed files (this completion drive)

| File | Change |
|------|--------|
| `test/schema-validation.test.mjs` | Expanded output-field regression to all calculation modules (24 embedded logic files incl. Project Hub) |
| `schemas/project-stocks-821.schema.json` | Declared 3 emitted-but-undeclared fields — **defect fix** |
| `schemas/vm0010-unit-conversion.schema.json` | Declared 2 emitted-but-undeclared fields — **defect fix** |
| `VM0010.policy` | Rebuilt deterministically so packaged schema incorporates the fixes |
| `logic/project-hub-project-description-custom.js` | Added VCS-CCB joint template emission (criterion AC1) |
| `test/project-hub-mapping.test.mjs` | Added joint VCS-CCB template test |
| `README-slice.md` | Corrected staleness (Eq 47/non-CO2 implemented, not removed) |
| `PROGRESS-CHECKPOINT.md` | Corrected test count (233/232/1 skip) |
| `ACCEPTANCE-MATRIX.md` | Rebuilt against actual issue #5941 criteria |
| `INDEPENDENT-FIXTURES.md` | New: independent hand-computed fixtures + synthetic fixture + test instructions |
| `SUBMISSION-SUMMARY.md` | This file |

Pre-existing (untracked, not authored this session): `logic/`, `schemas/`, `test/*.test.mjs`, `build-policy.mjs`, `policy.config.json`, `E2E-TEST-PROCURE.md`, `FREE-ROUTER-HANDOFF.md`, `PHASE3-CALCULATION-SPEC.md`, `PROGRESS-CHECKPOINT.md`, `PROVENANCE.md`, `VM0010.policy` base, `output.txt`, `test-output.txt`.

## Acceptance matrix summary (full detail in ACCEPTANCE-MATRIX.md)

| Criterion (issue #5941) | Status |
|-------------------------|--------|
| AC1 All applicable program templates: VCS, VCS-CCB, CCB, SDVISta | PARTIAL — VCS+CCB emitted; VCS-CCB joint template now supported; SDVISta = N/A for AFOLU scope 14 |
| AC2 Transformation blocks to send data to Project Hub | PARTIAL — mapping present + tested; end-to-end delivery blocked by runtime |
| AC3 Calculation blocks covering every quantification approach | GAP — kernels/gates now also cover Eqs (9), (35), (36), (38), (39) (Eq (35) on explicitly verified inputs, Eq (36) evidence gate); remainder HOLD (B01-B12, incl. Eq (37) computation B08) |
| AC4 Workflow following VM0050 structure | PARTIAL — workflow shell present; VM0050 parity not demonstrated |
| DoD end-to-end tested / data to Project Hub / docs complete / guide+video | BLOCKED — runtime unavailable |

## Outstanding limitations / blockers

1. **Guardian runtime integration — BLOCKED (checked this session).** Guardian containers are up (incl. `guardian-acm0010-fresh-nondemo-web-proxy-1` on `127.0.0.1:3301->80`). `GET /api/v1/accounts/session` returns 200 (null); `POST /api/v1/accounts/login` with test credentials returns 401; `POST /api/v1/policies/import/file/preview` (non-mutating, `Content-Type: binary/octet-stream`, raw zip body) returns 401 without auth — route reachable but requires authenticated StandardRegistry permissions/credentials not available. No safe way to reconcile missing StandardRegistry DID or failed import task from read-only evidence without auth; no live imports/registrations/blockchain transactions performed.
2. **B01-B12 HOLD items / remaining equations** (PHASE3-CALCULATION-SPEC.md / ACCEPTANCE-MATRIX): class-carbon conversion, repeated indices, regrowth/cohort aggregation ambiguities, annual/cumulative reconciliation (B05), GWP/COMF defaults, illegal-logging Eq (37) computation (B08), Eq (35) upstream baseline-stock derivation (B07), leakage bands, uncertainty estimator, and other not-fully-specified or HOLD equations (e.g. 10, 13, 22-28 as applicable) — require Verra/VVB clarification or authoritative corrections. Eqs (9), (35), (36), (38), (39) are implemented as explicit-input kernels/gate and do not resolve the underlying HOLD derivations. Not invented.
3. **Template/Project Hub/runtime evidence** — VM0050 parity, VCS5/joint CCB template confirmation, Project Hub acceptance env, screenshots/demo/video/end-to-end delivery require maintainer/environment access.

## Live acceptance addendum (2026-12-13 - supersedes the runtime-gate wording and test count above)

The owner-approved live programme has executed on Hedera testnet (job001; existing operator reused; local IPFS provider; verified contract FILE_IDs; one synthetic DID-bearing SR owner onboarded via the supported flow). The "BLOCKED (checked this session)" runtime item above and the 291-test expectation describe the pre-approval state and are superseded by consolidation report §16.

- Final artifact: VM0010.policy 101,414 B, 64 entries, SHA-256 `659351D09AA59FBC33E751F03774DA501B332FCEDAE64152DA4003D39449059F`; suites 296/296 pass.
- Live proven: import 201 -> validate 200 -> publish terminal `PUBLISH` (`isValid:true`, `invalidCount:0`, 51 blocks); mocked dry-run PD submission 200 with workflow-cascade history for C-fuel and carbon-stocks calculators. Net-benefits aggregator recorded no history in the PD-only cascade (chain stops at first empty downstream calculator; documented limitation).
- Live defects fixed red-first: packaged role-name strings; longest-first schema zip ordering; root roles block; subject-schema bindings; declared system fields on bound subjects.
- Still external/owner-gated: non-mocked multi-actor PP/VVB accounts, Project Hub delivery, VM0050 parity, HOLDs B01-B12, screenshots/video.

## How to reproduce

```
cd "Methodology Library/DLT Earth Methodology Bounty Program/VM0010 V1.4"
node --test (Get-ChildItem -Path "test" -Filter "*.test.mjs" | ForEach-Object { $_.FullName })
```
Expected (this session): 291 tests, 291 pass, 0 fail, 0 skip. No `package.json`, no `node_modules`, no network, no live Hedera.
