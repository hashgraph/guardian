# SMEC v4.0 test fixtures

These fixtures start from raw SMEC inputs: baseline option, fuel, HN_b,
B-KPT mean or MSL inputs, 90/10 flags, usage-survey statistics, P-KPT mean
or UB90, DAF, lifetime, Hawthorne option, and the section 7.3.2 consistency
fields. They do not pass pre-adjusted `p_fuel` values. Matching consistency
values leave the expected ER unchanged. A fuel-share or household-size drop
above 20 percent is rejected.

Expected outputs are produced by `calculation/smec_calc.py` and checked
against `calculation/pp_er_calcs.js`.

## Running

```
python3 ../calculation/smec_calc.py ./T1_optB_shortlived_2026.json
node extract-engine.js ../SMEC-v4.0.policy ./pp_er_calcs.js
node run-fixture.js ../calculation/pp_er_calcs.js ./T1_optB_shortlived_2026.json
```

## Cases

| Fixture | What it exercises |
|---|---|
| T1 | Option B wood, Eq. 3, mandatory usage cap 0.75, SMEC defaults, vintage 2026 |
| T2 | Durable stove, amortised embodied leakage, year 1 |
| T3 | Option 2 SUMs Hawthorne, Eq. 18 |
| T4 | Option 3 dMRV exemption, vintage 2031, DAF 0.20 |
| T5 | Option B charcoal, combustion-only WCCF, SMEC 8-10 defaults |
| T6 | Option A, 90/10 met |
| T7 | Option A, 90/10 unmet, LB90 |
| T8 | Option A cap: P_b,mean 9.0, HN_b 4, P_b,adj 5.0; BE_unadj uses 9.0 |
| T9 | Two scenario pairs |
| T10 | Durable stove, crediting year 6, embodied leakage zero |
| T11 | SUMs boundary HE = 1.0 |
| T12 | P-KPT 90/10 unmet, UB90 |
| T13 | Usage 90/10 unmet, usage LB90 |
| T14 | Good-practice usage cap 0.90 |
| T15 | U_p,y derived from usage-survey cohort rows |

Wood fixtures use NCV 0.0156, EF_CO2 112, EF_non-CO2 9.46. Charcoal T5 uses
NCV 0.0295, EF_CO2 112, EF_non-CO2 5.87.
