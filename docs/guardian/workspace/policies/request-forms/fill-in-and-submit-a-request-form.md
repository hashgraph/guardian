---
tags:
  - tasks
---

# Fill In and Submit a Request Form

Fill in the form of a Request block and create the document. See [Request Forms](README.md) for how the form works.

#### Prerequisites

* The policy is published or in Dry Run, and it is open in the policy viewer.
* Your role has reached a step with a Request block (requestVcDocumentBlock) or a Request document addon button.

#### Steps

**1. Open the form**

A Page-type block opens its form by itself. If you closed it, click **Start** on the card that replaced it. A Dialogue-type block shows a button: click it.

If values were autosaved the last time, the **Restore Autosave** dialog asks whether to restore them. Click **Restore** to continue with them, **No** to start from the block's values, or **Cancel** to not open the form.

**2. Start from the Overview**

The Overview shows how many required answers are done and one card per section. Click **Start** (or **Continue**) to open the first section with missing answers, or click a section card. You can also click a section, or a sub-schema listed under the open section, in the rail on the left. Click **Hide menu** to hide the rail and **Show menu** to bring it back. A form without sub-schemas has no Overview: the fields are shown on one page.

<figure><img src="../../../../.gitbook/assets/ui-request-form-overview.png" alt="The Overview of a request form: the sections on the left with the required answers counter, the progress circle and one card per section"><figcaption></figcaption></figure>

**3. Fill in the sections**

Required fields are marked with `*`. In a section:

* Click the title of a sub-schema card to open or close it. **Expand all** and **Collapse all** in the section header act on every card of the section.
* For an optional sub-schema, click **Add** followed by its name to fill it in, or the delete icon to remove it.
* For a list of sub-schemas, click **Add** followed by its name to create a record, **Edit** to open a record and **Close** to fold it. The delete icon removes the record.
* For a field with a suggestion, click **Use suggestion** to copy the suggested value.

To change section, click **Next** or **Previous** in the footer, or the name of the next or previous section at the bottom of the page.

<figure><img src="../../../../.gitbook/assets/ui-request-form-section.png" alt="A section of a request form: the side rail, the advisory text under a label, a locked default value, and the footer with Jump to next missing"><figcaption></figcaption></figure>

**4. Find what is missing**

The footer shows *N of M required answered*. Click **Jump to next missing** to go to the next required field without an answer, starting from the current section.

**5. Use the header actions (optional)**

* **Fill with test data** (Dry Run only) fills the form with generated values.
* **Restore values** fills the form with the values of the document the policy passed back to the block. It is shown only when there is such a document.
* The `…` button (**More actions**) opens a menu:
  * **Save Draft To File** downloads the current values as a JSON file. **Restore From Draft File** loads such a file. If the form already has values, or the file was made for another form, a dialog asks you to confirm first.
  * **Show field metadata** shows the key, type and path of each field under its label. Click the copy icon next to a path to copy it.
  * **Calculation preview** runs the policy's calculations without creating documents. See [Preview Calculations Before Submitting](../calculation-preview/preview-calculations.md).

    <figure><img src="../../../../.gitbook/assets/ui-request-form-more-actions.png" alt="The More actions menu of a request form: Save Draft To File, Restore From Draft File, Show field metadata and Calculation preview"><figcaption></figcaption></figure>

**6. Save your progress (optional)**

Click **Save as Draft** (or **Save**) in the footer. The difference between the two buttons, and how to reopen a draft, are described in [Managing Policy Drafts](../multiple-draft.md).

**7. Validate and create the document**

Click **Validate & Create** in the footer. When every required answer is filled in, the same button is also on the Overview. When editing a submitted document, the button is **Validate & Update**.

If a field is invalid, nothing is sent and the **Validation results** screen opens:

* Click **Go to field** next to an error to return to that field, or **Fix first error** to go to the first one.
* Click **Back to the form** to return to where you were.
* After fixing the errors, click **Validate & Create** again. While errors remain, the **Validation results** step of the stepper is red: click it to check the form again without submitting it.

The **Rule checks** listed on the same screen do not prevent the document from being created.

<figure><img src="../../../../.gitbook/assets/ui-request-form-validation-results.png" alt="The Validation results screen: the number of errors to fix, one row per field with Go to field, and Fix first error"><figcaption></figcaption></figure>

**8. Complete the extra steps (if shown)**

If the block collects evidence, the footer button is **Add Evidence Attachments**. Click it, add a comment, click **Attach** to add files, then click **Validate & Create** (or **Select Relayer Account**). See [Including Data Manually into Verifiable Credential Documents](../verifiable-credential-documents/2076-including-data-manually-into-vc-documents.md).

If the block uses relayer accounts, click **Select Relayer Account**, choose **User Account**, **Use existing relayer account** or **New relayer account**, then click **Validate & Create**. See [Relayer Accounts](../../../hedera/relayer-accounts.md).

#### Result

The **Document submitted** screen shows the details of the new document and the document itself. Click **JSON** to see its raw content and **Document** to go back to the formatted view. From here you can:

<figure><img src="../../../../.gitbook/assets/ui-request-form-submitted.png" alt="The Document submitted screen: the details of the new document and its read-only view, with Duplicate as new draft and Create another"><figcaption></figcaption></figure>

* Click **Duplicate as new draft** to open a new form with the same values. Submitting it creates a separate document.
* Click **Create another** to open a new form for another document.
* Click **Back to** followed by the name of the current step (or **Back**) to close the form.

#### Troubleshooting

* **Validate & Create opens the Validation results screen instead of submitting.** At least one field is invalid. Fix the errors listed there.
* **There is no Save as Draft button.** The block is of type Page, or the form edits a submitted document. Drafts are not offered in these cases.
* **There is no Fill with test data button.** The policy is not in Dry Run.
* **Leave without saving? appears when you close the form.** The form has changes that were not saved. Click **Confirm** to discard them, or **Close** to stay in the form.

#### Related

* Concept: [Request Forms](README.md)
* [Read a Document](../verifiable-credential-documents/document-view/read-a-document.md)
* [Calculation Preview](../calculation-preview/README.md)
