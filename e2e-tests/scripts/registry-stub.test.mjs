import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { DEFAULT_API_KEY, MAX_PAGE_SIZE, RETRY_AFTER_SECONDS, VM0047_PROJECT_COUNT, start, stop } from './registry-stub.mjs';

describe('registry-stub.mjs', () => {
    let stub;
    const get = (path, { key = DEFAULT_API_KEY, headers = {} } = {}) => fetch(`${stub.url}${path}`, { headers: { ...(key === null ? {} : { 'x-api-key': key }), ...headers } });
    const getJson = async (path) => (await get(path)).json();
    const setMode = (mode) => fetch(`${stub.url}/__admin/mode`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }) });

    before(async () => { stub = await start(0); });
    after(async () => { await stop(stub); });
    beforeEach(async () => { await fetch(`${stub.url}/__admin/reset`, { method: 'POST' }); });

    it('serves the projects in the envelope with the default page size', async () => {
        const body = await getJson('/projects');
        assert.deepEqual(Object.keys(body).sort(), ['items', 'page', 'pageSize', 'total']);
        assert.equal(body.page, 1);
        assert.equal(body.pageSize, 50);
        assert.equal(body.items.length, 50);
        assert.ok(body.total > VM0047_PROJECT_COUNT);
        assert.deepEqual(Object.keys(body.items[0]).sort(), ['country', 'methodologies', 'program', 'projectId', 'projectName', 'proponent', 'region', 'status', 'vvb']);
    });

    it('serves the same data on every start', async () => {
        const second = await start(0);
        try {
            const other = await (await fetch(`${second.url}/projects?pageSize=5`, { headers: { 'x-api-key': DEFAULT_API_KEY } })).json();
            assert.deepEqual(other.items, (await getJson('/projects?pageSize=5')).items);
        } finally {
            await stop(second);
        }
    });

    it('pages without overlap and caps pageSize at 100', async () => {
        const first = await getJson('/projects?page=1&pageSize=10');
        const second = await getJson('/projects?page=2&pageSize=10');
        assert.equal(second.page, 2);
        assert.equal(second.total, first.total);
        assert.ok(first.items.every((item) => !second.items.some((other) => other.projectId === item.projectId)));
        const capped = await getJson('/projects?pageSize=1000');
        assert.equal(capped.pageSize, MAX_PAGE_SIZE);
        assert.equal(capped.items.length, MAX_PAGE_SIZE);
        const beyond = await getJson('/projects?page=9999');
        assert.deepEqual(beyond.items, []);
    });

    it('rejects a page or pageSize that is not a positive integer', async () => {
        for (const query of ['page=0', 'page=abc', 'pageSize=-1']) {
            const response = await get(`/projects?${query}`);
            assert.equal(response.status, 400, query);
            assert.ok((await response.json()).error.message);
        }
    });

    it('filters by methodology code and program, counting joint VCS + CCB projects under VCS', async () => {
        const body = await getJson('/projects?program=VCS&methodology=VM0047&pageSize=100');
        assert.equal(body.total, VM0047_PROJECT_COUNT);
        assert.ok(body.items.every((item) => item.methodologies.some((methodology) => methodology.code === 'VM0047')));
        assert.ok((await getJson('/projects?program=VCS&methodology=VM0047&pageSize=100&page=3')).items.length > 0);
        const all = await getJson('/projects?methodology=VM0047&pageSize=100');
        assert.equal(all.total, VM0047_PROJECT_COUNT);
        assert.ok(all.items.some((item) => item.program === 'VCS + CCB'));
        const ccb = await getJson('/projects?program=CCB&pageSize=100');
        assert.ok(ccb.total > 0 && ccb.items.every((item) => item.program === 'CCB'));
        assert.equal((await getJson('/projects?methodology=NOPE')).total, 0);
    });

    it('filters projects by status', async () => {
        const body = await getJson('/projects?status=registered&pageSize=100');
        assert.ok(body.total > 0);
        assert.ok(body.items.every((item) => item.status === 'Registered'));
    });

    it('searches the id and the name, case-insensitively and partially', async () => {
        const { items } = await getJson('/projects?pageSize=1');
        const [project] = items;
        const byId = await getJson(`/projects?search=${project.projectId}`);
        assert.ok(byId.items.some((item) => item.projectId === project.projectId));
        const fragment = project.projectName.slice(2, 9).toUpperCase();
        const byName = await getJson(`/projects?search=${encodeURIComponent(fragment)}&pageSize=100`);
        assert.ok(byName.items.some((item) => item.projectId === project.projectId));
        assert.ok(byName.items.every((item) => item.projectName.toLowerCase().includes(fragment.toLowerCase()) || item.projectId.includes(fragment)));
        assert.equal((await getJson('/projects?search=zzzzzz-no-such')).total, 0);
    });

    it('serves one project by id, and 404 for an unknown one', async () => {
        const { items: [project] } = await getJson('/projects?pageSize=1');
        assert.deepEqual(await getJson(`/projects/${project.projectId}`), project);
        const missing = await get('/projects/no-such-id');
        assert.equal(missing.status, 404);
        assert.ok((await missing.json()).error);
    });

    it('serves proponents and searches them by hub id and name', async () => {
        const body = await getJson('/proponents?pageSize=100');
        assert.ok(body.total > 100);
        assert.deepEqual(Object.keys(body.items[0]).sort(), ['contactName', 'country', 'hubId', 'organizationName']);
        const [proponent] = body.items;
        const byName = await getJson(`/proponents?search=${encodeURIComponent(proponent.organizationName.toUpperCase())}`);
        assert.ok(byName.items.some((item) => item.hubId === proponent.hubId));
        const byId = await getJson(`/proponents?search=${proponent.hubId.toLowerCase()}`);
        assert.equal(byId.total, 1);
    });

    it('serves VVBs and filters them by status', async () => {
        const all = await getJson('/vvbs?pageSize=100');
        assert.deepEqual(Object.keys(all.items[0]).sort(), ['hubId', 'organizationName', 'programs', 'sectoralScopes', 'status']);
        const suspended = await getJson('/vvbs?status=Suspended');
        assert.ok(suspended.total > 0 && suspended.total < all.total);
        assert.ok(suspended.items.every((item) => item.status === 'Suspended'));
    });

    it('answers 404 with a JSON error for an unknown path', async () => {
        const response = await get('/nope');
        assert.equal(response.status, 404);
        assert.match(response.headers.get('content-type'), /application\/json/);
    });

    it('answers 401 with a JSON error for a missing or wrong key', async () => {
        for (const key of [null, 'wrong-key']) {
            const response = await get('/projects', { key });
            assert.equal(response.status, 401);
            assert.match(response.headers.get('content-type'), /application\/json/);
            assert.ok((await response.json()).error.message);
        }
    });

    it('checks the key it was started with', async () => {
        const custom = await start(0, { apiKey: 'other-key' });
        try {
            assert.equal((await fetch(`${custom.url}/vvbs`, { headers: { 'x-api-key': DEFAULT_API_KEY } })).status, 401);
            assert.equal((await fetch(`${custom.url}/vvbs`, { headers: { 'x-api-key': 'other-key' } })).status, 200);
        } finally {
            await stop(custom);
        }
    });

    it('answers 429 with Retry-After while the mode is 429, and recovers when it is ok again', async () => {
        assert.equal((await setMode('429')).status, 200);
        const limited = await get('/projects');
        assert.equal(limited.status, 429);
        assert.equal(limited.headers.get('retry-after'), String(RETRY_AFTER_SECONDS));
        assert.ok((await limited.json()).error);
        await setMode('ok');
        assert.equal((await get('/projects')).status, 200);
    });

    it('answers 500 with a JSON error while the mode is 500', async () => {
        await setMode('500');
        const response = await get('/vvbs');
        assert.equal(response.status, 500);
        assert.ok((await response.json()).error);
        assert.equal((await (await fetch(`${stub.url}/__admin/mode`)).json()).mode, '500');
    });

    it('forces an error for one request with the __mode query flag', async () => {
        assert.equal((await get('/projects?__mode=429')).status, 429);
        assert.equal((await get('/projects?__mode=500')).status, 500);
        assert.equal((await get('/projects')).status, 200);
    });

    it('rejects an unknown mode', async () => {
        const response = await setMode('teapot');
        assert.equal(response.status, 400);
        assert.equal((await (await fetch(`${stub.url}/__admin/mode`)).json()).mode, 'ok');
    });

    it('records the last data request with its method, path, query and headers', async () => {
        await get('/proponents?search=carbon&page=2', { headers: { Authorization: 'Bearer abc' } });
        const { lastRequest } = await (await fetch(`${stub.url}/__admin/last-request`)).json();
        assert.equal(lastRequest.method, 'GET');
        assert.equal(lastRequest.path, '/proponents');
        assert.deepEqual(lastRequest.query, { search: 'carbon', page: '2' });
        assert.equal(lastRequest.headers['x-api-key'], DEFAULT_API_KEY);
        assert.equal(lastRequest.headers.authorization, 'Bearer abc');
    });

    it('records a rejected request too, and is not overwritten by admin calls', async () => {
        await get('/vvbs', { key: 'wrong-key' });
        await fetch(`${stub.url}/__admin/mode`);
        const { lastRequest } = await (await fetch(`${stub.url}/__admin/last-request`)).json();
        assert.equal(lastRequest.path, '/vvbs');
        assert.equal(lastRequest.headers['x-api-key'], 'wrong-key');
    });

    it('reports no last request after a reset', async () => {
        await get('/vvbs');
        await fetch(`${stub.url}/__admin/reset`, { method: 'POST' });
        assert.equal((await (await fetch(`${stub.url}/__admin/last-request`)).json()).lastRequest, null);
    });
});
