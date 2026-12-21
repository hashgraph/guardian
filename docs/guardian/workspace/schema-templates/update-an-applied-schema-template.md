---
description: Update a draft policy from its applied schema template.
tags:
  - tasks
---

# Update an Applied Schema Template

Update a draft policy after its template changes. See [Schema Templates Concept](./).

### Prerequisites

* You are signed in as a Standard Registry user.
* You can manage draft policies and schema templates.
* The policy is a draft with at least one applied schema template.

### Steps

1. Open the **Policies** grid and find the draft policy with the applied template.
2. Select **Schema Templates** on that policy's row to open the management dialog.
3. In the **Applied templates** grid, select the update action on the binding you want to refresh. If more than one template is applied, only the selected one is affected.
4. Keep the currently bound template to refresh it, or pick a different template or version to switch the binding to it.
5. Review the comparison preview. Changes are grouped into separate Schema, Fields, Conditions, and Repeatable Links sections, each showing what was added, removed, or changed.
6. Resolve any reported schema, field, condition, or repeatable-link conflicts.
7. Confirm the update.

### Result

The policy receives the selected template's changes. Its stored template snapshot updates for that binding only - any other applied templates and their schemas are left unchanged. If you switched to a different template, the binding now points at that template instead.

### Troubleshooting

**Why does the update report a conflict?**

The update would discard work done in the policy, and Guardian will not guess what to keep. Conflicts are listed under **Resolve conflicts**, grouped by schema, and each one is labelled with its kind:

* **Changed in policy** - an unlocked template field was edited in the policy, and the update would overwrite the edit. The comparison shows the field **In the policy** and **In the template**.
* **Deleted in policy** - an unlocked template field was deleted from the policy, and the update would bring it back.
* **Removed from template** - the selected template version no longer contains a schema, condition, or repeatable link that the policy still has a copy of, particularly when that copy carries custom policy work the template never had.

Locked template fields never raise a conflict: the template's version always wins.

For each reported conflict, choose:

* **Keep policy changes** (**Changed in policy** and **Deleted in policy**) - the field keeps the policy's version: an edited field keeps the policy's edit, a deleted field stays deleted.
* **Reset to template** (**Changed in policy** and **Deleted in policy**) - the field takes the template's version, discarding the policy's edit or bringing the deleted field back.
* **Keep as custom** (**Removed from template**) - the copy stays in the policy: a schema as an ordinary schema with the template's restrictions removed, a condition or repeatable link as a custom one.
* **Remove** (**Removed from template**) - the copy is deleted from the policy.

**Reset to template** is the only choice for a field the template's conditions or repeatable links depend on, when the policy deleted it or renamed its key, because keeping the policy's version would leave them pointing at a field that no longer exists. **Remove** is not offered for a schema that another schema in the policy still points at, because deleting it would leave that schema referencing something that no longer exists. Those conflicts show the referencing schemas and can only be resolved by keeping the copy.

**Keep all** picks the keeping choice (**Keep policy changes** or **Keep as custom**) and **Reset all** picks **Reset to template** for every conflict that offers it, in one schema (buttons next to the schema name) or in all schemas (buttons next to **Resolve conflicts**). Neither picks **Remove**. A counter such as **3 of 5 resolved** shows how many conflicts have a choice.

Resolve every conflict before confirming the update.

**Why did my edited condition revert to the template's version?**

Conditions and repeatable links are matched to the template by identity - a condition by its trigger field and value, a link by its dependent field. If a policy developer edited an unlocked condition's trigger value (for example from `A == 2` to `A == 3`), it no longer matches the template's own condition, so updating the template reverts it to the template version. If the edited condition still reveals custom policy fields, the update raises a conflict instead so you can keep it as a custom condition.

**Why can't I switch to the template I picked?**

That template is already applied to this policy through another binding. A policy can hold a given template only once. Detach the other binding first, or pick a different template.



### Related

* Concept: [Schema Templates Concept](./)
