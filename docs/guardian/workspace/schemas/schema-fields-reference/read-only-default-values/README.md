---
tags:
  - concept
  - tag: new
    primary: true
---

# Read-only Default Values

A schema author can lock the Default value of a field. The form shows the value, the user cannot change it, and every document created from the form contains it.

#### The problem it solves

Some values are set by the policy, not by the person filling in the form. For example, a project registration form may always use the same standard version or location format. With an ordinary Default, the user can still overwrite the value in the form or send a different one through the API, so the saved document does not always contain what the author intended.

A Read-only Default keeps the value fixed in the form and in the saved document.

#### How it works

* In the schema editor, a **Read-only** checkbox appears next to **Default** while the field has a Default value. Clearing the Default removes the lock.
* In the form, a locked field shows its Default with a lock icon and cannot be edited. This also applies to fields inside sub-schemas and list rows.
* When a document is submitted, from the form or through the API, Guardian writes the Default into every locked field, whatever value was sent.
* If a condition hides a locked field, the field stays empty in the document.
* Formulas that use a locked field calculate with its Default. A locked field can be the source of a [Repeatable Field Link](../repeatable-field-links/README.md).
* The lock is kept when the schema is exported, imported, used as a template or published. In Excel it is the **Read-only Default** column (`Yes` / `No`). Workbooks without this column import as before.

#### Key distinctions

* **Read-only Default is different from Hidden or Auto Calculate.** The user sees the value; it is not calculated.
* **Settings that would change the value are refused.** A locked field cannot also be Auto Calculate, an Updatable field, the target of a Repeatable Field Link, or a readonly preset of a request block. Guardian shows an error that names the field. A Default that does not fit the field type, such as text in a Number field, is refused the same way.
* **Not every field can be locked.** The option is not offered for Table, GeoJSON and SentinelHUB fields, Rich Text that references a file, a whole sub-schema or system fields. It is also not offered in any field of tag schemas and system schemas (for example, the Standard Registry and user profile schemas).

#### Related

* Task: [Lock a Default Value](lock-a-default-value.md)
* [How to set predefined schema values for defaults, suggestions, or testing?](../../setting-predefined-values.md)
