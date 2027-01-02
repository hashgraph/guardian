# Answers to the four questions on issue 7707

These follow the published methodology text.

## 1. Which version is submitted?

One version pair, one file per Verra VCS v5.0 template set, with runtime `2027-07-01` project start-date enforcement in `pp_project_description_input_check`:

- `policy/VMR0015_v4.2.2_VCS-v5.0A.policy` (version `4.2.2`) for a project start date before 1 July 2027
- `policy/VMR0015_v4.2.3_VCS-v5.0B.policy` (version `4.2.3`) for a project start date on or after 1 July 2027

Earlier versions are not part of this submission.

## 2. Must every functional unit be entered when usage time comes from a sample?

No. AMS-III.AV v09.0 equation (2) is QPW_y = the sum of q_i times t_y,i. Table 12 allows t to be measured on a sample that meets the 90/10 confidence and precision rule, then applied to the operating units. One option 2.1 row may carry `functionalUnits`, the number of operating units that sample stands for. A row with no unit count still counts as one unit. One row per household is not required.

## 3. How should one PBWA that supplies several loads be entered?

VT0010 v1.1 equation (9) is one minimum: EC_PE,B = MIN of the sum of EC_Grid,L and EG_PBWA / (1 + TDL_PE,B). Enter each load on its own row. Enter the PBWA generation once, with the same `pbwaId` or the same `EG_PBWA`. The policy takes that minimum once and shares it across the loads in proportion to their grid electricity. It does not take the minimum again on every row.

## 4. Why is eta_wb weighted by weekly boils across households?

VMR0015 pages 7 to 8 and footnote 3 define a household-specific efficiency: for each household, the usage-weighted average of its boiling devices, then those household values combined by the same usage weight. Weighted that way, the average of the household values is the same number as the sum of (weekly boils times eta) divided by the sum of weekly boils. The policy computes that usage-weighted value. It does not use an unweighted mean of households.
