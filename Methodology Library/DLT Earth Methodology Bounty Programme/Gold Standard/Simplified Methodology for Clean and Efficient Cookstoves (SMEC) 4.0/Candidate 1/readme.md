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
| `review-7705-response.md` | Item-by-item response to the review, including open questions. |
| `derivation-from-MECD-v2.0.md` | How this policy was derived from MECD v2.0. |
| `calculation/` | Engine, Python reference, and report-assembly scripts extracted from the policy. |
| `test-fixtures/` | Raw-input fixtures and local runners. |
| `test-curls/` | API payloads that match the revised schemas. |
| `guide.md` | Role-by-role workflow. Screenshots and a demo video are included only when a dry run produces them. |

## Calculation engine

`pp_er_calcs` reads typed SMEC form fields. It does not accept pre-adjusted
`p_fuel` values or a caller-supplied threshold flag.

- Option A: `P_b,stat` is the B-KPT mean, or LB90 when 90/10 is not met; Eq. 2
  caps at 1.25 wood / 0.40 charcoal t/capita/yr. The 0.75 / 0.20 threshold is
  computed and requires a justification.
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
- `pp_er_calcs` prepares one result row per scenario pair. The math block
  `smec_er_formula_audit_math` sums Eq. 1, 4 and 11 over those rows and writes
  Eq. 5-8, 12, 15 and 16 back to the emission-reduction fields. Rejection
  checks stay in custom logic because a math block cannot fail the workflow.

## Roles and workflow

1. **Project Proponent** registers, submits the PDD, records IAP (SMEC 4) and
   end-user notification (SMEC 16) evidence, submits the ER form, uploads usage
   survey rows, and submits the monitoring report. Rejected documents can be
   revised. Forms can be saved as drafts.
2. **VVB** reviews the PDD, ER, MR, IAP, notification and Hawthorne records,
   then files the validation and verification reports.
3. **Standard Registry** approves accounts and documents. Minting uses the
   verified amount from the verification report and sends tokens to the owner
   of the registered PDD.

## Token

VER, 1 token per tCO2e, currently **non-fungible**, inherited from MECD v2.0.
Whether that type should stay is an open question for the contributor (see
`review-7705-response.md`).

## Local checks

```
python3 calculation/smec_calc.py test-fixtures/T1_optB_shortlived_2026.json
node test-fixtures/extract-engine.js ./SMEC-v4.0.policy ./test-fixtures/pp_er_calcs.js
node test-fixtures/run-fixture.js ./calculation/pp_er_calcs.js ./test-fixtures/T1_optB_shortlived_2026.json
node test-fixtures/check-local.js ./SMEC-v4.0.policy
```

Local fixture checks and `check-local.js` are the calculation evidence in this
folder. A Guardian dry run from PDD to mint is reported in
`review-7705-response.md`. This README does not claim screenshots or a video
unless that file records that they were produced.

## Importing the policy

Import `SMEC-v4.0.policy` via the Guardian UI (Policies → Import) or the API.
Dry-run mode is supported for local evaluation without Hedera/IPFS side
effects.

## License / notice

Derived from the MECD v2.0 policy in this repository (Apache-2.0); same
license applies. Methodology content (c) Gold Standard Foundation.
