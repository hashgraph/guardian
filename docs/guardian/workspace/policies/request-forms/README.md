---
tags:
  - concept
  - tag: new
    primary: true
---

# Request Forms

A request form is the form a user fills in to create a document in a policy. It is opened by a Request block (requestVcDocumentBlock) or by a button of a Request document addon (requestVcDocumentBlockAddon), and it is built from the block's schema.

#### The problem it solves

Methodology schemas often have dozens of fields spread over nested sub-schemas. On one long page, the user cannot see how much is left, which fields are wrong, or what happened after clicking the submit button. Errors shown on fields the user has not reached yet add noise, and a disabled submit button gives no reason.

The request form splits the schema into sections, counts the required answers, lists what prevents the document from being created, and ends with a confirmation that shows the created document.

#### How it works

**The form opens in the content area.** In the policy viewer, the form replaces the policy navigation and the page content until it is closed. Its header has a **Back** button, the name of the current navigation step and the form title. The block's **Type** decides how the form is reached: a Page block opens it as soon as the block is shown, and a Dialogue block shows a button that opens it. See [requestVCDocumentBlock](../policy-creation/introduction/request-workflow-block.md) for these settings.

**Sections follow the sub-schemas.** Going through the top-level fields in order, the simple fields collect until a sub-schema field. That sub-schema closes a section and gives it its name. Fields after the last sub-schema form a section called *Other details*. A schema without sub-schemas is shown as a single page without sections. When a schema has only one top-level field, a sub-schema that itself contains sub-schemas, its sub-schemas become the sections and a notice says so.

**A side rail and an Overview guide the user.** The rail on the left lists the Overview and the sections. Each section shows a progress ring, and the sub-schemas of the open section are listed under it. The Overview shows the overall progress and one card per section, with its state (*Not started*, *In progress* or *Complete*) and its count of required answers. The rail can be hidden, and the choice is remembered in the browser. On narrow screens, the rail is replaced by a bar that opens the list as a drawer.

**Progress counts required answers.** Each visible required field counts once. A required list counts once and is answered when it has at least one entry and every entry is valid. A required sub-schema counts once itself when it contains no required fields. Fields hidden by conditions, and optional sub-schemas that were not added, are not counted. The rail, the Overview, the section header and the footer show the same count.

**Fields are laid out on a grid.** Short fields, such as numbers, dates and Yes/No choices, share a row, up to four per row on a wide screen. Text, lists, sub-schemas, tables, maps and files take a whole row. An uploaded file has the same **Open** and copy buttons as in the [document view](../verifiable-credential-documents/document-view/README.md). A required field is marked with `*`. An optional field can show an *Optional* chip, and a value that still equals the schema default shows a *Default* chip. The schema author's [advisory text](../../schemas/schema-fields-reference/advisory-text/README.md) appears under the label. When the policy has [formulas](../formula-linked-definitions/README.md) linked to a field, they are shown under it and can be expanded. When the policy has [schema rules](../../defining-schema-rules-using-ui.md), the result of the rule is shown under the field.

**Sub-schemas are cards.** A sub-schema is a card that opens and closes, with a chip that says how many required answers are left. An optional sub-schema is empty until the user adds it. A list of sub-schemas (an array of objects) is shown as numbered record cards. Each record is titled with its first values, so the user can tell the entries apart without opening them.

**Errors appear when they are useful.** A fresh form shows no errors. An error appears on a field after the user leaves it, and on every invalid field after the user tries to create the document. Errors of a whole sub-schema or list appear only after that attempt. Values that were filled in for the user (a preset, a restored autosave, an edited or duplicated document) show no errors until they are changed or the user tries to submit. Messages are short instructions, such as *Enter a value*, *Select a value* or *Enter a number*. After a submit attempt, the rail marks the sections that contain errors.

**The submit button is never disabled by errors.** When the user clicks it and a field is invalid, nothing is sent. A validation results screen lists every error with its section and location, and links each one back to its field. The same screen lists the failed schema rule checks. Errors block the creation of the document. Rule checks do not: when every field is valid, the document is created even if a rule check fails.

**A stepper shows where the user is.** The steps are *Fill form*, *Validation results* and *Submitted*. If the block collects [evidence attachments](../verifiable-credential-documents/2076-including-data-manually-into-vc-documents.md) or uses [relayer accounts](../../../hedera/relayer-accounts.md), an *Evidence attachments* or *Relayer account* step is added before *Submitted*. These two steps are skipped in Dry Run. The *Validation results* step turns red and shows the number of errors while errors remain.

**The Submitted screen confirms the result.** After a successful submission, the form shows *Document submitted*, or *Changes submitted* when an existing document was edited. It lists the schema, the submission time, the role, the document ID and whether it was a Dry Run, and shows the created document read-only, in the [document view](../verifiable-credential-documents/document-view/README.md) or as JSON. The form is closed for editing. For a new document, the user can start another form, empty or prefilled with the same values. A prefilled copy creates a separate document.

**Progress is saved.** The form saves the values in the browser every two minutes when they changed, and offers them back the next time the form is opened. The header shows when the values were last saved. Saving a draft on the server, and the autosave, are described in [Managing Policy Drafts](../multiple-draft.md). The values can also be saved to a JSON file and loaded from it later, in the same form or on another computer.

**More actions are in the header.** In Dry Run, the form can be filled with generated test values. When the policy has passed a document back to the block (its RestoreEvent input, see [Events](../policy-creation/introduction/events.md)), the form can be filled with that document's values. The **More actions** menu holds the draft file actions, the field metadata switch and the [Calculation Preview](../calculation-preview/README.md) switch. Field metadata shows the key, type, path and schema details (allowed values, unit, default, conditional, schema rule, formulas) under each field label. It is a per-user setting stored in the browser, shared by every form and by the document view.

#### Key distinctions

* **Errors and rule checks are different.** Errors come from the schema (a missing required value, a wrong format) and block creation. Rule checks come from the policy's schema rules and are shown for information.
* **Autosave, draft and draft file are three different copies.** The autosave stays in the browser. A draft is a document stored by the policy. A draft file is a JSON file the user downloads and keeps.
* **Saving a draft is not always offered.** Page-type forms and forms that edit a submitted document have no draft button. Forms that edit a draft have one.
* **Addon forms have no Calculation Preview.** Forms opened from a Request document addon button work the same way otherwise.
* **Field metadata is display only.** It does not change the document or the validation.

#### Related

* Task: [Fill In and Submit a Request Form](fill-in-and-submit-a-request-form.md)
* Block: [requestVCDocumentBlock](../policy-creation/introduction/request-workflow-block.md)
* [Calculation Preview](../calculation-preview/README.md)
* [Managing Policy Drafts](../multiple-draft.md)
* [Document View](../verifiable-credential-documents/document-view/README.md)
* [Creating Policy Navigation (Stepper)](../policy-creation/creating-policy-navigation-stepper.md) - the step names shown in the form header
