# ACM0010 MathBlock status: companion present vs subject schema (reintroduced 2026-12-13)

## What exists today

The authoritative calculation is the `acm0010_calculate_er` customLogicBlock (`logic/calculate-er.js`; untouched). Beside it sits a native MathBlock preview companion, tag `acm0010_mathblock_md_eq35`, for Eq. (35):

- `inputSchema` / `outputSchema`: `#acm0010-project-description-subject` (the **packaged subject schema**, not the wrapper `#project-description`)
- `defaultActive: false`, `outputs: []` — it writes nothing; the customLogic block remains authoritative
- Variables (bare subject-relative paths, `schema: ""` falling back to the input schema): `methaneCapture.biogasVolumeM3PerYear`, `methaneCapture.methaneVolumeFraction`, `parameters.globalWarmingPotentialCh4`
- Formula `MDY = BGBurnt × WCH4 × 0.00067 × GWPCH4` (Eq. 35), bodies in the `\operatorname{LongName}` convention Guardian's compute-engine requires

## Why this version validates (the C1 lesson)

Review C1 (2026-12-13) removed the first companion, which pointed at the wrapper schema: Guardian's MathBlock validator (`validateSchemaPaths`) resolves variable paths against the input schema's deep-field map (`Schema.getDeepFields()`), where wrapper keys are `credentialSubject.…`-prefixed, while the runtime resolves bare paths against the extracted credentialSubject. `defaultActive:false` gives no exemption.

The fix uses the packaged **subject** schema as `inputSchema`, so validator and runtime agree on bare paths. Two builder/schema adjustments make the deep paths exist:

1. The subject's `methaneCapture` and `parameters` objects live in `$defs` (`#acm0010-methane-capture-object`, `#acm0010-parameters-object`) referenced via `$ref`; `Schema.getDeepFields()` expands them to `methaneCapture.*` / `parameters.*`.
2. `build-policy.mjs` embeds only the `$defs` each companion actually references (transitive closure, never the companion's own `$id` — Guardian import rejects self-in-`$defs` as a circular dependency; review C1 fix 2026-12-13, Guardian-native as in VM0033), so `SchemaHelper.parseFields` resolves the refs from the document alone. The project-description companion therefore carries `methaneCapture`/`parameters`; flat companions carry no `$defs`.

## Evidence

- `test/mathblock-md-eq35.test.mjs`: structure, deep-field parity against the packaged subject, Eq. (35) anchors (1000·0.6·0.00067·28 = 11.256; 2500·0.75·0.00067·25 = 31.40625).
- Real-code harness (`CONSOLIDATION-PHASE17/mathblock-validator-harness.mjs`, log `mathblock-harness-c1fix-20261213.log`): Guardian's compiled MathBlock validator **passes** on the subject schema and fails with Path-not-found on the wrapper (negative control reproducing the original C1); the runtime MathContext reproduces the anchors exactly. Scope note (review M2): the harness exercises the MathBlock validator and MathEngine in isolation, not full schema import. Import-shape safety (no self-in-`$defs`, reachable-only embedding, exact wrapper equality) is now asserted for every packaged schema in `test/schema-validation.test.mjs` (written red against the pre-fix artifact, green after rebuild); live import → validate → publish on a server remains the final gate. Precondition: if `methaneCapture` is absent the authoritative module yields MD=0 while companion links would be unresolved (review L2) — the companion is inactive and writes nothing.
- Remaining gate: live Guardian import → validate → publish + preview rendering on a running server (credentials; the job001 stack now starts and stays up, but no credentials were used or fabricated). D3 therefore remains PARTIAL.

## Prerequisite (completed earlier)

The Eq. (35) inputs are declared in the project-description subject (`methaneCapture` with `biogasVolumeM3PerYear` ≥ 0 and `methaneVolumeFraction` in [0, 1]); the other objects `calculate-er.js` reads are declared as optional objects, and the layer-3 schema test covers `calculate-er.js`.

## Project Hub

Unchanged: the `dataTransformationAddon` on the project-description block (sectoral scope 15) and the monitoring-report addon, covered offline by `test/project-hub-mapping.test.mjs`. Live submission requires the runtime.
