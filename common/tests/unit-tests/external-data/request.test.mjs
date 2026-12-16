import assert from 'node:assert/strict';
import {
    ExternalDataError, buildRequest, descriptorKey, resolveCredential, parseResponse, project, validateDataSource
} from '../../../dist/external-data/index.js';

const ds = () => ({
    id: 'ds1', name: 'Verra projects', schemaVersion: 1, connection: 'verra', method: 'GET', path: '/projects',
    parameters: [
        { name: 'program', in: 'query', mode: 'fixed', value: 'VCS' },
        { name: 'methodology', in: 'query', mode: 'fixed', value: 'VM0047' },
        { name: 'search', in: 'query', mode: 'filter', type: 'text', minLength: 2 },
        { name: 'status', in: 'query', mode: 'filter', type: 'select', options: [{ value: 'Registered', label: 'Registered' }] },
        { name: 'since', in: 'query', mode: 'filter', type: 'date' }
    ],
    paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
    response: { format: 'json', itemsPath: 'items', totalPath: 'total' },
    fields: [{ path: 'projectId', label: 'Project ID' }]
});
const bindings = { search: { source: 'filter' }, status: { source: 'filter' } };
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

describe('external data request', () => {
    it('builds a descriptor with fixed values, filters and paging, keys sorted', () => {
        const d = buildRequest(ds(), bindings, { filters: { search: 'abc', status: 'Registered' }, page: 2, pageSize: 20 });
        assert.deepEqual(Object.keys(d.query), ['methodology', 'page', 'pageSize', 'program', 'search', 'status']);
        assert.equal(d.query.page, '2');
        assert.equal(d.query.program, 'VCS');
        assert.equal(d.connection, 'verra');
        assert.equal(d.path, '/projects');
    });
    it('is stable regardless of filter order', () => {
        const a = buildRequest(ds(), bindings, { filters: { search: 'abc', status: 'Registered' } });
        const b = buildRequest(ds(), bindings, { filters: { status: 'Registered', search: 'abc' } });
        assert.equal(descriptorKey(a), descriptorKey(b));
    });
    it('block bindings override fixed values of the data source', () => {
        const d = buildRequest(ds(), { ...bindings, methodology: { source: 'fixed', value: 'VM0033' } }, { filters: {} });
        assert.equal(d.query.methodology, 'VM0033');
    });
    it('caps pageSize at maxPageSize and defaults to the first page', () => {
        const d = buildRequest(ds(), bindings, { filters: {}, pageSize: 5000 });
        assert.equal(d.query.pageSize, '100');
        assert.equal(d.query.page, '1');
    });
    it('rejects filters that are not bound as filter', () => {
        assert.equal(code(() => buildRequest(ds(), bindings, { filters: { program: 'X' } })), 'invalid-request');
        assert.equal(code(() => buildRequest(ds(), bindings, { filters: { unknown: 'X' } })), 'invalid-request');
        assert.equal(code(() => buildRequest(ds(), { search: { source: 'fixed', value: 'x' } }, { filters: { search: 'abc' } })), 'invalid-request');
    });
    it('uses the data source mode for parameters the block does not list', () => {
        const d = buildRequest(ds(), {}, { filters: {} });
        assert.equal(d.query.program, 'VCS');
        assert.equal('search' in d.query, false);
    });
    it('checks filter types, length and select options', () => {
        assert.equal(code(() => buildRequest(ds(), bindings, { filters: { search: 'a' } })), 'invalid-request');
        assert.equal(code(() => buildRequest(ds(), bindings, { filters: { status: 'Other' } })), 'invalid-request');
        assert.equal(code(() => buildRequest({ ...ds() }, { since: { source: 'filter' } }, { filters: { since: 'yesterday' } })), 'invalid-request');
        buildRequest(ds(), { since: { source: 'filter' } }, { filters: { since: '2026-01-31' } });
    });
    it('leaves out empty filters', () => {
        const d = buildRequest(ds(), bindings, { filters: { search: '', status: '' } });
        assert.equal('search' in d.query, false);
        assert.equal('status' in d.query, false);
    });
    it('rejects in:path / in:body parameters, other methods, formats and document bindings', () => {
        const p = ds(); p.parameters.push({ name: 'id', in: 'path', mode: 'fixed', value: '1' });
        assert.equal(code(() => buildRequest(p, bindings, { filters: {} })), 'invalid-request');
        const b = ds(); b.parameters[0].in = 'body';
        assert.equal(code(() => buildRequest(b, bindings, { filters: {} })), 'invalid-request');
        assert.equal(code(() => buildRequest({ ...ds(), method: 'POST' }, bindings, { filters: {} })), 'invalid-request');
        assert.equal(code(() => buildRequest({ ...ds(), response: { format: 'csv', itemsPath: 'x' } }, bindings, { filters: {} })), 'unsupported-format');
        assert.equal(code(() => buildRequest(ds(), { search: { source: 'document', path: 'a.b' } }, { filters: {} })), 'invalid-request');
    });
    it('rejects a path that is not a plain absolute path', () => {
        for (const path of ['http://evil.example/x', '//evil.example', 'projects', '/a/../b', '/a?x=1', '/{auth}']) {
            assert.equal(code(() => buildRequest({ ...ds(), path }, bindings, { filters: {} })), 'invalid-request', path);
        }
    });
    it('descriptor carries no key material', () => {
        const d = buildRequest(ds(), bindings, { filters: {} });
        assert.deepEqual(Object.keys(d).sort(), ['body', 'connection', 'format', 'method', 'path', 'query']);
    });
});

describe('resolveCredential', () => {
    it('returns a reference without ticket for the instance scope', () => {
        assert.deepEqual(resolveCredential({ name: 'verra', keyScope: 'instance' }, {}), { connection: 'verra', ticket: null });
    });
    it('rejects other key scopes', () => {
        assert.equal(code(() => resolveCredential({ name: 'verra', keyScope: 'user' }, {})), 'credential-missing');
        assert.equal(code(() => resolveCredential({ name: 'verra', keyScope: 'userOrInstance' }, {})), 'credential-missing');
    });
});

describe('parseResponse and project', () => {
    it('parses json and projects nested paths and array indexes', () => {
        const parsed = parseResponse('json', JSON.stringify({
            data: { list: [{ projectId: '1', proponent: [{ name: 'A' }], methodologies: [{ code: 'VM0047' }] }] }, count: 7
        }));
        const source = { ...ds(), response: { format: 'json', itemsPath: 'data.list', totalPath: 'count' },
            fields: [{ path: 'projectId', label: 'ID' }, { path: 'proponent[0].name', label: 'P' }, { path: 'methodologies[0].code', label: 'M' }, { path: 'missing[3].x', label: 'X' }] };
        const r = project(source, parsed);
        assert.equal(r.total, 7);
        assert.deepEqual(r.items[0].fields, { projectId: '1', 'proponent[0].name': 'A', 'methodologies[0].code': 'VM0047', 'missing[3].x': null });
    });
    it('uses the number of items as the total when totalPath is not set or missing', () => {
        const source = { ...ds(), response: { format: 'json', itemsPath: 'items' } };
        assert.equal(project(source, { items: [{}, {}] }).total, 2);
    });
    it('reports bad-response when the items path is not an array or the body is not json', () => {
        assert.equal(code(() => project(ds(), { other: [] })), 'bad-response');
        assert.equal(code(() => parseResponse('json', '<html>')), 'bad-response');
    });
    it('accepts an items path of empty string for a top-level array', () => {
        const source = { ...ds(), response: { format: 'json', itemsPath: '' } };
        assert.equal(project(source, [{ a: 1 }]).items.length, 1);
    });
    it('rejects unsupported formats', () => {
        assert.equal(code(() => parseResponse('csv', 'a,b')), 'unsupported-format');
    });
});

describe('validateDataSource', () => {
    it('accepts a valid data source', () => {
        assert.deepEqual(validateDataSource(ds()), []);
    });
    it('reports reserved and malformed values', () => {
        assert.ok(validateDataSource({ ...ds(), schemaVersion: 2 }).length > 0);
        assert.ok(validateDataSource({ ...ds(), method: 'POST' }).length > 0);
        assert.ok(validateDataSource({ ...ds(), connection: '' }).length > 0);
        const p = ds(); p.parameters.push({ name: 'x', in: 'path', mode: 'fixed', value: '1' });
        assert.ok(validateDataSource(p).length > 0);
    });
});

describe('ExternalDataError', () => {
    it('carries a stable code', () => {
        const e = new ExternalDataError('rate-limited', 'slow down');
        assert.equal(e.code, 'rate-limited');
        assert.ok(e instanceof Error);
    });
});
