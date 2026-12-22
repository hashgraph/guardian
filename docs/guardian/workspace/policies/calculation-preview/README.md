---
tags:
  - concept
  - tag: new
    primary: true
---

# Calculation Preview

Calculation Preview lets a user see what a policy will calculate before submitting a form. The policy runs its normal calculation chain on the values entered so far and shows the resulting documents. Nothing is saved, sent to Hedera or minted.

#### The problem it solves

A Request form often feeds a long calculation chain: Custom Logic, Math and Calculate blocks, Save blocks and token blocks. Without a preview, the only way to see the result is to submit the form. That creates a real document, and a mistake means starting again. The user also has to fill every required field, even the fields the calculation does not use.

For example, a project developer wants to know the expected emission reductions of a monitoring report before the report is complete. With Calculation Preview they fill in only the values the calculation reads, click **Preview**, and see the calculated total. If the number looks wrong, they change a value and run Preview again.

#### How it works

**Turn it on in the form.** Calculation Preview is a switch in the **More actions** menu of the form of a Request block (requestVcDocumentBlock). Forms opened from a Request document addon button do not have it, and it does not run in remote policies. It works in Dry Run and in published policies. It is off by default, and the setting is remembered in the browser for each user, policy and form.

**Only the fields the calculation reads are required.** When Preview is on, Guardian runs the calculation chain to find the fields it actually reads, and only those are required. The banner above the form and the section counters show how many there are. Fields that the form hides by its own conditions are never required.

**The required fields follow the user's choices.** A calculation can take different branches, for example a script that reads different fields depending on the project type. Guardian checks the required fields again when the user changes a field that is not typed in (a list, checkbox, date or time, Table, GeoJSON or SentinelHUB field), adds or removes a row or a section, uploads a file, or fills the form with test data, restored values or an imported draft. Typing in a text or number field does not start a check: the check runs at the next of these actions, when another section is opened, or when the user clicks **Preview**. During a check, empty fields are given placeholder values (the first option of a list, 0, `false` or empty text).

**Missing values are listed before the calculation.** If a needed value is empty, Preview does not run. A page lists each missing field with a link to it. A zero or `false` counts as a filled value. Failed [schema rule](../../defining-schema-rules-using-ui.md) checks are listed too, for information only: they do not block Preview.

**The results show the whole document chain.** The results page lists the documents in chain order, starting with the input document, and marks each one as an input, intermediate or final document. A final document is the last document saved in a branch that reached its end without failing, when it differs from the input. The page opens the first final document, or the last document when none is final. Each document opens in the usual document viewer.

**Incomplete results are shown, not hidden.** If a block in the chain fails, or does something Preview cannot reproduce on its temporary copy of the data (some database reads and aggregations), the page still shows the documents created before that point, and the error messages are available, each with the type of the block that produced it.

**Ordinary submission is not affected.** With Preview off, the form works as usual. Submitting always runs a new, ordinary submission. It does not reuse Preview results.

#### Key distinctions

* **Preview uses the same calculation as submission.** Given the same values, Preview and ordinary submission produce the same calculated values and take the same branches. Later blocks in the same Preview see the temporary documents of earlier blocks.
* **Preview stops where the policy waits.** Only the steps that run automatically are previewed. A branch ends at a block that waits for a user, such as an approval button, a Multi Sign or a Token Confirmation block, and timers are not started. Documents that would be created after that point are not shown.
* **A successful Preview does not guarantee a valid submission.** Preview skips the checks of fields the calculation does not read, the schema validation of the document and the Document Validator blocks attached to the Request block. Ordinary submission runs all of them.
* **Preview leaves nothing behind.** It creates no documents, Hedera messages, tokens or notifications, and it does not change token balances.
* **HTTP Request blocks send real requests.** An HTTP Request block in the chain calls its external service on every Preview run, including the automatic required-field checks, where empty fields carry placeholder values.
* **Table and GeoJSON files are not stored.** The table contents are sent with the preview request instead of being uploaded to IPFS, up to 10 MB for all the tables of the form together, and imported GeoJSON or KML files are not saved. Files chosen in File or Image fields are different: they are uploaded as soon as they are selected, with or without Preview.

#### Related

* Task: [Preview Calculations Before Submitting](preview-calculations.md)
* Block: [Request VC Document Block](../policy-creation/introduction/request-workflow-block.md)
* [Request Forms](../request-forms/README.md) - how the form that runs Preview works
* [Testing/Debugging code for Calculate and Custom Logic Block](../testing-debugging-code-for-calculate-and-custom-logic-block-using-ui.md) - test a single block instead of the whole chain
