---
tags:
  - reference
---

# externalTableBlock

The block `externalTableBlock` shows records of an external API as a table, with filters, paging and a refresh button.

#### Usage

Place it like any interface block, in a container, a step or a navigation block, in a policy. It is not available in tools or modules.

<figure><img src="../../../../../.gitbook/assets/ui-external-table-block-settings.png" alt="The External table block settings in the policy configurator"><figcaption></figcaption></figure>

#### Properties

| Property | Meaning | Default |
|---|---|---|
| `dataSource` | Id of a data source of the policy | – |
| `parameters` | Bindings of the data source parameters, see below | none |
| `columns` | Paths of the data source fields to show, in order | all fields |
| `title` | Heading above the table | none |
| `description` | Line under the heading | none |
| `pageSize` | Records per page, capped by the data source's maximum | data source paging |
| `showRefresh` | Show the **Refresh** button. Off hides the button only: the 60-second cache and the `refresh` query parameter work as before | `false` |
| `emptyText` | Text shown when nothing matches | "No records found" |

#### Parameters

`parameters` maps a parameter name of the data source to how the block uses it. A parameter that is not listed uses the data source's own mode and value.

```json
{
  "methodology": { "source": "fixed", "value": "VM0047" },
  "search": { "source": "filter" }
}
```

| `source` | Meaning |
|---|---|
| `fixed` | The block always sends `value` |
| `filter` | Users enter the value |

#### Events

The block has no events.

#### API

`GET /policies/{policyId}/blocks/{uuid}`

| Query parameter | Meaning |
|---|---|
| `filter.<name>` | Value of the filter `<name>`, checked against its type, length and options |
| `page` | Page number, from 1 |
| `pageSize` | Records per page, capped by the data source |
| `refresh` | `true` skips the 60-second cache, unless the cached answer is younger than 10 seconds |

The response contains `items` (each with `fields`), `page`, `pageSize`, `total`, `fetchedAt`, `columns`, `filters` and, when the call failed, `error` with a stable `code` and a `message`. See the [Data Source Reference](../../external-data-sources/data-source-reference.md) for the error codes.

#### Validation

* "Data source is not selected".
* A reference to a data source or connection that does not exist is a warning.

#### Example

```json
{
  "blockType": "externalTableBlock",
  "tag": "projects_table",
  "dataSource": "3f5c0a52-1d2e-4a87-9c11-7f0b5c1e9a10",
  "parameters": { "search": { "source": "filter" } },
  "columns": ["projectId", "projectName", "status"],
  "pageSize": 10,
  "showRefresh": true
}
```

#### Related

* Task: [Show External Records in a Table](../../external-data-sources/show-external-records-in-a-table.md)
* Reference: [Data Source Reference](../../external-data-sources/data-source-reference.md)
