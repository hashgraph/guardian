import { assert } from 'chai';
import { ExternalTableBlock } from '../../../dist/policy-engine/blocks/external-table-block.js';
import { ExternalTableBlock as ExternalTableValidator } from '../../../dist/policy-engine/block-validators/blocks/external-table-block.js';
import { PolicyComponentsUtils } from '../../../dist/policy-engine/policy-components-utils.js';
import { ExternalDataService, REFRESH_MIN_AGE_MS } from '../../../dist/policy-engine/helpers/external-data-service.js';
import { ExternalDataError } from '@guardian/common/external-data/errors';

const origGetRef = PolicyComponentsUtils.GetBlockRef;

const ds = (over = {}) => ({
    id: 'ds1', name: 'Projects', schemaVersion: 1, connection: 'verra', method: 'GET', path: '/projects',
    parameters: [
        { name: 'program', in: 'query', mode: 'fixed', value: 'VCS' },
        { name: 'search', in: 'query', mode: 'filter', type: 'text' }
    ],
    paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
    response: { format: 'json', itemsPath: 'items', totalPath: 'total' },
    fields: [{ path: 'id', label: 'ID' }, { path: 'name', label: 'Name' }], ...over
});
const answer = (items, total) => ({
    status: 200, contentType: 'application/json', body: JSON.stringify({ items, total }), retryAfter: null
});

describe('ExternalTableBlock.getData', () => {
    // a root-level hook would keep the stub until the whole run ends and break the specs that run after this one
    afterEach(() => { PolicyComponentsUtils.GetBlockRef = origGetRef; });
    let tasks;
    let reply;
    let clock;
    const user = { id: 'u1', did: 'did:u1', location: 'local' };

    function create(options = {}, source = ds()) {
        tasks = [];
        clock = 1000;
        reply = answer([{ id: '1', name: 'A' }], 1);
        const service = new ExternalDataService(async (task) => { tasks.push(task); return reply; }, () => clock);
        const block = Object.create(ExternalTableBlock.prototype);
        block.service = service;
        const root = { options: { externalDataSources: [source] }, parent: null };
        const ref = {
            uuid: 'u', blockType: 'externalTableBlock', actionType: 'local', tag: 't', parent: root,
            options: { dataSource: 'ds1', pageSize: 10, ...options },
            async getOptions() { return this.options; }
        };
        PolicyComponentsUtils.GetBlockRef = () => ref;
        return { block, ref };
    }
    const call = (block, query = {}) => Object.getPrototypeOf(ExternalTableBlock.prototype).getData.call(block, user, 'u', query);

    it('returns the items keyed by field path with the page, the total and the time', async () => {
        const { block } = create();
        const data = await call(block, { page: '1' });
        assert.deepEqual(data.items, [{ fields: { id: '1', name: 'A' } }]);
        assert.equal(data.total, 1);
        assert.equal(data.page, 1);
        assert.equal(data.pageSize, 10);
        assert.isString(data.fetchedAt);
        assert.isNull(data.error);
    });

    it('returns the title and the description of the block, empty when there are none', async () => {
        const titled = await call(create({ title: 'Verra registry projects', description: 'Read-only.' }).block);
        assert.equal(titled.title, 'Verra registry projects');
        assert.equal(titled.description, 'Read-only.');
        const plain = await call(create().block);
        assert.equal(plain.title, '');
        assert.equal(plain.description, '');
    });

    it('sends the filters of the user, the page and the block page size to the registry', async () => {
        const { block } = create({ parameters: { search: { source: 'filter' } } });
        await call(block, { 'filter.search': 'abc', page: '3' });
        assert.deepEqual(tasks[0].descriptor.query, { page: '3', pageSize: '10', program: 'VCS', search: 'abc' });
    });

    it('rejects a filter that is not bound as a filter', async () => {
        const { block } = create({ parameters: { search: { source: 'fixed', value: 'x' } } });
        const data = await call(block, { 'filter.search': 'abc' });
        assert.equal(data.error.code, 'invalid-request');
        assert.equal(tasks.length, 0);
    });

    it('serves the second call from the cache, and refresh asks the registry again', async () => {
        const { block } = create();
        await call(block, {});
        await call(block, {});
        assert.equal(tasks.length, 1);
        await call(block, { refresh: 'true' });
        assert.equal(tasks.length, 1);
        clock += REFRESH_MIN_AGE_MS;
        await call(block, { refresh: 'true' });
        assert.equal(tasks.length, 2);
    });

    it('shows a typed error instead of throwing', async () => {
        const { block } = create();
        reply = { ...answer([], 0), status: 429, retryAfter: '30' };
        const data = await call(block, {});
        assert.equal(data.error.code, 'rate-limited');
        assert.deepEqual(data.items, []);
    });

    it('reports a data source that no longer exists', async () => {
        const { block } = create({ dataSource: 'gone' });
        const data = await call(block, {});
        assert.equal(data.error.code, 'invalid-request');
    });

    it('keeps the columns the designer chose, in that order', async () => {
        const { block } = create({ columns: ['name', 'id'] });
        const data = await call(block, {});
        assert.deepEqual(data.columns.map((c) => c.path), ['name', 'id']);
        assert.deepEqual(data.columns.map((c) => c.label), ['Name', 'ID']);
    });

    it('lists all fields when no columns are chosen, and the options of the view', async () => {
        const { block } = create({ showRefresh: true, emptyText: 'Nothing' });
        const data = await call(block, {});
        assert.deepEqual(data.columns.map((c) => c.path), ['id', 'name']);
        assert.equal(data.showRefresh, true);
        assert.equal(data.emptyText, 'Nothing');
    });

    it('shows the filters of the data source that the block binds as filters', async () => {
        const { block } = create({ parameters: { search: { source: 'filter' } } });
        const data = await call(block, {});
        assert.deepEqual(data.filters.map((f) => f.name), ['search']);
    });
});

describe('ExternalTableBlock validator', () => {
    class FakeValidator {
        constructor() { this.errors = []; }
        addError(msg) { this.errors.push(msg); }
        async getArtifact() { return {}; }
        getErrorMessage(err) { return err?.message ?? String(err); }
    }
    it('exposes blockType "externalTableBlock"', () => {
        assert.equal(ExternalTableValidator.blockType, 'externalTableBlock');
    });
    it('requires a data source', async () => {
        const v = new FakeValidator();
        await ExternalTableValidator.validate(v, { options: {} });
        assert.include(v.errors, 'Data source is not selected');
    });
    it('accepts a block with a data source', async () => {
        const v = new FakeValidator();
        await ExternalTableValidator.validate(v, { options: { dataSource: 'ds1' } });
        assert.deepEqual(v.errors, []);
    });
});

describe('policy validation next to other blocks with a dataSource option', () => {
    it('does not treat "hedera" or "database" of a send block as a data source', async () => {
        const { validateExternalData } = await import('@guardian/common/external-data/validation');
        const config = {
            blockType: 'interfaceContainerBlock', tag: 'root',
            children: [
                { blockType: 'sendToGuardianBlock', tag: 'save(hedera)', dataSource: 'hedera', children: [] },
                { blockType: 'sendToGuardianBlock', tag: 'save(db)', dataSource: 'database', children: [] },
                { blockType: 'externalTableBlock', tag: 'table', dataSource: 'ds1' }
            ]
        };
        const errors = validateExternalData(config).errors;
        assert.deepEqual(errors, ['Block "table": data source ds1 does not exist']);
    });
});
