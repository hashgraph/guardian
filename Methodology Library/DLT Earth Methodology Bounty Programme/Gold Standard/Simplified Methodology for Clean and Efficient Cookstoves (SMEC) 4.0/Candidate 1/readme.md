# Simplified Methodology for Clean and Efficient Cookstoves (SMEC) - v4.0

A Hedera Guardian policy implementing Gold Standard's **Simplified Methodology
for Clean and Efficient Cookstoves, version 4.0** (GS4GG, PAA M400-07,
published 05/05/2026). Source PDF:
<https://globalgoals.goldstandard.org/standards/408_V4.0_PAA-M400-07_SMEC.pdf>
(71 pp, sha256 d34f0d8fbed12b666922bb3de91579bef6200084d0bd053798e28318f54e6d52).

This revision addresses review
[hashgraph/guardian#7705](https://github.com/hashgraph/guardian/issues/7705).

> Digitising a methodology does not imply approval or endorsement from Gold
> Standard or Verra. All intellectual property rights reserved.

## What's in this folder

| File | Contents |
|---|---|
| `SMEC-v4.0.policy` | Guardian policy export (zip). |
| `readme.md` | This file. |
| `review-7705-response.md` | Item-by-item response to the review, answers to its questions and dry-run evidence. |
| `derivation-from-MECD-v2.0.md` | How this policy was derived from MECD v2.0. |
| `calculation/` | Engine, Python reference, and report-assembly scripts extracted from the policy. |
| `test-fixtures/` | Raw-input fixtures, local runners, the parameter map and the map of the official Gold Standard templates (`template-map.md`). |
| `test-curls/` | API payloads that match the revised schemas. |
| `guide.md` | Step-by-step guide by role, with screenshots from the dry run. |
| `images/` | Screenshots used by the guide. |

## Calculation engine

`pp_er_calcs` reads typed SMEC form fields. It does not accept pre-adjusted
`p_fuel` values or a caller-supplied threshold flag.

- Option A: `P_b,stat` is the B-KPT mean, or LB90 when 90/10 is not met; Eq. 2
  caps at 1.25 wood / 0.40 charcoal t/capita/yr. The 0.75 / 0.20 threshold is
  computed and requires a justification.
- Option A at renewal: when a new B-KPT is not possible, the previous period's
  `P_b,adj` is carried forward and multiplied by 0.95 (section 17.3.3).
- Option B: `P_b,mean = MSL × HN_b` with MSL 0.50 wood / 0.13 charcoal, then
  Eq. 3 applies the 5% deduction.
- Eq. 1 uses `P_b,mean`. Eq. 4 uses `P_b,adj`.
- Activity fuel uses Eq. 9 or Eq. 10. Usage is taken from the survey inputs,
  LB90 is used when usage 90/10 is not met, and SMEC 18 caps the claimable
  rate at 75% / 90% / uncapped for continuous monitoring.
- SMEC 8-10 defaults are applied, including the SMEC 15 WCCF choice.
- Vintage and `HE_default` come from `monitoring_period.to`.
- Section 7.3.2 consistency is a calculation gate. A fuel-share or household-size
  drop above 20 percent is rejected. A smaller drop uses the lower actual
  household size and scales baseline emissions by the actual fuel share.
- Embodied emissions (section 9.2): `upfront` deducts EM_EF once per unit (Eq. 13). `amortize` deducts EM_EF / 5
  per unit per year for five years, counting every unit that has had fewer than five deductions, whatever year it
  was disseminated (Eq. 14). The section 9.2.3.2 true-up deducts what is left at a final issuance.
- `pp_er_calcs` prepares one result row per scenario pair. The math block `smec_er_formula_audit_math` sums Eq. 1, 4
  and 11 over those rows and writes Eq. 5-8, 12, 15 and 16 back to the emission-reduction fields. The checks that
  refuse a document with a stated reason stay in custom logic.

## Forms

The PDD, the monitoring report and both VVB reports follow the official Gold Standard templates of 15 May 2026, heading by heading: PDD v2.0, Monitoring Report v2.0, and the Project Activity Validation and Verification Reports v1.0. SMEC fields are added under the heading they belong to. `test-fixtures/template-map.md` lists every line of the four templates with its form field, and what is left out and why.

## Roles and workflow

1. **Project Proponent** registers, submits the PDD, records SMEC 4, 16 and 23 evidence, submits the
   emission-reduction form, can send usage-survey rows, and submits the monitoring report.
2. **VVB** reviews the documents assigned to it, then files the validation and verification reports.
3. **Standard Registry** approves accounts and documents. Approving a verification report mints the amount in the
   approved monitoring report to the owner of the registered PDD.

Rejected documents can be revised, and the main forms can be saved as drafts. See `guide.md`.

## Token

VER, 1 token per tCO2e, **non-fungible**, as in MECD v2.0. Each token is then a separately identifiable issuance
that can be traced to one verification report. Decimals are 0, so fractions of a tonne are not minted.

## Local checks

Run from `test-fixtures/`:

```
node check-local.js ../SMEC-v4.0.policy
for f in T*.json; do node run-fixture.js ../calculation/pp_er_calcs.js "$f"; done
python3 run-fixtures.py
```

The first checks the package structure, the official template fields and the engine's refusals. The other two run every fixture through the policy
engine and through the independent Python reference. The dry run from PDD to mint is reported in
`review-7705-response.md`.

## Importing the policy

Import `SMEC-v4.0.policy` via the Guardian UI (Policies → Import) or the API.
Dry-run mode is supported for local evaluation without Hedera/IPFS side
effects.

## License / notice

Derived from the MECD v2.0 policy in this repository (Apache-2.0); same
license applies. Methodology content (c) Gold Standard Foundation.
