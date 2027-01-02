# User guide

This guide follows one project from the registration of the VVB to the issue of GSVERs. The pictures were made in a dry run of the policy with the test project A from the folder [Tests](Tests). A scripted browser filled in and submitted the forms through the web interface. A short video of the run: [walkthrough.webm](Assets/walkthrough.webm).

## Before you start

1. Import [AWMS v2.0.policy](<AWMS v2.0.policy>) in Guardian as Standard Registry and start a dry run, or publish the policy.
2. The Standard Registry acts as Gold Standard. In a dry run, create one virtual user for the developer and one for the VVB, and change between them with "Acting as" at the top of the page.
3. Take the answers from `Tests/A` or `Tests/B`: `design.json`, `validation.json`, `monitoring.json` and `verification.json` hold the answer of every field, and the tables are CSV files ready to upload.

## Step 1: choose a role

Each new user chooses a role once.

![A new user chooses the role Project Developer](Assets/Images/01-role-project-developer.png)

## Step 2: register the VVB

**VVB.** The registration form opens by itself. Fill it in and press "Validate & Create".

![Registration form of the VVB](Assets/Images/02-vvb-form.png)

**Gold Standard.** Open the tab "VVBs" and press "Approve" or "Refuse". A refusal asks for a reason. Only approved VVBs can be chosen for a project.

![Gold Standard approves the VVB](Assets/Images/03-vvb-waiting.png)

## Step 3: write the design document

**Project Developer.** Open the tab "Projects" and press "New project". The sections on the left follow the Gold Standard template, A to I. The form can be saved as a draft at any time.

![Key project information of the design document](Assets/Images/04-design-key-project-information.png)

The section on applicability asks for each condition of chapter 3 of the methodology.

![Methodology and applicability](Assets/Images/05-design-b-1-and-b-2-methodology-and-applicabilit.png)

The baseline data and the activity data are tables. Upload a CSV file or open the table and type the rows. The names of areas, livestock types and fuels must be the same in all tables.

![Tables of the baseline data](Assets/Images/06-design-b-7-1-baseline-data.png)

Press "Validate & Create". Guardian first checks the form. The policy then checks the conditions of the methodology. If a condition is not met, nothing is stored and a message names the field. Here the thermal efficiency of the device was entered as 35 %; at least 40 % is required (3.2.6.2).

![The policy refuses a thermal efficiency below 40 percent](Assets/Images/07-refused-thermal-efficiency-below-40.png)

Correct the value and send the document again. The answers are still there. The calculation takes about half a minute; the list then shows the estimate for the crediting period.

![The design document with the calculated estimate](Assets/Images/08-project-submitted.png)

## Step 4: listing and validation

**Gold Standard.** Open "Projects" and press "List" after the preliminary review, or "Return" with a reason.

![Gold Standard lists the project](Assets/Images/09-listing-decision.png)

**Project Developer.** Choose an approved VVB in the list of projects.

![The developer chooses the VVB](Assets/Images/10-choose-vvb.png)

**VVB.** Open "Projects" and press "Add validation report". Each item needs a conclusion and the evidence. A positive opinion is refused while an item is not met or a request is open.

![The project is assigned to the VVB](Assets/Images/11-project-assigned.png)

![The validation report was sent](Assets/Images/12-validation-submitted.png)

## Step 5: registration

**Gold Standard.** Press "Register" for a validated project, or "Return" with a reason.

![Gold Standard registers the project](Assets/Images/13-registration-decision.png)

## Step 6: send a monitoring report

**Project Developer.** Press "Add report" next to the registered project. The baseline values come from the registered design document and are not asked again. Upload the tables of the period.

![The registered project with the button Add report](Assets/Images/14-project-registered.png)

![Data of the monitoring period](Assets/Images/15-monitoring-e-1-to-e-3-data-for-baseline-activity-an.png)

The policy checks the period, the tables and the last report, calculates the reductions and shows the number of GSVERs. Then choose a VVB for the verification.

![The monitoring report with the calculated amount and the choice of the VVB](Assets/Images/16-choose-vvb-for-the-report.png)

## Step 7: verification

**VVB.** Open "Monitoring reports" and press "Add verification report". The verified amount must be the calculated amount of the monitoring report. Another number is refused:

![The policy refuses a verified amount that differs from the monitoring report](Assets/Images/17-refused-verified-amount-differs.png)

![The verification report was sent](Assets/Images/18-verification-submitted.png)

## Step 8: issue and trust chain

**Gold Standard.** Press "Issue" next to the verified report. The GSVERs are issued once for this report.

![Gold Standard issues the GSVERs](Assets/Images/19-issue-decision.png)

![The issued GSVERs](Assets/Images/20-issuance.png)

"View trust chain" shows the documents behind the tokens: monitoring report, verification report, design document, validation report and the registrations of the VVBs that validated and verified.

![Trust chain of the issued GSVERs](Assets/Images/21-trust-chain.png)

**Project Developer.** The tab "Issued GSVERs" shows the tokens of the own projects.

![Issued GSVERs of the developer](Assets/Images/22-developer-gsvers.png)

## Corrections

- **Returned design document or report:** press "Revise". The form opens with all answers. The old version stays in the list as "Revised".
- **Refused VVB registration:** the VVB sees the message and can send the registration again.
- **Next monitoring period:** press "Add report" again. The first report must be finished. An open negative balance and the embodied emissions already deducted are carried over by the policy.

## Messages

| Message | What to do |
| --- | --- |
| `Field "...": Value ... is not greater than or equal to "..."` | A condition of the methodology is not met. Check the field |
| Please correct the document: the calendar years of the period ... must have these days | Correct the days of each calendar year in the table of years |
| Please correct the document: ... table row(s) are missing or do not fit together | Use the same names in all tables and give every area and livestock type its rows |
| Please correct the document: another report of this project already covers days of this period | Correct the start and the end of the period |
| Validation failed: Checked 1 condition across 1 source | The period is outside the crediting period, or the verified amount is not the amount of the monitoring report. The details name the value |
| Please correct the report: the opinion is positive although ... | Close the open requests, or give a negative opinion |
| Please correct the report: the table of findings has ... open request(s) | Write "Closed" as status when a request is closed. Only forward action requests (FAR) may stay open |
