// Creates the default accounts of the suite on a running gateway, as cypress/e2e/api-tests/000_accounts_creating/create_accounts.cy.js
// does, and prints them with their credentials so a person can sign in to the app with them. It talks to the API
// directly, so no browser is involved.
//
//   node scripts/accounts-init.mjs <gateway url>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const E2E_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REQUEST_TIMEOUT_MS = 120000;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// The roles are the ones create_accounts.cy.js registers the accounts with, and it gives Hedera credentials to all but
// the Installer. The standard registries come before the user, which needs the first one as its parent.
export function defaultAccounts({ expose, password }) {
    const definitions = [
        ['SRUser', 'STANDARD_REGISTRY', true], ['SR2User', 'STANDARD_REGISTRY', true],
        ['Installer', 'STANDARD_REGISTRY', false], ['User', 'USER', true],
    ];
    return definitions.map(([key, role, needsHederaCredentials]) => {
        if (!expose[key]) throw new Error(`cypress.expose.json has no "${key}"`);
        return { username: expose[key], role, password, needsHederaCredentials };
    });
}

export function loadDefaultAccounts({ e2eDir = E2E_DIR, environment = process.env } = {}) {
    const password = environment.CYPRESS_Password ?? readJson(path.join(e2eDir, 'cypress.env.json')).Password;
    if (!password) throw new Error('no Password in cypress.env.json or CYPRESS_Password');
    return defaultAccounts({ expose: readJson(path.join(e2eDir, 'cypress.expose.json')), password });
}

class GatewayError extends Error {
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}

async function callGateway(gatewayUrl, method, route, { body, accessToken } = {}) {
    const response = await fetch(`${gatewayUrl}/${route}`, {
        method,
        headers: { 'content-type': 'application/json', ...(accessToken && { authorization: `Bearer ${accessToken}` }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new GatewayError(`${method} ${route} answered ${response.status}: ${await response.text()}`, response.status);
    return response.json();
}

// False when the gateway rejects the credentials (4xx); any other failure is a gateway problem and is thrown.
export async function canSignIn(gatewayUrl, { username, password }) {
    try {
        await callGateway(gatewayUrl, 'POST', 'accounts/login', { body: { username, password } });
        return true;
    } catch (error) {
        if (error instanceof GatewayError && error.status >= 400 && error.status < 500) return false;
        throw error;
    }
}

async function signIn(gatewayUrl, { username, password }) {
    const { refreshToken } = await callGateway(gatewayUrl, 'POST', 'accounts/login', { body: { username, password } })
        .catch((error) => { throw new Error(`cannot sign in as ${username} (is it registered with another password?): ${error.message}`); });
    const { accessToken } = await callGateway(gatewayUrl, 'POST', 'accounts/access-token', { body: { refreshToken } });
    return accessToken;
}

async function registerMissingAccounts(gatewayUrl, accounts) {
    const registered = new Set((await callGateway(gatewayUrl, 'GET', 'demo/registered-users')).map(({ username }) => username));
    const created = new Set();
    for (const { username, password, role } of accounts) {
        if (registered.has(username)) continue;
        await callGateway(gatewayUrl, 'POST', 'accounts/register', { body: { username, password, password_confirmation: password, role } });
        created.add(username);
    }
    return created;
}

const standardRegistryProfile = ({ hederaAccountId, hederaAccountKey }) => ({
    didDocument: null,
    useFireblocksSigning: false,
    fireblocksConfig: { fireBlocksVaultId: '', fireBlocksAssetId: '', fireBlocksApiKey: '', fireBlocksPrivateiKey: '' },
    didKeys: [],
    hederaAccountId,
    hederaAccountKey,
    vcDocument: { geography: 'testGeography', law: 'testLaw', tags: 'testTags', type: 'StandardRegistry', '@context': [] },
});

// Returns the Hedera account of the profile and whether this call created it.
async function ensureHederaCredentials(gatewayUrl, account, { parentDid }) {
    const accessToken = await signIn(gatewayUrl, account);
    const profile = await callGateway(gatewayUrl, 'GET', `profiles/${account.username}`, { accessToken });
    if (profile.confirmed) return { hederaAccountId: profile.hederaAccountId, hederaCreated: false };
    const { id: hederaAccountId, key: hederaAccountKey } = await callGateway(gatewayUrl, 'GET', 'demo/random-key', { accessToken });
    const body = account.role === 'USER'
        ? { hederaAccountId, hederaAccountKey, parent: parentDid }
        : standardRegistryProfile({ hederaAccountId, hederaAccountKey });
    await callGateway(gatewayUrl, 'PUT', `profiles/${account.username}`, { body, accessToken });
    return { hederaAccountId, hederaCreated: true };
}

async function standardRegistryDid(gatewayUrl, { username, password }) {
    const accessToken = await signIn(gatewayUrl, { username, password });
    const registries = await callGateway(gatewayUrl, 'GET', 'accounts/standard-registries/aggregated', { accessToken });
    const registry = registries.find((candidate) => candidate.username === username);
    if (!registry?.did) throw new Error(`${username} has no DID: its Hedera credentials were not set`);
    return registry.did;
}

export async function initAccounts(gatewayUrl, accounts) {
    const created = await registerMissingAccounts(gatewayUrl, accounts);
    const results = [];
    let parentDid;
    for (const account of accounts) {
        if (account.role === 'USER') parentDid ??= await standardRegistryDid(gatewayUrl, accounts[0]);
        const hedera = account.needsHederaCredentials
            ? await ensureHederaCredentials(gatewayUrl, account, { parentDid })
            : { hederaAccountId: null, hederaCreated: false };
        results.push({ ...account, registeredNow: created.has(account.username), ...hedera });
    }
    return results;
}

export function formatReport(results) {
    return results.map(({ username, role, password, registeredNow, hederaAccountId, hederaCreated }) =>
        `${(registeredNow ? 'created' : 'already existed').padEnd(15)} ${username.padEnd(20)} ${role.padEnd(18)} password: ${password}` +
        `  hedera: ${hederaAccountId ? `${hederaAccountId} (${hederaCreated ? 'new' : 'existing'})` : 'none'}`).join('\n');
}

async function main([gatewayUrl]) {
    if (!gatewayUrl) throw new Error('usage: accounts-init.mjs <gateway url>');
    console.log(formatReport(await initAccounts(gatewayUrl, loadDefaultAccounts())));
}

if (import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
    await main(process.argv.slice(2)).catch((error) => {
        console.error(`error: ${error.message}`);
        process.exitCode = 1;
    });
}
