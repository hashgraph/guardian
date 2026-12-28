# VM0032 v1.0 — step-by-step guide

This guide walks through the policy in Guardian 3.8.0, from import to the mint. The screenshots come from a dry run of this policy with the synthetic test cases in [`test-fixtures/`](test-fixtures/readme.md); none of the figures is from a real project.

In a dry run the Standard Registry plays every role: **Acting as**, at the top of the policy, switches between the registry (Administrator) and virtual users, here Virtual User 1 as the Project Proponent and Virtual User 2 as the VVB. On a published policy each role is a separate Guardian account.

![The Acting as menu lists the Administrator and the two virtual users](images/07-switch-user.png)

## 1. Import the policy and start a dry run

As the Standard Registry, import `VM0032-v1.0.policy` from file under **Manage → Policies**, then start a **Dry run**, or publish it.

![VM0032 v1.0 in the Policies list, in dry run](images/00-policies.png)

## 2. The VVB registers and the registry approves it

Acting as the VVB, fill in the VVB registration form. Acting as the registry, approve it on **Approve VVB**.

![The registry's Approve VVB tab with the approved VVB](images/01-registry-approve-vvb.png)

## 3. The proponent submits the project description

Acting as the Project Proponent, choose **New project** on **Projects**. The form has five sections, and **Fill with test data** fills it for a trial.

![The new project form and its sections](images/09-proponent-new-project-form.png)

**Other details** holds the applicability conditions, one confirmation each. **Validate & Create** refuses a project with any of them unconfirmed, and a modeled project whose model R² is not above 0.8. For a project it accepts, the baseline math block works out BEM and UBEM.

![The applicability conditions under Other details](images/10-proponent-applicability.png)

## 4. The registry adds the project, and the VVB validates it

The registry adds the project to **Project Pipeline**. The proponent assigns a VVB, which validates the project on its **Projects** tab.

![The registry's Project Pipeline with validated projects](images/02-registry-project-pipeline.png)

![The VVB's Projects tab](images/13-vvb-projects.png)

## 5. The proponent submits a monitoring report

Acting as the proponent, choose **Add Report** on a validated project.

![The proponent's Projects tab with Add Report on each validated project](images/08-proponent-projects.png)

The project ID is preset; the rest is monitoring data, including the non-permanence risk rating for the AFOLU buffer. The form refuses a report on a project that is not validated yet. `calculate_report_fields` and `vm0032_crediting_math` then work out each year's emission reductions, R_Y, the whole VCUs and the buffer credits.

![The monitoring report form](images/12-proponent-monitoring-report-form.png)

## 6. The VVB verifies the report, and the registry mints

Acting as the VVB, verify the report on **Monitoring Reports**. Acting as the registry, mint it on **Monitoring Reports**: the report becomes Minted, and the VCUs go to the proponent.

![The VVB's Monitoring Reports tab](images/14-vvb-monitoring-reports.png)

![The registry's Monitoring Reports tab with the minted report](images/03-registry-monitoring-reports.png)

The proponent sees the report as verified on their own **Monitoring Reports** tab.

![The proponent's Monitoring Reports tab](images/11-proponent-monitoring-reports.png)

## 7. Check the mint and its trust chain

**Token History** lists each mint: in this dry run, 140 VCUs for the 20 ha synthetic project.

![The registry's Token History with the mint of 140 VCUs](images/04-registry-token-history.png)

**View TrustChain** opens the trust chain of a mint: the verifiable presentation, the token and its recipient, and below them the documents the mint rests on, from the minted report back to the project.

![The trust chain of the mint](images/05-registry-trust-chain.png)

![The documents in the trust chain](images/06-registry-trust-chain-documents.png)
