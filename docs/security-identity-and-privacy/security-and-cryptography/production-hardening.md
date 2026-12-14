# Production Hardening

The default configuration is built to start quickly on a developer machine. A production deployment needs the following on top of it.

* **Use your own keys.** `configs/.env.quickstart.guardian.system` contains **disposable RSA private keys** (`JWT_PRIVATE_KEY`, `SERVICE_JWT_SECRET_KEY_ALL`) so that the quickstart runs without setup. They are public: never use them outside a local test. Generate a JWT key pair of at least 2048 bits for each installation, and a separate service key pair for each service (`SERVICE_JWT_SECRET_KEY`, `SERVICE_JWT_PUBLIC_KEY_<SERVICE>`) instead of the shared `_ALL` pair. Keep `QM_VERIFICATION` on. See [Authentication and Service Communication](authentication-and-service-communication.md).
* **Use an external secret store.** Set `SECRET_MANAGER` to `hcp`, `aws`, `azure` or `gcp`, with one identity per service restricted to its own paths, instead of the database vault. With `VAULT_PROVIDER=hashicorp`, initialize HashiCorp Vault yourself, with several unseal key shares, instead of letting auth-service initialize it. See [Secret Storage](secret-storage.md).
* **Encrypt every connection.** Serve the frontend and the API over HTTPS only (`docker-compose.ssl.yml` and `web-proxy/configs/https-default.conf` are a starting point; add your own certificates and the HTTP security headers your policy requires). Enable TLS on the NATS server (the `tls` block in `configs/nats.conf`) and on its clients (`TLS_CERT`, `TLS_KEY`, `TLS_CA`), and on the large payload servers (`TLS_SERVER_*`). Keep NATS, MongoDB and the direct message ports on a private network.
* **Protect MongoDB.** It holds password hashes, TOTP secrets, documents and, with the database vault, private keys: enable authentication, TLS and encryption at rest, and restrict and back up access as you would for the secret store.
* **Choose a trusted IPFS gateway.** Guardian reads IPFS content through `IPFS_PUBLIC_GATEWAY` (default `https://ipfs.io/ipfs/{cid}`) and trusts it to return the requested CID: point it at a gateway you operate or trust.
* **Enforce strong authentication.** Raise `MIN_PASSWORD_LENGTH`, set `PASSWORD_COMPLEXITY=hard`, ask users to enable MFA, and shorten `REFRESH_TOKEN_UPDATE_INTERVAL` if 30-day sessions are too long for your users.
* **Restrict the operator key.** Fund the operator account only with what account and token creation need, and rotate the key if it may have been exposed.

Report security vulnerabilities privately, as described in [Security](../../community-and-contributing/security.md).
