---
tags:
  - concept
---

# External Connections

An external connection is an instance-wide record that tells Guardian how to reach an outside API, such as the Verra Project Hub: its address, how it expects the key to be sent, and the key itself.

#### The problem it solves

Policies need data that lives in other systems. Putting an API key into a policy would publish it with the policy and show it to every designer and user. A connection keeps the key on the server and lets policies refer to it by name.

#### How it works

A Standard Registry with the connections permissions creates a connection under **Administration** › **External Connections**. The base URL, the authentication method and the key are saved on the instance. The key is stored in the Secret Manager and is never shown again: it can be replaced, not read.

Policy designers refer to a connection by its name. Guardian adds the key to each request on the server, so the key is never in a policy, in a browser or in a task payload.

Connections belong to the instance, not to a Standard Registry. Every Standard Registry sees all connections and can change or delete them, including connections that policies of another Standard Registry use. Because of this, deleting a connection that is in use asks you to type its name and notifies the owners of the affected policies.

A missing connection never blocks publishing. Policies that use a missing connection show a warning, and their users can still create documents manually. Adding the connection back with the same name fixes every policy without republishing.

Users of a policy see all records the key returns, for example all projects in the Project Hub, and pick their own.

<figure><img src="../../../.gitbook/assets/ui-external-connections-list.png" alt="The External Connections page: a table of connections with title, name, base URL and key status"><figcaption></figcaption></figure>

#### Key distinctions

* A connection holds the address and the key. The data source in a policy holds the path, parameters and fields. The connection is not exported with a policy; import binds it by name.
* Connections are separate from **Settings**. They have their own permissions, `SETTINGS_CONNECTIONS_READ`, `SETTINGS_CONNECTIONS_CREATE`, `SETTINGS_CONNECTIONS_UPDATE` and `SETTINGS_CONNECTIONS_DELETE`.

#### Related

* Task: [Add an External Connection](add-an-external-connection.md)
* Task: [Replace the Key of an External Connection](replace-the-key-of-an-external-connection.md)
* Task: [Delete an External Connection](delete-an-external-connection.md)
* Reference: [External Connections Reference](external-connections-reference.md)
