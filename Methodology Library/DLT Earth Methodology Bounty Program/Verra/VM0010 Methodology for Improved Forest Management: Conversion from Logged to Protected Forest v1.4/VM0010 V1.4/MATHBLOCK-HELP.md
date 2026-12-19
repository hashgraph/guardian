# VM0010 MathBlock status: companion present vs subject schema (reintroduced 2026-12-13)

## What exists today

The authoritative calculation is the `vm0010_calculate_net_benefits_84` customLogicBlock (`logic/calculate-net-benefits-84.js`, VM0010 v1.4 Eqs. 40–41, Section 8.5; untouched). Beside it sits a native MathBlock preview companion, tag `vm0010_mathblock_net_benefits_84`:

- `inputSchema` / `outputSchema`: `#vm0010-project-description-subject` (the **packaged subject schema**, not the wrapper `#project-description`)
- `defaultActive: false`, `outputs: []` — it writes nothing; the customLogic block remains authoritative
- Variables (bare subject-relative paths, `schema: ""` falling back to the input schema): `cFuel`, `dcNetBsl`, `dcNetPrj`, `lfMe`, `uTotal`
- Formulas Eq. (40) `ER` and Eq. (41) `CR` with `min`/`max`, bodies in the `\operatorname{LongName}` convention Guardian's compute-engine requires

Precondition: `lfMe` and `uTotal` must be supplied in [0, 1] — the module treats missing multipliers as no multiplier (documented in the block's uiMetaData and pinned by test).

## Why this version validates (the C1/M1 lessons)

Review C1 (2026-12-13) removed the first companion, which pointed at the wrapper schema: Guardian's MathBlock validator (`validateSchemaPaths`) resolves variable paths against the input schema's deep-field map (`Schema.getDeepFields()`), where wrapper keys are `credentialSubject.…`-prefixed, while the runtime resolves bare paths against the extracted credentialSubject. `defaultActive:false` gives no exemption.

This reintroduction required first closing review M1: the VM builder now converts authored `defs` to Guardian `$defs` keyed by full subject IRI, packages every subject as its own companion schema (entity `NONE`), embeds only reachable `$defs` (never the companion's own `$id` — Guardian import rejects self-in-`$defs` as circular; review C1 fix 2026-12-13; VM subjects are flat so they carry none), and sorts zip entries (parity with the ACM0010 builder and Guardian-native VM0033). With `inputSchema` = the packaged subject, validator and runtime agree on the bare paths.

## Evidence

- `test/mathblock-net-benefits-84.test.mjs`: structure, deep-field parity against the packaged subject, numerical equivalence to `calculate-net-benefits-84.js` (anchors ER=79.2/CR=0 and ER=25/CR=25).
- Real-code harness (`CONSOLIDATION-PHASE17/mathblock-validator-harness.mjs`, log `mathblock-harness-c1fix-20261213.log`): Guardian's compiled MathBlock validator **passes** on the subject schema and fails with Path-not-found on the wrapper (negative control reproducing the original C1); the runtime MathContext reproduces Eqs. (40)–(41) exactly. Scope note (review M2): the harness exercises the MathBlock validator and MathEngine in isolation, not full schema import. Import-shape safety (no self-in-`$defs`, reachable-only embedding, exact wrapper equality) is now asserted for every packaged schema in `test/schema-validation.test.mjs` (written red against the pre-fix artifact, green after rebuild); live import → validate → publish on a server remains the final gate.
- Remaining gate: live Guardian import → validate → publish + preview rendering on a running server (credentials; the job001 stack now starts and stays up, but no credentials were used or fabricated). D3 therefore remains PARTIAL.

## Project Hub

Unchanged: the `dataTransformationAddon` on the project-description block (`logic/project-hub-project-description-custom.js`, sectoral scope 14), covered offline by `test/project-hub-mapping.test.mjs`. Live submission requires the runtime.
