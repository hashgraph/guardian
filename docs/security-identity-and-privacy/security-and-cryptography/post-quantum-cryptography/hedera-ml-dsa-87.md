# Hedera: ML-DSA-87

Hedera has announced ML-DSA-87, the highest security category of FIPS 204, as a new **opt-in** account key type. Its roadmap targets testnet by the end of Q1 2027 and mainnet following Hedera's release process; during 2027 the consensus nodes also move to post-quantum signatures for events and blocks, and node and client connections to post-quantum TLS. Existing key types keep working, and since an attacker must break every key a threshold key requires, users can combine a classical and a post-quantum key in a hybrid during the transition. The ledger's history is already linked by post-quantum hashes.

## What changes in Guardian

The keys involved are described in [Hedera Keys and DIDs](../hedera-keys-and-dids.md).

* **Key generation.** The Ed25519 keys worker-service generates for accounts and tokens become ML-DSA-87 keys once the Hiero SDK supports them; the version Guardian uses today (`@hiero-ledger/sdk` 2.91.0) does not yet. Today the account key is generated independently on the worker; once the migration lands, the key of an account Guardian creates will be derived from the user's master secret, as described in [One master secret, separate keys](README.md#one-master-secret-separate-keys). Policy message and discussion keys do not change: they never sign anything and only serve as encryption passphrases, whose public key is never published.
* **Existing accounts.** Users who bring their own account must be able to register an ML-DSA-87 key, alone or in a threshold key with their current one; the account key check in `hedera-key-validator.ts` has to accept the new type. Their key comes from outside Guardian, so it is not derived from the master secret.
* **Key rotation.** Accounts, tokens and topics created so far keep Ed25519 keys until they are rotated. Topic admin and submit keys follow the owner's account key, so rotating it means updating the topics too.
* **Transaction size.** An ML-DSA-87 signature is about 4.6 KB instead of 64 bytes. Transactions that carry several signatures, such as token creation signed by the treasury and the admin key, grow by that much per signature and must stay within the network's transaction size limit.
* **External signing.** Fireblocks raw signing assumes an Ed25519 signature today and has to follow Fireblocks' support for ML-DSA.

## Further reading

* [Roadmap to Post-Quantum Cryptography on Hedera](https://hedera.com/blog/roadmap-to-post-quantum-cryptography-on-hedera/)
* [Post-Quantum Cryptography and Blockchain](https://hedera.com/blog/post-quantum-cryptography-and-blockchain/), background from April 2026; its plan based on Falcon has been replaced by the roadmap above
* [Keys and signatures on Hedera](https://docs.hedera.com/hedera/core-concepts/keys-and-signatures)
* [FIPS 204: Module-Lattice-Based Digital Signature Standard (ML-DSA)](https://csrc.nist.gov/pubs/fips/204/final)
