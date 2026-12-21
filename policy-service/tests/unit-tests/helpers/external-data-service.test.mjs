import assert from 'node:assert/strict';
import { ExternalDataService, resolveDataSource, CACHE_TTL_MS, CACHE_MAX_ENTRIES, REFRESH_MIN_AGE_MS } from '../../../dist/policy-engine/helpers/external-data-service.js';

const ds = (over = {}) => ({
    id: 'ds1', name: 'Projects', schemaVersion: 1, connection: 'verra', method: 'GET', path: '/projects',
    parameters: [{ name: 'search', in: 'query', mode: 'filter', type: 'text' }],
    paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
    response: { format: 'json', itemsPath: 'items', totalPath: 'total' },
    fields: [{ path: 'id', label: 'ID' }], ...over
});
const ok = { status: 200, contentType: 'application/json', body: '{"items":[{"id":"1"}],"total":1}', retryAfter: null };

describe('ExternalDataService', () => {
    let tasks;
    let clock;
    let status;
    let service;
    beforeEach(() => {
        tasks = [];
        clock = 1000;
        status = 200;
        service = new ExternalDataService(async (task) => { tasks.push(task); return { ...ok, status }; }, () => clock);
    });

    it('sends only the request and a credential reference to the worker', async () => {
        await service.execute(ds(), {}, { filters: { search: 'abc' } });
        assert.deepEqual(Object.keys(tasks[0]).sort(), ['credential', 'descriptor', 'maxBytes']);
        assert.deepEqual(tasks[0].credential, { connection: 'verra', ticket: null });
    });

    it('serves the same request from the cache within the TTL', async () => {
        await service.execute(ds(), {}, { filters: { search: 'abc' } });
        clock += CACHE_TTL_MS - 1;
        await service.execute(ds(), {}, { filters: { search: 'abc' } });
        assert.equal(tasks.length, 1);
    });

    it('asks again after the TTL', async () => {
        await service.execute(ds(), {}, {});
        clock += CACHE_TTL_MS + 1;
        await service.execute(ds(), {}, {});
        assert.equal(tasks.length, 2);
    });

    it('skips the cache on refresh once the answer is old enough', async () => {
        await service.execute(ds(), {}, {});
        clock += REFRESH_MIN_AGE_MS;
        await service.execute(ds(), {}, {}, { refresh: true });
        assert.equal(tasks.length, 2);
    });

    it('serves a refresh of a young answer from the cache', async () => {
        await service.execute(ds(), {}, {});
        clock += REFRESH_MIN_AGE_MS - 1;
        await service.execute(ds(), {}, {}, { refresh: true });
        await service.execute(ds(), {}, {}, { refresh: true });
        assert.equal(tasks.length, 1);
    });

    it('keeps requests with other values apart', async () => {
        await service.execute(ds(), {}, { filters: { search: 'abc' } });
        await service.execute(ds(), {}, { filters: { search: 'abd' } });
        assert.equal(tasks.length, 2);
    });

    it('does not cache an error answer and throws its typed error', async () => {
        status = 429;
        await assert.rejects(service.execute(ds(), {}, {}), (e) => e.code === 'rate-limited');
        status = 200;
        await service.execute(ds(), {}, {});
        assert.equal(tasks.length, 2);
    });

    it('is bounded', async () => {
        for (let i = 0; i < CACHE_MAX_ENTRIES + 5; i++) {
            await service.execute(ds(), {}, { page: i + 1 });
        }
        await service.execute(ds(), {}, { page: 1 });
        assert.equal(tasks.length, CACHE_MAX_ENTRIES + 6);
    });

    it('projects items and the total', async () => {
        const result = await service.execute(ds(), {}, {});
        assert.deepEqual(service.project(ds(), result.parsed), { items: [{ fields: { id: '1' } }], total: 1 });
    });
});

describe('resolveDataSource', () => {
    const root = { options: { externalDataSources: [{ id: 'a', name: 'policy' }] } };
    const tool = { options: { externalDataSources: [{ id: 'a', name: 'tool' }] }, parent: null };
    const inPolicy = { options: {}, parent: { options: {}, parent: root } };
    const inTool = { options: {}, parent: { options: {}, parent: tool } };

    it('finds the data source in the nearest root', () => {
        assert.equal(resolveDataSource(inPolicy, 'a').name, 'policy');
        assert.equal(resolveDataSource(inTool, 'a').name, 'tool');
    });
    it('returns null for an unknown id', () => {
        assert.equal(resolveDataSource(inPolicy, 'zzz'), null);
    });
});
