---
tags:
  - tasks
---

# Add a Data Source to a Policy

Add a data source to a policy so that its blocks can read records from an external API. See [External Data Sources](README.md) for how the pieces fit together.

#### Prerequisites

* A connection to the API exists on this instance. See [Add an External Connection](../../../platform/external-connections/add-an-external-connection.md).
* You can edit the policy, and it is in draft or dry run.
* Your role has the permission to read connections (**Settings > Connections > Read**). Without it, the **Connection** list is empty and **Try it** is refused.

#### Steps

1. Open the policy in the [Policy Configurator](../policy-creation/policy-configurator.md) and open **Policy details**.
2. Select **Data sources**, then **Add data source**.
3. Under **General**, enter a **Name**, choose the **Connection** and enter the **Path**, for example `/projects`. The path must start with `/` and cannot contain a query. The **Method** is `GET`.
4. Under **Parameters**, select **Add parameter**. Enter the request parameter name, set **Use** to a fixed value or a filter and, for a filter, choose the input type.
5. Under **Paging**, check the **Page parameter**, **Size parameter**, **First page** and **Max page size**. Remove paging if the endpoint has none.
6. In the **Try it** panel, fill in sample values and select **Send request**. The request line and the response are shown.
7. In the response, click the array of records to set the **Items path**, the count to set the **Total path**, and the keys you need to add them to the fields. Click a key again to remove it. Edit each **Label**.
8. Select **Save**.

<figure><img src="../../../../.gitbook/assets/ui-data-sources-drawer.png" alt="The Data sources tab of Policy Details with one data source: connection, request, fixed parameters, filters, fields and the blocks that use it"><figcaption></figcaption></figure>

<figure><img src="../../../../.gitbook/assets/ui-data-source-editor.png" alt="The data source editor: general settings, parameters, paging, response fields and the Try it panel"><figcaption></figcaption></figure>

#### Result

The data source is listed under **Data sources** with its connection and its status, the request, the fixed parameters, the filters, the fields and the blocks that use it.

#### Troubleshooting

**Try it shows "Key not set" or "Not set up on this instance".** The connection is missing or has no key. Ask a Standard Registry to add it.

**Try it shows an error after the request.** A 401 or 403 means the API refused the key, 429 that it is limiting requests, 500 and above that it is unavailable. See the [Data Source Reference](data-source-reference.md).

**Save is disabled.** The name, connection or path is missing, or a parameter has no name.

#### Related

* Concept: [External Data Sources](README.md)
* Task: [Configure a List of Options for a Filter](configure-a-list-of-options-for-a-filter.md)
* Reference: [Data Source Reference](data-source-reference.md)
