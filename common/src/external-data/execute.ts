import { ExternalDataErrorCode, ICredentialReference, IExternalBindings, IExternalDataSource, IRequestDescriptor } from '@guardian/interfaces';
import { ExternalDataError } from './errors.js';
import { buildRequest, IRequestInput, resolveCredential } from './request.js';
import { parseResponse } from './response.js';

/**
 * Task sent to the worker. It holds the request and a credential reference, never key material.
 */
export interface IExternalRequestTask {
    /**
     * Request
     */
    descriptor: IRequestDescriptor;
    /**
     * Credential reference (E2)
     */
    credential: ICredentialReference;
    /**
     * Size cap of the response, bytes
     */
    maxBytes?: number;
}

/**
 * Answer of the worker
 */
export interface IExternalAnswer {
    /**
     * HTTP status
     */
    status: number;
    /**
     * Content type
     */
    contentType: string | null;
    /**
     * Body as it came
     */
    body: string;
    /**
     * Retry-After header
     */
    retryAfter?: string | null;
}

/**
 * Sends the task to a worker. Policy processes and guardian-service each bring their own.
 */
export type ExternalSender = (task: IExternalRequestTask) => Promise<IExternalAnswer>;

/**
 * Result of a request
 */
export interface IExternalResult {
    /**
     * Request that was sent
     */
    descriptor: IRequestDescriptor;
    /**
     * HTTP status
     */
    status: number;
    /**
     * Content type
     */
    contentType: string | null;
    /**
     * Body as it came
     */
    raw: string;
    /**
     * Parsed body, only for a successful answer
     */
    parsed?: any;
    /**
     * Retry-After header
     */
    retryAfter: string | null;
    /**
     * When the answer was received (ISO)
     */
    fetchedAt: string;
}

const KNOWN = new Set<string>(Object.values(ExternalDataErrorCode));

/**
 * Worker errors come as `code: message`
 */
function typed(error: any): ExternalDataError {
    if (error instanceof ExternalDataError) {
        return error;
    }
    // the worker queue rejects with the text of the error, other callers throw an Error
    const text = typeof error === 'string' ? error : error?.message;
    const match = /^([a-z-]+): ([\s\S]*)$/.exec(String(text || ''));
    if (match && KNOWN.has(match[1])) {
        return new ExternalDataError(match[1], match[2]);
    }
    return new ExternalDataError(ExternalDataErrorCode.Unavailable, 'The request failed');
}

/**
 * Builds the request of a data source, sends it and parses the answer. An error answer (4xx, 5xx) is returned,
 * not thrown, so that Try it can show it; callers that need data call `assertSuccessful`.
 * @param ds Data source
 * @param bindings Block bindings
 * @param input User input
 * @param send Sends the task to a worker
 * @param options `parse: false` leaves the body as it came, for Try it, which shows it even when it is not valid
 */
export async function executeExternalRequest(
    ds: IExternalDataSource,
    bindings: IExternalBindings | null | undefined,
    input: IRequestInput,
    send: ExternalSender,
    options: { parse?: boolean } = {}
): Promise<IExternalResult> {
    const descriptor = buildRequest(ds, bindings, input);
    let answer: IExternalAnswer;
    try {
        answer = await send({
            descriptor,
            credential: resolveCredential({ name: ds.connection }),
            maxBytes: ds.response.maxBytes
        });
    } catch (error) {
        throw typed(error);
    }
    const result: IExternalResult = {
        descriptor,
        status: answer.status,
        contentType: answer.contentType ?? null,
        raw: answer.body,
        retryAfter: answer.retryAfter ?? null,
        fetchedAt: new Date().toISOString()
    };
    if (answer.status < 400 && options.parse !== false) {
        result.parsed = parseResponse(ds.response.format, answer.body);
    }
    return result;
}

/**
 * Throws the typed error of an error answer
 * @param result Result
 */
export function assertSuccessful(result: { status: number; retryAfter?: string | null }): void {
    const status = result.status;
    if (status < 400) {
        return;
    }
    if (status === 401 || status === 403) {
        throw new ExternalDataError(ExternalDataErrorCode.Unauthorized, 'The registry refused the key of the connection');
    }
    if (status === 429) {
        const wait = result.retryAfter ? ` Try again in ${result.retryAfter} seconds.` : '';
        throw new ExternalDataError(ExternalDataErrorCode.RateLimited, `The registry is limiting requests.${wait}`);
    }
    if (status >= 500) {
        throw new ExternalDataError(ExternalDataErrorCode.Unavailable, 'The registry is unavailable');
    }
    throw new ExternalDataError(ExternalDataErrorCode.BadResponse, `The registry answered with status ${status}`);
}
