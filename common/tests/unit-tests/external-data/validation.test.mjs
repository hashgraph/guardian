import assert from 'node:assert/strict';
import { validateExternalData } from '../../../dist/external-data/index.js';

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

    it('finds blocks and data sources anywhere, in tools and modules too', () => {
        const nested = { blockType: 'tool', children: [policy({ dataSource: 'missing' })] };
        const r = validateExternalData({ blockType: 'interfaceContainerBlock', children: [nested] });
        assert.equal(r.errors.length, 1);
    });
});
