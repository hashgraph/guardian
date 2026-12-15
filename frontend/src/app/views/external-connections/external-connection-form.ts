import { IExternalAuth } from '@guardian/interfaces';

export type AuthMethod = 'apiKey' | 'bearer' | 'none';

export const AUTH_LABELS: { [method: string]: string } = {
    apiKey: 'API key in a header',
    bearer: 'Bearer token',
    none: 'None'
};

export const NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const MASK = '••••••••••••';

/**
 * Auth method of a connection as shown in the editor
 */
export function authMethod(auth: IExternalAuth | undefined): AuthMethod {
    return auth?.type === 'bearer' || auth?.type === 'none' ? auth.type : 'apiKey';
}

/**
 * Header name of an API key connection
 */
export function authHeader(auth: IExternalAuth | undefined): string {
    return auth?.placements?.[0]?.name || 'x-api-key';
}

/**
 * Auth object sent to the API
 */
export function buildAuth(method: AuthMethod, header: string): IExternalAuth {
    if (method === 'apiKey') {
        return { type: 'apiKey', placements: [{ in: 'header', name: (header || '').trim() }] };
    }
    return { type: method };
}

/**
 * The "Requests will include" line, with the key masked. Empty when nothing is sent.
 */
export function requestPreview(method: AuthMethod, header: string): string {
    if (method === 'apiKey') {
        return `${(header || '').trim() || 'x-api-key'}: ${MASK}`;
    }
    if (method === 'bearer') {
        return `Authorization: Bearer ${MASK}`;
    }
    return '';
}

/**
 * Whether the delete button is enabled: typing the name is only asked for a connection in use
 */
export function canConfirmDelete(name: string, usedCount: number, typed: string): boolean {
    return usedCount === 0 || (typed || '').trim() === name;
}

/**
 * Text of the test result line
 */
export function testSummary(result: { ok: boolean, status: number | null, latencyMs?: number, error?: string } | null): string {
    if (!result) {
        return '';
    }
    if (result.status === null || result.status === undefined) {
        return result.error || 'The request failed';
    }
    const hint = result.status === 401 || result.status === 403
        ? ' – check the key'
        : result.status === 429 ? ' – rate limited' : '';
    const latency = Number.isFinite(result.latencyMs) ? ` · ${result.latencyMs} ms` : '';
    return `${result.status}${latency}${hint}`;
}
