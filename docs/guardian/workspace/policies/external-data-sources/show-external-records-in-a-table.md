---
tags:
  - tasks
---

# Show External Records in a Table

Show records from an external API as a table in a policy, with filters, paging and a refresh button, by adding the **External table** block. See [External Data Sources](README.md) for how the pieces fit together.

#### Prerequisites

* The policy has a data source for the API. See [Add a Data Source to a Policy](add-a-data-source-to-a-policy.md).
* You can edit the policy, and it is in draft or dry run.

#### Steps

1. Open the policy in the [Policy Configurator](../policy-creation/policy-configurator.md).
2. Drag **External table** from the block library into a container, a step or a navigation block, next to the other interface blocks.
3. Select the block. Under **Data source**, choose the data source.
4. Under **Parameters**, set what the block does with each parameter of the data source:
   * **Data source default**: the data source decides, as it was defined there.
   * **Fixed value**: the block always sends the value you enter, and users do not see the parameter.
   * **Show as a filter**: users see an input for the parameter above the table.
5. Under **Columns**, turn on the fields to show. All fields are on until you turn one off.
6. Under **UI**, enter the **Title** and **Description** shown above the table, set the **Page size**, switch **Refresh button** on or off and enter the **Empty text** shown when nothing matches.
7. Save the policy and run it in dry run.

<figure><img src="../../../../.gitbook/assets/ui-external-table-block-settings.png" alt="The External table block settings: data source, parameters, columns and UI options"><figcaption></figcaption></figure>

<figure><img src="../../../../.gitbook/assets/ui-external-table-block.png" alt="An external table in a running policy with filters, a Refresh button and paging"><figcaption></figcaption></figure>

#### Result

In dry run the block shows the filters, the table with the chosen columns, the paging and, if enabled, **Refresh** with "Updated N min ago". If the connection is missing on this instance or the registry is unavailable, the block shows the error instead of the table.

With **Refresh button** off, users see no button and the "Updated N min ago" note goes with it when the block has no filters. The data is unchanged: a response is cached for 60 seconds, and filtering and paging use the cache. A user reaches fresh data once the cache expires, and **Try again** on an error message still works. The setting hides the button only and does not stop refresh requests sent to the block's API.

#### Troubleshooting

**The editor reports "Data source is not selected".** Choose a data source in the block settings.

**The table shows "The registry is not connected on this Guardian instance".** The connection of the data source does not exist here. Ask a Standard Registry to add it.

**The block is not in the library.** **External table** is available in policies only, not in tools or modules.

#### Related

* Concept: [External Data Sources](README.md)
* Task: [Add a Data Source to a Policy](add-a-data-source-to-a-policy.md)
* Task: [Fill a Request Form from an External Record](fill-a-request-form-from-an-external-record.md)
* Reference: [externalTableBlock](../policy-creation/introduction/external-table-block.md)
