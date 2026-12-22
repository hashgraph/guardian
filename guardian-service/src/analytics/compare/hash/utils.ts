import * as crypto from 'node:crypto';
import { Hashing } from '@guardian/common/helpers/hashing';

/**
 * Hash Utils
 */
export class Hash3 {
    private parts: string[];

    constructor() {
        this.parts = [];
    }

    public clear(): Hash3 {
        this.parts = [];
        return this;
    }

    public add(data: string): Hash3 {
        if (typeof data === 'string') {
            this.parts.push(data);
        } else {
            this.parts.push(String(data));
        }
        return this;
    }

    public hash(data: string): Hash3 {
        return this.add(data);
    }

    public result(): string {
        return Sha256.base58(JSON.stringify(this.parts));
    }

    /**
     * Aggregate hash
     * @param args - hash (array)
     * @public
     * @static
     */
    public static aggregate(...args: string[]): string {
        const hashState = new Hash3();
        for (const value of args) {
            hashState.add(value);
        }
        return hashState.result();
    }
}

/**
 * Hash Utils
 */
export class Sha256 {
    public static hash(data: crypto.BinaryLike | string) {
        return Sha256.base58(data || '');
    }

    public static base58(data: crypto.BinaryLike | string) {
        try {
            const sha256 = crypto
                .createHash('sha256')
                .update(data)
                .digest();
            return Hashing.base58.encode(sha256);
        } catch (error) {
            return '';
        }
    }
}