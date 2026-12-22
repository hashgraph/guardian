import 'reflect-metadata';
import assert from 'node:assert/strict';
import {
    makeUser, makeLogger, internalExceptionRethrow, loadController, guardiansInterfaces, FakeEntityOwner
} from './_controller-harness.mjs';

const DIST = '../../dist/api/service/policy.js';

describe('PolicyApi.tryDataSource permissions', function () {
    this.timeout(60000);
    const required = new Map();
    const tried = [];
    let PolicyApi;

    class FakePolicyEngine {
        async tryDataSource(owner, policyId, body) {
            tried.push({ policyId, body });
            if (body.dataSource.connection === 'missing') {
                throw Object.assign(new Error('Connection not found'), { code: 404 });
            }
            return { status: 200 };
        }
    }

    before(async () => {
        ({ PolicyApi } = await loadController(DIST, {
            '#helpers': new Proxy({
                CacheService: class {},
                getCacheKey: (t) => `k:${t.join('|')}`,
                InternalException: internalExceptionRethrow,
                PolicyEngine: FakePolicyEngine,
                EntityOwner: FakeEntityOwner,
                UseCache: () => () => undefined,
                ONLY_SR: '',
            }, { get: (t, p) => (p in t ? t[p] : class {}) }),
            '#auth': {
                Auth: (...permissions) => (target, key) => { required.set(key, permissions); },
                AuthUser: () => () => undefined
            },
            '#constants': new Proxy({ PREFIXES: {}, CACHE: {} }, { get: (t, p) => (p in t ? t[p] : {}) }),
            '#middlewares': new Proxy({}, { get: (_t, p) => (p === 'then' ? undefined : class {}) }),
            '@guardian/common/helpers/pino-logger': { PinoLogger: class {} },
            '@guardian/interfaces': guardiansInterfaces,
        }));
    });

    beforeEach(() => { tried.length = 0; });

    const call = (user, connection = 'verra') => new PolicyApi({ invalidate: async () => undefined }, makeLogger())
        .tryDataSource(user, 'p1', { dataSource: { connection } });
    const status = async (promise) => { try { await promise; return 200; } catch (e) { return e.getStatus(); } };

    it('keeps the policy update permission on the route, so the guard refuses a user with the connection read permission only', () => {
        assert.deepEqual(required.get('tryDataSource'), ['POLICIES_POLICY_UPDATE']);
    });

    it('refuses an editor without the connection read permission', async () => {
        assert.equal(await status(call(makeUser({ permissions: ['POLICIES_POLICY_UPDATE'] }))), 403);
        assert.equal(tried.length, 0);
    });

    it('allows a user with both permissions', async () => {
        const user = makeUser({ permissions: ['POLICIES_POLICY_UPDATE', 'SETTINGS_CONNECTIONS_READ'] });
        assert.deepEqual(await call(user), { status: 200 });
        assert.equal(tried.length, 1);
    });

    it('answers the same for an existing and a missing connection when the permission is missing', async () => {
        const user = makeUser({ permissions: ['POLICIES_POLICY_UPDATE'] });
        const existing = await status(call(user, 'verra'));
        const missing = await status(call(user, 'missing'));
        assert.equal(existing, 403);
        assert.equal(missing, 403);
        assert.equal(tried.length, 0);
    });
});
