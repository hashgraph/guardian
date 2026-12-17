---
tags:
  - reference
---

# External Connections Reference

Fields, limits, permissions and API of external connections.

#### Properties

| Property | Type | Required | Default | Description |
| -------- | ---- | -------- | ------- | ----------- |
| title | string | Yes | – | Name shown in lists. |
| name | string | Yes | – | Identifier that policies use. Lowercase letters, digits and dashes, at most 64 characters, unique on the instance. Cannot be changed after creation. |
| baseUrl | string | Yes | – | Address of the API, including the version path (`https://api.example.org/v1`). `https` only. Must not contain credentials, a query or a fragment, and must not point to a private address. |
| auth | object | Yes | – | Authentication method, see below. |
| timeoutMs | number | No | 10000 | Request timeout, 1 000 to 60 000 ms. |
| keyScope | string | No | instance | Only `instance` is supported: one key per instance. |

#### Valid values

| Authentication | Sent with each request |
| -------------- | ---------------------- |
| API key in a header (`apiKey`) | `<header name>: <key>` |
| Bearer token (`bearer`) | `Authorization: Bearer <token>` |
| None (`none`) | Nothing |

| Key status | Meaning |
| ---------- | ------- |
| Set | A key is stored. It cannot be read, only replaced. |
| Not set | No key is stored yet. Policies cannot use the connection until one is set. |

#### Limits

* Requests are `GET`, without redirects. A redirect response is returned as it is.
* The final URL must stay under the base URL.
* The response is limited to 5 MB by default and to 20 MB at most.
* The host is checked when the connection is saved and again for every request.
* Instances for tests can allow `http` and private addresses with the service setting `EXTERNAL_CONNECTIONS_ALLOW_LOCAL=true`. It is off by default and must not be set in production.

#### Permissions

| Permission | Allows |
| ---------- | ------ |
| `SETTINGS_CONNECTIONS_READ` | List connections, choose one in a data source |
| `SETTINGS_CONNECTIONS_CREATE` | Create connections |
| `SETTINGS_CONNECTIONS_UPDATE` | Edit, replace the key, test |
| `SETTINGS_CONNECTIONS_DELETE` | Delete |

All four are granted to every Standard Registry by default.

#### Example

```json
{
  "name": "verra-project-hub",
  "title": "Verra Project Hub",
  "baseUrl": "https://api.example.org/v1",
  "auth": { "type": "apiKey", "placements": [{ "in": "header", "name": "x-api-key" }] },
  "timeoutMs": 10000,
  "key": "write-only"
}
```

#### Notes

* The key is stored in the Secret Manager at `apikey/connections/<name>`, together with a copy of the base URL and the authentication method. Guardian service writes it and the worker service reads it.
* API: `GET /settings/connections`, `GET /settings/connections/{name}`, `POST /settings/connections`, `PUT /settings/connections/{name}`, `DELETE /settings/connections/{name}` and `POST /settings/connections/{name}/test` with `{ "path": "/projects" }`. The key is accepted in `key` and never returned; responses carry `keySet` instead.
* The Secret Manager has no delete operation, so deleting a connection overwrites its stored values.

#### Related

* Concept: [External Connections](README.md)
* Task: [Add an External Connection](add-an-external-connection.md)
* Task: [Delete an External Connection](delete-an-external-connection.md)
