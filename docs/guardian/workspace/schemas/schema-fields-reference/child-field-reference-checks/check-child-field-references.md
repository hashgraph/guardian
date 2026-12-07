---
tags:
  - tasks
---

# Validate Sub-Schema Field References

Guardian validates that conditions and Repeatable Field Links of parent schemas still match the fields of their sub-schemas. More: [Sub-Schema Field Reference Validation](README.md).

#### Steps

1. Run the check: click **Save all** or **Validate** in the schema editor, or **Validate** in the policy editor.
2. Read the warning. Its first line names the parent schema, the second its rule, the third what is wrong, the fourth what to do.
3. Open that parent schema and fix the rule, or put the field back in the sub-schema. A published schema is fixed in a new version.

#### The API

All three buttons call `POST /api/v1/schemas/validate-references`. It saves nothing. The body has one key:

| Body | Called by |
| --- | --- |
| `{ "schemas": [ … ] }` | **Save all**; schema **Validate** with unsaved changes |
| `{ "schemaId": "<id>" }` | schema **Validate** without changes |
| `{ "policyId": "<id>" }` | policy **Validate** |

The reply is `{ "warnings": [ … ] }`. Each warning has a `reason` and the four-line `message` the editor shows. An empty list means all rules match.

#### Warnings

| `reason` | When |
| --- | --- |
| `missing-condition-predicate` | A condition's IF field is gone. |
| `missing-condition-target` | A condition's THEN or ELSE field is gone. |
| `unusable-condition-field` | The condition editor no longer offers the field, for example it became a list. |
| `invalid-condition-value` | The field no longer accepts the compared value, or its Read-only Default never equals it. |
| `changed-condition-rule` | The field changed so the condition no longer fits, for example it became optional. |
| `missing-linked-list` | A Repeatable Link's list is gone. |
| `unusable-linked-list` | The link editor no longer offers the list. |
| `missing-copy-source`, `missing-copy-target` | A copied field is gone. |
| `unusable-copy-field` | The link editor no longer offers a copied field. |
| `missing-link-title`, `unusable-link-title` | The row title field is gone or no longer offered. |
| `read-only-copy-target` | The copy target got a Read-only Default. |

Example `message`:

```
Schema "Project"
Condition "choice = 'Forest'"
The condition checks "address → country", but this path does not resolve to a field in schema "Address".
Update the condition or add the field.
```

#### Related

* Concept: [Sub-Schema Field Reference Validation](README.md)
* Concept: [Cross-Schema Conditions](../cross-schema-conditions/README.md)
* Concept: [Repeatable Field Links](../repeatable-field-links/README.md)
