# Verifiable Credentials: ML-DSA-44

Guardian's VCs and VPs are signed today with `Ed25519Signature2018`, and its EVCs with BBS+ (see [Verifiable Credentials and Encryption](../verifiable-credentials-and-encryption.md)). Both will move to the ML-DSA cryptosuites the W3C is defining.

## ML-DSA Data Integrity cryptosuites

The W3C Verifiable Credentials Working Group is defining post-quantum cryptosuites for [Data Integrity](https://www.w3.org/TR/vc-data-integrity/) proofs in [Quantum-Resistant Cryptosuites v1.0](https://www.w3.org/TR/vc-di-quantum-resistant-1.0/), published as a First Public Working Draft in June 2026 and still marked as experimental. Proofs use the `DataIntegrityProof` type with a `cryptosuite` property, and public keys appear in DID documents as `Multikey` verification methods with a `publicKeyMultibase` value. The Working Draft defines ML-DSA suites for ML-DSA-44 only; the current [Editor's Draft](https://w3c.github.io/vc-di-quantum-resistant/) adds ML-DSA-65:

| Cryptosuite | Parameter set | Hash | Use | Defined in |
|---|---|---|---|---|
| `mldsa44-rdfc-2024`, `mldsa44-jcs-2024` | ML-DSA-44 | SHA-256 | Full disclosure | Working Draft, Editor's Draft |
| `mldsa44-sd-2024` | ML-DSA-44 | SHA-256 | Selective disclosure | Working Draft, Editor's Draft |
| `mldsa65-rdfc-2024`, `mldsa65-jcs-2024` | ML-DSA-65 | SHA-384 | Full disclosure | Editor's Draft |
| `mldsa65-sd-2024` | ML-DSA-65 | SHA-384 | Selective disclosure | Editor's Draft |

Both drafts also define suites for SLH-DSA (FIPS 205), FALCON and SQIsign. Neither defines an ML-DSA-87 suite: they list ML-DSA-87 only among the FIPS 204 parameter sets, and their rule that the hash follows the security category would give such a suite SHA-512.

## What changes in Guardian

Guardian will keep RDF canonicalization (`rdfc`), as it does today with URDNA2015, and adopt **ML-DSA-44** (`mldsa44-rdfc-2024` for VCs and VPs, `mldsa44-sd-2024` for EVCs), the parameter set that both the published Working Draft and the Editor's Draft define. Guardian will migrate to ML-DSA-65 or ML-DSA-87 if the specification changes to standardize them in the future.

The credential key is derived from the user's master secret, separately from the Hedera key, as described in [One master secret, separate keys](README.md#one-master-secret-separate-keys). The parts of the code involved are the `SignatureType` enum (`interfaces/src/type/signature.type.ts`), the suite selection and verification in `hedera/src/vcjs/vcjs.ts`, the DID document methods in `hedera/src/vcjs/did/components`, and the key validation for Bring your own DIDs in `VcHelper.validateKey`. Credentials already issued with Ed25519 or BBS+ stay verifiable with their original suite.

## Selective disclosure without BBS+

The selective disclosure suites do not sign each claim. As the Editor's Draft describes them (the Working Draft used a flat list of salted hashes instead of a tree), the issuer adds a random salt to every claim that is not mandatory, hashes the salted claims and collects the hashes in a Merkle tree; one ML-DSA signature covers the proof options, the mandatory claims, the tree size and the tree root. Only a salt seed travels with the credential, and the holder recomputes the salts from it. To disclose some claims, the holder sends their salts together with the roots of the subtrees that contain no disclosed claim: the verifier rebuilds the root and checks the single signature. Since an ML-DSA signature is much larger than a hash, this costs far less than one signature per claim.

<figure><img src="../../../.gitbook/assets/security-overview-sd-merkle.svg" alt="Salted hashes of the non-mandatory claims are the leaves of a Merkle tree; the derived proof reveals the disclosed claims with their salts and the roots of the subtrees with no disclosed claim, which is enough to rebuild the signed root"><figcaption><p>Selective disclosure with salted hashes and a Merkle tree</p></figcaption></figure>

### Selective disclosure keeps working in Guardian

Guardian's [selective disclosure](../../selective-disclosure/user-guide.md) needs two things from the signature of an EVC: a VP that leaves the private fields out, and an issuer signature that the verifier can still check on the fields that remain. `mldsa44-sd-2024` provides both. The private fields of the schema become the claims the holder does not disclose, the VP carries the other fields with their salts, and the undisclosed fields stay hidden behind salted hashes built with random salts, which a quantum computer cannot reverse. The workflow does not change: schemas of type Encrypted Verifiable Credential, fields marked as private, VPs from which those fields are removed, and the encrypted EVC published on IPFS.

The one property of BBS+ that the ML-DSA suites lack is **unlinkability**. A BBS+ derived proof is a fresh zero-knowledge proof every time, so two presentations of the same credential cannot be recognized as such from their proofs; an ML-DSA derived proof carries the issuer's signature unchanged, so they can. Guardian does not rely on that property: its documents are linked on purpose. Every VC and VP message on Hedera records its relationships to the messages it derives from, and the trust chain of an asset is built from those links. Even inside a VP, the credential derived from an EVC keeps the EVC's `id` and `issuer`, because Guardian removes only the private fields of the credential subject ([`vc-helper.ts`](https://github.com/hashgraph/guardian/blob/develop/hedera/src/vc-helper.ts)). Presentations of the same credential are therefore linkable today, with BBS+, so moving to ML-DSA takes nothing away from Guardian's selective disclosure.

## Further reading

* [Quantum-Resistant Cryptosuites v1.0](https://www.w3.org/TR/vc-di-quantum-resistant-1.0/) ([Editor's Draft](https://w3c.github.io/vc-di-quantum-resistant/))
* [Verifiable Credential Data Integrity](https://www.w3.org/TR/vc-data-integrity/) and [Controlled Identifiers (Multikey)](https://www.w3.org/TR/cid-1.0/)
* [Data Integrity ECDSA Cryptosuites](https://www.w3.org/TR/vc-di-ecdsa/), whose selective disclosure functions the ML-DSA suites build on, and [Data Integrity BBS Cryptosuites](https://www.w3.org/TR/vc-di-bbs/) for unlinkable disclosure
* [FIPS 204: Module-Lattice-Based Digital Signature Standard (ML-DSA)](https://csrc.nist.gov/pubs/fips/204/final) and [FIPS 205: Stateless Hash-Based Digital Signature Standard (SLH-DSA)](https://csrc.nist.gov/pubs/fips/205/final)
* [RFC 9162: Merkle tree hashes (Certificate Transparency 2.0)](https://www.rfc-editor.org/rfc/rfc9162)
