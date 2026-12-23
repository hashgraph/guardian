# SMEC v4.0 workflow guide

This guide is the role-by-role walkthrough for `SMEC-v4.0` version 1.0.1.
Screenshots and a demo video are not included here. They are added only when a
Guardian dry run actually produces them.

## Before you start

1. Import `SMEC-v4.0.policy`.
2. Open the policy in Dry Run if you are evaluating it locally.
3. Use one Project Proponent, one VVB and the Standard Registry.

## Project Proponent

1. Register a Project Proponent account and wait for registry approval.
2. Open the GS PDD. The form is split into collapsible sections: Key
   information, then Sections A to I, following the PDD v2.0 layout.
3. In Key information, keep the scale at Micro Scale. SMEC does not accept
   small or large scale.
4. In Section A, complete A.3.1-A.3.3, A.4.1-A.4.3, A.5.1-A.5.3, A.6 and A.7.
5. In Section B, record the SMEC applicability data: primary fuel share above
   90 percent, traditional baseline stove, device efficiency and technical
   life, and the common-practice factor F. B.6 is non-permanence (SMEC 12: No
   control). B.7 is the ex-ante emission-reduction calculation. B.8 is the
   monitoring plan.
6. In Section C, enter the project start date and the crediting-period start.
   The crediting start cannot be earlier than the project start.
7. Complete Sections D to I, including F.1-F.6 safeguards.
8. Submit the PDD. The validator rejects a non-micro scale, a fuel share at or
   below 90 percent, a non-traditional baseline stove, F at or above 0.25, and
   an ex-ante estimate above 10,000 tCO2e per year.
9. Submit the IAP assessment (SMEC 4) and the end-user notification (SMEC 16).
   Both are linked by GS project ID and go to VVB review.
10. Open the emission-reduction form.
    - Choose Option A or Option B. Option A shows the B-KPT mean and the 90/10
      flag. The LB90 field appears only when 90/10 is not met.
    - Charcoal shows the WCCF choice, which selects the SMEC 8-10 defaults.
    - Fill the baseline consistency check: baseline and actual primary fuel
      share, and actual household size. A deviation above 20 percent is
      rejected. A deviation of 20 percent or less applies the conservative
      adjustment in section 7.3.2.
    - Enter scenario pairs either as repeating rows or by CSV upload. Usage
      LB90 appears only when usage 90/10 is not met. P-KPT UB90 appears only
      when P-KPT 90/10 is not met.
    - Hawthorne Option 2 shows PTC_m and PTC_KPT. PTC_KPT must be greater
      than zero.
    - Upload usage-survey cohort rows when U_p,y is derived from the survey.
      Each age group needs at least 50 households.
11. After the form is saved, the math block writes BE_unadj,y, BE_unc,y, AE_y
    and the section 7.7.1 deduction chain, including ER_y.
12. Submit the monitoring report. After a rejection, use Revise. Save draft is
    available on the main forms.

## VVB

1. Register a VVB account and wait for registry approval.
2. Review only the documents assigned to that VVB: PDD, emission reduction,
   monitoring report, IAP assessment, end-user notification and Hawthorne
   record.
3. File the validation report. It includes SMEC 1, 3, 16, 17, 22, 23 and the
   J-REDD+ non-overlap declaration, each with a conclusion and evidence.
4. File the verification report against the approved monitoring report. The
   verified amount is preset from that report's ER_y and must be positive.

## Standard Registry

1. Approve the Project Proponent and VVB accounts.
2. Register the PDD only after the validation report is approved.
3. Approve the emission-reduction document and the monitoring report after VVB
   review.
4. Approve the verification report. Minting fails if the amount is not
   positive, if the same project and period were already verified, or if no
   registered PDD matches the project ID. Tokens go to the owner of the
   registered PDD.

## What the calculation does

The custom-logic block checks the raw inputs and prepares one result row per
scenario pair: N_p,y, claimed U_p,y, P_b,mean, P_b,adj and P_a,adj,y. The math
block then sums Eq. 1, Eq. 4 and Eq. 11 over those rows and writes Eq. 5-8,
12, 15 and 16 to the document.

The custom-logic block keeps the checks that must reject the document:
missing fields, the 20 percent consistency limit, usage-survey sample size,
PTC_KPT, and the micro-scale cap. A math block can sum a table. It cannot
stop the workflow with those rejection messages.
