import assert from 'node:assert/strict';
import { executeCredentialedRequest, buildUrl, HARD_MAX_BYTES } from '../dist/api/helpers/credentialed-request.js';

const secret = (over = {}) => ({
    key: 'SECRET-KEY-123', baseUrl: 'https://api.example.org/v1', timeoutMs: 5000,
    auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] }, ...over
});
const payload = (over = {}) => ({
    descriptor: { connection: 'verra', method: 'GET', path: '/projects', query: { page: '1', search: 'a b' }, body: null, format: 'json' },
    credential: { connection: 'verra', ticket: null }, ...over
});
const deps = (s = secret(), reply, calls = []) => ({
    readSecret: async (path) => { calls.push(['secret', path]); return s; },
    assertHost: async () => {},
    http: async (config) => { calls.push(['http', config]); return reply ?? { status: 200, data: '{"items":[]}', headers: { 'content-type': 'application/json' } }; }
});
const message = async (p, d) => { try { await executeCredentialedRequest(p, d); } catch (e) { return e.message; } return null; };

describe('credentialed worker request', () => {
    it('reads the key from the secret by connection name and sends it in the header', async () => {
        const calls = [];
        const r = await executeCredentialedRequest(payload(), deps(secret(), null, calls));
        assert.deepEqual(calls[0], ['secret', 'apikey/connections/verra']);
        const cfg = calls[1][1];
        assert.equal(cfg.url, 'https://api.example.org/v1/projects?page=1&search=a+b');
        assert.equal(cfg.headers['x-api-key'], 'SECRET-KEY-123');
        assert.equal(cfg.maxRedirects, 0);
        assert.equal(cfg.timeout, 5000);
        assert.equal(r.status, 200);
        assert.equal(r.contentType, 'application/json');
        assert.equal(r.body, '{"items":[]}');
    });
    it('supports bearer and none, and rejects an unknown method', async () => {
        const calls = [];
        await executeCredentialedRequest(payload(), deps(secret({ auth: { type: 'bearer' } }), null, calls));
        assert.equal(calls[1][1].headers.Authorization, 'Bearer SECRET-KEY-123');
        const calls2 = [];
        await executeCredentialedRequest(payload(), deps(secret({ auth: { type: 'none' }, key: undefined }), null, calls2));
        assert.equal(calls2[1][1].headers['x-api-key'], undefined);
        assert.equal(calls2[1][1].headers.Authorization, undefined);
        assert.match(await message(payload(), deps(secret({ auth: { type: 'oauth' } }))), /unsupported-auth/);
    });
    it('reports a missing connection or key', async () => {
        assert.match(await message(payload(), deps(null)), /^connection-missing/);
        assert.match(await message(payload(), deps(secret({ key: '' }))), /^credential-missing/);
    });
    it('rejects tickets, other methods and a mismatching connection', async () => {
        assert.match(await message(payload({ credential: { connection: 'verra', ticket: 't' } }), deps()), /^credential-missing/);
        assert.match(await message(payload({ descriptor: { ...payload().descriptor, method: 'POST' } }), deps()), /^invalid-request/);
        assert.match(await message(payload({ credential: { connection: 'other', ticket: null } }), deps()), /^invalid-request/);
    });
    it('rejects a URL outside of the base URL', () => {
        assert.throws(() => buildUrl('https://api.example.org/v1', '//evil.org/x', {}), /invalid-request/);
        assert.throws(() => buildUrl('https://api.example.org/v1', '/../v2/x', {}), /outside/);
        assert.throws(() => buildUrl('https://api.example.org/v1', '/%2e%2e/v2', {}), /outside/);
        assert.throws(() => buildUrl('https://api.example.org/v1', 'projects', {}), /invalid-request/);
        assert.equal(buildUrl('https://api.example.org/v1/', '/p', {}), 'https://api.example.org/v1/p');
    });
    it('checks the host of the final URL', async () => {
        const d = deps();
        d.assertHost = async () => { throw new Error('Blocked request to private IP address: 10.0.0.1'); };
        assert.match(await message(payload(), d), /private IP/);
    });
    it('returns error statuses and Retry-After instead of throwing', async () => {
        const r = await executeCredentialedRequest(payload(), deps(secret(), { status: 429, data: '{"error":"slow"}', headers: { 'retry-after': '3' } }));
        assert.equal(r.status, 429);
        assert.equal(r.retryAfter, '3');
    });
    it('enforces the size cap, with a hard upper bound', async () => {
        const big = 'x'.repeat(2000);
        assert.match(await message(payload({ maxBytes: 1000 }), deps(secret(), { status: 200, data: big, headers: {} })), /too large/);
        const calls = [];
        await executeCredentialedRequest(payload({ maxBytes: HARD_MAX_BYTES * 10 }), deps(secret(), null, calls));
        assert.equal(calls[1][1].maxContentLength, HARD_MAX_BYTES);
    });
    it('does not follow redirects: a 3xx status is returned as it is', async () => {
        const r = await executeCredentialedRequest(payload(), deps(secret(), { status: 302, data: '', headers: { location: 'https://evil.org' } }));
        assert.equal(r.status, 302);
    });
    it('never puts the key into an error, even if the transport error carries the request config', async () => {
        const d = deps();
        d.http = async (config) => {
            const e = new Error('connect failed https://api.example.org/v1/projects x-api-key: SECRET-KEY-123');
            e.code = 'ECONNREFUSED'; e.config = config; throw e;
        };
        const m = await message(payload(), d);
        assert.match(m, /^unavailable/);
        assert.equal(m.includes('SECRET-KEY-123'), false);
        d.http = async () => { const e = new Error('timeout of 5000ms exceeded SECRET-KEY-123'); e.code = 'ECONNABORTED'; throw e; };
        const t = await message(payload(), d);
        assert.match(t, /timed out/);
        assert.equal(t.includes('SECRET-KEY-123'), false);
    });
});
