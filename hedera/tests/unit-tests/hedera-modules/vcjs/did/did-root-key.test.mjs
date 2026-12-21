import { assert } from 'chai';
import { PrivateKey } from '@hiero-ledger/sdk';

import { toDidRootKey } from '../../../../../dist/vcjs/did/did-root-key.js';
import { HederaDid } from '../../../../../dist/vcjs/did/hedera-did.js';
import { HederaDidDocument } from '../../../../../dist/vcjs/did/hedera-did-document.js';
import { HederaEd25519Method } from '../../../../../dist/vcjs/did/components/hedera-ed25519-method.js';
import { HederaBBSMethod } from '../../../../../dist/vcjs/did/components/hedera-bbs-method.js';
import { VCJS } from '../../../../../dist/vcjs/vcjs.js';
import { Hashing } from '../../../../../../common/dist/helpers/hashing.js';

const NETWORK = 'testnet';
const TOPIC_ID = '0.0.1';

const ED25519_KEY = PrivateKey.fromStringED25519('0101010101010101010101010101010101010101010101010101010101010101');
const ED25519_DID = 'did:hedera:testnet:4XmjKEd9A96KhoMX94zWJmd28dcPisbWGYWtad1dQ9v5_0.0.1';
const ED25519_ROOT_KEY = 'AKnL4NNf3DGWZJS6cPknBuEGnVsV4A4m5tgebLHaRSZ9';
const ED25519_BBS_KEY = 'zBYaEyV5CNumAUK9WCnbALgz1UcpB9FAAtKUq3x1MpW9WNboGq4bJfytpMCbK1RUJ82HxtEhkVRNbYLHLQ7MxRu5bL1KhBtqbQTLKQm2YmzBMBjPMnTQ6K3n2BQKeshyPpA';

const ECDSA_KEY = PrivateKey.fromStringECDSA('0202020202020202020202020202020202020202020202020202020202020202');
const ECDSA_DERIVED_PRIVATE_KEY = 'befde9d612aa86bdf0bcefc49d8bf1ac3ab297204880b2e8cdc1cf36fe942c93';
const ECDSA_DERIVED_PUBLIC_KEY = '327caf3b893ef16461034ea530794f9b7be58841be9e99b3a03e99e82b4d998e';
const ECDSA_DID = 'did:hedera:testnet:2ij8bvFJWUTuTyvfp4DzpKwgwcvdRNXazF1enaFBRoKZ_0.0.1';
const ECDSA_DID_WITHOUT_TOPIC = 'did:hedera:testnet:2ij8bvFJWUTuTyvfp4DzpKwgwcvdRNXazF1enaFBRoKZ';
const ECDSA_ROOT_KEY = '4Q5f5SqNXE5wVxChkosGJaHekxAV7Zz9S9KHfVNChU45';
const ECDSA_BBS_KEY = 'syTG4dSz4bQAzg2HcwzGfrpfaG4EixJeUhzUkQtqGiK7xW8Nx5kQtSSkPWjSXJdFKDSBCz6esKD1tx9EFUiuKn7yJSkrYuUPg97M8vCEb9MMGjDSBSBQPX3G6jPsco3S2UN';
const ECDSA_DID_BEFORE_DERIVATION = 'did:hedera:testnet:Fngm9du5S7XiPAaddM5TLT1i5ozDLfdd3hxAs24MN9di_0.0.1';

function publicKeys(didDocument) {
    const methods = didDocument.getDocument().verificationMethod;
    const rootKey = methods.find((method) => method.id.endsWith('#did-root-key'));
    const bbsKey = methods.find((method) => method.id.endsWith('#did-root-key-bbs'));
    return { did: didDocument.getDid(), rootKey: rootKey.publicKeyBase58, bbsKey: bbsKey.publicKeyBase58 };
}

describe('toDidRootKey', function () {
    it('returns an Ed25519 key unchanged', function () {
        assert.strictEqual(toDidRootKey(ED25519_KEY), ED25519_KEY);
    });

    it('parses an Ed25519 key given as a string', function () {
        assert.equal(toDidRootKey(ED25519_KEY.toStringDer()).toStringRaw(), ED25519_KEY.toStringRaw());
    });

    it('derives the pinned Ed25519 key from an ECDSA key', function () {
        const rootKey = toDidRootKey(ECDSA_KEY);
        assert.equal(rootKey.type, 'ED25519');
        assert.equal(rootKey.toStringRaw(), ECDSA_DERIVED_PRIVATE_KEY);
        assert.equal(rootKey.publicKey.toStringRaw(), ECDSA_DERIVED_PUBLIC_KEY);
    });

    it('derives the same key from an ECDSA key given as an object or as a DER string', function () {
        assert.equal(toDidRootKey(ECDSA_KEY.toStringDer()).toStringRaw(), ECDSA_DERIVED_PRIVATE_KEY);
    });

    it('refuses a key type other than Ed25519 or ECDSA secp256k1', function () {
        assert.throws(
            () => toDidRootKey({ type: 'ML-DSA-87' }),
            'Unsupported key type for a DID: ML-DSA-87. Only Ed25519 and ECDSA secp256k1 keys are supported.'
        );
    });
});

describe('DID built from an Ed25519 account key', function () {
    it('keeps the DID, the root key and the BBS key of the code before the ECDSA support', async function () {
        const didDocument = await HederaDidDocument.generate(NETWORK, ED25519_KEY, TOPIC_ID);
        assert.deepEqual(publicKeys(didDocument), {
            did: ED25519_DID,
            rootKey: ED25519_ROOT_KEY,
            bbsKey: ED25519_BBS_KEY
        });
    });

    it('builds the same DID document from the key as a DER string', async function () {
        const didDocument = await HederaDidDocument.generate(NETWORK, ED25519_KEY.toStringDer(), TOPIC_ID);
        assert.equal(didDocument.getDid(), ED25519_DID);
        assert.equal(publicKeys(didDocument).rootKey, ED25519_ROOT_KEY);
    });
});

describe('DID built from an ECDSA account key', function () {
    it('builds the pinned DID, root key and BBS key from the derived key', async function () {
        const didDocument = await HederaDidDocument.generate(NETWORK, ECDSA_KEY, TOPIC_ID);
        assert.deepEqual(publicKeys(didDocument), {
            did: ECDSA_DID,
            rootKey: ECDSA_ROOT_KEY,
            bbsKey: ECDSA_BBS_KEY
        });
        assert.notEqual(didDocument.getDid(), ECDSA_DID_BEFORE_DERIVATION);
    });

    it('puts a 32-byte Ed25519 public key into #did-root-key', async function () {
        const didDocument = await HederaDidDocument.generate(NETWORK, ECDSA_KEY, TOPIC_ID);
        const rootKey = didDocument.getDocument().verificationMethod.find((method) => method.id.endsWith('#did-root-key'));
        assert.equal(rootKey.type, 'Ed25519VerificationKey2018');
        assert.equal(Hashing.base58.decode(rootKey.publicKeyBase58).length, 32);
    });

    it('builds the same DID document from the key as an object and as a DER string', async function () {
        const fromObject = await HederaDidDocument.generate(NETWORK, ECDSA_KEY, TOPIC_ID);
        const fromString = await HederaDidDocument.generate(NETWORK, ECDSA_KEY.toStringDer(), TOPIC_ID);
        assert.deepEqual(publicKeys(fromString), publicKeys(fromObject));
    });

    it('gives the same DID identifier when the DID is rebuilt without a topic, as restore does', async function () {
        const did = await HederaDid.generate(NETWORK, ECDSA_KEY.toStringDer(), null);
        assert.equal(did.toString(), ECDSA_DID_WITHOUT_TOPIC);
    });

    it('rebuilds the same root key and BBS key from the account key, as loadDidDocument does', async function () {
        const rootKeyPair = await HederaEd25519Method.generateKeyPair(ECDSA_DID, ECDSA_KEY.toStringDer());
        const bbsKeyPair = await HederaBBSMethod.generateKeyPair(ECDSA_DID, ECDSA_KEY.toStringDer());
        assert.equal(rootKeyPair.publicKey, ECDSA_ROOT_KEY);
        assert.equal(bbsKeyPair.publicKey, ECDSA_BBS_KEY);
    });

    it('signs and verifies with the Ed25519Signature2018 suite', async function () {
        const didDocument = await HederaDidDocument.generate(NETWORK, ECDSA_KEY, TOPIC_ID);
        const suite = await new VCJS().createSuiteByMethod(didDocument, 'Ed25519Signature2018');
        const data = new TextEncoder().encode('test');
        const signature = await suite.signer.sign({ data });
        assert.isTrue(await suite.verifier.verify({ data, signature }));
    });
});

describe('DID built from an Ed25519 account key keeps signing', function () {
    it('signs and verifies with the Ed25519Signature2018 suite', async function () {
        const didDocument = await HederaDidDocument.generate(NETWORK, ED25519_KEY, TOPIC_ID);
        const suite = await new VCJS().createSuiteByMethod(didDocument, 'Ed25519Signature2018');
        const data = new TextEncoder().encode('test');
        const signature = await suite.signer.sign({ data });
        assert.isTrue(await suite.verifier.verify({ data, signature }));
    });
});
