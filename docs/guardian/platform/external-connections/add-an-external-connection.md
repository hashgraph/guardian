---
tags:
  - tasks
---

# Add an External Connection

Add a connection so that policies on this instance can read data from an external API. See [External Connections](README.md) for what a connection is.

#### Prerequisites

* You are a Standard Registry, or have the `SETTINGS_CONNECTIONS_CREATE` permission.
* You have the base URL of the API and its key.

#### Steps

1. Open **Administration** › **External Connections** and select **New connection**.
2. Under **Details**, enter a **Title**, a **Name** and the **Base URL**. The name can contain lowercase letters, digits and dashes, and cannot be changed later. Policies refer to the connection by this name.
3. Optionally set the **Timeout** in seconds.
4. Under **Authentication**, choose the method:
   * **API key in a header**: enter the **Header name** and the **API key**.
   * **Bearer token**: enter the **Token**.
   * **None**: no key is sent. Use it only for public APIs.
5. Check the **Requests will include** line. The key is shown masked.
6. Select **Create**.
7. Open the connection again, go to **Test**, enter a path such as `/projects?pageSize=1` and select **Send**.

<figure><img src="../../../.gitbook/assets/ui-external-connection-editor.png" alt="The connection editor: details, authentication method, the masked key and the Test panel"><figcaption></figcaption></figure>

#### Result

The connection is listed with its key shown as **Set**. The test shows the HTTP status and the time the request took.

#### Troubleshooting

**The test shows 401 or 403.** The API rejected the key. Replace the key and test again.

**The connection cannot be created because the base URL is rejected.** The base URL must use `https` and must not point to a private address.

#### Related

* Concept: [External Connections](README.md)
* Task: [Replace the Key of an External Connection](replace-the-key-of-an-external-connection.md)
* Reference: [External Connections Reference](external-connections-reference.md)
