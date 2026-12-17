# Authentication and Service Communication

This page covers how users authenticate to Guardian and how Guardian's services authenticate to each other.

## User authentication

* **Passwords** are hashed with PBKDF2-HMAC-SHA512, 600,000 iterations, a 64-byte output and a 16-byte random salt per user. Accounts created by older versions kept an unsalted SHA-256 hash: at their first login Guardian asks these users to change the password, which re-hashes it with PBKDF2 ([`user-password.ts`](https://github.com/hashgraph/guardian/blob/develop/auth-service/src/utils/user-password.ts), [Password Change and Security Hardening](../password-management/password-change-hardening.md)). `MIN_PASSWORD_LENGTH` and `PASSWORD_COMPLEXITY` (`easy`, `medium`, `hard`) set the [password policy](../password-management/password-policy.md).
* **Tokens.** After login auth-service issues a refresh token and short-lived access tokens, both JWTs signed with **RS256** using the key pair in `secretkey/auth` (`JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`). At start-up auth-service rejects a key pair that is not RSA, is shorter than 2048 bits, or whose halves do not match ([`jwt-key-check.ts`](https://github.com/hashgraph/guardian/blob/develop/common/src/security/jwt-key-check.ts)). `ACCESS_TOKEN_UPDATE_INTERVAL` (default 60 seconds) and `REFRESH_TOKEN_UPDATE_INTERVAL` (default 30 days) set their lifetimes. The api-gateway passes each Bearer token to auth-service, which checks the signature and the expiry ([`user-access-token.ts`](https://github.com/hashgraph/guardian/blob/develop/auth-service/src/utils/user-access-token.ts)).
* **Multifactor authentication** is TOTP as in RFC 6238 (HMAC-SHA1, 6 digits, 30-second steps), compatible with common authenticator apps ([`otp-helper.ts`](https://github.com/hashgraph/guardian/blob/develop/auth-service/src/helpers/otp-helper.ts)). See [Multifactor Authentication (MFA)](../password-management/4108-multifactor-authentication-2fa.md).

## Communication between services

The services talk to each other over NATS. Every message carries a `serviceToken` header: a JWT signed with **RS256** by the sending service, which the receiver checks against the sender's public key ([`jwt-services-validator.ts`](https://github.com/hashgraph/guardian/blob/develop/common/src/security/jwt-services-validator.ts)). Each service signs with `SERVICE_JWT_SECRET_KEY` and knows the others' keys as `SERVICE_JWT_PUBLIC_KEY_<SERVICE>`; a single shared pair (`SERVICE_JWT_SECRET_KEY_ALL`, `SERVICE_JWT_PUBLIC_KEY_ALL`) is meant for local development. `QM_VERIFICATION=false` turns the check off.

The NATS connection uses TLS when `TLS_CERT`, `TLS_KEY` and optionally `TLS_CA` are set ([`generate-tls-options.ts`](https://github.com/hashgraph/guardian/blob/develop/common/src/helpers/generate-tls-options.ts)). Payloads too large for a NATS message use a short-lived URL on the sending service's direct message port. After verifying the NATS message's service token, each recipient signs a service token for the payload ID and sends it as a Bearer token in the download request. The sending service checks the signature and the payload ID. `QM_VERIFICATION=false` disables both checks. An undownloaded payload expires five minutes after storage. The first download starts a 60-second window so other recipients can use the same URL. The direct message port uses HTTPS when `TLS_SERVER_CERT`, `TLS_SERVER_KEY` and optionally `TLS_SERVER_CA` are set ([`large-payload-container.ts`](https://github.com/hashgraph/guardian/blob/develop/common/src/mq/large-payload-container.ts)).

Message bodies are neither signed nor encrypted at the application level, and some of them carry key material between services: their protection is TLS and a private network around NATS (see [Production Hardening](production-hardening.md)).

## Further reading

* [Password Management & Multifactor Authentication (MFA)](../password-management/README.md)
* [RFC 7519: JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519) and [RFC 6238: TOTP](https://www.rfc-editor.org/rfc/rfc6238)
* [SP 800-132: Recommendation for Password-Based Key Derivation](https://csrc.nist.gov/pubs/sp/800/132/final)
