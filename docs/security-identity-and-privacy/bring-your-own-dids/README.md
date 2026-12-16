# Bring your own DIDs

At the new user registration stage, Guardian allows to ‘bring your own DID’ (BYO DID) — an externally controlled DID — into the system instead of generating a new DID with Guardian.

A BYO DID document must contain both of the verification methods Guardian uses for signing, `Ed25519VerificationKey2018` and `Bls12381G2Key2020`, and the user must provide the private key of each of them. Guardian validates that every provided private key matches its public key and can produce a valid signature, and it stores the private keys in the configured secret store (the `DID_KEYS` wallet entries — in the external secret manager, such as Hashicorp Vault or AWS Secrets Manager, when one is configured) so the instance can sign on the user’s behalf.

Which key signs a given document is not a user choice: the signing suite is selected by the document type — documents of the **Encrypted Verifiable Credential** (EVC) entity are signed with the BBS+ key, all the other documents with the Ed25519 key.
