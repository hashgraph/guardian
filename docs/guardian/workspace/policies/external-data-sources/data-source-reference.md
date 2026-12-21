---
tags:
  - reference
---

# Data Source Reference

Every setting of a data source, the JSON format and the errors that can appear.

#### Properties

| Property | Meaning | Default |
|---|---|---|
| `name` | Name shown in the editor and to blocks | – |
| `connection` | Name of the connection on the instance | – |
| `method` | HTTP method; only `GET` | `GET` |
| `path` | Absolute path added to the base URL, no query, no `..` | `/` |
| `parameters` | Request parameters, see below | none |
| `paging` | `pageParam`, `sizeParam`, `firstPage`, `maxPageSize` | `page`, `pageSize`, `1`, `100` |
| `response.format` | Only `json` | `json` |
| `response.itemsPath` | Path to the array of records; empty if the body is the array | empty |
| `response.totalPath` | Path to the total count | empty |
| `response.maxBytes` | Response size limit | 5 MB |
| `fields` | `path` and `label` of each value taken from a record | none |

#### Parameters

| Property | Meaning |
|---|---|
| `name` | Query parameter name |
| `label` | Name shown to users |
| `mode` | `fixed` is always sent; `filter` is an input for users |
| `value` | Value of a fixed parameter |
| `type` | Filter input: `text`, `date` or `select` |
| `minLength` | Minimum length of a text filter |
| `options` | Value and label pairs of a `select` filter |

#### Errors

| Code | Meaning |
|---|---|
| `connection-missing` | The connection does not exist on this instance |
| `unauthorized` | The API refused the key (401, 403) |
| `rate-limited` | The API is limiting requests (429); the message gives the wait if the API sent one |
| `unavailable` | The API is unavailable (500 and above) or did not answer |
| `bad-response` | Another error status, or a body that cannot be read |
| `unsupported-format` | The response is not JSON |
| `invalid-request` | The request is not valid, for example an undeclared filter |

#### Validation

* A tool or module has data sources: error `Data sources are not allowed in a tool|module: they belong to policies only`.
* **External table** or **External lookup** is inside a tool or module, edited on its own or included in a policy: error `Block "<tag>" (<type>) is not allowed in a tool|module: it belongs to policies only`.
* A block refers to a data source that does not exist: error.
* A column is not a field of the data source: error.
* A block binds a parameter the data source does not declare: error.
* A parameter cannot be bound to a document value; only fixed values and filters.
* The connection of a data source does not exist on this instance: warning.

#### Notes

* Try it shows the request line, the status and a preview of the response cut to 64 KB. Results of Try it are never cached; blocks cache a response for 60 seconds, and refresh skips the cache unless the cached answer is younger than 10 seconds.
* Try it needs two permissions: **Policies > Policy > Update** to edit the policy and **Settings > Connections > Read** to use a connection. It works only in draft and dry run.

#### Related

* Concept: [External Data Sources](README.md)
* Task: [Add a Data Source to a Policy](add-a-data-source-to-a-policy.md)
