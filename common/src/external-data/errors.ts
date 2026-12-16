import { ExternalDataErrorCode } from '@guardian/interfaces';

/**
 * Typed error of external data requests (E11).
 * The code is stable; the message is for users or logs and never contains key material.
 */
export class ExternalDataError extends Error {
    /**
     * Stable code
     */
    public readonly code: ExternalDataErrorCode | string;

    constructor(code: ExternalDataErrorCode | string, message?: string) {
        super(message || code);
        this.name = 'ExternalDataError';
        this.code = code;
    }
}
