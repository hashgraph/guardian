---
tags:
  - tasks
---

# Replace the Key of an External Connection

Replace the key of a connection when it expires or is revoked. Policies keep working without being republished.

#### Prerequisites

* You are a Standard Registry, or have the `SETTINGS_CONNECTIONS_UPDATE` permission.

#### Steps

1. Open **Administration** › **External Connections** and select the connection.
2. Under **Authentication**, select **Replace** next to the key.
3. Paste the new key.
4. Select **Save**.
5. Open **Test** and select **Send** to check the new key.

#### Result

The new key is used for all following requests. The old key is overwritten and cannot be read again.

#### Related

* Concept: [External Connections](README.md)
* Task: [Add an External Connection](add-an-external-connection.md)
* Reference: [External Connections Reference](external-connections-reference.md)
