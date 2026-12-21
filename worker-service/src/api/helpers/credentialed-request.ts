import axios from 'axios';
import http from 'node:http';
import https from 'node:https';
import { assertConnectionHost, connectionSecretPath, externalConnectionsAllowLocal } from '@guardian/common/external-data/connection';
import { publicLookup } from '@guardian/common/helpers/private-address';

/**
 * Hard upper bound of a response body, bytes
 */
export const HARD_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Default response limit, bytes
 */
export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Default timeout, ms
 */
export const DEFAULT_TIMEOUT_MS = 10000;

/**
 * Result of a credentialed request. The body is returned as it came, for the caller to parse.
 */
export interface ICredentialedResponse {
    /**
     * HTTP status
     */
    status: number;
    /**
     * Content type
     */
    contentType: string | null;
    /**
     * Body
     */
    body: string;
    /**
     * Retry-After header, if any
     */
    retryAfter: string | null;
}

/**
 * Dependencies of the request, replaceable in tests
 */
export interface ICredentialedRequestDeps {
    /**
     * Reads a secret from the Secret Manager
     */
    readSecret: (path: string) => Promise<any>;
    /**
     * Sends an HTTP request (axios-like)
     */
    http?: (config: any) => Promise<any>;
    /**
     * Checks the host of the final URL
     */
    assertHost?: (url: string) => Promise<void>;
}

const LOCAL_AGENTS = { http: new http.Agent(), https: new https.Agent() };
let publicAgents: { http: http.Agent, https: https.Agent } | null = null;

/**
 * Agents that connect only to the address that passed the check (no DNS rebinding), created once
 */
function getPublicAgents() {
    publicAgents ??= {
        http: new http.Agent({ lookup: publicLookup }),
        https: new https.Agent({ lookup: publicLookup })
    };
    return publicAgents;
}

type Strategy = (headers: { [name: string]: string }, auth: any, key: string) => void;

/**
 * Authentication strategies keyed by type (E1). Placement `header` only for now.
 */
const STRATEGIES: { [type: string]: Strategy } = {
    apiKey: (headers, auth, key) => {
        const placement = Array.isArray(auth.placements) ? auth.placements[0] : null;
        if (auth.placements?.length !== 1 || placement?.in !== 'header' || !placement.name) {
            throw new Error('unsupported-auth: only a single header placement is supported');
        }
        headers[placement.name] = key;
    },
    bearer: (headers, _auth, key) => {
        headers.Authorization = `Bearer ${key}`;
    },
    none: () => { /* nothing to add */ }
};

/**
 * Builds the final URL and checks that it stays under the connection's base URL
 * @param baseUrl Base URL of the connection
 * @param path Path of the request
 * @param query Query of the request
 */
export function buildUrl(baseUrl: string, path: string, query: { [name: string]: string }): string {
    const base = new URL(baseUrl);
    const basePath = base.pathname.replace(/\/+$/, '');
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
        throw new Error('invalid-request: path is not valid');
    }
    const url = new URL(base.origin + basePath + path);
    for (const name of Object.keys(query || {})) {
        url.searchParams.append(name, String(query[name]));
    }
    if (url.origin !== base.origin || !(url.pathname === basePath || url.pathname.startsWith(basePath + '/'))) {
        throw new Error('invalid-request: the URL is outside of the connection base URL');
    }
    if (!url.href.startsWith(base.origin + basePath)) {
        throw new Error('invalid-request: the URL is outside of the connection base URL');
    }
    return url.href;
}

/**
 * Executes a request described by a descriptor with the key of a connection. The key is read here, from the
 * Secret Manager, never from the task. Errors carry no headers or key material.
 * @param payload Task payload: descriptor, credential reference, maxBytes
 * @param deps Dependencies
 */
export async function executeCredentialedRequest(
    payload: { descriptor: any; credential: { connection: string; ticket: string | null }; maxBytes?: number },
    deps: ICredentialedRequestDeps
): Promise<ICredentialedResponse> {
    const { descriptor, credential } = payload;
    if (!descriptor || !credential?.connection) {
        throw new Error('invalid-request: descriptor and credential are required');
    }
    if (credential.ticket) {
        throw new Error('credential-missing: user-scoped keys are not supported');
    }
    if (descriptor.method !== 'GET') {
        throw new Error('invalid-request: only GET is supported');
    }
    if (descriptor.connection !== credential.connection) {
        throw new Error('invalid-request: connection does not match the credential');
    }
    const secret = await deps.readSecret(connectionSecretPath(credential.connection));
    if (!secret || !secret.baseUrl) {
        throw new Error('connection-missing: the connection is not available');
    }
    const auth = secret.auth || { type: 'none' };
    const strategy = STRATEGIES[auth.type];
    if (!strategy) {
        throw new Error('unsupported-auth: unknown authentication method');
    }
    if (auth.type !== 'none' && !secret.key) {
        throw new Error('credential-missing: the key of the connection is not set');
    }

    const url = buildUrl(secret.baseUrl, descriptor.path, descriptor.query);
    await (deps.assertHost || assertConnectionHost)(url);

    const headers: { [name: string]: string } = { Accept: 'application/json' };
    strategy(headers, auth, secret.key);

    const requested = Number(payload.maxBytes);
    const cap = Math.min(Number.isFinite(requested) && requested > 0 ? requested : DEFAULT_MAX_BYTES, HARD_MAX_BYTES);
    const send = deps.http || axios;
    let response: any;
    try {
        const agents = externalConnectionsAllowLocal() ? LOCAL_AGENTS : getPublicAgents();
        response = await send({
            method: 'GET',
            url,
            headers,
            timeout: secret.timeoutMs || DEFAULT_TIMEOUT_MS,
            maxRedirects: 0,
            // the connection is made to the address that passed the check (no DNS rebinding)
            httpAgent: agents.http,
            httpsAgent: agents.https,
            maxContentLength: cap,
            maxBodyLength: cap,
            responseType: 'text',
            transformResponse: [(data: any) => data],
            validateStatus: () => true
        });
    } catch (error) {
        // never forward the original error: it carries the request config with the headers
        const code = error?.code;
        if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
            throw new Error('unavailable: the request timed out');
        }
        if (typeof error?.message === 'string' && error.message.includes('maxContentLength')) {
            throw new Error('bad-response: the response is too large');
        }
        throw new Error(`unavailable: the request failed${code ? ` (${code})` : ''}`);
    }

    const body = typeof response.data === 'string' ? response.data : JSON.stringify(response.data ?? '');
    if (Buffer.byteLength(body) > cap) {
        throw new Error('bad-response: the response is too large');
    }
    const header = (name: string): string | null => {
        const h = response.headers || {};
        const value = typeof h.get === 'function' ? h.get(name) : h[name];
        return value === undefined || value === null ? null : String(value);
    };
    return {
        status: response.status,
        contentType: header('content-type'),
        body,
        retryAfter: header('retry-after')
    };
}
