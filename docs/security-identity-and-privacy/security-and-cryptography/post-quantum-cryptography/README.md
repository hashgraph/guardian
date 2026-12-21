# Post-Quantum Cryptography

A large enough quantum computer running Shor's algorithm would recover private keys from public keys for every public-key scheme Guardian uses today: Ed25519, ECDSA secp256k1, BBS+ on BLS12-381 and RSA. An attacker who records public keys and signed documents now could forge signatures once such a computer exists. Symmetric encryption and hashes are affected far less: Grover's algorithm halves their effective strength, so AES-256 and SHA-256 keep a comfortable margin.

Guardian will move its signatures to **ML-DSA** (Module-Lattice-Based Digital Signature Algorithm, NIST FIPS 204, derived from CRYSTALS-Dilithium), following Hedera for transactions and the W3C draft for verifiable credentials:

* [Hedera: ML-DSA-87](hedera-ml-dsa-87.md) describes Hedera's roadmap and what it changes in Guardian's account, token and topic keys.
* [Verifiable Credentials: ML-DSA-44](verifiable-credentials-ml-dsa.md) describes the W3C cryptosuites that replace `Ed25519Signature2018` and BBS+, including selective disclosure.
* [Data Already on the Network](existing-data.md) describes what happens to the data Guardian has already published on Hedera and IPFS: what stays safe and what could be compromised.

<figure><img src="../../../.gitbook/assets/security-overview-pqc-transition.svg" alt="Today Guardian uses Ed25519 and ECDSA for Hedera, Ed25519Signature2018 for VCs and BBS+ for selective disclosure; the targets are ML-DSA-87 for Hedera and the ML-DSA-44 Data Integrity cryptosuites for VCs and selective disclosure. AES-256-GCM, SHA-256 and PBKDF2 stay"><figcaption><p>From today's algorithms to the post-quantum targets</p></figcaption></figure>

## ML-DSA parameter sets

ML-DSA comes in three parameter sets of the same algorithm:

| Parameter set | NIST security category | Public key | Private key | Signature |
|---|---|---|---|---|
| ML-DSA-44 | 2 | 1,312 bytes | 2,560 bytes | 2,420 bytes |
| ML-DSA-65 | 3 | 1,952 bytes | 4,032 bytes | 3,309 bytes |
| ML-DSA-87 | 5 | 2,592 bytes | 4,896 bytes | 4,627 bytes |

An Ed25519 signature is 64 bytes and its public key 32 bytes, so every signature Guardian stores, publishes or sends grows 38 to 72 times, and every public key 41 to 81 times.

## One master secret, separate keys

Today a user's DID keys are bound to the Hedera account key: the Ed25519 DID key is the account key itself, or for an ECDSA account an Ed25519 key derived from it with the label `guardian/did-root-key/ed25519/v1`, and the BBS key is derived from the DID key (see [Hedera Keys and DIDs](../hedera-keys-and-dids.md)). With ML-DSA the two use different parameter sets, ML-DSA-87 on Hedera and ML-DSA-44 for credentials. FIPS 204 would make it safe to expand one seed into both, because key generation hashes the seed together with the parameter set's dimensions and the two keys come out unrelated. NIST presents this as protection against a mistake, though, not as a way to share keys, and a shared seed would tie the rotation of the Hedera key to that of the DID.

Guardian will therefore keep a **single master secret** per user and derive an independent seed for each key from it, with a key derivation function (NIST SP 800-108) and a label that names the purpose, the algorithm with its parameter set, and a version, such as `guardian/hedera/ml-dsa-87/v1` and `guardian/vc/ml-dsa-44/v1`. The secret store holds one secret per user, each key has a single purpose and a single algorithm, and a new label version rotates one key without touching the other. A later change of algorithm, such as credentials moving to ML-DSA-65 or ML-DSA-87, takes a new label and gives a new key, so a seed never feeds two algorithms.

## What does not change

AES-256-GCM, PBKDF2 and SHA-256 keep their role: encryption with keys whose public key is never published, password hashes, content hashes and the Hedera ledger history stay safe. [Data Already on the Network](existing-data.md) details which data published so far relies on them and which relies on the classical keys.

## Further reading

* [FIPS 204: Module-Lattice-Based Digital Signature Standard (ML-DSA)](https://csrc.nist.gov/pubs/fips/204/final)
* [NIST Post-Quantum Cryptography project](https://csrc.nist.gov/projects/post-quantum-cryptography)
* [SP 800-108: Recommendation for Key Derivation Using Pseudorandom Functions](https://csrc.nist.gov/pubs/sp/800/108/r1/upd1/final) and [SP 800-57 Part 1: Recommendation for Key Management](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final)
