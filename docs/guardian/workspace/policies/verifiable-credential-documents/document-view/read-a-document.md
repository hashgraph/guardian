---
tags:
  - tasks
---

# Read a Document

Open a VC or VP document and find the values you need. See [Document View](README.md) for how the view works.

#### Prerequisites

* You can see the document, for example in a documents table of a policy open in the policy viewer.

#### Steps

**1. Open the document**

In the table row of the document, click the button that shows it. The policy author chooses its label. In the policy viewer, the document opens in the content area. In other pages, it opens in a dialog.

**2. Start from the Overview**

The Overview shows how many fields are provided and one card per section. Click a section card to open it, or **Document details** to see the ID, issuer, issue date and proof. For a map field, click **Open in** followed by the section name to go to the map.

<figure><img src="../../../../../.gitbook/assets/ui-document-view-details.png" alt="The Document details card: the document ID, the issuer, the issue date, the relayer account and Show proof"><figcaption></figcaption></figure>

<figure><img src="../../../../../.gitbook/assets/ui-document-view-overview.png" alt="The Overview of a document: the sections in the rail, the number of fields provided and one card per section"><figcaption></figcaption></figure>

A document without sub-schemas has no Overview: its details and fields are shown on one page.

**3. Move between sections**

Click a section in the rail on the left, or a sub-schema listed under the open section. At the bottom of each page, click the name of the previous or the next section, or **Overview**. Click **Hide menu** to hide the rail and **Show menu** to bring it back. On a narrow screen, click the section bar at the top to open the list.

**4. Choose a credential subject (if there are several)**

In the **Credential subject** row, click the subject you want. Use the paginator to see more subjects.

**5. Show the empty fields (optional)**

Click **Fields not provided**. Empty fields appear with *Not provided*. Click it again to hide them.

<figure><img src="../../../../../.gitbook/assets/ui-document-view-not-provided.png" alt="A section with the fields not provided shown as Not provided"><figcaption></figcaption></figure>

**6. Show the field metadata (optional)**

Click **Field metadata**. The key, type and path appear under each field label. Click the copy icon next to a path to copy it.

<figure><img src="../../../../../.gitbook/assets/ui-document-view-field-metadata.png" alt="A section with the key, type and path of each field under its label"><figcaption></figcaption></figure>

**7. Open records and files**

* In a list of records, click a record to open it, or click **Expand all** / **Collapse all**.

  <figure><img src="../../../../../.gitbook/assets/ui-document-view-records.png" alt="A section with a list of records: one row per record, with Expand all and Collapse all"><figcaption></figcaption></figure>

* For a long rich text value, click **Show more**.
* For a file, click **Open** to open it in a new tab. Click the copy icon to copy its link, or **CID** to copy its IPFS CID.
* In **Document details**, click **Show proof** to see the proof of the document.

**8. See or download the JSON (optional)**

Click **JSON** to see the raw document and **Document** to go back. Click **Download** to save the document as a JSON file.

**9. Change the version or edit the document (optional)**

If the document has several versions, choose one in **Select Revision**. If you own the document and it opened in the content area, click **Edit** to change its updatable fields. See [Data Entry Updatability](../../../schemas/schema-fields-reference/data-entry-updatability/README.md).

**10. Close the document**

Click **Back** in the content area, or **Close** in a dialog.

#### Result

You have read the values of the document, section by section, with the empty fields hidden or shown as you chose.

#### Troubleshooting

* **A section shows Nothing to show.** Every field of that part is empty. Click **Fields not provided** to see them.
* **The JSON view says This file is too large to view.** The document is larger than 1 MB. Click **Download** and open the file locally.
* **Clicking Open on a Dry Run file shows Allow pop-ups for this site to open the file.** The browser blocked the new tab. Allow pop-ups for the Guardian site and click **Open** again.
* **There is no Edit button.** You do not own the document, or it was opened in a dialog.
* **Edit is disabled.** The selected version is not the latest one, or the document was rejected or revoked.

#### Related

* Concept: [Document View](README.md)
* [Fill In and Submit a Request Form](../../request-forms/fill-in-and-submit-a-request-form.md)
* [Document Comparison](../document-comparison/README.md)
