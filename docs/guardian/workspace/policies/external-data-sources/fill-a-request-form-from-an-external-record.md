---
tags:
  - tasks
---

# Fill a Request Form from an External Record

Let users fill a request form from a record of an external registry by adding the **External lookup** addon under a request block. See [External Data Sources](README.md) for how the pieces fit together.

#### Prerequisites

* The policy has a data source for the registry. See [Add a Data Source to a Policy](add-a-data-source-to-a-policy.md).
* The policy has a request block with a schema, and you can edit the policy.

#### Steps

1. Open the policy in the [Policy Configurator](../policy-creation/policy-configurator.md).
2. Drag **External lookup** from the **Addons** group of the block library onto the request block (**Request** or **Request Vc Document Block Addon**). A request block can have only one External lookup addon.
3. Select the addon. Under **Data source**, choose the data source.
4. Under **Parameters**, choose for each parameter: **Data source default**, **Fixed value** or **Show as a filter**. A parameter shown as a filter becomes a search input in the form.
5. Under **Field mapping**, select **Add field** for each value to copy. Choose the form field and, next to it, the field of the record it is copied from. Form fields that are not mapped stay editable.
6. Under **Texts**, enter the **Source name**, for example "Verra Project Hub", and the **Record name** in singular, for example "project". All texts of the step are built from these two names.
7. Switch **Allow new record** off, under **Texts**, if users must pick a record. With it on, users can also start with an empty form.
8. Under **Result columns**, turn on the fields to show in the search results.
9. Save the policy and run it in dry run.

<figure><img src="../../../../.gitbook/assets/ui-external-lookup-addon-settings.png" alt="The External lookup addon settings: data source, parameters, field mapping, texts and result columns"><figcaption></figcaption></figure>

<figure><img src="../../../../.gitbook/assets/ui-lookup-step-choice.png" alt="The lookup step offering to find an existing record or enter a new one"><figcaption></figcaption></figure>

<figure><img src="../../../../.gitbook/assets/ui-lookup-step-search.png" alt="The lookup step with search filters and a list of matching records"><figcaption></figcaption></figure>

<figure><img src="../../../../.gitbook/assets/ui-lookup-filled-form.png" alt="The request form filled from the chosen record, with copied fields read-only and tagged with the source"><figcaption></figcaption></figure>

#### Result

When a user starts a new document, the form has a first step named after the source. The user either picks "I have a project in Verra Project Hub", searches and selects **Use** on a row, or chooses "Create a new project". After **Use**, the mapped fields are filled and read-only, each tagged "From Verra Project Hub", and a banner "Filled from Verra Project Hub" names the record and counts the read-only fields. **Change project** returns to the search. Editing or duplicating a document does not show the step. A draft keeps the copied fields read-only.

#### Troubleshooting

**The editor reports "Source name is empty" or "Record name is empty".** Fill both under **Texts**.

**The editor reports that a Request block can have only one External lookup addon.** Remove the extra addon.

**The editor reports that the addon belongs under a Request block.** Move it onto a request block of the policy. It is not available in tools or modules.

**The first choice is disabled.** The connection is missing on this instance. Users can still create a new record if **Allow new record** is on.

#### Related

* Concept: [External Data Sources](README.md)
* Task: [Add a Data Source to a Policy](add-a-data-source-to-a-policy.md)
* Task: [Show External Records in a Table](show-external-records-in-a-table.md)
* Reference: [externalLookupAddon](../policy-creation/introduction/external-lookup-addon.md)
