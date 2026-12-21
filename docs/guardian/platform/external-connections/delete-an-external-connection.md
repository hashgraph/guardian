---
tags:
  - tasks
---

# Delete an External Connection

Delete a connection that is no longer needed, or to revoke a key that was exposed. Deleting is never blocked, even when policies use the connection.

#### Prerequisites

* You are a Standard Registry, or have the `SETTINGS_CONNECTIONS_DELETE` permission.

#### Steps

1. Open **Administration** › **External Connections**.
2. Select the delete icon in the row of the connection.
3. If policies use the connection, read the list of them. Published policies are listed first.
4. Type the name of the connection to confirm.
5. Select **Delete**.

#### Result

The connection and its key are removed. The owners of the affected policies get a notification that names the connection and the policies. Users of those policies can still create documents manually; registry lookups and tables stop working until a connection with the same name is added again.

#### Related

* Concept: [External Connections](README.md)
* Task: [Add an External Connection](add-an-external-connection.md)
* Reference: [External Connections Reference](external-connections-reference.md)
