---
tags:
  - concept
  - tag: new
    primary: true
---

# Cross-Schema Conditions

A cross-schema condition lets a field in one referenced sub-schema control a field in a **different** referenced sub-schema on the same parent. The condition is defined on the parent schema that owns both sub-schema references.

### The problem it solves

Sub-schemas are designed to stay independent and reusable across policies. Sometimes a field in one sub-schema must determine a field in another sub-schema.

Without cross-schema conditions, the usual workaround is to merge schemas or duplicate fields on the parent. Both approaches reduce reuse and make maintenance harder.

Cross-schema conditions keep that relationship on the parent schema. Each sub-schema stays self-contained.

### How it works

A cross-schema condition uses the same `if/then/else` structure as a regular condition, with two key differences.

**The IF trigger is a nested field.** The `if` clause points to a leaf field inside one referenced sub-schema. The condition editor shows these fields grouped under each sub-schema name.

**THEN and ELSE can target existing sub-schema fields.** The `then` and `else` branches can point to fields that already exist inside referenced sub-schemas, picked from the same **Select field…** list as the fields of the schema itself.

When a branch is active, the target field appears in its sub-schema. When inactive, the field is hidden and must not appear in the submitted document.

Guardian compiles this into a standard JSON Schema `if/then/else` block on the parent schema. It uses nested `required` rules and `false` property constraints.

### Key distinctions

The condition belongs to the **lowest common ancestor**. This is the schema that references both the sub-schema containing the `if` field and the sub-schema containing the target field.

That placement keeps the sub-schemas independent. Neither sub-schema needs to know about the other.

### Targets inside repeatable sub-schemas

A target can also be a field of a sub-schema that is a **repeatable** (array) reference. The condition then applies to **every entry** of that list:

* When the condition holds, the target field appears in each entry, and a required target must be filled in each one.
* When it does not hold, the target field is hidden in each entry and must not appear in any of them.
* An empty list has no entries to check, so it always passes.

Guardian compiles this by placing the rule under the list's `items`, so that it is enforced for each entry when the document is validated.

{% hint style="info" %}
A trigger that lives inside a repeatable sub-schema and controls a field outside any list is not supported, because it is unclear whether one entry or all of them should decide. When the target is in another repeatable sub-schema linked to the trigger's list by a [Repeatable Field Link](../repeatable-field-links/README.md), the condition is evaluated entry by entry. See [Array Element Conditions](../array-element-conditions/README.md) for conditions on list values.
{% endhint %}

### When a sub-schema field changes

A condition keeps pointing to the sub-schema fields it was built on. If one of those fields is later removed or changed, the condition no longer matches the sub-schema. Guardian then shows a warning when you click **Save all** or **Validate**. The warning never blocks saving.

```
Schema "Project"
Condition "choice = 'Forest'"
The condition checks "address → country", but this path does not resolve to a field in schema "Address".
Update the condition or add the field.
```

To fix it, open the schema named on the first line and update the condition, or put the field back in the sub-schema. A published schema cannot be edited: fix it in a new version.

### Related

* Task: [Configure Nested and Cross-Schema Conditions](configure-nested-and-cross-schema-conditions.md)
* Reference: [Conditional and Visibility Logic](../../best-practices-to-implement-schema/conditional-and-visibility-logic.md)
* Concept: [Sub-Schema Field Reference Validation](../sub-schema-field-reference-validation/README.md) — all warnings and the API behind them
