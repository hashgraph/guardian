---
tags:
  - concept
  - tag: new
    primary: true
---

# Sub-Schema Field Reference Validation

A parent schema can have conditions and Repeatable Field Links that use fields of its sub-schemas. When a sub-schema field is later removed or changed, those rules can stop matching it. Guardian checks for this and shows a warning. It never blocks saving.

#### The problem it solves

A sub-schema is edited on its own, often by a different person. The parent schema does not change when that happens, so its rules keep the old field names and types. Without a check, nobody notices until a form behaves wrongly: a field is not shown, or a condition never fires.

The check finds these rules right away and says which parent schema and which rule need attention.

#### Where the warning appears

* **Save all** in the schema editor. The schemas are saved, and a warning titled **Save all** stays on the screen until you close it.
* **Validate** in the schema editor. It checks the schema as Save all would save it, without saving. The result is titled **Validate schema**.
* **Validate** in the policy editor. The warnings appear with the other validation warnings on the **Policy** block.

All three use the same check. API clients can run it through `POST /api/v1/schemas/validate-references`.

#### What is checked

Only rules of draft parent schemas are checked: a published schema cannot be changed, so its rules are fixed in a new version.

* **Conditions**: the IF field, the THEN and ELSE fields, and the value the condition compares with.
* **Repeatable Field Links**: both linked lists, the copied fields, and the row title field.

A rule gets a warning when its field is gone, when the editor would no longer offer that field for this rule, or when the field changed so that the rule no longer fits it.

#### Related

* Task: [Validate Sub-Schema Field References](validate-sub-schema-field-references.md) — all warning messages and the API
* Concept: [Cross-Schema Conditions](../cross-schema-conditions/README.md)
* Concept: [Repeatable Field Links](../repeatable-field-links/README.md)
