import { PrivateKey } from '@hiero-ledger/sdk';
import { Hashing } from '@guardian/common/helpers/hashing';

const DID_ROOT_KEY_LABEL = 'guardian/did-root-key/ed25519/v1';

/**
 * Turn a Hedera account key into the Ed25519 key a DID is built from.
 * An Ed25519 key is returned unchanged; an ECDSA secp256k1 key gives a fixed Ed25519 key
 * derived from it with the label DID_ROOT_KEY_LABEL.
 * @param {PrivateKey | string} key - Hedera private key
 * @returns {PrivateKey} - Ed25519 DID root key
 */
export function toDidRootKey(key: PrivateKey | string): PrivateKey {
    const privateKey = typeof key === 'string' ? PrivateKey.fromString(key) : key;
    if (privateKey.type === 'ED25519') {
        return privateKey;
    }
    if (privateKey.type === 'secp256k1') {
        const seed = Buffer.concat([
            Buffer.from(DID_ROOT_KEY_LABEL, 'utf8'),
            privateKey.toBytesRaw()
        ]);
        return PrivateKey.fromBytesED25519(Hashing.sha256.digest(seed));
    }
    throw new Error(`Unsupported key type for a DID: ${privateKey.type}. Only Ed25519 and ECDSA secp256k1 keys are supported.`);
}
