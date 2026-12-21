---
tags:
  - concept
  - tag: new
    primary: true
---

# Document View

The document view shows a Verifiable Credential (VC) or Verifiable Presentation (VP) document read-only. It uses the same sections, grid and record cards as the [request form](../../request-forms/README.md) that created the document, so a document reads the way it was filled in.

#### The problem it solves

A submitted document is a JSON file. Reading it raw means knowing the schema keys, scrolling through nested objects and finding the few filled values among many empty optional ones. Long methodology documents also need a way to jump to one part without scrolling through the rest.

The document view labels every value with its field name, groups the fields in sections with an Overview, hides the empty fields and keeps the JSON one click away.

#### How it works

**Where it opens.** In a policy's documents table, a button that shows a document opens the view in the content area of the policy viewer, in place of the navigation and the page, with a **Back** button. The header shows the policy name and the current step above the document title. In other places, such as the trust chain or block reports, the view opens in a dialog. The dialog has a button in its header that switches between a wide window and a half-width one.

**Sections follow the sub-schemas.** The document is split into sections by the same rule as the request form: each sub-schema of the top level closes a section and names it, and fields after the last one go into *Other details*. The rail on the left lists the **Overview**, **Document details** and the sections. Under the open section it lists the sub-schemas it contains. A section can carry badges with its number of failed rule checks and of discussion comments. Links at the bottom of each page lead to the previous and the next section. A document without sub-schemas has no rail: the document details and the fields are shown on one page.

**The Overview summarises the document.** Its title is the value of the first plain text field of the document, or the schema name. Tiles count the sections and the fields provided. A tile for failed rule checks is added when the policy has [schema rules](../../../defining-schema-rules-using-ui.md) for the document, and a tile for comments when discussions are shown. For each map (GeoJSON) field that has a value, a small map links to its section. Then comes one card per section, with its number of fields, how many are not provided, and a bar that shows how complete it is.

**Document details are on their own page.** The page shows the document ID, the issuer, the issue date and, when present, the relayer account, the evidence entries and the proof. The ID, the issuer and the relayer account have copy buttons. The proof is folded and opens on request.

**Section pages show the values.** The header of a section says how many of its fields are provided. Each sub-schema inside the section is shown as its own card, marked *Not added* when it is empty. A list of sub-schemas is shown as numbered record cards, titled with their first values, that open one at a time or all together, with pages for long lists. A failed rule check is shown under its field.

**Values are formatted by type.** Dates and times are formatted, links open in a new tab and have a copy button, e-mail addresses open the mail client, and units are shown next to numbers. Long rich text is clipped and can be expanded. A plain text field whose value contains HTML tags is shown as formatted text, after unsafe content is removed. A file stored in IPFS shows a thumbnail when it is an image, an **Open** button that opens the file in a new tab, and copy buttons for the link and for the CID. For a Dry Run file, which has no CID, **Open** loads the file from Guardian's own storage. When the policy has [formulas](../../formula-linked-definitions/README.md) linked to a field, a button next to the field shows them.

**Empty fields are hidden by default.** When the view opens, fields without a value are hidden. The **Fields not provided** switch shows them, marked *Not provided*. A field that has discussion comments, or the field a discussion message links to, stays visible. When every field of a part is hidden, the part shows *Nothing to show*. The switch is not remembered: the view always opens with empty fields hidden.

**Field metadata is the same setting as in the form.** The **Field metadata** switch shows the key, type and path of each field, with schema details such as allowed values, unit, default, linked formulas and schema rules. It is a per-user setting stored in the browser, shared with the **Show field metadata** switch of the request form.

**Several credential subjects are paged.** When a VC has more than one credential subject, a *Credential subject* row shows one button per subject, numbered and named after its type, five at a time with a paginator. Each subject has its own Overview and sections. A VP lists *Presentation details* and each credential in the rail. *Presentation details* shows the details of the presentation and a row per credential, and each credential opens with its own pages listed under it.

**The JSON is one click away.** A **Document** / **JSON** switch shows the raw document. The document view stays loaded while the JSON is shown, so switching back is instant. A JSON file larger than 1 MB is not displayed: download it instead. **Download** saves the document as a JSON file.

**Versions and editing.** When a document has several versions, a **Select Revision** list chooses which one to show. In the view that opens in the content area, the owner of the document sees an **Edit** button. It edits the updatable fields of the latest version and creates a new version. See [Data Entry Updatability](../../../schemas/schema-fields-reference/data-entry-updatability/README.md). Outside Dry Run, the same view can show the document's [discussions](../../../complex-iterative-review-and-approval-workflows/README.md) in a panel on the right.

#### Key distinctions

* **The view never validates.** It counts the fields provided, not the required answers, and it shows rule results without blocking anything.
* **Hiding empty fields changes only the display.** The JSON and the downloaded file always contain the whole document.
* **The content-area view and the dialog differ.** Editing and discussions are only available in the view that opens in the content area. The dialog is closed with **Close**.
* **The request form uses the same view.** The Submitted screen and the Calculation Preview results show documents with the same sections, but with every field shown and without the switches, discussions or **Edit**.

#### Related

* Task: [Read a Document](read-a-document.md)
* [Request Forms](../../request-forms/README.md)
* [Document Comparison](../document-comparison/README.md)
* [Data Entry Updatability](../../../schemas/schema-fields-reference/data-entry-updatability/README.md)
