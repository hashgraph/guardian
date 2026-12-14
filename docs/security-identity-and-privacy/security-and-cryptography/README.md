# Security and Cryptography

This section summarizes how Guardian protects identities, documents, keys and sessions: which algorithms it uses, which keys exist, where they are created and stored, and what they sign or encrypt. It also covers the hardening a production deployment needs and the planned move to post-quantum cryptography.

The pages describe the code as it is. Each one points to the source files that implement it, to the pages that explain the feature from the user's side, and to the standards and specifications for readers who want to go deeper.

<figure><img src="../../.gitbook/assets/security-overview-components.svg" alt="Guardian components and the cryptography each one applies: browser, web-proxy, api-gateway, NATS, the four core services, the secret store, MongoDB, Hedera and IPFS"><figcaption><p>Guardian components and where cryptography is applied (simplified)</p></figcaption></figure>

## Pages in this section

| Page | Covers |
|---|---|
| [Hedera Keys and DIDs](hedera-keys-and-dids.md) | Account, operator, token and topic keys, Fireblocks signing, `did:hedera` documents and their keys |
| [Verifiable Credentials and Encryption](verifiable-credentials-and-encryption.md) | VC and VP proofs, selective disclosure with BBS+, encryption of EVCs, comments and discussions |
| [Secret Storage](secret-storage.md) | The secret managers Guardian supports and what they hold |
| [Authentication and Service Communication](authentication-and-service-communication.md) | Passwords, user tokens, MFA, NATS service tokens and TLS |
| [Production Hardening](production-hardening.md) | What a production deployment adds to the default configuration |
| [Post-Quantum Cryptography](post-quantum-cryptography/README.md) | The move to ML-DSA for Hedera and for verifiable credentials, and what it means for the data already published |

## Cryptography at a glance

| Area | Algorithm or scheme | Library | Code |
|---|---|---|---|
| Hedera account keys created by Guardian | Ed25519 | `@hiero-ledger/sdk` | `worker-service/src/api/helpers/hedera-sdk-helper.ts` |
| Hedera account keys brought by users | Ed25519 or ECDSA secp256k1 | `@hiero-ledger/sdk` | `guardian-service/src/api/helpers/hedera-key-validator.ts` |
| Token keys | Ed25519 | `@hiero-ledger/sdk` | `worker-service/src/api/worker.ts` |
| Policy message and discussion keys | Ed25519 private keys generated at random (a user may supply their own policy message key instead), used only as encryption passphrases | `@hiero-ledger/sdk` | `guardian-service/src/api/profile.service.ts`, `guardian-service/src/policy-engine/policy-comments-utils.ts` |
| DID identifier | SHA-256 of the public key, base58 | Node.js `crypto`, `bs58` | `hedera/src/vcjs/did/hedera-did.ts` |
| VC and VP proofs | `Ed25519Signature2018` (JWS, EdDSA) over URDNA2015 canonical N-Quads | `@digitalbazaar/vc`, `@digitalbazaar/ed25519-signature-2018` | `hedera/src/vcjs/vcjs.ts` |
| EVC proofs and selective disclosure | `BbsBlsSignature2020` and `BbsBlsSignatureProof2020` (BBS+ on BLS12-381) | `@mattrglobal/jsonld-signatures-bbs` | `hedera/src/vc-helper.ts` |
| Encryption of EVCs, comments and discussions | AES-256-GCM, key from PBKDF2-HMAC-SHA256 | WebCrypto | `common/src/helpers/cryppo/index.ts` |
| Passwords | PBKDF2-HMAC-SHA512, 600,000 iterations, 16-byte random salt | Node.js `crypto` | `auth-service/src/utils/user-password.ts` |
| User access and refresh tokens | JWT signed with RS256 | `jsonwebtoken` | `auth-service/src/utils/user-access-token.ts` |
| Service-to-service tokens | JWT signed with RS256 | `jsonwebtoken` | `common/src/security/jwt-services-validator.ts` |
| Multifactor authentication | TOTP (RFC 6238), HMAC-SHA1, 6 digits, 30 s | `time2fa` | `auth-service/src/helpers/otp-helper.ts` |
| Remote user proofs | Ed25519 | `@noble/curves` | `hedera/src/remote-user-proof.ts` |
| Policy, tool and comparison hashes | SHA-256 | Node.js `crypto` | `common/src/import-export/policy.ts` |

Report security vulnerabilities privately, as described in [Security](../../community-and-contributing/security.md).
