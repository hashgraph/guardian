import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, after, before, beforeEach, describe, it } from 'node:test';

import { defaultAccounts, formatReport, initAccounts, loadDefaultAccounts } from './accounts-init.mjs';

const expose = { SRUser: 'StandardRegistry', SR2User: 'Verra', Installer: 'Installer', User: 'Registrant' };

describe('defaultAccounts', () => {
    it('lists the accounts create_accounts.cy.js registers, with their roles and the shared password', () => {
        assert.deepEqual(defaultAccounts({ expose, password: 'pw' }), [
            { username: 'StandardRegistry', role: 'STANDARD_REGISTRY', password: 'pw', needsHederaCredentials: true },
            { username: 'Verra', role: 'STANDARD_REGISTRY', password: 'pw', needsHederaCredentials: true },
            { username: 'Installer', role: 'STANDARD_REGISTRY', password: 'pw', needsHederaCredentials: false },
            { username: 'Registrant', role: 'USER', password: 'pw', needsHederaCredentials: true },
        ]);
    });

    it('fails loudly when a user name is missing from cypress.expose.json', () => {
        assert.throws(() => defaultAccounts({ expose: { ...expose, Installer: undefined }, password: 'pw' }), /no "Installer"/);
    });
});

describe('loadDefaultAccounts', () => {
    let e2eDir;
    before(() => {
        e2eDir = fs.mkdtempSync(path.join(os.tmpdir(), 'accounts-init-'));
        fs.writeFileSync(path.join(e2eDir, 'cypress.expose.json'), JSON.stringify(expose));
        fs.writeFileSync(path.join(e2eDir, 'cypress.env.json'), JSON.stringify({ Password: 'fromFile' }));
    });
    after(() => { fs.rmSync(e2eDir, { recursive: true }); });

    it('reads the password from cypress.env.json', () => {
        assert.equal(loadDefaultAccounts({ e2eDir, environment: {} })[0].password, 'fromFile');
    });

    it('lets CYPRESS_Password override it, as it does for Cypress', () => {
        assert.equal(loadDefaultAccounts({ e2eDir, environment: { CYPRESS_Password: 'fromEnv' } })[0].password, 'fromEnv');
    });
});

// A gateway that keeps accounts in memory and answers the routes create_accounts.cy.js uses.
function startFakeGateway() {
    const accounts = new Map();
    const requests = [];
    let keyCounter = 0;
    const server = http.createServer((request, response) => {
        let raw = '';
        request.on('data', (chunk) => { raw += chunk; });
        request.on('end', () => {
            const body = raw ? JSON.parse(raw) : {};
            const route = request.url.slice(1);
            const user = accounts.get(request.headers.authorization?.replace('Bearer token-', ''));
            requests.push({ method: request.method, route, body });
            const reply = (status, payload = {}) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(payload));
            if (route === 'demo/registered-users') return reply(200, [...accounts.keys()].map((username) => ({ username })));
            if (route === 'accounts/register') {
                accounts.set(body.username, { password: body.password, role: body.role, confirmed: false });
                return reply(200);
            }
            if (route === 'accounts/login') {
                return accounts.get(body.username)?.password === body.password ? reply(200, { refreshToken: `refresh-${body.username}` }) : reply(401);
            }
            if (route === 'accounts/access-token') return reply(200, { accessToken: `token-${body.refreshToken.replace('refresh-', '')}` });
            if (route === 'demo/random-key') return reply(200, { id: `0.0.${1000 + ++keyCounter}`, key: 'secret' });
            if (route.startsWith('profiles/') && request.method === 'GET') return reply(200, { confirmed: user.confirmed, hederaAccountId: user.hederaAccountId });
            if (route.startsWith('profiles/') && request.method === 'PUT') {
                Object.assign(user, { confirmed: true, hederaAccountId: body.hederaAccountId, parent: body.parent });
                return reply(200);
            }
            if (route === 'accounts/standard-registries/aggregated') {
                return reply(200, [...accounts].filter(([, account]) => account.role === 'STANDARD_REGISTRY' && account.confirmed).map(([username]) => ({ username, did: `did:${username}` })));
            }
            return reply(404);
        });
    });
    return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        accounts,
        requests,
        close: () => server.close(),
    })));
}

describe('initAccounts', () => {
    let gateway;
    const accounts = defaultAccounts({ expose, password: 'pw' });
    beforeEach(async () => { gateway = await startFakeGateway(); });
    afterEach(() => { gateway.close(); });

    it('registers every account and gives Hedera credentials to all but the Installer, the user under the first registry', async () => {
        const results = await initAccounts(gateway.url, accounts);
        assert.deepEqual(results.map(({ username, registeredNow, hederaCreated }) => [username, registeredNow, hederaCreated]), [
            ['StandardRegistry', true, true], ['Verra', true, true], ['Installer', true, false], ['Registrant', true, true],
        ]);
        assert.equal(gateway.accounts.get('Registrant').parent, 'did:StandardRegistry');
        assert.equal(gateway.accounts.get('Registrant').role, 'USER');
    });

    it('creates nothing for accounts that exist and already have credentials', async () => {
        await initAccounts(gateway.url, accounts);
        gateway.requests.length = 0;
        const results = await initAccounts(gateway.url, accounts);
        assert.ok(results.every(({ registeredNow, hederaCreated }) => !registeredNow && !hederaCreated));
        assert.ok(results.filter(({ needsHederaCredentials }) => needsHederaCredentials).every(({ hederaAccountId }) => hederaAccountId));
        assert.ok(!gateway.requests.some(({ method, route }) => route === 'accounts/register' || (method === 'PUT' && route.startsWith('profiles/'))));
    });

    it('registers only the accounts that are missing', async () => {
        gateway.accounts.set('Verra', { password: 'pw', role: 'STANDARD_REGISTRY', confirmed: false });
        const results = await initAccounts(gateway.url, accounts);
        assert.deepEqual(results.filter(({ registeredNow }) => registeredNow).map(({ username }) => username), ['StandardRegistry', 'Installer', 'Registrant']);
    });

    it('fails loudly when an existing account has another password', async () => {
        gateway.accounts.set('StandardRegistry', { password: 'other', role: 'STANDARD_REGISTRY', confirmed: false });
        await assert.rejects(initAccounts(gateway.url, accounts), /cannot sign in as StandardRegistry/);
    });
});

describe('formatReport', () => {
    it('prints one line per account with its credentials and Hedera account', () => {
        const lines = formatReport([
            { username: 'StandardRegistry', role: 'STANDARD_REGISTRY', password: 'pw', registeredNow: true, hederaAccountId: '0.0.1001', hederaCreated: true },
            { username: 'Registrant', role: 'USER', password: 'pw', registeredNow: false, hederaAccountId: '0.0.1002', hederaCreated: false },
            { username: 'Installer', role: 'STANDARD_REGISTRY', password: 'pw', registeredNow: false, hederaAccountId: null, hederaCreated: false },
        ]).split('\n');
        assert.match(lines[0], /^created +StandardRegistry +STANDARD_REGISTRY +password: pw +hedera: 0\.0\.1001 \(new\)$/);
        assert.match(lines[1], /^already existed +Registrant +USER +password: pw +hedera: 0\.0\.1002 \(existing\)$/);
        assert.match(lines[2], /hedera: none$/);
    });
});
