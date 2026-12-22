import assert from 'node:assert/strict';
import { connectionIssues, assertConnectionHost, connectionSecretPath } from '../../../dist/external-data/index.js';
import { connectionSecretType } from '../../../dist/secret-manager/old-style/old-secret-manager.js';

const valid = () => ({
    name: 'verra-project-hub', title: 'Verra', baseUrl: 'https://api.example.org/v1',
    auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] }, keyScope: 'instance', timeoutMs: 10000
});

describe('connectionIssues', () => {
    it('accepts a valid connection and the other methods', () => {
        assert.deepEqual(connectionIssues(valid(), false), []);
        assert.deepEqual(connectionIssues({ ...valid(), auth: { type: 'bearer' } }, false), []);
        assert.deepEqual(connectionIssues({ ...valid(), auth: { type: 'none' } }, false), []);
    });
    it('rejects bad names', () => {
        for (const name of ['', 'Verra', '-x', 'x-', 'a--b', 'a b', 'a/b', '../x', 'x'.repeat(65), undefined]) {
            assert.ok(connectionIssues({ ...valid(), name }, false).length > 0, String(name));
        }
    });
    it('requires https unless local hosts are allowed', () => {
        assert.ok(connectionIssues({ ...valid(), baseUrl: 'http://api.example.org' }, false).length > 0);
        assert.deepEqual(connectionIssues({ ...valid(), baseUrl: 'http://127.0.0.1:4310' }, true), []);
        assert.ok(connectionIssues({ ...valid(), baseUrl: 'ftp://x.org' }, true).length > 0);
    });
    it('rejects credentials, query and bad URLs', () => {
        for (const baseUrl of ['https://u:p@x.org', 'https://x.org?a=1', 'https://x.org#a', 'not a url', undefined]) {
            assert.ok(connectionIssues({ ...valid(), baseUrl }, false).length > 0, String(baseUrl));
        }
    });
    it('rejects reserved authentication shapes and key scopes', () => {
        assert.ok(connectionIssues({ ...valid(), auth: { type: 'apiKey', placements: [{ in: 'query', name: 'k' }] } }, false).length > 0);
        assert.ok(connectionIssues({ ...valid(), auth: { type: 'apiKey', placements: [{ in: 'path' }] } }, false).length > 0);
        assert.ok(connectionIssues({ ...valid(), auth: { type: 'apiKey', placements: [{ in: 'header', name: 'a' }, { in: 'header', name: 'b' }] } }, false).length > 0);
        assert.ok(connectionIssues({ ...valid(), auth: { type: 'oauth' } }, false).length > 0);
        assert.ok(connectionIssues({ ...valid(), auth: { type: 'apiKey', placements: [{ in: 'header', name: 'Host' }] } }, false).length > 0);
        assert.ok(connectionIssues({ ...valid(), auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x\r\ny' }] } }, false).length > 0);
        assert.ok(connectionIssues({ ...valid(), keyScope: 'user' }, false).length > 0);
    });
    it('limits the timeout', () => {
        assert.ok(connectionIssues({ ...valid(), timeoutMs: 10 }, false).length > 0);
        assert.ok(connectionIssues({ ...valid(), timeoutMs: 600000 }, false).length > 0);
        assert.deepEqual(connectionIssues({ ...valid(), timeoutMs: undefined }, false), []);
    });
});

describe('assertConnectionHost', () => {
    it('rejects private addresses by default and allows them with the flag', async () => {
        await assert.rejects(() => assertConnectionHost('https://127.0.0.1:1', false), /private IP/);
        await assertConnectionHost('http://127.0.0.1:4310', true);
    });
    it('defaults to the EXTERNAL_CONNECTIONS_ALLOW_LOCAL flag, off when unset', async () => {
        const before = process.env.EXTERNAL_CONNECTIONS_ALLOW_LOCAL;
        try {
            delete process.env.EXTERNAL_CONNECTIONS_ALLOW_LOCAL;
            await assert.rejects(() => assertConnectionHost('https://127.0.0.1:1'), /private IP/);
            process.env.EXTERNAL_CONNECTIONS_ALLOW_LOCAL = 'true';
            await assertConnectionHost('https://127.0.0.1:1');
        } finally {
            if (before === undefined) { delete process.env.EXTERNAL_CONNECTIONS_ALLOW_LOCAL; } else { process.env.EXTERNAL_CONNECTIONS_ALLOW_LOCAL = before; }
        }
    });
});

describe('connection secrets', () => {
    it('uses the apikey/connections/<name> path', () => {
        assert.equal(connectionSecretPath('verra'), 'apikey/connections/verra');
    });
    it('maps only connection paths to a key type in the old-style manager', () => {
        assert.equal(connectionSecretType('apikey/connections/verra'), 'CONNECTION_verra');
        assert.equal(connectionSecretType('apikey/connections/'), null);
        assert.equal(connectionSecretType('apikey/ipfs'), null);
        assert.equal(connectionSecretType('keys/operator'), null);
    });
});
