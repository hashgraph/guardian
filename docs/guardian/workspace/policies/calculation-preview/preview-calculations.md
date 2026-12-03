---
tags:
  - tasks
---

# Preview Calculations Before Submitting

Run a policy's calculations on the values you have entered and check the result before you submit the form. See [Calculation Preview](README.md) for how it works.

#### Prerequisites

* You have a policy with a Request block (requestVcDocumentBlock) whose chain contains calculation blocks, such as Custom Logic, Math or Calculate. The policy can be in Dry Run or published, but not a remote policy. Forms opened from a Request document addon button do not offer Preview.
* You have a role in the policy that can open the form.

#### Steps

**1. Turn on Calculation Preview**

1. Open the Request form.
2. Click **More actions** (`…`) in the top right corner of the form.
3. Turn on **Calculation preview**. The hint below it says *Run this policy's calculations without creating documents*.

   <figure><img src="../../../../.gitbook/assets/ui-calc-preview-switch.png" alt="The More actions menu of the request form with the Calculation preview switch highlighted"><figcaption></figcaption></figure>

The form now shows the banner *Calculation preview is on.* The banner also shows how many fields the calculations read, for example *Only the 6 fields the calculations read are required.* The submit button changes to **Preview**, and the steps at the top change to **Fill form** and **Calculation preview**. The banner has an **Exit calculation preview** button on its right side.

<figure><img src="../../../../.gitbook/assets/ui-calc-preview-banner.png" alt="The request form with Calculation preview on: the banner, the Fill form and Calculation preview steps and the Preview button"><figcaption></figcaption></figure>

**2. Fill in the required fields**

1. Fill in the fields marked as required. The sidebar and section headers count only these fields.
2. If you change a list, checkbox, date, Table or GeoJSON field, add or remove a row or a section, upload a file, or use **Fill with test data** or **Restore values**, Guardian checks the required fields again. The counters can change, because a different choice can lead the calculation down a different branch. While a check runs, the form is locked and shows *Running calculation preview…*.

Typing in a text or number field does not start a new check. The required fields are checked again when you open another section or click **Preview**.

**3. Run the preview**

1. Click **Preview**.
2. If a value the calculation needs is still empty, a page opens with the heading *The calculations need N more values*. Each empty field is marked **Missing**. Click **Go to field** next to a field, or **Fix first error**. Fill in the value and click **Preview** again. Failed **Rule checks** listed on the same page are for information and do not block Preview.

   <figure><img src="../../../../.gitbook/assets/ui-calc-preview-missing-values.png" alt="The page The calculations need N more values, with the missing fields and Go to field"><figcaption></figcaption></figure>

3. When all needed values are filled in, the form is locked and shows *Running calculation preview…* while the chain runs. Then the **Preview results** page opens.

**4. Check the results**

1. Review the document list on the left. The **Input document** is first, followed by the documents the chain produced. The page opens the first **Final document**, or the last document when none is final.

   <figure><img src="../../../../.gitbook/assets/ui-calc-preview-results.png" alt="Preview results: the input document, the intermediate documents collapsed in one row, and the final document open"><figcaption></figcaption></figure>

2. Intermediate documents are collapsed into a row with arrows, for example **1 intermediate document**. Click the row to show them.
3. Click a document to open it. Use the **Document** or **JSON** view to check the calculated values.
4. If an **Incomplete result** button is shown, click it. The page *The preview is incomplete* lists the messages from the chain, each with the type of the block that produced it. Click **Back to results** to return to the document list.

   <figure><img src="../../../../.gitbook/assets/ui-calc-preview-incomplete.png" alt="The page The preview is incomplete, with the message of the block that stopped the chain"><figcaption></figcaption></figure>

**5. Change values or submit**

* To change a value, click **Back to the form**. Your values are kept. Then click **Preview** again.
* To submit the form for real, click **Exit calculation preview** on the banner, or turn off **Calculation preview** in **More actions**. Then submit the form as usual with **Validate & Create** (**Validate & Update** when you edit a document). The form now checks all required fields, as usual.

#### Result

You see the documents the policy would create from your values, with the final result marked. No documents, messages or tokens are created. When you submit the form with Preview off, Guardian runs the ordinary submission from the start.

#### Troubleshooting

**Why does the number of required fields change?** The calculation took a different branch after you changed a choice. Only the fields of the current branch are required.

**Why did Preview ask for a field after I clicked Preview?** The field is used only in a branch that ran with your latest typed values.

**What does "Could not determine every field the calculation needs" mean?** The required-field check could not run the whole chain with placeholder values. Fill in the marked fields and run Preview again.

**Why is no document marked final?** No branch both saved a document and reached its end. Either a block failed (click **Incomplete result**), or the chain does not save a document before it ends or waits for a user, for example at an approval step.

**Why does Preview say the tables are too large?** In Preview the table contents are sent with the request, and all tables of the form together can be at most 10 MB.

**Why does the submission fail after a successful Preview?** Preview checks only the fields the calculation reads. Ordinary submission checks the whole form. Fill in the remaining required fields.

**Why did an external service receive a request?** HTTP Request blocks send their requests during Preview and during the required-field checks, as on submission.

#### Related

* Concept: [Calculation Preview](README.md)
