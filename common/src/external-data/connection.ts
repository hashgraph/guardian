import { IExternalConnection } from '@guardian/interfaces';
import { assertPublicHost } from '../helpers/private-address.js';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_NAME = 64;
const MIN_TIMEOUT = 1000;
const MAX_TIMEOUT = 60000;
const HEADER_NAME = /^[A-Za-z0-9-]+$/;
const FORBIDDEN_HEADERS = new Set(['host', 'content-length', 'connection', 'transfer-encoding']);

/**
 * Prefix of the Secret Manager path of connection keys
 */
export const CONNECTION_SECRET_PREFIX = 'apikey/connections/';

/**
 * Secret Manager path of a connection
 * @param name Connection name
 */
export function connectionSecretPath(name: string): string {
    return CONNECTION_SECRET_PREFIX + name;
}

/**
 * Whether local hosts (`http`, private addresses) are allowed for connections.
 * Off by default; set only in e2e and local configs.
 */
export function externalConnectionsAllowLocal(): boolean {
    return process.env.EXTERNAL_CONNECTIONS_ALLOW_LOCAL === 'true';
}

/**
 * Checks the shape of a connection (no I/O). Methods reserved under E1/E2 are rejected.
 * @param connection Connection
 * @param allowLocal Whether `http` is allowed
 * @returns messages, empty if valid
 */
export function connectionIssues(
    connection: Partial<IExternalConnection>,
    allowLocal: boolean = externalConnectionsAllowLocal()
): string[] {
    const issues: string[] = [];
    if (!connection || typeof connection !== 'object') {
        return ['Connection is not an object'];
    }
    if (typeof connection.name !== 'string' || !NAME.test(connection.name) || connection.name.length > MAX_NAME) {
        issues.push('Name must contain only lowercase letters, digits and single hyphens between them');
    }
    if (typeof connection.title !== 'string' || !connection.title.trim()) {
        issues.push('Title is required');
    }
    let url: URL | null = null;
    try {
        url = new URL(connection.baseUrl);
    } catch {
        issues.push('Base URL is not a valid URL');
    }
    if (url) {
        if (url.protocol !== 'https:' && !(allowLocal && url.protocol === 'http:')) {
            issues.push('Base URL must use https');
        }
        if (url.username || url.password) {
            issues.push('Base URL must not contain credentials');
        }
        if (url.search || url.hash) {
            issues.push('Base URL must not contain a query or a fragment');
        }
    }
    if ((connection.keyScope || 'instance') !== 'instance') {
        issues.push('Only the instance key scope is supported');
    }
    const timeout = connection.timeoutMs ?? 10000;
    if (!Number.isInteger(timeout) || timeout < MIN_TIMEOUT || timeout > MAX_TIMEOUT) {
        issues.push(`Timeout must be between ${MIN_TIMEOUT} and ${MAX_TIMEOUT} ms`);
    }
    if ((connection.schemaVersion ?? 1) !== 1) {
        issues.push('Unsupported connection schema version');
    }
    const auth = connection.auth;
    if (!auth || typeof auth !== 'object') {
        issues.push('Authentication is required');
    } else if (auth.type === 'apiKey') {
        const placements = auth.placements;
        const placement = Array.isArray(placements) && placements.length === 1 ? placements[0] : null;
        if (!placement || placement.in !== 'header') {
            issues.push('API key must be sent in exactly one header');
        } else if (
            typeof placement.name !== 'string' ||
            !HEADER_NAME.test(placement.name) ||
            FORBIDDEN_HEADERS.has(placement.name.toLowerCase())
        ) {
            issues.push('Header name is not valid');
        }
    } else if (auth.type !== 'bearer' && auth.type !== 'none') {
        issues.push('Unknown authentication method');
    }
    return issues;
}

/**
 * Checks that the base URL does not point to a private address, unless local hosts are allowed
 * @param baseUrl Base URL
 * @param allowLocal Whether private addresses are allowed
 */
export async function assertConnectionHost(
    baseUrl: string,
    allowLocal: boolean = externalConnectionsAllowLocal()
): Promise<void> {
    if (!allowLocal) {
        await assertPublicHost(baseUrl);
    }
}
