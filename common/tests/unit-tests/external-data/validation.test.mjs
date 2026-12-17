import assert from 'node:assert/strict';
import { externalDataOutsidePolicy, validateExternalData } from '../../../dist/external-data/index.js';

const ds = (over = {}) => ({
    id: 'ds1', name: 'Projects', schemaVersion: 1, connection: 'verra', method: 'GET', path: '/projects',
    parameters: [
        { name: 'program', in: 'query', mode: 'fixed', value: 'VCS' },
        { name: 'search', in: 'query', mode: 'filter', type: 'text' }
    ],
    response: { format: 'json', itemsPath: 'items' },
    fields: [{ path: 'projectId', label: 'Project ID' }, { path: 'name', label: 'Name' }], ...over
});
const policy = (block = {}, sources = [ds()]) => ({
    blockType: 'interfaceContainerBlock', tag: 'root', externalDataSources: sources,
    children: [{ blockType: 'externalTableBlock', tag: 'table', dataSource: 'ds1', ...block }]
});

describe('validateExternalData', () => {
    it('allows the lookup addon under a request block and its addon only', () => {
        const under = (type) => ({
            blockType: 'interfaceContainerBlock', tag: 'root', externalDataSources: [ds()],
            children: [{ blockType: type, tag: 'p', children: [{ blockType: 'externalLookupAddon', tag: 'lookup', dataSource: 'ds1' }] }]
        });
        assert.deepEqual(validateExternalData(under('requestVcDocumentBlock')).errors, []);
        assert.deepEqual(validateExternalData(under('requestVcDocumentBlockAddon')).errors, []);
        assert.deepEqual(validateExternalData(under('interfaceContainerBlock')).errors,
            ['Block "lookup": the External lookup addon belongs under a Request block']);
    });

    it('refuses a second lookup addon under one request block', () => {
        const addon = (tag) => ({ blockType: 'externalLookupAddon', tag, dataSource: 'ds1' });
        const request = (children) => ({
            blockType: 'interfaceContainerBlock', tag: 'root', externalDataSources: [ds()],
            children: [{ blockType: 'requestVcDocumentBlock', tag: 'request', children }]
        });
        assert.deepEqual(validateExternalData(request([addon('one')])).errors, []);
        assert.deepEqual(validateExternalData(request([addon('one'), addon('two')])).errors,
            ['Block "request": a Request block can have only one External lookup addon']);
    });

    it('checks the field mapping of a lookup addon', () => {
        const config = (mapping) => ({
            blockType: 'interfaceContainerBlock', tag: 'root', externalDataSources: [ds()],
            children: [{ blockType: 'requestVcDocumentBlock', tag: 'r', children: [
                { blockType: 'externalLookupAddon', tag: 'lookup', dataSource: 'ds1', mapping }
            ] }]
        });
        assert.deepEqual(validateExternalData(config([{ field: 'verraId', source: 'projectId' }])).errors, []);
        assert.deepEqual(validateExternalData(config([{ field: 'x', source: 'nope' }])).errors,
            ['Block "lookup": mapping source "nope" is not a field of data source "Projects"']);
        assert.deepEqual(validateExternalData(config([{ field: '', source: 'projectId' }])).errors,
            ['Block "lookup": a mapping row has no form field']);
        assert.deepEqual(validateExternalData(config([{ field: 'a', source: 'projectId' }, { field: 'a', source: 'name' }])).errors,
            ['Block "lookup": form field "a" is mapped more than once']);
    });

    it('ignores the dataSource option of other blocks, such as "hedera" or "database"', () => {
        const config = policy();
        config.children.push(
            { blockType: 'sendToGuardianBlock', tag: 'send(hedera)', dataSource: 'hedera' },
            { blockType: 'sendToGuardianBlock', tag: 'send(auto)', dataSource: 'auto' },
            { blockType: 'requestVcDocumentBlock', tag: 'save(hedera)', dataSource: 'hedera' },
            { blockType: 'requestVcDocumentBlock', tag: 'create(db)', dataSource: 'database' }
        );
        assert.deepEqual(validateExternalData(config).errors, []);
    });

    it('accepts a valid policy and lists its connections', () => {
        const r = validateExternalData(policy({ columns: ['projectId'], parameters: { search: { source: 'filter' }, program: { source: 'fixed', value: 'VM0047' } } }));
        assert.deepEqual(r.errors, []);
        assert.deepEqual(r.connections, ['verra']);
    });

    it('accepts a policy without data sources', () => {
        const r = validateExternalData({ blockType: 'interfaceContainerBlock', children: [] });
        assert.deepEqual(r, { errors: [], connections: [] });
    });

    it('reports a block that refers to a data source that does not exist', () => {
        const r = validateExternalData(policy({ dataSource: 'zzz' }));
        assert.equal(r.errors.length, 1);
        assert.match(r.errors[0], /table/);
        assert.match(r.errors[0], /zzz/);
    });

    it('reports a data source that is not valid', () => {
        const r = validateExternalData(policy({}, [ds({ method: 'POST' })]));
        assert.match(r.errors[0], /Projects/);
        assert.match(r.errors[0], /method/);
    });

    it('reports duplicate data source ids', () => {
        const r = validateExternalData(policy({}, [ds(), ds({ name: 'Other' })]));
        assert.ok(r.errors.some((e) => /ds1/.test(e) && /more than once/.test(e)));
    });

    it('reports columns that are not fields of the data source', () => {
        const r = validateExternalData(policy({ columns: ['projectId', 'ghost'] }));
        assert.equal(r.errors.length, 1);
        assert.match(r.errors[0], /ghost/);
    });

    it('rejects document bindings and unknown parameters', () => {
        const r = validateExternalData(policy({ parameters: { search: { source: 'document', path: 'a.b' }, nope: { source: 'filter' } } }));
        assert.equal(r.errors.length, 2);
        assert.ok(r.errors.some((e) => /document/.test(e)));
        assert.ok(r.errors.some((e) => /nope/.test(e)));
    });

    it('finds blocks and data sources anywhere in the policy tree', () => {
        const nested = { blockType: 'interfaceContainerBlock', children: [policy({ dataSource: 'missing' })] };
        const r = validateExternalData({ blockType: 'interfaceContainerBlock', children: [nested] });
        assert.equal(r.errors.length, 1);
    });
});

describe('externalDataOutsidePolicy (data sources are for policies only)', () => {
    const ds = [{ id: 'a', name: 'a', connection: 'verra' }];
    it('accepts a policy', () => {
        assert.deepEqual(externalDataOutsidePolicy({ blockType: 'interfaceContainerBlock', externalDataSources: ds, children: [{ blockType: 'externalTableBlock', dataSource: 'a' }] }), []);
    });
    it('rejects data sources in a tool or module edited on its own', () => {
        assert.equal(externalDataOutsidePolicy({ blockType: 'tool', externalDataSources: ds, children: [] }, 'tool').length, 1);
        assert.equal(externalDataOutsidePolicy({ blockType: 'module', externalDataSources: ds, children: [] }, 'module').length, 1);
    });
    it('ignores an empty list', () => {
        assert.deepEqual(externalDataOutsidePolicy({ blockType: 'tool', externalDataSources: [], children: [] }, 'tool'), []);
    });
    it('rejects the two blocks in a tool or module edited on its own', () => {
        const errors = externalDataOutsidePolicy({ blockType: 'module', children: [{ blockType: 'externalLookupAddon', tag: 'l' }] }, 'module');
        assert.equal(errors.length, 1);
        assert.match(errors[0], /not allowed in a module/);
    });
    it('rejects the blocks and data sources under a tool or module block of a policy', () => {
        const errors = externalDataOutsidePolicy({
            blockType: 'interfaceContainerBlock', children: [
                { blockType: 'tool', children: [{ blockType: 'externalTableBlock', tag: 't' }] },
                { blockType: 'module', externalDataSources: ds, children: [{ blockType: 'externalLookupAddon', tag: 'l' }] }
            ]
        });
        assert.equal(errors.length, 3);
    });
    it('is part of the check of a policy', () => {
        const { errors } = validateExternalData({ blockType: 'interfaceContainerBlock', children: [{ blockType: 'tool', children: [{ blockType: 'externalTableBlock', tag: 't' }] }] });
        assert.equal(errors.length, 1);
    });
});
