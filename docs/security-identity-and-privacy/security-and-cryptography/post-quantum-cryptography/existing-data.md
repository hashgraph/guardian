# Data Already on the Network

Guardian publishes two kinds of data: records on Hedera, which cannot be removed, and files on IPFS, which cannot be recalled once someone has copied them. This page explains what a quantum computer able to run Shor's algorithm against today's keys could do with that data, and what it could not.

The starting point is that every classical public key Guardian has used is public. Hedera shows the public key of every account, token and topic, and the DID documents Guardian publishes on Hedera topics carry the Ed25519 and BLS12-381 public keys of every DID. With such a quantum computer, an attacker can compute the private key behind each of them.

## Where the documents are

VCs, EVCs, VPs, schemas and policies are not stored on Hedera. A topic message records metadata about a document (type, issuer, relationships, status) and its IPFS CID; the document itself is a file on IPFS. A file stays retrievable only while at least one IPFS node serves it: the Filebase bucket or the local node Guardian uploaded it to, or anyone who has kept a copy. Once the issuer or owner stops publishing a file and nobody else serves it, the file cannot be recovered from the network: the CID on Hedera remains, but there is nothing left to fetch.

For the risks below this cuts both ways. A file that is no longer served can no longer be collected, so an attacker can only exploit the copies made while it was available; copies already made, though, cannot be withdrawn. And proving what a document said through its Hedera record requires someone to still have the file.

<figure><img src="../../../.gitbook/assets/security-overview-published-data.svg" alt="Hedera holds a topic message for each document with its metadata, CID, sending account and consensus timestamp, which is safe, and the classical public keys of accounts, tokens, topics and DIDs, which are at risk until rotated. IPFS holds the documents: their content is protected by the CID but their signatures can be forged; VPs with BBS+ derived proofs keep private fields safe; full EVC files of local users can be decrypted. IPFS files are available only while someone serves them"><figcaption><p>What Guardian has published on Hedera and IPFS, and how it fares against a quantum attacker</p></figcaption></figure>

| Data | Protected by | Against a quantum attacker |
|---|---|---|
| Ledger history: transactions, topic messages, consensus timestamps | Hash chain of the ledger | Safe |
| Integrity of IPFS files referenced by a CID | SHA-256 content hash | Safe |
| Comments, discussions and attachments | AES-256-GCM, random discussion key | Safe while the key stays secret |
| EVCs encrypted with a policy message key | AES-256-GCM, policy message key | Safe while the key stays secret, unless the user chose a key whose public key is published |
| Private EVC fields left out of a VP | BBS+ derived proof | Safe (everlasting privacy, see below) |
| Control of accounts, tokens and topics | Ed25519 or ECDSA secp256k1 keys | **Compromised until the keys are rotated** |
| Authorship of VCs, VPs and DID documents | `Ed25519Signature2018`, `BbsBlsSignature2020` | **Proofs can be forged** |
| Full EVC files published by local users | AES-256-GCM, key derived from the account's private key | **Copies can be decrypted** |

## What stays safe

* **The ledger history.** Transactions and topic messages already on Hedera, their order and their consensus timestamps cannot be changed: Hedera links them with post-quantum hashes. This includes the messages that record each DID document, schema, policy, VC and VP Guardian has published.
* **The integrity of IPFS files.** Each topic message points to its file by CID, a SHA-256 content hash, so a file cannot be swapped for a different one under the same CID. This protects the content, not its availability (see [Where the documents are](#where-the-documents-are)).
* **Comments, discussions and their attachments.** They are encrypted with AES-256-GCM under a discussion key that Guardian generates at random and keeps in the secret store. Its public key is never published, so a quantum computer has nothing to start from, and AES-256 keeps its strength.
* **EVCs encrypted with a policy message key.** Documents sent through remote users and policy action messages use the policy message key. Guardian generates it at random and never publishes its public key, unless the user supplies a key of their own when creating it ([`profile.service.ts`](https://github.com/hashgraph/guardian/blob/develop/guardian-service/src/api/profile.service.ts)): a supplied key whose public key is on Hedera, such as the user's account key, is exposed like any account key.
* **Fields hidden by BBS+ derived proofs.** The VPs Guardian publishes on IPFS carry derived proofs from which the private fields of an EVC have been removed: the VP does not contain them at all. The [BBS specification](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bbs-signatures/) states that a BBS proof reveals neither the undisclosed messages nor the hidden signature value, even to an adversary with unbounded computing power ("everlasting privacy"); BBS signatures, on the other hand, can be forged. Guardian's `BbsBlsSignatureProof2020` implements an earlier version of BBS than the one the specification describes. This protection covers the VP only, not the EVC file the VP was derived from (see below).

## What could be compromised

* **Control of accounts, tokens and topics.** With the private keys, an attacker can sign new transactions: transfer the HBAR and tokens of an account, submit messages to topics in the name of a Standard Registry or a user, mint with a token's supply key, wipe, freeze or grant KYC, and change topics with their admin key. Roles in Guardian's smart contracts belong to accounts, so they follow the same fate. This affects new transactions only, and it ends for each account, token or topic once its keys have been rotated: Hedera then rejects the old key.
* **Authorship of documents.** With the DID keys, an attacker can create new VCs and VPs whose `Ed25519Signature2018` or `BbsBlsSignature2020` proofs verify, in the name of any existing DID. A valid classical proof then no longer shows, on its own, who issued a document.
* **Full EVC files published by local users.** Besides the VPs, Guardian publishes on IPFS the complete EVC: every field, the private ones included, with its original `BbsBlsSignature2020` signature. A BBS+ signature hides nothing, unlike a BBS+ proof, so the confidentiality of this file rests only on its AES-256-GCM encryption. For local users the encryption key is derived from the user's Hedera account private key ([`send-message.ts`](https://github.com/hashgraph/guardian/blob/develop/policy-service/src/policy-engine/policy-actions/send-message.ts)). An attacker who computes that private key from the account's public key can decrypt any copy of such a file, including the fields marked as private. Copies can be collected today and decrypted once the quantum computer exists ("harvest now, decrypt later"), and rotating the account key does not protect them; only files nobody collected while they were available stay out of reach.

## Keeping existing documents trustworthy

Once classical signatures can be forged, what tells an authentic document from a forgery is its Hedera record, not its proof. An authentic document is referenced by a topic message on the policy's topics, and that message carries the document's CID and a consensus timestamp that nobody can change. The account that sent the message is the one the policy used for the document, which is not always the issuer's:

* documents saved by a policy are sent from the account of the document's owner, or from one of the owner's [relayer accounts](../../../guardian/hedera/relayer-accounts.md) ([`send-to-guardian-block.ts`](https://github.com/hashgraph/guardian/blob/develop/policy-service/src/policy-engine/blocks/send-to-guardian-block.ts)), even when another DID issued the document, for example the policy owner through a `reassigningBlock`;
* mint and retirement records are sent from the policy owner's account ([`mint-block.ts`](https://github.com/hashgraph/guardian/blob/develop/policy-service/src/policy-engine/blocks/mint-block.ts), [`retirement-block.ts`](https://github.com/hashgraph/guardian/blob/develop/policy-service/src/policy-engine/blocks/retirement-block.ts)).

After the sending account's key has been rotated, an attacker can no longer send messages from that account, so documents recorded before the rotation keep their evidence. Relayer accounts need their keys rotated as well.

The transition therefore protects existing data in this order:

1. **Rotate keys before quantum computers can break them.** As soon as Hedera supports ML-DSA-87 (see [Hedera: ML-DSA-87](hedera-ml-dsa-87.md)), move Standard Registry, user and relayer accounts to it, alone or in a hybrid threshold key, then the token keys (supply and admin first) and the topic admin and submit keys. A token or topic key can change only as far as its configuration allows: check the ones created without an admin key.
2. **Publish new DID documents** with the ML-DSA-44 keys used for credentials (see [Verifiable Credentials: ML-DSA-44](verifiable-credentials-ml-dsa.md)).
3. **Encrypt new EVCs with a key whose public key is never published**, as policy message keys already are, so that new files are not exposed to harvest-now-decrypt-later. For EVCs already published with an account key, copies already made cannot be protected. The only lever left is availability: a file that nobody serves any more can no longer be collected, at the price of no longer being available to anyone who needs to read or verify it. Policy owners need to judge whether the private fields of those EVCs must stay confidential beyond the time quantum computers may arrive.
4. **Verify existing documents through their Hedera record**: the topic, the account that sent the message (the owner's, one of the owner's relayer accounts or the policy owner's, as listed above), its consensus timestamp and the CID, rather than the classical proof alone.

## Further reading

* [Roadmap to Post-Quantum Cryptography on Hedera](https://hedera.com/blog/roadmap-to-post-quantum-cryptography-on-hedera/)
* [The BBS Signature Scheme (IRTF CFRG draft)](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bbs-signatures/), section "Post-quantum Security"
* [NIST Post-Quantum Cryptography project](https://csrc.nist.gov/projects/post-quantum-cryptography)
