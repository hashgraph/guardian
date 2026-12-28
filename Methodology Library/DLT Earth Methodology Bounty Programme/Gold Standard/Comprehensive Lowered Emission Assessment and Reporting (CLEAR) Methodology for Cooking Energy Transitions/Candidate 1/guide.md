# CLEAR (August 2025) — step-by-step guide

This guide walks through the policy in Guardian 3.8.0, from import to the mint. The screenshots come from a dry run of this policy with the synthetic test cases in [`test-fixtures/`](test-fixtures/readme.md); none of the figures is from a real project.

In a dry run the Standard Registry plays every role: **Acting as**, at the top of the policy, switches between the registry (Administrator) and virtual users, here Virtual User 1 as the Project Proponent and Virtual User 2 as the VVB. On a published policy each role is a separate Guardian account. The menu on the left lists the steps of the role being played.

## 1. Import the policy and start a dry run

As the Standard Registry, import `CLEAR-Aug2025.policy` from file under **Manage → Policies**, then start a **Dry run**, or publish it.

![CLEAR (Aug 2025) in the Policies list, in dry run](images/00-policies.png)

## 2. The proponent and the VVB register, and the registry approves both

Acting as each of them, fill in the account form under **Create account**. Acting as the registry, approve them under **Project proponent accounts** and **Verifier accounts**.

![The registry's Project proponent accounts](images/07-registry-accounts.png)

## 3. The proponent submits the project design and an emission reduction document

Acting as the proponent, choose **Create** under **Project submittal**.

![The proponent's Project submittal list](images/01-proponent-project-submittal.png)

The form takes the project details and the seven method options.

![The project design form](images/02-proponent-project-design-form.png)

It also takes the 20 applicability conditions, each a Yes or No confirmation. **Validate & Create** refuses a design with any of them unconfirmed.

![The applicability conditions on the project design form](images/03-proponent-applicability.png)

The proponent then submits the monitoring period's emission reduction document under **Emission reductions**, and `pp_er_calcs` works out BE_y, PE_y and ER_y when it is saved. The requests in [`test-curls/`](test-curls/readme.md) send the test cases through the same form. Last, the proponent assigns both documents to the VVB.

![The proponent's Emission reductions list](images/04-proponent-emission-reductions.png)

## 4. The VVB approves both and files a validation report, and the registry approves all three

Acting as the VVB, approve the project design under **Project descriptions** and the emission reduction document under **Emission reductions**, then file a validation report under **Validation reports**. Acting as the registry, approve the project design, the emission reduction document and the validation report.

![The VVB's Project descriptions](images/06-vvb-project-descriptions.png)

## 5. The VVB files a verification report, and the registry's approval mints

Acting as the VVB, file a verification report for the monitoring period under **Verification reports**.

![The VVB's Verification reports](images/05-vvb-verification-reports.png)

Acting as the registry, approve it under **Verification reports**. Before the report is marked approved, `admin_mint_check` confirms that the project and period have a Registry-approved emission reduction document whose ER_y comes to at least one VER, and that no other verification report for them is approved already. Then `admin_mint_amount` sets the mint to that ER_y rounded down, whatever figure the VVB typed: in this dry run the VVB typed 150, and 191 VERs were minted for an ER_y of 191.843.

In the screenshot, `VER-001-1` is approved and minted. The approvals of `VER-001-2`, a second report for the same project and period, and of `VER-001-2028`, a report for a period with no approved emission reduction document, were refused, so both are still waiting. Guardian 3.8.0 does not show the reason on screen: it is in the policy service's log, and the registry rejects such a report.

![The registry's Verification reports](images/08-registry-verification-reports.png)

## 6. Check the mint and its trust chain

Under **VPs**, **View TrustChain** opens the trust chain of a mint: the verifiable presentation, the token and its recipient, and below them the documents the mint rests on.

![The registry's VPs](images/09-registry-vps.png)

![The trust chain of the mint of 191 VERs](images/10-registry-trust-chain.png)

![The documents in the trust chain](images/11-registry-trust-chain-documents.png)
