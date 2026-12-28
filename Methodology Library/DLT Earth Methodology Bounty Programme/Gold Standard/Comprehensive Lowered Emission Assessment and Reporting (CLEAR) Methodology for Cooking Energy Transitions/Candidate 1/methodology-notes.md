# CLEAR (August 2025) — methodology notes

How this policy reads the CLEAR methodology (revised August 2025, downward adjustment included) where the
text allows more than one reading or leaves a value without a parameter table. Each point is an open
question for 4C; the policy's reading is stated so that its numbers can be reproduced, and changed if the
answer differs. There are 7 points: 1 high, 4 medium and
2 low.

## Readings the calculation uses

| Point | Reading |
|---|---|
| Eq. 6, the year factor (GAP-001) | Both readings — × (y2+ − y1) as printed, or (1 − 0.01)^(y2+ − y1), the annual 1% reduction the text describes — agree in the second crediting year. Later years are refused until the reading is settled. |
| fNRB in the project sums (GAP-002) | Each project fuel carries its own fNRB_j (1 for a fossil fuel), in place of the printed fNRB_i inside sums over j |
| Tracked energy per household (GAP-003) | Entered per project fuel, per household or as the Eq. 8 total, in TJ |
| Lower bound of SC_b,i (GAP-004) | Entered on each baseline fuel as `sc_b_i_lower95`, the lower bound of the one-sided 95% interval |
| Eq. 27 under back-calculation (GAP-005) | Takes the displaced baseline energy EC_d-base,i,y (Eq. 3) |
| Eq. 28 under the tracked option (GAP-006) | Takes the tracked energy tEC_proj,j,y (Eq. 8) |
| Hawthorne adjustment with KPTs and usage surveys only | HE_ind = 0.75 (section 11.2.2) |
| Applicability conditions (GAP-007) | Recorded as 20 confirmation fields on the project design; not yet enforced |

## All open points

| Point | Severity | What | Detail |
|---|---|---|---|
| GAP-001 | high | Eq. 6 multiplies the year-1 baseline by the year difference | Printed: BE_final,y2+ = BE_final,y1 × (1 − 0.01) × (y2+ − y1). The text asks for an annual 1% reduction; as printed year 3 would be 1.98 × year 1. Likely meant (1 − 0.01)^(y2+ − y1). |
| GAP-002 | medium | fNRB_i inside sums over project fuels j (Eq. 7, 15, 20) | Project-emission equations sum over j but use fNRB_i; fNRB_j (non-renewability of the project fuel) seems meant. |
| GAP-003 | medium | tEC_proj,j,h,y has no section 13 parameter table | Used in Eq. 8 and defined only in its Where list (TJ); monitoring method, frequency and QA/QC are not tabled. |
| GAP-004 | medium | Lower bound of SC_b,i for the downward adjustment has no symbol or parameter table | BE_adj,y1 uses the lower bound of the one-sided 95% confidence interval of SC_b,i; it needs a reported parameter. |
| GAP-007 | medium | 20 captured conditions have no enforcement target | A schema field, a switch or a calculation guard has to claim it before publish. |
| GAP-005 | low | Eq. 27 names EC_base,i,y; the CTEC back-calculation option produces EC_d-base,i,y | The downward-adjustment text computes BE with Eq. 2, 3 and 27 together, so Eq. 27's EC_base,i,y presumably means EC_d-base,i,y there. |
| GAP-006 | low | Eq. 28 names EC_proj,j,y; the CTEC tracked option uses tEC_proj,j,y | Eq. 30 defines EC_proj,j,y only for the KPT option; for tracked projects tEC_proj,j,y (Eq. 8) is presumably meant. |
