---
tags:
  - tasks
---

# Lock a Default Value

Make the Default value of a field read-only, so the form shows it and every document contains it. See [Read-only Default Values](README.md) for how it works.

#### Prerequisites

* The schema is a policy, module, tool or template schema, open in the schema editor in **DRAFT** status.
* The field type supports a locked Default (not GeoJSON, SentinelHUB, a sub-schema or Rich Text with a file; Table, File and Help Text fields have no Default).

#### Steps

**1. Select the field**

Click the field in the schema editor. Its settings open on the right.

**2. Enter a Default value**

In the **Values** block, enter the value in **Default**. The **Read-only** checkbox appears next to **Default**.

**3. Turn on Read-only**

Select **Read-only**. To remove the lock later, clear the checkbox or clear the Default. Changing the field type clears both the Default and the lock.

<figure><img src="../../../../../.gitbook/assets/ui-read-only-default-values.png" alt="The Values block of the field properties, with a Default value and the Read-only checkbox selected"><figcaption></figcaption></figure>

**4. Save the schema**

Click **Save all**. If another setting would give the field a different value, for example **Auto Calculate** or **Updatable field**, Guardian shows an error that names the field. Remove one of the two settings and save again.

#### Excel import and export

Read-only Default is supported in Excel import and export.

* When schemas are exported to Excel, each sheet has a **Read-only Default** column as its last column: `Yes` for a locked field, `No` for others.
* To lock a Default in Excel, write the value in **Default Value** and `Yes` in **Read-only Default**, then import the file. `No` or an empty cell leaves the field unlocked.
* A row with `Yes` and an empty Default imports without a lock, and the import shows a warning.
* A row with `Yes` and a Default stops the import with an error that names the field when the field type cannot be locked (Table, GeoJSON, SentinelHUB, sub-schema, Rich Text with a file) or when the Default does not fit the field type, such as text in a Number field.
* Workbooks without the **Read-only Default** column import as before, with no locks.

#### Result

In the policy form, the field shows its Default and cannot be edited. When the document is saved, this field always gets the Default. This is also true when the document is sent through the API with a different value or without the field.

<figure><img src="../../../../../.gitbook/assets/ui-read-only-default-form.png" alt="A field with a locked default value: the Default badge, a lock icon and the value that cannot be edited"><figcaption></figcaption></figure>

#### Related

* Concept: [Read-only Default Values](README.md)
