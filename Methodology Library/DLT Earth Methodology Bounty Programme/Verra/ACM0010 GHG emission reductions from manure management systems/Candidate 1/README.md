# ACM0010 — Vertical Slice

**Status:** isolated architecture proof for [Guardian issue #5945](https://github.com/hashgraph/guardian/issues/5945).
**Not yet submitted.** Nothing here is published, committed or pushed; bounty packages are built locally only.

## What this slice proves

1. An ACM0010 `.policy` container can be built, packaged and loaded with the repository's own conventions (verified against VM0047 and VM0033).
2. A Guardian `customLogicBlock` can express ACM0010 baseline methane quantification (`BE_CH4,y`) and emit a signed VC payload.
3. A Guardian `dataTransformationAddon` can emit a Verra Project Hub CUSTOM Project Description payload carrying the **VCS**, **CCB** and **SDVISta** program sub-objects required by acceptance criterion 1.
4. The mapping stays structurally consistent with the only existing Project Hub reference in the repository (`VM0033.policy`).
5. All 262 offline unit tests pass (0 fail, 0 skip, 2026-12-13) with the compiled Guardian `SchemaImportExportHelper.validateDefs`.
6. Ten packaged schemas (4 roots + 6 companions) are internally consistent, all `$ref`s resolve, and UUID remapping works end-to-end.

## Scope (updated this session)

| In scope (implemented/tested offline) | Out of scope / externally constrained |
|---|---|
| `BE_CH4,y`, `BE_N2O,y` (Eqs 6-8), staged AWMS/VS decay, direct VS, herd-derived VS (existing Option 3-style scaling path; Eq 4 PDF layout ambiguous), `VSLT` Option 2 dietary intake Eq (3), `VSLT` Option 4 IPCC rate Eq (5) | VSLT Eq (4) exact authoritative term selection/mapping — extracted v09 p.14 layout ambiguous (**REQUIRES EXTERNAL CLARIFICATION**) |
| `PE_Aer,y`, `PE_N2O,y` (Options 1 & 2) | `PE_AD` / anaerobic digester emissions — requires complete implementable TOOL14 equations; local CDM Tool 14 `.tool` is a Guardian tool package, not methodology equation text (**REQUIRES EXTERNAL CLARIFICATION**) |
| Leakage `LE_y` Eq (22), N2O leakage Eqs (23)-(26), CH4 leakage Eqs (31)-(32), `LEAD_y` input support | Full UNFCCC tool formulas (TOOL02/03/05/06/12/14 as applicable) beyond what is implementable from ACM0010 v09 draft (**REQUIRES EXTERNAL CLARIFICATION**) |
| `MD_y` Eq (35), `ER_y` Eq (33), `ER_y,ex post` Eq (34) | Partially validated offline (262/262 tests pass, 2026-12-13); VM0050 workflow parity proof (VM0050 not in repo), live Project Hub/runtime evidence |
| `PE_flare,y`, `PE_transport,y`, `PE_elec/heat,y` (implemented/wired/tested) | Guardian runtime import/preview execution, end-to-end workflow, screenshots/video (**BLOCKED**: environment/auth/profile state) |

## Provenance

ACM0010 v09.0 draft (CDM-MP98-A01) `ACM0010_v09_draft.pdf` + `ACM0010_v09_text.txt` (pp.14-15 extracted for Eq 3/4/5). Tests (2026-12-13): **262 pass / 0 fail / 0 skip**. Artifact: `ACM0010.policy` **65,215 bytes, 22 entries, SHA-256 `9D61E0DD4D8A1C275EC93783663FE4BE4F47C3D0ACF2BD98CC311E1353AED80D`** (supersedes the 65,150 B / `71BE2E04…E2928` artifact of re-review #3; see ACCEPTANCE-MATRIX.md addenda). Runtime (job001 stack): SR login OK; preview/import (incl. demo mode) → 422 `User is not registered`; supported `POST /accounts/register` created a synthetic SR user (201) but `push/onboard` failed in `AccountCreateTransaction` because job001 configures no Hedera operator (`OPERATOR_ID`/`OPERATOR_KEY` empty) — no DID fabricated, no import performed (see `WS1-LIVE-ACCEPTANCE-ATTEMPT-20261213.md` in the consolidation pack).

## Layout

```
ACM0010/
├── ACM0010.policy                                              generated artifact (65,215 bytes, 22 entries, SHA-256: 9D61E0DD4D8A1C275EC93783663FE4BE4F47C3D0ACF2BD98CC311E1353AED80D)
├── build-policy.mjs                                           zero-dependency builder
├── policy.config.json                                         block tree
├── logic/
│   ├── calculate-baseline-ch4.js                              BE_CH4,y / BE_N2O,y
│   ├── calculate-er.js                                        ER_y / ER_y,ex post incl. leakage PJ overrides
│   ├── calculate-leakage.js                                   LE_y incl. leakage PJ overrides
│   ├── calculate-pe-ad.js                                     PE_AD,y (TOOL14)
│   ├── calculate-pe-elec-heat.js                              PE_elec/heat,y
│   ├── calculate-pe-flare.js                                  PE_flare,y
│   ├── calculate-pe-transport.js                              PE_transport,y
│   ├── monitoring-report-project-description-custom.js        monitoring report mapping
│   └── project-hub-project-description-custom.js              Project Hub CUSTOM mapping
├── schemas/
│   ├── baseline-emission-reduction-calculation.schema.json
│   ├── monitoring-report.schema.json
│   ├── project-description.schema.json
│   └── vvb.schema.json
└── test/                                                      16 test files, 262 tests (node --test)
    ├── _artifact.mjs                                          ZIP reader + vm sandbox
    ├── _schema-validator.mjs                                  dependency-free validator
    ├── load-artifact.test.mjs
    ├── calculate-baseline-ch4.test.mjs
    ├── calculate-leakage-er.test.mjs
    ├── calculate-pe-ad.test.mjs / calculate-pe-ad-eq6.test.mjs
    ├── mathblock-md-eq35.test.mjs
    ├── vslt-option3-eq4.test.mjs / vslt-options-2-4.test.mjs
    ├── project-hub-mapping.test.mjs
    ├── workflow-shell.test.mjs
    ├── block-validator-parity.test.mjs
    ├── policy-builder-determinism.test.mjs
    ├── schema-validation.test.mjs
    └── vvb-state-machine.test.mjs / vvb-workflow.test.mjs / new-calculation-modules.test.mjs
```

## Build and test

```sh
node build-policy.mjs
node --test test/*.test.mjs
```

Both use only the Node standard library. No dependency was added and no workspace `package.json` was modified (api-gateway/package.json updated to resolve merge conflict with develop per PR #7402).

## Roles

- **Project Proponent** — defines the project, submits the project description and monitoring data.
- **VVB** — independent validation and verification body.

## Key references

| Used for | Path |
|---|---|
| `.policy` container layout, `customLogicBlock` style, role/workflow doc skeleton | `Methodology Library/Verra/Verified Carbon Standard (VCS)/VM0047 v1.1/` |
| **Project Hub CUSTOM mapping** (`vcs` / `ccb` / `sdVista`), systemSchemas | `Methodology Library/Verra/Verified Carbon Standard (VCS)/VM0033/VM0033.policy` |
| Minimal container shape | `Methodology Library/Tutorials/001-hello-world/Hello World.policy` |
| Guardian block semantics | `Methodology Library/Verra/Verified Carbon Standard (VCS)/VM0047 v1.0/` |

VM0033 is the strongest precedent for the transformation work: across the 152 `.policy` files in this repository `dataTransformationAddon` appears only in VM0033 (twice) and `httpRequestBlock` only once, in an unrelated policy. VM0033 is also the only policy that already carries `vcs`, `ccb` and `sdVista`.

## ASSUMPTIONS

Each item is unconfirmed upstream and is labelled deliberately. None is a claimed requirement.

1. **Version.** Built against **ACM0010 v9.0** (UNFCCC MP98 draft header "Version 09.0") plus the Clarifications dated 2024-07-05. Issue #5945 leaves v8-vs-v9 unanswered.
2. **Sectoral scope.** `projectType: '15'`. Verra lists ACM0010 under "15. Livestock and manure management". VM0033 uses `'14'`.
3. **CH4 density.** `D_CH4 = 0.00067 t/m3` (0.67 kg CH4/m3) at 20 ºC and 1 atm, quoted verbatim from ACM0010 parameter `DCH4` (v02 MP24, v03 EB35, v08-draft MP59). This is the **single** CH4 density for the whole policy; the baseline-methane expression in kg/m3 is derived from it so the two cannot drift apart. An earlier revision inconsistently used 0.716 kg/m3 (0 ºC) in `BE_CH4,y`; that defect was corrected.
4. **GWP of CH4.** Exposed as an input parameter, defaulted to `28` in test fixtures only. The correct value depends on the AR/GWP set that Verra's VCS v5.0 standard mandates. **Must be confirmed.**
5. **B0 and VSLT.** Test fixtures use illustrative values (Dairy Cattle `VS = 68 kg VS/yr`, `B0 = 0.24 m3/kg VS`; Swine `VS = 53`, `B0 = 0.25`). Real values are country- and system-specific and belong in the IPCC 2019 Refinement tables. **No IPCC default should be treated as authoritative here.**
6. **Template baseline.** Modelled structurally on the published VCS v5.0 DOC templates. Verra has not released the v5 *digital* templates and has not digitalised ACM0010.
7. **Folder naming.** New `ACM0010/` folder. The pre-existing empty `ACM0010 V3.0/` placeholder was left untouched; its name is stale relative to v9.0 and renaming it is a maintainer decision.
8. **Placeholder identities.** `topicId`, `creator`, `owner` are inert development values. No live Hedera account, topic or token is referenced.
9. **systemSchemas.** Copied verbatim from `VM0033.policy`. Authoring them is out of slice scope.

## What remains for the full bounty

- `BE_N2O,y`; `PE_AD`, `PE_Aer`, `PE_N2O` (both options), `PE_elec/heat`, `PE_flare`, `PE_transport`; leakage from land application **and** digester; net `ER`.
- VSLT Options 2-4 and the `N_LT` option branches.
- The five referenced UNFCCC tools: TOOL02, anaerobic-digester emissions, electricity, fossil combustion, flaring methane.
- Monitoring Report direction of the Project Hub mapping.
- Full field coverage for VCS, joint VCS-CCB, CCB and SDVISta.
- Schema workbooks, the step-by-step guide, screenshots and demo video.
- Testnet deployment and end-to-end proof that data reaches Project Hub.
- **PR #7402 merge:** resolve `api-gateway/package.json` conflict (dependency version bumps), DCO sign-off, assign PR maintainer. No destructive Testnet operations without separate approval.

## Guardian runtime integration

- `127.0.0.1:3301` up. Session 200(null); test login 401; authorized SR bearer 200. SR profile `confirmed=false`, no DID/Hedera; Mongo `freshnondemo_testnet_undefined.did_document` 0.
- Policy preview (ACM0010/VM0010, raw zip, bearer) → **422 `User is not registered`** (`EntityOwner/importPolicyFromFilePreview`). No DID registration/import/Hedera tx performed.
- **Owner approval required:** complete StandardRegistry profile/DID registration via supported Guardian flow (dedicated SR/account separation), then re-run preview/import and live E2E. **Security:** exposed operator key must not be used for new transactions (key rotation deferred ≠ authorization). No placeholder DID/DB bypass/password reset/account reuse.
- Existing DRAFT policy `6afc85edcfeefebf926aaaf6` was preserved; no import/publish/delete/reset performed against it.

## Live acceptance addendum (2026-12-13 - supersedes the runtime bullets above)

The owner-approved live programme has since executed on Hedera testnet (job001): the existing HelpfulCo operator was reused (no new Portal account), IPFS was switched to the bundled local node, contract FILE_IDs were verified, and one synthetic DID-bearing StandardRegistry owner was onboarded through the supported flow. The bullets above describe the pre-approval read-only state and are superseded by the consolidation report §16.

- Final artifact: `ACM0010.policy` 65,794 B, 22 entries, SHA-256 `832733A7ACED42E66B5488F75C76433C46C14C34273B40AA98070E3A88AD97D4`; suites 267/267.
- Live defects fixed red-first: role-name strings in packaged `policyRoles`; longest-IRI-first schema zip ordering; root `policyRolesBlock`; subject-schema bindings; Guardian system fields (`policyId`/`ref`/`guardianVersion`) declared on bound subjects; PD -> quantification-calculator `RunEvent` events.
- Evidence: import 201 -> validate 200 -> publish terminal `PUBLISH` (`isValid:true`, 0 invalid blocks, 64 blocks); mocked dry-run: virtual user -> choose Project Proponent (200) -> PD submission 200 (VC issued) -> all seven quantification calculators recorded dry-run history. Non-mocked multi-actor PP/VVB operation and Project Hub delivery remain owner-gated; see ACCEPTANCE-MATRIX.md addendum.