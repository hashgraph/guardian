# Verifiable Credentials and Encryption

Guardian records every step of a policy as a verifiable credential (VC) or presentation (VP), signed with the keys of the user's DID (see [Hedera Keys and DIDs](hedera-keys-and-dids.md)), and encrypts the documents that must not be public. This page describes the proofs and the encryption.

## Verifiable credentials and presentations

Guardian signs every VC it issues with a Linked Data proof ([`vcjs.ts`](https://github.com/hashgraph/guardian/blob/develop/hedera/src/vcjs/vcjs.ts)). The proof type depends on the schema entity ([`vc-helper.ts`](https://github.com/hashgraph/guardian/blob/develop/hedera/src/vc-helper.ts)):

* **Verifiable Credential** schemas: `Ed25519Signature2018`, signed with `#did-root-key`. The document is canonicalized with URDNA2015 (RDF Dataset Canonicalization), hashed with SHA-256 and signed as a detached JWS with `alg: EdDSA`.
* **Encrypted Verifiable Credential** (EVC) schemas: `BbsBlsSignature2020`, signed with `#did-root-key-bbs`. A single BBS+ signature covers all the statements of the canonical document, each as a separate message, which is what makes selective disclosure possible.

VPs are signed with `Ed25519Signature2018`. When a VP contains an EVC, Guardian derives a `BbsBlsSignatureProof2020` that drops the schema fields marked as private: the verifier sees only the disclosed fields and can still check the issuer's signature. Derived BBS+ proofs are zero-knowledge proofs, so two presentations of the same credential cannot be linked through the proof; the derived credential keeps the EVC's `id` and `issuer`, though, so they can be linked through those. See [Selective Disclosure](../selective-disclosure/README.md).

Policy blocks that accept documents from outside Guardian (`externalDataBlock`, `httpRequestBlock`, `uploadVcDocumentBlock`, `externalTopicBlock`) verify their proofs with the same suites before using them.

Guardian instances that share a policy also exchange **remote user proofs**: an Ed25519 signature over the DID, account, topic and issue time, made with the DID's Ed25519 key and accepted for 24 hours ([`remote-user-proof.ts`](https://github.com/hashgraph/guardian/blob/develop/hedera/src/remote-user-proof.ts)).

## Encryption of documents and messages

Guardian publishes documents on IPFS and references them from Hedera topic messages by their CID, a content hash: anyone can check that a file is the one the message points to. Most documents are public. Guardian encrypts the ones that must not be:

* EVC documents, before they are stored and published;
* policy comments, discussions and the files attached to them;
* policy action messages between Guardian instances.

The encryption is AES-256-GCM with a 12-byte random IV and a 128-bit tag. The key is derived from a passphrase with PBKDF2-HMAC-SHA256, a 20-byte random salt and at least 20,000 iterations. The output format is compatible with `@meeco/cryppo`, which Guardian used before ([`common/src/helpers/cryppo/index.ts`](https://github.com/hashgraph/guardian/blob/develop/common/src/helpers/cryppo/index.ts)). The passphrase is a key from the secret store:

* EVC files published on IPFS: the user's Hedera account key for local users ([`send-message.ts`](https://github.com/hashgraph/guardian/blob/develop/policy-service/src/policy-engine/policy-actions/send-message.ts)), the policy message key for remote users and policy action messages;
* the encrypted copy of an EVC stored with the policy documents: the policy message key or, when there is none, the user's Hedera account key;
* comments, discussions and attachments: a discussion key generated at random for each discussion.

The public key of an account key is on Hedera, while the public keys of message and discussion keys are never published, unless a user supplies a published key as policy message key: [Data Already on the Network](post-quantum-cryptography/existing-data.md) explains why this matters against a quantum attacker.

## Further reading

* [Verifiable Credentials Data Model v1.1](https://www.w3.org/TR/vc-data-model-1.1/), the version Guardian's credentials follow (`https://www.w3.org/2018/credentials/v1` context), and the current [v2.0](https://www.w3.org/TR/vc-data-model/)
* [Verifiable Credential Data Integrity](https://www.w3.org/TR/vc-data-integrity/)
* [RDF Dataset Canonicalization](https://www.w3.org/TR/rdf-canon/)
* [Data Integrity EdDSA Cryptosuites](https://www.w3.org/TR/vc-di-eddsa/) and [Data Integrity BBS Cryptosuites](https://www.w3.org/TR/vc-di-bbs/), the current W3C counterparts of the suites Guardian uses
* [The BBS Signature Scheme (IRTF CFRG draft)](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bbs-signatures/)
* [SP 800-38D: GCM mode](https://csrc.nist.gov/pubs/sp/800/38/d/final) and [SP 800-132: Recommendation for Password-Based Key Derivation](https://csrc.nist.gov/pubs/sp/800/132/final)
