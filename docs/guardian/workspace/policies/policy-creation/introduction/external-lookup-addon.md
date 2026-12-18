---
tags:
  - reference
---

# externalLookupAddon

The addon `externalLookupAddon` adds a first step to a request form, where the user finds a record in an external registry and copies it into the form.

#### Usage

Place it as a child of [`requestVcDocumentBlock`](request-workflow-block.md) or [`requestVcDocumentBlockAddon`](request-vc-document-block-addon-requestvcdocumentblockaddon.md) in a policy. It is not available in tools or modules, and validation reports it under any other parent.

<figure><img src="../../../../../.gitbook/assets/ui-external-lookup-addon-settings.png" alt="The External lookup addon settings in the policy configurator"><figcaption></figcaption></figure>

#### Properties

| Property | Meaning | Default |
|---|---|---|
| `dataSource` | Id of a data source of the policy | – |
| `parameters` | Bindings of the data source parameters, as for [`externalTableBlock`](external-table-block.md) | none |
| `mapping` | List of `{ "field": "<form field>", "source": "<data source field path>" }` | empty |
| `sourceName` | Name of the registry, used in all texts | – |
| `recordName` | Name of a record, singular, used in all texts | – |
| `columns` | Paths of the data source fields shown in the results | all fields |
| `allowNew` | Offer "Create a new `<record>`" | `true` |

#### The request form

* The form gets a first step named after `sourceName` when a new document is created. Editing and duplicating skip it.
* The step offers "I have a `<record>` in `<source>`" and, if `allowNew`, "Create a new `<record>`".
* The search shows the filters and the results, with **Use** on each row, paging, a debounced search and **Refresh**. A refresh asks the registry again only when the shown answer is older than 10 seconds.
* **Use** fills the mapped fields and shows them read-only, each with the tag "From `<source>`" next to its label. The banner "Filled from `<source>`" names the record, says how many fields are read-only and has **Change `<record>`**.
* Read-only is a convenience of the form. The server does not compare the submitted values with the registry, and the document goes through the approval of the Standard Registry like any other.
* Going back and choosing another record or "Create a new `<record>`" clears the copied values.
* A draft keeps the data source, the copied fields and the banner, so the fields stay read-only when it is restored.
* If the connection is missing on this instance, the first choice is disabled.

#### Events

The addon has no events.

#### API

`GET /policies/{policyId}/blocks/{uuid}` with the same query parameters and response as [`externalTableBlock`](external-table-block.md), plus `fixed` (the fixed parameters), `mapping`, `sourceName`, `recordName` and `allowNew`. The request block's own response has `lookup.id` when it has the addon.

#### Validation

* "Data source is not selected", "Source name is empty", "Record name is empty".
* "The External lookup addon belongs under a Request block".
* "A Request block can have only one External lookup addon".
* A mapping row without a form field, a form field mapped twice, or a source field that the data source does not have.

#### Example

```json
{
  "blockType": "externalLookupAddon",
  "tag": "project_lookup",
  "dataSource": "3f5c0a52-1d2e-4a87-9c11-7f0b5c1e9a10",
  "parameters": { "search": { "source": "filter" }, "program": { "source": "fixed", "value": "VCS" } },
  "mapping": [
    { "field": "verraId", "source": "projectId" },
    { "field": "projectName", "source": "projectName" }
  ],
  "sourceName": "Verra Project Hub",
  "recordName": "project",
  "columns": ["projectId", "projectName", "status"],
  "allowNew": true
}
```

#### Related

* Task: [Fill a Request Form from an External Record](../../external-data-sources/fill-a-request-form-from-an-external-record.md)
* Reference: [Data Source Reference](../../external-data-sources/data-source-reference.md)
