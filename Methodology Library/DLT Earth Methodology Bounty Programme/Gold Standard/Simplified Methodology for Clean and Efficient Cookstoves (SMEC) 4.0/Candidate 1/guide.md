# SMEC v4.0 workflow guide

This guide describes the intended Guardian walkthrough. Screenshots are not
included because a Guardian dry run was not performed for this revision.

## Project Proponent

1. Create a Project Proponent account and wait for registry approval.
2. Submit the GS PDD (v2.0 layout). Scale is micro. Record primary fuel share,
   traditional baseline stove, device efficiency and technical life, and the
   common-practice factor.
3. Submit the IAP assessment (SMEC 4) and end-user notification (SMEC 16),
   linked by GS project ID.
4. Submit the emission-reduction form with raw inputs: baseline option, fuel,
   HN_b, B-KPT mean or MSL inputs, 90/10 flags, scenario pairs, usage-survey
   statistics, P-KPT mean or UB90, DAF, fNRB, Hawthorne option, technical
   lifetime and new units. The policy computes P_b,stat, P_b,adj, P_a,adj,y
   and ER_y.
5. Upload annual usage-survey rows (at least 50 households per age group).
6. Submit the monitoring report. After a rejection, use Revise rather than
   filling a new form. Save draft is available on the main forms.

## VVB

1. Create a VVB account and wait for registry approval.
2. Review assigned PDDs, IAP assessments and end-user notifications.
3. File the validation report, including SMEC 1, 3, 16, 17, 22, 23 and the
   J-REDD+ non-overlap declaration.
4. Review assigned monitoring reports and Hawthorne records.
5. File the verification report against the approved monitoring report. The
   verified amount is taken from that report's ER_y.

## Standard Registry

1. Approve PP and VVB accounts.
2. Approve the PDD, ER and MR after VVB review.
3. Approve the verification report. Minting fails if the amount is not
   positive or if no registered PDD matches the project ID.
