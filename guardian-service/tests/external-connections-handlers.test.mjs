import assert from 'node:assert/strict';
import { MessageAPI } from '@guardian/interfaces';
import { loadAPI, makeDb, FakeWorkers } from './_handler-harness.mjs';

const user = { id: 'u-1', did: 'did:hedera:0.0.1', username: 'sr' };
const input = () => ({
    name: 'verra', title: 'Verra', baseUrl: 'https://api.example.org/v1',
    auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] }
});

describe('external connections handlers', () => {
    let handlers, db, secrets, notifications, hostChecks, hostError;

    beforeEach(async function () {
        this.timeout(120000);
        secrets = {};
        notifications = [];
        hostChecks = [];
        hostError = null;
        FakeWorkers.tasks.length = 0;
        db = makeDb();
        ({ handlers } = await loadAPI('../dist/api/external-connections.service.js', 'externalConnectionsAPI', {
            __db: db,
            '@guardian/common': {
                SecretManager: { New: () => ({
                    getSecrets: async (p) => secrets[p] ?? null,
                    setSecrets: async (p, d) => { secrets[p] = d; }
                }) },
                NotificationHelper: { info: async (title, message, userId) => { notifications.push({ title, message, userId }); } },
                assertConnectionHost: async (u) => { hostChecks.push(u); if (hostError) { throw new Error(hostError); } },
            },
        }));
    });

    const create = (over = {}, key = 'SECRET-KEY') =>
        handlers[MessageAPI.CREATE_CONNECTION]({ user, connection: { ...input(), ...over }, key });

    describe('CREATE_CONNECTION', () => {
        it('stores the key in the secret store and never in the database or the response', async () => {
            const r = await create();
            assert.equal(r.type, 'response');
            assert.deepEqual(secrets['apikey/connections/verra'], {
                key: 'SECRET-KEY', baseUrl: 'https://api.example.org/v1', auth: input().auth, timeoutMs: 10000
            });
            assert.equal(JSON.stringify(r.body).includes('SECRET-KEY'), false);
            assert.equal(JSON.stringify(db.sink.saved).includes('SECRET-KEY'), false);
            assert.equal(r.body.keySet, true);
            assert.equal(db.sink.saved[0].row.createdBy, 'did:hedera:0.0.1');
            assert.deepEqual(hostChecks, ['https://api.example.org/v1']);
        });
        it('rejects invalid input, a missing key, a duplicate name and a private host', async () => {
            assert.equal((await create({ name: 'Bad Name' })).type, 'error');
            assert.equal((await create({ baseUrl: 'http://api.example.org' })).type, 'error');
            assert.equal((await create({}, '')).type, 'error');
            db.sink.findOne.ExternalConnection = { name: 'verra' };
            const dup = await create();
            assert.match(dup.error, /already exists/);
            db.sink.findOne.ExternalConnection = null;
            hostError = 'Blocked request to private IP address: 10.0.0.1';
            assert.match((await create()).error, /private IP/);
            assert.deepEqual(secrets, {});
        });
        it('needs no key for the none method', async () => {
            const r = await create({ auth: { type: 'none' } }, '');
            assert.equal(r.type, 'response');
            assert.equal(r.body.keySet, false);
        });
    });

    describe('UPDATE_CONNECTION', () => {
        const existing = () => ({ id: 'c1', name: 'verra', title: 'Verra', baseUrl: 'https://api.example.org/v1', auth: input().auth, timeoutMs: 10000, keySet: true });
        it('keeps the stored key when none is given and replaces it when one is', async () => {
            db.sink.findOne.ExternalConnection = existing();
            secrets['apikey/connections/verra'] = { key: 'OLD', baseUrl: 'https://api.example.org/v1', auth: input().auth, timeoutMs: 10000 };
            await handlers[MessageAPI.UPDATE_CONNECTION]({ user, name: 'verra', connection: { ...input(), title: 'New' } });
            assert.equal(secrets['apikey/connections/verra'].key, 'OLD');
            const r = await handlers[MessageAPI.UPDATE_CONNECTION]({ user, name: 'verra', connection: input(), key: 'NEW' });
            assert.equal(secrets['apikey/connections/verra'].key, 'NEW');
            assert.equal(JSON.stringify(r.body).includes('NEW'), false);
        });
        it('does not send the stored key to another base URL or with another authentication', async () => {
            db.sink.findOne.ExternalConnection = existing();
            secrets['apikey/connections/verra'] = { key: 'OLD', baseUrl: 'https://api.example.org/v1', auth: input().auth, timeoutMs: 10000 };
            const moved = await handlers[MessageAPI.UPDATE_CONNECTION]({ user, name: 'verra', connection: { ...input(), baseUrl: 'https://attacker.example.org/v1' } });
            assert.equal(moved.type, 'error');
            assert.match(moved.error, /entered again/);
            const other = await handlers[MessageAPI.UPDATE_CONNECTION]({ user, name: 'verra', connection: { ...input(), auth: { type: 'bearer' } } });
            assert.equal(other.type, 'error');
            // nothing was written
            assert.equal(secrets['apikey/connections/verra'].key, 'OLD');
            assert.equal(secrets['apikey/connections/verra'].baseUrl, 'https://api.example.org/v1');
            // a new key is accepted together with the new URL
            const ok = await handlers[MessageAPI.UPDATE_CONNECTION]({ user, name: 'verra', connection: { ...input(), baseUrl: 'https://other.example.org/v1' }, key: 'NEW' });
            assert.equal(ok.type, 'response');
            assert.equal(secrets['apikey/connections/verra'].key, 'NEW');
        });
        it('does not rename and reports an unknown connection', async () => {
            db.sink.findOne.ExternalConnection = existing();
            secrets['apikey/connections/verra'] = { key: 'OLD' };
            const r = await handlers[MessageAPI.UPDATE_CONNECTION]({ user, name: 'verra', connection: { ...input(), name: 'other' } });
            assert.equal(r.body.name, 'verra');
            db.sink.findOne.ExternalConnection = null;
            assert.equal((await handlers[MessageAPI.UPDATE_CONNECTION]({ user, name: 'x', connection: input() })).type, 'error');
        });
    });

    describe('GET_CONNECTIONS and DELETE_CONNECTION', () => {
        const withDataSource = (connection) => ({ blockType: 'interfaceContainerBlock', externalDataSources: [{ id: 'a', name: 'a', connection, schemaVersion: 1 }] });
        const setup = () => {
            db.sink.find.ExternalConnection = [{ id: 'c1', name: 'verra', title: 'Verra', baseUrl: 'https://api.example.org', auth: input().auth, keySet: true }];
            db.sink.findOne.ExternalConnection = { id: 'c1', name: 'verra' };
            db.sink.find.Policy = [
                { id: 'p1', name: 'Draft', status: 'DRAFT', owner: 'did:a', ownerId: 'user-a', config: withDataSource('verra') },
                { id: 'p2', name: 'Published', status: 'PUBLISH', owner: 'did:b', ownerId: 'user-b', config: withDataSource('verra') },
                { id: 'p3', name: 'Other', status: 'PUBLISH', owner: 'did:b', ownerId: 'user-b', config: withDataSource('other') },
            ];
            // data sources exist in policies only (D22): a tool or module that has them is not a user
            db.sink.find.PolicyTool = [{ id: 't1', name: 'Tool', status: 'DRAFT', owner: 'did:a', config: withDataSource('verra') }];
            db.sink.find.PolicyModule = [{ id: 'm1', name: 'Module', status: 'DRAFT', owner: 'did:a', config: withDataSource('verra') }];
        };
        it('lists connections with the policies that use them, published first, without owner ids', async () => {
            setup();
            const r = await handlers[MessageAPI.GET_CONNECTIONS]({ user });
            assert.deepEqual(r.body[0].usedBy.map(u => u.id), ['p2', 'p1']);
            assert.equal(JSON.stringify(r.body).includes('user-a'), false);
        });
        it('deletes without blocking, overwrites the key and notifies the policy owners', async () => {
            setup();
            secrets['apikey/connections/verra'] = { key: 'SECRET-KEY', baseUrl: 'https://x', auth: input().auth };
            const r = await handlers[MessageAPI.DELETE_CONNECTION]({ user, name: 'verra' });
            assert.equal(r.type, 'response');
            assert.equal(r.body.usedBy.length, 2);
            assert.equal(db.sink.removed.length, 1);
            assert.equal(secrets['apikey/connections/verra'].key, '');
            assert.deepEqual(notifications.map(n => n.userId).sort(), ['user-a', 'user-b']);
            assert.match(notifications.find(n => n.userId === 'user-b').message, /Published/);
            assert.match(notifications[0].title, /verra/);
        });
        it('reads policies only and asks them for the fields it needs', async () => {
            setup();
            const seen = {};
            for (const entity of ['Policy', 'PolicyTool', 'PolicyModule']) {
                db.sink.find[entity] = (query, options) => { seen[entity] = options?.fields; return []; };
            }
            const r = await handlers[MessageAPI.GET_CONNECTIONS]({ user });
            assert.equal(r.type, 'response');
            assert.ok(seen.Policy.includes('ownerId'));
            assert.equal(seen.PolicyTool, undefined);
            assert.equal(seen.PolicyModule, undefined);
        });
        it('deletes a connection nobody uses without notifications', async () => {
            db.sink.findOne.ExternalConnection = { id: 'c1', name: 'verra' };
            const r = await handlers[MessageAPI.DELETE_CONNECTION]({ user, name: 'verra' });
            assert.equal(r.type, 'response');
            assert.deepEqual(notifications, []);
        });
    });

    describe('TEST_CONNECTION', () => {
        it('sends a credential reference and a descriptor, never the key, and reports status and latency', async () => {
            db.sink.findOne.ExternalConnection = { id: 'c1', name: 'verra' };
            FakeWorkers.nextResult = { status: 200, contentType: 'application/json', body: '{"secret":"SECRET-KEY"}' };
            const r = await handlers[MessageAPI.TEST_CONNECTION]({ user, name: 'verra', path: '/projects?page=1' });
            const payload = FakeWorkers.tasks[0].task.data.payload;
            assert.deepEqual(payload.credential, { connection: 'verra', ticket: null });
            assert.deepEqual(payload.descriptor.query, { page: '1' });
            assert.equal(payload.descriptor.path, '/projects');
            assert.equal(JSON.stringify(FakeWorkers.tasks).includes('SECRET-KEY'), false);
            assert.equal(r.body.status, 200);
            assert.equal(r.body.ok, true);
            assert.equal(typeof r.body.latencyMs, 'number');
            assert.equal(JSON.stringify(r.body).includes('SECRET-KEY'), false);
        });
        it('reports 401 as a failure and a worker error as a failure with its message', async () => {
            db.sink.findOne.ExternalConnection = { id: 'c1', name: 'verra' };
            FakeWorkers.nextResult = { status: 401, contentType: 'application/json', body: '' };
            assert.equal((await handlers[MessageAPI.TEST_CONNECTION]({ user, name: 'verra', path: '/projects' })).body.ok, false);
            const original = FakeWorkers.prototype.addNonRetryableTask;
            FakeWorkers.prototype.addNonRetryableTask = async () => { throw new Error('unavailable: the request timed out'); };
            try {
                const r = await handlers[MessageAPI.TEST_CONNECTION]({ user, name: 'verra', path: '/projects' });
                assert.equal(r.body.ok, false);
                assert.match(r.body.error, /timed out/);
            } finally {
                FakeWorkers.prototype.addNonRetryableTask = original;
            }
        });
        it('rejects a path that is not a plain path and an unknown connection', async () => {
            db.sink.findOne.ExternalConnection = { id: 'c1', name: 'verra' };
            for (const path of ['projects', '//evil.org/x', 'http://evil.org']) {
                assert.equal((await handlers[MessageAPI.TEST_CONNECTION]({ user, name: 'verra', path })).type, 'error', path);
            }
            db.sink.findOne.ExternalConnection = null;
            assert.equal((await handlers[MessageAPI.TEST_CONNECTION]({ user, name: 'x', path: '/p' })).type, 'error');
        });
    });
});
