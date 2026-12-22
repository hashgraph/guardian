import assert from 'node:assert/strict';
import { ExternalDataError, executeExternalRequest, assertSuccessful } from '../../../dist/external-data/index.js';

const ds = () => ({
    id: 'ds1', name: 'Projects', schemaVersion: 1, connection: 'verra', method: 'GET', path: '/projects',
    parameters: [{ name: 'search', in: 'query', mode: 'filter', type: 'text' }],
    paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
    response: { format: 'json', itemsPath: 'items', totalPath: 'total', maxBytes: 1000 },
    fields: [{ path: 'id', label: 'ID' }]
});
const reply = (over = {}) => async () => ({ status: 200, contentType: 'application/json', body: '{"items":[{"id":"1"}],"total":1}', retryAfter: null, ...over });
const failing = async (fn) => { try { await fn(); } catch (e) { return e; } return null; };

describe('executeExternalRequest', () => {
    it('sends the descriptor and a credential reference, never a key', async () => {
        let task;
        const result = await executeExternalRequest(ds(), { search: { source: 'filter' } }, { filters: { search: 'a' } }, async (t) => {
            task = t;
            return { status: 200, contentType: 'application/json', body: '{"items":[],"total":0}', retryAfter: null };
        });
        assert.deepEqual(task.credential, { connection: 'verra', ticket: null });
        assert.equal(task.descriptor.query.search, 'a');
        assert.equal(task.maxBytes, 1000);
        assert.equal(JSON.stringify(task).includes('key'), false);
        assert.equal(result.status, 200);
        assert.deepEqual(result.parsed, { items: [], total: 0 });
        assert.ok(result.fetchedAt);
    });

    it('returns the status of an error answer instead of throwing', async () => {
        const result = await executeExternalRequest(ds(), {}, {}, reply({ status: 401, body: '{"message":"no"}' }));
        assert.equal(result.status, 401);
    });

    it('turns worker errors into typed errors', async () => {
        const e = await failing(() => executeExternalRequest(ds(), {}, {}, async () => { throw new Error('connection-missing: the connection is not available'); }));
        assert.equal(e.code, 'connection-missing');
        const u = await failing(() => executeExternalRequest(ds(), {}, {}, async () => { throw new Error('socket hang up'); }));
        assert.equal(u.code, 'unavailable');
    });

    it('turns a worker error that arrives as a plain string into a typed error', async () => {
        // the worker queue rejects with the text of the error, not with an Error
        const e = await failing(() => executeExternalRequest(ds(), {}, {}, async () => { throw 'connection-missing: the connection is not available'; }));
        assert.equal(e.code, 'connection-missing');
        assert.equal(e.message, 'the connection is not available');
    });

    it('rejects an invalid request before sending anything', async () => {
        let sent = false;
        const e = await failing(() => executeExternalRequest(ds(), {}, { filters: { nope: 'a' } }, async () => { sent = true; }));
        assert.equal(e.code, 'invalid-request');
        assert.equal(sent, false);
    });

    it('leaves the body unparsed when asked, so that a body that is not JSON can still be shown', async () => {
        const result = await executeExternalRequest(ds(), {}, {}, reply({ body: '<html>' }), { parse: false });
        assert.equal(result.raw, '<html>');
        assert.equal(result.parsed, undefined);
        const e = await failing(() => executeExternalRequest(ds(), {}, {}, reply({ body: '<html>' })));
        assert.equal(e.code, 'bad-response');
    });

    it('does not parse the body of an error answer', async () => {
        const result = await executeExternalRequest(ds(), {}, {}, reply({ status: 500, body: 'oops' }));
        assert.equal(result.parsed, undefined);
    });
});

describe('assertSuccessful', () => {
    const r = (status, extra = {}) => ({ status, retryAfter: null, ...extra });
    const code = (res) => { try { assertSuccessful(res); } catch (e) { return [e.code, e.message]; } return null; };
    it('maps statuses to codes', () => {
        assert.equal(assertSuccessful(r(200)), undefined);
        assert.equal(code(r(401))[0], 'unauthorized');
        assert.equal(code(r(403))[0], 'unauthorized');
        assert.equal(code(r(429, { retryAfter: '30' }))[0], 'rate-limited');
        assert.match(code(r(429, { retryAfter: '30' }))[1], /30/);
        assert.equal(code(r(503))[0], 'unavailable');
        assert.equal(code(r(404))[0], 'bad-response');
        assert.ok(new ExternalDataError('x') instanceof Error);
    });
});
