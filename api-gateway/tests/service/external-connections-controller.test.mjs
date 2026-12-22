import assert from 'node:assert/strict';
import { Permissions } from '@guardian/interfaces';
import { internalExceptionRethrow, loadController, makeLogger, makeUser } from './_controller-harness.mjs';

describe('External connections controller', function () {
    this.timeout(60000);
    const user = makeUser();
    const required = new Map();
    const sent = [];
    let api;

    before(async () => {
        const { ExternalConnectionsApi } = await loadController('../../dist/api/service/external-connections.js', {
            '#helpers': {
                Guardians: class {
                    async getConnections(u, name) { sent.push(['get', name]); return name === 'none' ? [] : [{ name: name || 'a' }]; }
                    async createConnection(u, connection, key) { sent.push(['create', connection, key]); return connection; }
                    async updateConnection(u, name, connection, key) { sent.push(['update', name, connection, key]); return connection; }
                    async deleteConnection(u, name) { sent.push(['delete', name]); return { usedBy: [] }; }
                    async testConnection(u, name, path) { sent.push(['test', name, path]); return { ok: true }; }
                },
                InternalException: internalExceptionRethrow
            },
            // records the permissions each route demands
            '#auth': {
                Auth: (...permissions) => (target, key) => { required.set(key, permissions); },
                AuthUser: () => () => undefined
            },
            '#middlewares': new Proxy({}, { get: () => class {} }),
            '@guardian/common/helpers/pino-logger': { PinoLogger: class {} }
        });
        api = new ExternalConnectionsApi(makeLogger());
    });

    beforeEach(() => { sent.length = 0; });

    it('demands its own permission on every route', () => {
        assert.deepEqual(required.get('getConnections'), [Permissions.SETTINGS_CONNECTIONS_READ]);
        assert.deepEqual(required.get('getConnection'), [Permissions.SETTINGS_CONNECTIONS_READ]);
        assert.deepEqual(required.get('createConnection'), [Permissions.SETTINGS_CONNECTIONS_CREATE]);
        assert.deepEqual(required.get('updateConnection'), [Permissions.SETTINGS_CONNECTIONS_UPDATE]);
        assert.deepEqual(required.get('testConnection'), [Permissions.SETTINGS_CONNECTIONS_UPDATE]);
        assert.deepEqual(required.get('deleteConnection'), [Permissions.SETTINGS_CONNECTIONS_DELETE]);
    });
    it('separates the key from the connection fields and drops unknown fields', async () => {
        await api.createConnection(user, { name: 'a', title: 'A', baseUrl: 'https://x', auth: { type: 'none' }, key: 'K', createdBy: 'evil', keySet: true });
        assert.deepEqual(sent[0][1], { name: 'a', title: 'A', baseUrl: 'https://x', auth: { type: 'none' }, timeoutMs: undefined });
        assert.equal(sent[0][2], 'K');
    });
    it('leaves the key out on update unless it is sent', async () => {
        await api.updateConnection(user, 'a', { title: 'A', key: '' });
        assert.equal(sent[0][3], undefined);
    });
    it('rejects a key that is not a plain text before it reaches the service', async () => {
        for (const key of [{ a: 1 }, ['x'], 'a\r\nX-Other: 1', 'a\u0000b', 'k'.repeat(5000)]) {
            await assert.rejects(() => api.createConnection(user, { name: 'a', title: 'A', baseUrl: 'https://x', auth: { type: 'bearer' }, key }), /key must be/);
            await assert.rejects(() => api.updateConnection(user, 'a', { title: 'A', key }), /key must be/);
        }
        assert.equal(sent.length, 0);
    });
    it('returns 404-style failure for an unknown connection and forwards test paths', async () => {
        await assert.rejects(() => api.getConnection(user, 'none'), /not found/);
        sent.length = 0;
        await api.testConnection(user, 'a', { path: '/p' });
        assert.deepEqual(sent[0], ['test', 'a', '/p']);
    });
});
