---
tags:
  - tasks
---

# Lock a Default Value

Make the Default value of a field read-only, so the form shows it and every document contains it. See [Read-only Default Values](README.md) for how it works.

#### Prerequisites

* The schema is open in the schema editor in **DRAFT** status.
* The field type supports a locked Default (not Table, GeoJSON, SentinelHUB, Rich Text with a file, or a whole sub-schema).

#### Steps

**1. Select the field**

Click the field in the schema editor. Its settings open on the right.

**2. Enter a Default value**

In the **Values** block, enter the value in **Default**. The **Read-only** checkbox appears next to **Default**.

**3. Turn on Read-only**

Select **Read-only**. To remove the lock later, clear the checkbox or clear the Default.

**4. Save the schema**

Click **Save all**. If another setting would give the field a different value, for example **Auto Calculate** or **Updatable field**, Guardian shows an error that names the field. Remove one of the two settings and save again.

#### Excel import and export

Read-only Default is supported in Excel import and export.

* When schemas are exported to Excel, each sheet has a **Read-only Default** column as its last column: `Yes` for a locked field, `No` for others.
* To lock a Default in Excel, write the value in **Default Value** and `Yes` in **Read-only Default**, then import the file. `No` or an empty cell leaves the field unlocked.
* A row with `Yes` and an empty Default imports without a lock.
* A row with `Yes` and a Default that does not fit the field type, such as text in a Number field, stops the import with an error that names the field.
* Workbooks without the **Read-only Default** column import as before, with no locks.

#### Result

In the policy form, the field shows its Default with a lock icon and cannot be edited. When the document is saved, this field always gets the Default. This is also true when the document is sent through the API with a different value or without the field.

#### Related

* Concept: [Read-only Default Values](README.md)
