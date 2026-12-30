# SMEC v4.0 test fixtures

These fixtures start from raw SMEC inputs: baseline option, fuel, HN_b,
B-KPT mean or MSL inputs, 90/10 flags, usage-survey statistics, P-KPT mean
or UB90, DAF, lifetime, Hawthorne option, and the section 7.3.2 consistency
fields. They do not pass pre-adjusted `p_fuel` values. Matching consistency
values leave the expected ER unchanged. A fuel-share or household-size drop
above 20 percent is rejected.

Expected outputs are produced by `calculation/smec_calc.py` and checked
against `calculation/pp_er_calcs.js`.

The fixtures hold calculation inputs only. To submit one through the live form, remove the keys that start with `_`,
and add the evidence references the form asks for: `baseline_emissions.bkpt_reference` for Option A (T6-T8) and
`hawthorne_adjustment.sums_protocol_ref` for Option 2 (T3, T11).

## Running

From this folder:

```
node check-local.js ../SMEC-v4.0.policy                                    # package structure, official template fields and engine refusals
node run-fixture.js ../calculation/pp_er_calcs.js T1_optB_shortlived_2026.json   # one fixture, policy engine
python3 run-fixtures.py                                                    # all fixtures, Python reference
python3 ../calculation/smec_calc.py T1_optB_shortlived_2026.json           # print one Python result
node extract-engine.js ../SMEC-v4.0.policy /tmp/pp_er_calcs.js             # extract the engine from the package
```

## Maps

- `parameter-map.md`: the 23 SMEC parameters and where the policy records them.
- `template-map.md`: every line of the official PDD v2.0, Monitoring Report v2.0 and VVB report templates, with its form field or the reason it is left out. `check-local.js` checks that each field exists.

## Cases

| Fixture | What it exercises |
|---|---|
| T1 | Option B wood, Eq. 3, mandatory usage cap 0.75, SMEC defaults, vintage 2026 |
| T2 | Durable stove, Eq. 14, first yearly deduction |
| T3 | Option 2 SUMs Hawthorne, Eq. 18 |
| T4 | Option 3 dMRV exemption, vintage 2031, DAF 0.20 |
| T5 | Option B charcoal, combustion-only WCCF, SMEC 8-10 defaults |
| T6 | Option A, 90/10 met |
| T7 | Option A, 90/10 unmet, LB90 |
| T8 | Option A cap: P_b,mean 9.0, HN_b 4, P_b,adj 5.0; BE_unadj uses 9.0 |
| T9 | Two scenario pairs |
| T10 | Durable stove in year 6, all units already deducted five times, embodied leakage zero |
| T11 | SUMs boundary HE = 1.0 |
| T12 | P-KPT 90/10 unmet, UB90 |
| T13 | Usage 90/10 unmet, usage LB90 |
| T14 | Good-practice usage cap 0.90 |
| T15 | U_p,y derived from usage-survey cohort rows |
| T16 | Eq. 14 over eight years: 1,000 units in 2026 and 500 in 2028, 25.5 tCO2e deducted in total |
| T17 | The same fleet, final issuance in 2029 with the 9.2.3.2 true-up, 25.5 tCO2e in total |
| T18 | Renewal: previous P_b,adj less 5% (section 17.3.3) |
| T19 | P-KPT mean weighted over two stove age cohorts (section 8.1.2.2.b) |

Wood fixtures use NCV 0.0156, EF_CO2 112, EF_non-CO2 9.46. Charcoal T5 uses
NCV 0.0295, EF_CO2 112, EF_non-CO2 5.87.
