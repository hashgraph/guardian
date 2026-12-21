import assert from 'node:assert/strict';
import { tryDataSource, PREVIEW_BYTES } from '../dist/policy-engine/try-data-source.js';

const owner = { owner: 'did:o', creator: 'did:o' };
const ds = (over = {}) => ({
    id: 'ds1', name: 'Projects', schemaVersion: 1, connection: 'verra', method: 'GET', path: '/projects',
    parameters: [{ name: 'search', in: 'query', mode: 'filter', type: 'text' }],
    paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
    response: { format: 'json', itemsPath: 'items' }, fields: [], ...over
});

describe('tryDataSource', () => {
    let status, sent, denied, answer;
    const deps = () => ({
        getPolicy: async () => ({ id: 'p1', status }),
        access: async () => { if (denied) { throw new Error('Insufficient permissions to update the policy.'); } },
        send: async (task) => { sent.push(task); return answer; }
    });
    beforeEach(() => {
        status = 'DRAFT'; sent = []; denied = false;
        answer = { status: 200, contentType: 'application/json', body: '{"items":[]}', retryAfter: null };
    });

    it('returns the request and the answer, with a credential reference only in the task', async () => {
        const r = await tryDataSource({ owner, policyId: 'p1', dataSource: ds(), filters: { search: 'abc' } }, deps());
        assert.equal(r.status, 200);
        assert.equal(r.descriptor.query.search, 'abc');
        assert.equal(r.raw, '{"items":[]}');
        assert.deepEqual(sent[0].credential, { connection: 'verra', ticket: null });
    });

    it('works in dry run', async () => {
        status = 'DRY-RUN';
        const r = await tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, deps());
        assert.equal(r.status, 200);
    });

    for (const s of ['PUBLISH', 'DISCONTINUED', 'VIEW', 'DEMO', 'PUBLISH_ERROR']) {
        it(`is refused for a ${s} policy, and nothing is sent`, async () => {
            status = s;
            await assert.rejects(tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, deps()), /draft or a dry-run/);
            assert.equal(sent.length, 0);
        });
    }

    it('is refused without access to the policy, and nothing is sent', async () => {
        denied = true;
        await assert.rejects(tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, deps()), /Insufficient permissions/);
        assert.equal(sent.length, 0);
    });

    it('is never cached: the same request is sent each time', async () => {
        await tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, deps());
        await tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, deps());
        assert.equal(sent.length, 2);
    });

    it('shows an error answer (401, 429) with its status', async () => {
        answer = { status: 429, contentType: 'application/json', body: '{"message":"slow down"}', retryAfter: '5' };
        const r = await tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, deps());
        assert.equal(r.status, 429);
        assert.match(r.raw, /slow down/);
    });

    it('returns problems of the request as an error, without sending', async () => {
        const r = await tryDataSource({ owner, policyId: 'p1', dataSource: ds(), filters: { nope: 'x' } }, deps());
        assert.equal(r.error.code, 'invalid-request');
        assert.equal(sent.length, 0);
    });

    it('returns a missing connection as an error', async () => {
        const d = deps();
        d.send = async () => { throw new Error('connection-missing: the connection is not available'); };
        const r = await tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, d);
        assert.equal(r.error.code, 'connection-missing');
    });

    it('shows a body that is not JSON', async () => {
        answer = { ...answer, body: '<html>maintenance</html>' };
        const r = await tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, deps());
        assert.equal(r.raw, '<html>maintenance</html>');
    });

    it('cuts a long body to a preview', async () => {
        answer = { ...answer, body: 'x'.repeat(PREVIEW_BYTES + 10) };
        const r = await tryDataSource({ owner, policyId: 'p1', dataSource: ds() }, deps());
        assert.equal(r.raw.length, PREVIEW_BYTES);
        assert.equal(r.truncated, true);
    });
});
