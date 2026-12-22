---
tags:
  - tasks
---

# Export and Import Data Sources

Move data sources between policies, or keep a copy of them, as a JSON file.

#### Steps

1. Open **Policy details** › **Data sources**.
2. To export one data source, select **Export** in its group. To export all, select **Export all**.
3. In another policy, open **Data sources** and select **Import**. Choose the file.
4. If a data source with the same name exists, choose **Cancel**, **Keep both** or **Replace**.

#### Result

The imported data sources are listed. The file holds the connection by name and nothing secret.

#### Troubleshooting

**The file is rejected.** It is not a data source export, or its version is newer than this instance supports.

#### Related

* Concept: [External Data Sources](README.md)
* Reference: [Data Source Reference](data-source-reference.md)
