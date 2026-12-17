import assert from 'node:assert/strict';
import { connectionsInUse, bindConnections, migrateDataSources, CURRENT_SCHEMA_VERSION } from '../../../dist/external-data/index.js';

const ds = (id, connection, over = {}) => ({
    id, name: id, schemaVersion: 1, connection, method: 'GET', path: '/p', parameters: [],
    response: { format: 'json', itemsPath: 'items' }, fields: [], ...over
});
const config = () => ({
    blockType: 'interfaceContainerBlock', tag: 'root',
    externalDataSources: [ds('a', 'verra'), ds('b', 'verra'), ds('c', 'other')],
    children: [
        { blockType: 'externalTableBlock', tag: 't1', dataSource: 'a' },
        { blockType: 'externalLookupAddon', tag: 't2', dataSource: 'b' },
        { blockType: 'externalTableBlock', tag: 't3', dataSource: 'c' }
    ]
});

describe('connectionsInUse', () => {
    it('lists only the policy\'s own data sources when it has tools (tools hold none, D22)', () => {
        const c = config();
        c.children.push({ blockType: 'tool', tag: 'tool1', messageId: '1.2', inputEvents: [], outputEvents: [] });
        assert.deepEqual(connectionsInUse(c).map((r) => r.name), ['verra', 'other']);
    });
    it('lists each connection with the data sources and blocks that use it', () => {
        assert.deepEqual(connectionsInUse(config()), [
            { name: 'verra', dataSources: 2, blocks: 2 },
            { name: 'other', dataSources: 1, blocks: 1 }
        ]);
    });
    it('is empty for a config without data sources', () => {
        assert.deepEqual(connectionsInUse({ blockType: 'x', children: [] }), []);
        assert.deepEqual(connectionsInUse(null), []);
    });
});

describe('bindConnections', () => {
    it('keeps a connection that exists here', () => {
        const c = config();
        const r = bindConnections(c, {}, new Set(['verra', 'other']));
        assert.deepEqual(r.unbound, []);
        assert.equal(c.externalDataSources[0].connection, 'verra');
    });
    it('rewrites the data sources of a connection to the one the user chose', () => {
        const c = config();
        const r = bindConnections(c, { verra: 'verra-sandbox' }, new Set(['verra-sandbox', 'other']));
        assert.deepEqual(r.unbound, []);
        assert.deepEqual(c.externalDataSources.map((d) => d.connection), ['verra-sandbox', 'verra-sandbox', 'other']);
    });
    it('keeps a connection that is missing and reports it once', () => {
        const c = config();
        const r = bindConnections(c, {}, new Set());
        assert.deepEqual(r.unbound.sort(), ['other', 'verra']);
        assert.equal(c.externalDataSources[0].connection, 'verra');
    });
    it('does not bind to a connection that does not exist, or to a name that is not valid', () => {
        const c = config();
        const r = bindConnections(c, { verra: 'ghost', other: 'Bad Name!' }, new Set(['verra']));
        assert.equal(c.externalDataSources[0].connection, 'verra');
        assert.equal(c.externalDataSources[2].connection, 'other');
        assert.deepEqual(r.unbound, ['other']);
    });
    it('keeps the ids of the data sources', () => {
        const c = config();
        bindConnections(c, { verra: 'x' }, new Set(['x', 'other']));
        assert.deepEqual(c.externalDataSources.map((d) => d.id), ['a', 'b', 'c']);
    });
});

describe('migrateDataSources', () => {
    it('leaves data sources of the current version as they are', () => {
        const c = config();
        const r = migrateDataSources(c);
        assert.deepEqual(r.unsupported, []);
        assert.equal(c.externalDataSources[0].schemaVersion, CURRENT_SCHEMA_VERSION);
    });
    it('reports a data source of a newer version, which this instance cannot read', () => {
        const c = config();
        c.externalDataSources[1].schemaVersion = 99;
        assert.deepEqual(migrateDataSources(c).unsupported, ['b']);
    });
    it('treats a missing version as the first one', () => {
        const c = config();
        delete c.externalDataSources[0].schemaVersion;
        migrateDataSources(c);
        assert.equal(c.externalDataSources[0].schemaVersion, 1);
    });
});
