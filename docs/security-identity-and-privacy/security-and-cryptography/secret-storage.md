# Secret Storage

Private keys and service secrets live in a secret store, selected with `SECRET_MANAGER` ([`common/src/secret-manager`](https://github.com/hashgraph/guardian/tree/develop/common/src/secret-manager)):

| `SECRET_MANAGER` | Store | Authentication |
|---|---|---|
| `hcp` | HashiCorp Vault, KV v2 engine | AppRole, mutual TLS (`VAULT_CA_CERT`, `VAULT_CLIENT_CERT`, `VAULT_CLIENT_KEY`) |
| `aws` | AWS Secrets Manager | Default AWS credential chain |
| `azure` | Azure Key Vault | `DefaultAzureCredential` |
| `gcp` | Google Cloud Secret Manager | Application Default Credentials |
| `oldstyle`, empty or unset | auth-service vault, selected with `VAULT_PROVIDER`: `database` (default) or `hashicorp` | Over NATS, through auth-service |

The names are case-sensitive. Any other value, such as `AWS`, is a configuration error: auth-service, guardian-service, policy-service and worker-service stop at startup with an error that lists the valid values.

The store holds:

* `keys/operator`: the operator account and key;
* `secretkey/auth`: the RSA key pair that signs user tokens;
* `apikey/ipfs`: the IPFS storage API key;
* `apikey/connections/<name>`: `{ key, baseUrl, auth, timeoutMs }` of one [external connection](../../guardian/platform/external-connections/README.md). guardian-service writes it and worker-service reads it;
* `wallet/<name>`: user account keys, DID keys, token keys, topic keys, policy message keys, discussion keys, relayer account keys, Fireblocks credentials and integration credentials. `<name>` is a hash (SHA-512 by default, configurable with `HASHICORP_ENCRIPTION_ALG`) of the owner, key type and key id, so the path does not reveal whose key it is ([`common/src/wallet/wallet.ts`](https://github.com/hashgraph/guardian/blob/develop/common/src/wallet/wallet.ts)).

With HashiCorp Vault the paths are prefixed with `GUARDIAN_ENV` and `HEDERA_NET`, so several environments can share one Vault (see [Dynamic Vault/KMS path configuration](../../developer-tools-and-resources/dev-environments-and-faqs/dynamic-vault-kms-path-configuration-according-to-the-environment.md)). Each service gets an AppRole whose policy grants only the paths it needs. See [Guardian Vault](../guardian-vault.md) and [How to Configure HashiCorp Vault?](../../developer-tools-and-resources/dev-environments-and-faqs/how-to-configure-hashicorp-vault.md).

The connection secrets have their own access policies, with read and write access for guardian-service and read-only access for worker-service:

* HashiCorp Vault: the policies `apikey_connections` and `apikey_connections_emptyenv` (read and write, `secret/data/+/+/apikey/connections/*` and `secret/data/+/apikey/connections/*`) for the `guardian_service` role, and the read-only `apikey_connections_readonly` and `apikey_connections_readonly_emptyenv` for the `worker_service` role in `approle.json`.
* AWS Secrets Manager: the policies `apikey_connections_policy.json` (read and write, for guardian-service) and `apikey_connections_readonly_policy.json` (read, for worker-service), both on `*/guardian/apikey/connections/*`.
* Azure Key Vault and Google Cloud Secret Manager: hyphens in a connection name are stored as `Hyphen` in the secret id; other secret ids are unchanged.

See the [External Connections Reference](../../guardian/platform/external-connections/external-connections-reference.md) for the connection fields.

{% hint style="warning" %}
With `SECRET_MANAGER` empty, unset or `oldstyle` and `VAULT_PROVIDER="database"`, the default of the configuration templates, auth-service stores every key in the `WalletAccount` MongoDB collection **without encryption**. Use it only for development and tests, and see [Production Hardening](production-hardening.md).
{% endhint %}

## Further reading

* [SP 800-57 Part 1: Recommendation for Key Management](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final)
