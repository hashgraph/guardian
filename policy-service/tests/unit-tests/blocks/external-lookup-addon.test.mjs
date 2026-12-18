import { assert } from 'chai';
import { ExternalLookupAddon } from '../../../dist/policy-engine/blocks/external-lookup-addon.js';
import { ExternalLookupAddon as LookupValidator } from '../../../dist/policy-engine/block-validators/blocks/external-lookup-addon.js';
import { lookupAddonOf, lookupInfo, sanitizeLookupDraft } from '../../../dist/policy-engine/helpers/external-data-service.js';
import { PolicyComponentsUtils } from '../../../dist/policy-engine/policy-components-utils.js';
import { ExternalDataService } from '../../../dist/policy-engine/helpers/external-data-service.js';

const origGetRef = PolicyComponentsUtils.GetBlockRef;

const ds = {
    id: 'ds1', name: 'Projects', schemaVersion: 1, connection: 'verra', method: 'GET', path: '/projects',
    parameters: [{ name: 'search', in: 'query', mode: 'filter', type: 'text' }, { name: 'program', in: 'query', mode: 'fixed', value: 'X' }],
    paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
    response: { format: 'json', itemsPath: 'items', totalPath: 'total' },
    fields: [{ path: 'projectId', label: 'Project ID' }, { path: 'projectName', label: 'Project name' }]
};

describe('ExternalLookupAddon.getData', () => {
    // a root-level hook would keep the stub until the whole run ends and break the specs that run after this one
    afterEach(() => { PolicyComponentsUtils.GetBlockRef = origGetRef; });
    const user = { id: 'u1', did: 'did:u1', location: 'local' };
    let tasks;

    function create(options = {}) {
        tasks = [];
        const service = new ExternalDataService(async (task) => {
            tasks.push(task);
            return { status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ projectId: '1', projectName: 'A' }], total: 1 }), retryAfter: null };
        });
        const addon = Object.create(ExternalLookupAddon.prototype);
        addon.service = service;
        const ref = {
            uuid: 'a', blockType: 'externalLookupAddon', actionType: 'remote', tag: 'lookup',
            parent: { options: { externalDataSources: [ds] }, parent: null },
            options: { dataSource: 'ds1', parameters: { search: { source: 'filter' } }, sourceName: 'Verra Project Hub', recordName: 'project', allowNew: true,
                mapping: [{ field: 'verraId', source: 'projectId' }], columns: ['projectId', 'projectName'], ...options },
            async getOptions() { return this.options; }
        };
        PolicyComponentsUtils.GetBlockRef = () => ref;
        return addon;
    }
    const call = (addon, query = {}) => Object.getPrototypeOf(ExternalLookupAddon.prototype).getData.call(addon, user, 'a', query);

    it('returns the records, the filters and the texts of the step', async () => {
        const data = await call(create(), { 'filter.search': 'abc' });
        assert.deepEqual(data.items, [{ fields: { projectId: '1', projectName: 'A' } }]);
        assert.deepEqual(data.filters.map((f) => f.name), ['search']);
        assert.equal(data.sourceName, 'Verra Project Hub');
        assert.equal(data.recordName, 'project');
        assert.equal(data.allowNew, true);
        assert.deepEqual(data.mapping, [{ field: 'verraId', source: 'projectId' }]);
        assert.equal(tasks[0].descriptor.query.search, 'abc');
    });

    it('names the data source fields the mapping copies, by their labels', async () => {
        const data = await call(create({ mapping: [{ field: 'verraId', source: 'projectId' }, { field: 'x', source: 'unknown' }] }));
        assert.deepEqual(data.mappedLabels, [ds.fields.find((f) => f.path === 'projectId')?.label ?? 'projectId', 'x']);
    });

    it('allows a new record unless the designer turned it off', async () => {
        assert.equal((await call(create({ allowNew: false }))).allowNew, false);
        assert.equal((await call(create({ allowNew: undefined }))).allowNew, true);
    });

    it('does not let a refresh loop reach the registry again and again', async () => {
        const addon = create();
        await call(addon, {});
        await call(addon, { refresh: 'true' });
        await call(addon, { refresh: true });
        assert.equal(tasks.length, 1);
    });

    it('lists only the fixed bindings the user should know about', async () => {
        const addon = create({ parameters: { search: { source: 'filter' }, program: { source: 'fixed', value: 'VCS' } } });
        const data = await call(addon);
        assert.deepEqual(data.fixed, [{ name: 'program', value: 'VCS' }]);
    });

    it('shows a typed error instead of throwing', async () => {
        const addon = create({ dataSource: 'gone' });
        assert.equal((await call(addon)).error.code, 'invalid-request');
    });
});

describe('lookupAddonOf', () => {
    it('finds the lookup addon among the children of a request block', () => {
        const ref = { children: [{ blockType: 'documentValidatorBlock', uuid: 'v' }, { blockType: 'externalLookupAddon', uuid: 'l' }] };
        assert.equal(lookupAddonOf(ref).uuid, 'l');
    });
    it('is null for a request block without it', () => {
        assert.isNull(lookupAddonOf({ children: [{ blockType: 'documentValidatorBlock' }] }));
        assert.isNull(lookupAddonOf({}));
    });
});

describe('ExternalLookupAddon validator', () => {
    class FakeValidator {
        constructor() { this.errors = []; }
        addError(msg) { this.errors.push(msg); }
        async getArtifact() { return {}; }
        getErrorMessage(err) { return err?.message ?? String(err); }
    }
    it('requires a data source, a source name and a record name', async () => {
        const v = new FakeValidator();
        await LookupValidator.validate(v, { options: {} });
        assert.include(v.errors, 'Data source is not selected');
        assert.include(v.errors, 'Source name is empty');
        assert.include(v.errors, 'Record name is empty');
    });
});

describe('ExternalLookupAddon validator accepts a complete block', () => {
    it('passes with a data source and the two names', async () => {
        const errors = [];
        await LookupValidator.validate({ addError: (m) => errors.push(m), async getArtifact() { return {}; }, getErrorMessage: (e) => e.message }, { options: { dataSource: 'd', sourceName: 's', recordName: 'r' } });
        assert.deepEqual(errors, []);
    });
});

describe('lookupInfo', () => {
    it('tells the form the id of the addon, and nothing when there is none', () => {
        assert.deepEqual(lookupInfo({ children: [{ blockType: 'externalLookupAddon', uuid: 'l' }] }), { lookup: { id: 'l' } });
        assert.deepEqual(lookupInfo({ children: [] }), {});
    });
});

describe('sanitizeLookupDraft', () => {
    it('keeps the data source, the copied fields and the banner texts', () => {
        assert.deepEqual(
            sanitizeLookupDraft({ dataSource: 'ds1', fields: ['verraId', 5, 'projectName'], banner: 'Filled from X', summary: '1 – A', extra: { a: 1 } }),
            { dataSource: 'ds1', fields: ['verraId', 'projectName'], banner: 'Filled from X', summary: '1 – A' }
        );
    });

    it('yields nothing for a value of another shape', () => {
        assert.isNull(sanitizeLookupDraft(undefined));
        assert.isNull(sanitizeLookupDraft('x'));
        assert.isNull(sanitizeLookupDraft({ dataSource: 1, fields: [] }));
        assert.isNull(sanitizeLookupDraft({ dataSource: 'ds1', fields: 'verraId' }));
    });

    it('limits the size of what is stored', () => {
        const result = sanitizeLookupDraft({ dataSource: 'd', fields: [], banner: 'b'.repeat(2000), summary: '' });
        assert.equal(result.banner.length, 500);
    });
});
