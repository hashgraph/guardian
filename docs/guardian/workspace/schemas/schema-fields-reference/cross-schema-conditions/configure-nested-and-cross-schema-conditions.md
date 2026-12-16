---
tags:
  - tasks
---

# Configure Nested and Cross-Schema Conditions

Set up a condition where the trigger field, the controlled fields, or both live inside referenced sub-schemas.

### Prerequisites

* The schema you are editing already has at least one field of type **Sub-Schema** referencing a loaded sub-schema.
* For cross-schema conditions, you need at least two Sub-Schema fields referencing different sub-schemas.

### Steps

#### Use a nested field as the IF trigger <a href="#use-a-nested-field-as-the-if-trigger" id="use-a-nested-field-as-the-if-trigger"></a>

1. Open the schema in the schema editor and switch to the **Conditions** tab.
2. Click **Add condition**.
3. Open the IF field picker. Fields are grouped: **This schema** at the top, then one group per referenced sub-schema labelled with the sub-schema's name.

   <figure><img src="../../../../../.gitbook/assets/ui-conditions-if-field-picker.png" alt="The IF field picker listing the fields of This schema, followed by one group per sub-schema"><figcaption></figcaption></figure>

4. Select a field from one of the sub-schema groups.
5. Enter the match value in the field to the right of the picker.
6. Add THEN and ELSE fields with the **Select field…** picker of each branch, as for any condition.
7. Save the schema.

#### Add cross-schema targets to a THEN or ELSE branch <a href="#add-cross-schema-targets-to-a-then-or-else-branch" id="add-cross-schema-targets-to-a-then-or-else-branch"></a>

Continue from step 5 above, or open an existing condition that already has a nested IF field set.

6. In the THEN (or ELSE) branch, open the **Select field…** picker. Below **This schema**, it lists one group per referenced sub-schema; select a field from one of them. The field is added to the branch with its path (for example `Project › Location`) and an **open** link to its sub-schema.

   <figure><img src="../../../../../.gitbook/assets/ui-conditions-nested-target.png" alt="A THEN branch with a target inside a sub-schema, shown with its path and an open link"><figcaption></figcaption></figure>

7. Repeat for any additional target fields across other sub-schemas. A field already used in another condition is disabled, with the tooltip *Already used in another condition*.
8. Save the schema.

{% hint style="info" %}
A sub-schema field in THEN alone already hides the target field in the form when the condition does not match.
{% endhint %}

### Result

When a user fills in the parent form:

* The condition from the IF field is taken from the target sub-schema.
* When its value matches, the THEN target fields appear in the form; otherwise the ELSE target fields appear.
* Target fields of the branch that is not active are hidden and must not be submitted.

### Troubleshooting

**Sub-schema fields do not appear in the IF picker.**\
The sub-schema must be fully loaded in the editor. If a group is missing, check that the Sub-Schema field has a valid schema type assigned and that the referenced schema is available in your policy context.

### Related

* Concept: [Cross-Schema Conditions](README.md)
* Task: [Creating Schema using UI](../../create-schema.md)
* Reference: [Conditional and Visibility Logic](../../best-practices-to-implement-schema/conditional-and-visibility-logic.md)
