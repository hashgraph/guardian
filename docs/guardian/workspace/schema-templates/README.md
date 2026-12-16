---
tags:
  - tag: new
    primary: true
  - concept
---

# Schema Templates

### The problem it solves

Policy authors often need to reuse the same schema standard across multiple policies. Without Schema Templates, each policy owns and maintains its schemas independently. This makes it hard to apply a shared standard, control which schema parts may be changed, and safely update policies when the standard changes.

Schema Templates solve this by introducing a standalone Guardian entity that owns schemas and template configuration outside a policy. A policy can apply a template, receive policy-local copies of the template schemas and keep template restrictions.

This supports:

* reusable schema standards across policies;
* more than one template applied to the same policy at once, each mapping to a distinct form type or version (for example VCS Project Description v5a and VCS Monitoring Report v5a applied together);
* schema and field restrictions enforced in both UI and backend;
* safe detach from a template without losing imported schemas;
* template versioning and update previews;
* policy import/export with the exact restrictions that were active at export time.

### How it works

A Schema Template is stored as its own entity with name, description, status, version, previous version, topic id, message id, owner, creator, and configuration.

Template schemas are regular Guardian schemas stored with `category = TEMPLATE`. They belong to the template through `templateId`. Each template schema has a stable `templateSchemaId`, and each template field has a stable `templateFieldId`. These identifiers are the logical reference used when schemas are copied to policies or compared across template versions.

Template configuration is a map keyed by template schema identity:

```json
{
  "schemas": {
    "template-schema-id": {
      "schemaSettingsLocked": true,
      "customFieldsLocked": false,
      "conditionsLocked": false,
      "repeatableLinksLocked": false,
      "guidelines": "Use this schema for project registration data.",
      "featured": true,
      "fields": {
        "template-field-id": {
          "locked": true,
          "guidelines": "Enter the external registry identifier."
        }
      },
      "conditions": {
        "condition-signature": {
          "locked": true
        }
      },
      "repeatableLinks": {
        "dependent-template-field-id": {
          "locked": true
        }
      }
    }
  }
}
```

The configuration controls:

* **Lock schema settings**: whether schema name, description, and entity type can be changed.
  * `schemaSettingsLocked: false` allows changes. `true` prevents them.
* **Lock custom fields**: whether policy developers can add custom fields to the schema.
  * `customFieldsLocked`: `false` allows custom fields, while `true` prevents them.
* **Lock custom conditions**: whether policy developers can add new conditions to the schema.
  * `conditionsLocked`: `false` allows new conditions, while `true` prevents adding them. It is add-only - it does not block editing or removing an existing condition, which is governed by each condition's own lock below.
* **Lock custom repeatable links**: whether policy developers can add new repeatable field links to the schema.
  * `repeatableLinksLocked`: `false` allows new links, while `true` prevents adding them. Like conditions, it is add-only and does not block editing or removing an existing link.
* **Featured**: marks a template schema so it stands out in schema lists.
  * `featured: true` shows a filled star next to the schema and sorts it first within its topic on the main Schemas grid, and also in policy configurator schema-picker dropdowns. `false` (the default) does neither.
  * Denormalized onto the schema itself as `templateFeatured` when the template is saved, since template configuration is not queryable on its own - this is what powers the grid sort and the star shown outside the template config editor.
* **Lock field**: whether an individual template field can be edited or removed.
  * `locked: false` allows edits or removal. `true` prevents them.
  * Template-owned fields are locked by default.
* **Lock condition**: whether an individual condition can be edited or removed.
  * Keyed in `conditions` by the condition's trigger signature. `locked: true` prevents changing or removing that specific condition. Conditions are unlocked by default (opt-in), unlike fields.
* **Lock repeatable link**: whether an individual repeatable field link can be edited or removed.
  * Keyed in `repeatableLinks` by the dependent field's `templateFieldId`. `locked: true` prevents changing or removing that specific link. Links are unlocked by default (opt-in), unlike fields.
* **Guidelines**: notes written by the template author for policy developers.
  * Schema guidelines are stored on the schema configuration.
  * Field guidelines are stored on the field configuration.
  * Guidelines are copied into the policy snapshot and shown in the schema editor after the template is applied.

When a template is applied to a policy, Guardian copies the template schemas into the policy topic as `POLICY` schemas. The copied schemas keep `templateId`, `templateSchemaId`, and field-level `templateFieldId` metadata. Guardian also rewrites sub-schema references so copied policy schemas point to each other instead of the original template schemas.

Guardian then creates a policy-specific `SchemaTemplateSnapshot`. The snapshot is the source of truth for restrictions in the policy editor. This is important because draft templates can keep changing during development, while an already-applied policy should not change silently.

The policy stores a lightweight binding with template identity, snapshot id, state hash, apply timestamp, and a schema map from template schema ids to copied policy schema ids. Heavy snapshot content is stored in GridFS.

When a template is detached, Guardian removes the policy binding, deletes the snapshot, clears template metadata from schemas and fields, and keeps the imported schemas as normal editable policy schemas.

When an applied template is updated, Guardian compares:

* the current template selected by the user;
* the snapshot that was applied to the policy;
* the current policy schemas.

The update preview groups changes into separate Schema, Fields, Conditions, and Repeatable Links sections. Locked template fields and locked schema settings are overwritten by the template. Allowed custom fields are preserved. Custom fields are removed when the new template configuration does not allow them. Removed template schemas with policy custom work require user resolution, and so do unlocked template fields that were edited or deleted in the policy: the user keeps the policy's version of the field or resets it to the template's (see [Update an Applied Schema Template](update-an-applied-schema-template.md)).

Conditions and repeatable links are matched across template versions by identity (a condition by its trigger field(s) and value, a link by its dependent field), so the preview reports them as added, removed, or changed. A condition whose trigger value a policy developer edited (for example `A == 2` changed to `A == 3`) no longer matches the template's own condition; updating the template reverts it to the template version unless the edited condition reveals custom policy fields, in which case the preview raises a conflict to resolve.

### Key distinctions

* Schema Templates are standalone entities, not only another schema category tab.
* Template schemas use `category = TEMPLATE`; copied policy schemas use `category = POLICY`.
* `templateSchemaId` identifies the logical template schema across copies and versions.
* `templateFieldId` identifies the logical template field across copies and versions.
* Policy editor locks come from the applied snapshot, not directly from the mutable template.
* Draft template changes do not automatically change already-applied policies.
* Published templates are immutable; changes require a new draft version.
* Detach removes template restrictions and, unless you ask for the schemas to be deleted as well, keeps the imported schemas.
* Template-owned policy schemas cannot be deleted before detach.
* A policy can have more than one applied template at the same time, each bound independently with its own snapshot and schema map.
* **Schema Templates** on the policy row opens one management dialog listing **Applied templates** (each with its own update and detach action) and **Available templates** (each with an apply action). The action is enabled only on draft policies.
* Updating a binding can either refresh it from the same template or switch it to a different template or version.
* Detaching can optionally delete the copied schemas, except any that another schema in the policy still references.
* A policy linked to a draft template or unresolved snapshot cannot be published.
* Policy import can link to a matching template, select a local template, or detach restrictions.

### Troubleshooting

**Why can't I delete a schema template?**

The template is used by one or more policies. Detach it from every listed policy. Then delete the template.

**Why can't a policy import link to its template?**

The referenced template is unavailable on this instance. In the import preview, select a matching local template. You can also detach template restrictions to continue.

### Related

* Task: [Create a Schema Template](create-a-schema-template.md)
* Task: [Configure Schema Template Guidelines](configure-schema-template-guidelines.md)
* Task: [Mark a Schema as Featured](mark-a-schema-as-featured.md)
* Task: [Apply a Schema Template](apply-a-schema-template.md)
* Task: [Try a Schema Template](try-a-schema-template.md)
* Task: [Update an Applied Schema Template](update-an-applied-schema-template.md)
* Task: [Detach a Schema Template](detach-a-schema-template.md)
* Task: [Import a Schema Template](import-a-schema-template.md)
* Task: [Export a Schema Template](export-a-schema-template.md)
* Guardian schemas documentation: [Schemas](https://guardian.hedera.com/guardian/standard-registry/schemas)
* Guardian policies documentation: [Policies](https://guardian.hedera.com/guardian/standard-registry/policies)
