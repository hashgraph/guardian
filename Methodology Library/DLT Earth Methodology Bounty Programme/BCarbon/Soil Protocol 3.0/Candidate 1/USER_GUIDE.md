# User guide

This guide follows one project from the registration of the VVB to the issue of the True-up and buffer credits. The pictures were made in a dry run of the policy with the test project A from the folder [Tests](Tests). A scripted browser filled in and submitted the forms through the web interface. A short video of an earlier run, with one VVB: [walkthrough.webm](Assets/walkthrough.webm).

## Before you start

1. Import [BCarbon Soil Carbon Protocol 3.0.policy](<BCarbon Soil Carbon Protocol 3.0.policy>) in Guardian as Standard Registry and start a dry run, or publish the policy.
2. The Standard Registry acts as BCarbon. In a dry run, create one virtual user for the developer and two for the VVBs (`Tests/vvb.json` and `Tests/vvb 2.json`; the second takes over after five years), and change between them with "Acting as" at the top of the page.
3. Take the answers from `Tests/A` or `Tests/B`. Each document has one JSON file with the answer of every field; the tables are CSV files ready to upload.

## Step 1: choose a role

Each new user chooses a role once.

![A new user chooses the role Project Developer](Assets/Images/01-role-project-developer.png)

## Step 2: register the VVB

**VVB.** The registration form opens by itself. Fill it in and press "Validate & Create".

**BCarbon.** Open the tab "VVBs" and press "Approve" or "Refuse". Only approved VVBs can be chosen for a project. "Suspend" takes an approved VVB out of the list. Take its open documents back with "Appoint another VVB".

![BCarbon approves the VVB](Assets/Images/02-vvb-waiting.png)

## Step 3: write the Initial Application

**Project Developer.** A Preliminary Report is optional; BCarbon reads it before the sampling. For the application open the tab "Projects" and press "New application". The form can be saved as a draft at any time.

![First section of the application](Assets/Images/03-application-project-and-developer-3-2-.png)

The sub-areas, sampling points and soil samples are tables. Upload a CSV file or open the table and type the rows. The samples follow the order of the points, layer by layer.

![Baseline sampling with the tables of points and samples](Assets/Images/04-application-baseline-sampling-and-laboratory-results.png)

Press "Validate & Create". Guardian first checks the form, then the policy checks the conditions of the protocol. If a condition is not met, nothing is stored and a message names the field. Here a statistical power of 50 % was entered; at least 60 % is required (p. 39).

![The policy refuses a statistical power below 60 percent](Assets/Images/05-refused-statistical-power-below-60.png)

Correct the value and send the document again. The answers are still there.

![The application in the list of projects](Assets/Images/06-project-submitted.png)

## Step 4: completeness, validation and acceptance

**BCarbon.** Open "Projects" and press "Complete", or "Return" with a reason.

![BCarbon checks if the application is complete](Assets/Images/07-completeness-decision.png)

**Project Developer.** Choose an approved VVB in the list of projects.

![The developer chooses the VVB](Assets/Images/08-choose-vvb.png)

**VVB.** Press "Add validation report". A positive opinion is refused while an item does not conform, or while an item other than the co-benefits is marked "Not applicable". In the table of findings write "Material" or "Immaterial" as level and "Open" or "Closed" as status. A material finding must be "Closed" before a positive opinion. The audit team leader signs the report.

![The project is assigned to the VVB](Assets/Images/09-project-assigned.png)

**BCarbon.** Press "Accept" for a validated project.

![BCarbon accepts the project](Assets/Images/10-acceptance-decision.png)

## Step 5: Interim Reports

**Project Developer.** Press "Yearly report" next to the accepted project. Every year without a True-up Sampling needs a report, also without a request for credits.

![The accepted project with the buttons for the reports](Assets/Images/11-project-accepted.png)

![Request for Interim Credits](Assets/Images/12-interim-emissions-of-the-year-and-interim-credit.png)

The policy calculates the limit of the year. A request above the limit is refused with a message that names the limit.

**BCarbon.** A report with a request goes to the VVB after "Complete". A report without a request is closed with "Accept".

![BCarbon checks the yearly report](Assets/Images/13-interim-decision.png)

## Step 6: Final Report

**Project Developer.** Press "Final Report" after the True-up Sampling. The baseline and all credits issued before are read from the accepted documents.

![Measurements at the end of the True-up Period](Assets/Images/14-final-sub-areas-and-true-up-measurements-10-2-.png)

The list shows the credits for the developer and a shortfall, if there is one.

![The Final Report with the calculated credits](Assets/Images/15-final-submitted.png)

## Step 7: verification and issue

**VVB.** Open "Final Reports" and press "Add verification report". A positive opinion needs a site visit.

**BCarbon.** Press "Issue" for the verified report. The True-up Credits without the buffer go to the developer.

![BCarbon issues the True-up Credits](Assets/Images/16-issue-decision.png)

Then press "Buffer record". The number is filled in; the buffer credits go to the account of BCarbon.

![The Final Report waits for the buffer record](Assets/Images/17-buffer-open.png)

![The Buffer Account](Assets/Images/18-buffer-account.png)

## Step 8: trust chain

**BCarbon.** The tab "Issues" lists every issue. "View trust chain" shows the documents behind the credits.

![All issues of the project](Assets/Images/19-issues.png)

![Trust chain of the True-up Credits](Assets/Images/20-trust-chain.png)

**Project Developer.** The tab "Issued credits" shows the own credits.

![Issued credits of the developer](Assets/Images/21-developer-credits.png)

## After the project

Press "Commitment report" next to the closed Final Report that ended the project. These reports cover the 10 years of the Minimal Disturbance Commitment.

## Corrections

- **Returned application, yearly report or Final Report:** press "Revise". The form opens with all answers. The old version stays in the list as "Revised".
- **Returned Preliminary Report or commitment report:** send a new one.
- **VVB that cannot finish its work:** BCarbon presses "Appoint another VVB" next to the document and gives the reason. The developer then chooses another approved VVB.
- **Refused VVB registration:** press "Send again" and fill in the form.
- **Refused yearly report or Final Report:** send a new report for the same year or period.
- **Next True-up Period:** send the yearly reports with the next period number, then the next Final Report.

![BCarbon can appoint another VVB during the verification](Assets/Images/22-another-vvb.png)

## Messages

| Message | What to do |
| --- | --- |
| `Field "...": Value ... is not greater than or equal to "..."` | A condition of the protocol is not met. Check the field |
| Please correct the document: ... must be point ..., layer ... | Sort the samples like the table of points, layer by layer |
| Please correct the document: the request of ... is above the limit of ... | Ask for at most the number in the message |
| Please correct the document: finish the other open report of this project first | Wait until BCarbon has closed the earlier report |
| Please correct the document: the report of year ... is missing | Send the yearly reports in order |
| Please correct the document: ... add a discount ... | Add a row with this reason to the table of discounts |
| Please correct the document: ... would be read as the number ... | Guardian reads 1.10 as 1.1. Add a letter to the name, for example P1.10, in every table |
| Please correct the document: ... must be a number such as 1.5 | Write numbers without a zero in front (1.5, not 01.5) |
| Please correct the document: ... point(s) of the baseline were not sampled again ... | Add the reason "Lost or moved points" to the table of discounts, with at least the percentage in the message |
| Please correct the document: describe in a sentence ... | Write the reason or the agreement in at least three words; "-" and "n/a" do not count |
| Please correct the document: Identified risks: add a row ... | Add a row with this topic, its risk, likelihood and severity to the table of identified risks |
| Please correct the document: the application is sent after the comment period ... | Wait for the end of the comments and answer them in the response matrix |
| Please correct the document: the last Final Report ended the project ... | No further period is possible. Send the commitment reports |
| Please correct the document: the accreditation must be valid on the day of the report | The VVB renews its accreditation first |
| Please correct the document: ... the application announced the source ... | Add a row for this category to the table of emissions, with the quantity 0 if there was none |
| Please correct the document: the baseline had carbonates ... | Enter the inorganic carbon that was measured, or say why it is lower now |
| Please correct the document: ... need an agreement with BCarbon | Ask BCarbon first. Then answer "Yes" to "BCarbon agreed to lost points, or to points moved by more than 10 m" and describe the agreement |
| Please correct the document: the products brought in ... tC | Enter quantity and carbon content of the products, and take off at least their product |
| Please correct the document: the opinion is positive although these items do not conform | Choose "Return for corrections" or close the open items |
