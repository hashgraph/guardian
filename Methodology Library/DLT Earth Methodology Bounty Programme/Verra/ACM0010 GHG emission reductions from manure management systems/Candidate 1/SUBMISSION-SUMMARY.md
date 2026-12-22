# ACM0010 - Submission Evidence (issue #5945)

**Bounty:** hashgraph/guardian#5945 — **Repo:** guardian, branch `develop`, PR #7402 head `0c454f4672a6f3205e73dc646a8501577600a940` (authoritative register value; supersedes stale `52af20ea3`)
**Outcome:** PARTIAL (offline implementation/test/build advanced; runtime/external gaps remain)

## Sources inspected (this session)
- ACM0010 v09.0 draft (CDM-MP98-A01) PDF/text; pp.14-15 inspected around VSLT Eqs 3–5 using pypdf layout extraction and PyMuPDF spans/words/blocks/chars (visual-layout/coordinate inspection; image rendering attempted but model cannot interpret raster image).
- ACM0010 v03/v04 PDFs cross-checked for Option 3 Eq(4) scaling.
- IPCC 2019 Refinement Vol.4 Ch.10 (Livestock) PDF retrieved (`19R_V4_Ch10_Livestock.pdf`) and cross-checked: Eq 10.22a `VS = VSrate * TAM / 1000 * 365` (VSrate kg VS per 1000 kg animal mass/day) vs VSdefault kg-dm/animal/day.
- **TOOL14 v03.0** (EB 123 Annex 2, valid 7 Nov 2024) retrieved from `https://cdm.unfccc.int/methodologies/PAmethodologies/tools/am-tool-14-v3.pdf` and text-extracted.

## Reproducible results
- `node build-policy.mjs` → `ACM0010.policy` **65,215 bytes**, 22 entries. **SHA-256:** `9D61E0DD4D8A1C275EC93783663FE4BE4F47C3D0ACF2BD98CC311E1353AED80D` (2026-12-13; supersedes the 65,150 B / `71BE2E04…` artifact).
- `node --test test/*.test.mjs` → **262 pass / 0 fail / 0 skip**, exit 0 (2026-12-13).

## New/changed implementation (actual code)
- `logic/calculate-baseline-ch4.js`: added explicit **VSLT Option 3 Eq(4) scaling** via `vsltOption3Eq4Scaling` (legacy `herdParameters` alias retained): `VSLT = (Wsite/Wdefault)*VSdefault*ndy` per-animal, annualized by `N_LT`; provenance recorded. v09 draft p.14 layout ambiguous (adjacent `VSdefault`/`VSrate,LT,y/1000`), so strict v09 rendering not claimed.
- `logic/calculate-pe-ad.js`, `logic/calculate-er.js`, `logic/calculate-leakage.js`: added **TOOL14 Eq(6)** liquid monitored path `LEstorage = Qstored*PCOD*B0*MCF*GWPCH4` (B0 default 0.25, MCF required per Table 10).
- `schemas/project-description.schema.json`: added `vsltOption3Eq4Scaling` and Eq(6) fields (`qStoredM3PerYear`, `pCodTonnesPerM3`, `b0TCh4PerTCod`, `mcf`).
- New tests: `test/vslt-option3-eq4.test.mjs` (3), `test/calculate-pe-ad-eq6.test.mjs` (3); full regression green.

## Acceptance gaps closed / advanced
- **VSLT Eq(4):** implemented and numerically tested as v03/v04-aligned, unit-consistent scaling form with documented ambiguity and IPCC cross-check (previously unresolved/undocumented as explicit option).
- **TOOL14 conditional leakage:** Eq(6) monitored liquid pathway implemented (previously monitored/direct-only for that case).
- **Audit:** PEAD/LEAD integration remains consistent with supported TOOL14 Eqs 1-5,7,8 and avoids AD-flare double counting in ER.

## Validator results (Guardian compiled SchemaImportExportHelper, container run)
- Earlier session: 8/8 packaged schemas passed `validateDefs` with original IRIs and with import-time UUID remapped IRIs.
- 2026-12-13 correction (independent re-review #2, M-NEW-1): the current artifact's import-shape safety is asserted in-slice by `test/schema-validation.test.mjs` (no self-in-`$defs`, reachable-`$defs` closure equality, every `$ref` resolves) and `test/load-artifact.test.mjs` (only parseable JSON in Guardian import directories, `artifacts/metadata.json` is `[]`). Live Guardian import/publication remains pending (register D3 PARTIAL); the 8/8 compiled-validator figure above is historical and refers to the superseded artifact.
- (Historical figures for the superseded artifact, retained for traceability; see the correction above.) Circular dependencies: 0 found.
- Reference resolution: 4/4 refs resolved; 0 after remapping (superseded artifact).
- Negative tests: 7/7 passed (non-existent IRI, circular dep, unresolvable ref, empty schema, companion schema, cache hit, transitive circular) (superseded artifact).

## Still conditional / external (not invented)
| Gap | Status | Reason |
|---|---|---|
| VSLT Eq(4) exact v09 printed operator/term rendering | REQUIRES EXTERNAL CLARIFICATION | v09 p.14 extracted/layout ambiguous; implemented form documented with provenance. |
| TOOL14 solid digestate Option 1 (TOOL04) and other external tool models/procedures | CONDITIONAL | Accept monitored/externally derived inputs; not fully reimplemented. |
| VM0050 parity, live Guardian/Project Hub E2E, screenshots/video | BLOCKED | VM0050 absent in repo; SR unregistered (`confirmed=false`, no DID/Hedera), preview 422 `User is not registered`. No DID/import/Hedera/credential actions taken. |

## Guardian runtime (read-only evidence)
- `127.0.0.1:3301` up. Session 200(null); test login 401; authorized SR bearer 200. SR profile `confirmed=false`, no DID/Hedere; Mongo `freshnondemo_testnet_undefined.did_document` 0.
- Policy preview (ACM0010/VM0010, raw zip, bearer) → **422 `User is not registered`** (`EntityOwner/importPolicyFromFilePreview`). No DID registration/import/Hedera tx performed.
- **Owner approval required:** configure a funded Hedera operator (or an approved solo network) in the guardian env — supported `POST /accounts/register` succeeds (201, synthetic SR user) but `POST /accounts/push/onboard` fails in `AccountCreateTransaction` because job001 sets no `OPERATOR_ID`/`OPERATOR_KEY` (WS1 live attempt, 2026-12-13; see `WS1-LIVE-ACCEPTANCE-ATTEMPT-20261213.md` in the consolidation pack). Then re-run preview/import and live E2E. **Security:** exposed operator key must not be used for new transactions (key rotation deferred ≠ authorization). No placeholder DID/DB bypass/password reset/account reuse.
- Existing DRAFT policy `6afc85edcfeefebf926aaaf6` was preserved; no import/publish/delete/reset performed against it.

## PR #7402 status
- Head: `bounty/acm0010-5945` @ `0c454f467` (PR #7402 submitted head per authoritative register; supersedes stale `52af20ea3`)
- Base: `develop` @ `6800a92a3` (develop has since moved to `24217a658`)
- Mergeable: **CONFLICTING** — resolved locally by adopting develop's `api-gateway/package.json` (version 3.7.1, mikro-orm 6.6.17, ws 8.22.0, @types/node 24.19.1, @types/ws 8.18.2) while retaining the cross-platform build script.
- Checks: Title Check SUCCESS, PR Formatting (DCO) ACTION_REQUIRED, PR Formatting (Assignee) FAILURE, Wiz SAST/Vulnerability/Data/IaC/Secret NEUTRAL, StepSecurity HARDENER SUCCESS, conventional-pr-title SUCCESS.

## Live acceptance addendum (2026-12-13 - supersedes the runtime-gate wording above)

The owner-approved live programme has executed on Hedera testnet (job001; existing operator reused; local IPFS provider; verified contract FILE_IDs; one synthetic DID-bearing SR owner onboarded via the supported flow). The "BLOCKED / SR unregistered" rows above describe the pre-approval state and are superseded by consolidation report §16.

- Final artifact: ACM0010.policy 65,794 B, 22 entries, SHA-256 `832733A7ACED42E66B5488F75C76433C46C14C34273B40AA98070E3A88AD97D4`; suites 267/267 pass.
- Live proven: import 201 -> validate 200 -> publish terminal `PUBLISH` (`isValid:true`, `invalidCount:0`, 64 blocks); mocked dry-run PD submission 200 and all seven quantification calculators executed with recorded history.
- Live defects fixed red-first: packaged role-name strings; longest-first schema zip ordering; root roles block; subject-schema bindings; declared system fields on bound subjects; PD -> calculator RunEvent events.
- Still external/owner-gated: non-mocked multi-actor PP/VVB accounts (would exceed the approved 250 HBAR cap), Project Hub end-to-end delivery, screenshots/video, PR #7402 admin actions (assignee/DCO), VSLT Eq(4) clarification, GWP confirmation.

## How to reproduce
```
cd "Methodology Library/DLT Earth Methodology Bounty Programme/Verra/ACM0010 GHG emission reductions from manure management systems/ACM0010"
node build-policy.mjs
node --test (Get-ChildItem -Path "test" -Filter "*.test.mjs" | ForEach-Object { $_.FullName })
```
