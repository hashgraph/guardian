---
tags:
  - concept
---

# External Data Sources

A data source describes one endpoint of an external API that a policy reads from: which connection to use, the path, the parameters users can filter by, and which values to take from the response.

#### The problem it solves

Policies sometimes need records that live in another system, such as projects in the Verra Project Hub. A data source lets a designer describe that endpoint once, try it against the real API and reuse it, without writing code and without putting a key into the policy.

#### How it works

There are three layers. A **connection** is set up on the instance by a Standard Registry and holds the address and the key. A **data source** belongs to a policy and refers to a connection by name. Blocks of the policy refer to a data source.

A data source has **parameters**. A parameter is either a **fixed** value, which is always sent, or a **filter**, which becomes an input for users. Filters mirror the parameters of the API. A filter can be free text, a date or a **List of options**.

Guardian calls the API on demand, through the server, with the key of the connection. It stores nothing except the values that end up in a user's document. Dry run calls the real API too, because the endpoints only read data.

A data source is saved in the policy, so it is exported, imported and versioned with it. The connection is not: on import it is bound by name to a connection on the target instance.

#### Key distinctions

* A fixed parameter is never shown to users. A filter is, unless a block fixes or hides it.
* **Try it** works only for policies in draft or dry run. Published policies cannot be tried from the editor.
* Data sources belong to policies only. Tools and modules cannot have them, and the blocks that read from a data source cannot be placed in a tool or module, edited on its own or included in a policy. Validation reports both as errors.
* A missing connection does not block publishing. Policy validation shows a warning, and users see an error where the data would be.

#### Related

* Task: [Add a Data Source to a Policy](add-a-data-source-to-a-policy.md)
* Task: [Configure a List of Options for a Filter](configure-a-list-of-options-for-a-filter.md)
* Task: [Show External Records in a Table](show-external-records-in-a-table.md)
* Task: [Fill a Request Form from an External Record](fill-a-request-form-from-an-external-record.md)
* Task: [Export and Import Data Sources](export-and-import-data-sources.md)
* Concept: [External Connections](../../../platform/external-connections/README.md)
* Reference: [Data Source Reference](data-source-reference.md)
* Reference: [externalTableBlock](../policy-creation/introduction/external-table-block.md)
* Reference: [externalLookupAddon](../policy-creation/introduction/external-lookup-addon.md)
