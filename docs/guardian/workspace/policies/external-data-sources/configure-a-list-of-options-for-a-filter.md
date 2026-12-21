---
tags:
  - tasks
---

# Configure a List of Options for a Filter

Give a filter a fixed list of values that users pick from, instead of typing.

#### Prerequisites

* A data source with a filter parameter. See [Add a Data Source to a Policy](add-a-data-source-to-a-policy.md).

#### Steps

1. Open **Policy details** › **Data sources** and select **Edit** on the data source.
2. In the parameters table, set **Use** to a filter and set the input type to **List of options**.
3. Select **Add option**. Enter the **value** the API expects and the **label** users see. Repeat for each option.
4. To fill the list from the API, send a request in **Try it** and select **Take values from the response**. Choose the keys for the value and the label.
5. Select **Save**.

#### Result

Users see a dropdown with the labels. They also get **Not selected**, which leaves the parameter out of the request.

#### Related

* Concept: [External Data Sources](README.md)
* Task: [Add a Data Source to a Policy](add-a-data-source-to-a-policy.md)
* Reference: [Data Source Reference](data-source-reference.md)
