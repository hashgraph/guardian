import assert from 'node:assert/strict';
import { applyConnections, bindImportedConnections, connectionsForPreview, previewConnections } from '../dist/helpers/import-helpers/policy/policy-import-connections.js';

const ds = (id, connection, over = {}) => ({
    id, name: id, schemaVersion: 1, connection, method: 'GET', path: '/p', parameters: [],
    response: { format: 'json', itemsPath: 'items' }, fields: [], ...over
});
const policy = () => ({
    blockType: 'interfaceContainerBlock', tag: 'root',
    externalDataSources: [ds('a', 'verra'), ds('b', 'verra')],
    children: [
        { blockType: 'externalTableBlock', tag: 't1', dataSource: 'a' },
        { blockType: 'interfaceContainerBlock', tag: 'inner', children: [{ blockType: 'externalLookupAddon', tag: 't2', dataSource: 'b' }] }
    ]
});

describe('policy import: connections', () => {
    describe('previewConnections', () => {
        it('lists the connection with its usage, found or missing here', () => {
            assert.deepEqual(previewConnections(policy(), new Set(['verra'])), [{ name: 'verra', dataSources: 2, blocks: 2, exists: true }]);
            assert.deepEqual(previewConnections(policy(), new Set()), [{ name: 'verra', dataSources: 2, blocks: 2, exists: false }]);
        });
        it('is empty for a policy without data sources', () => {
            assert.deepEqual(previewConnections({ blockType: 'x', children: [] }, new Set()), []);
            assert.deepEqual(previewConnections(undefined, new Set()), []);
        });
    });

    describe('applyConnections', () => {
        it('binds to the connection of the same name that exists here, without warnings', () => {
            const config = policy();
            const warnings = applyConnections(config, { connections: {} }, new Set(['verra']));
            assert.deepEqual(warnings, []);
            assert.equal(config.externalDataSources[0].connection, 'verra');
        });

        it('binds to another connection that the user chose', () => {
            const config = policy();
            const warnings = applyConnections(config, { connections: { verra: 'verra-sandbox' } }, new Set(['verra-sandbox']));
            assert.deepEqual(warnings, []);
            assert.deepEqual(config.externalDataSources.map((d) => d.connection), ['verra-sandbox', 'verra-sandbox']);
            assert.deepEqual(config.externalDataSources.map((d) => d.id), ['a', 'b']);
        });

        it('binds a connection that exists here to another one the user chose', () => {
            const config = policy();
            const warnings = applyConnections(config, { connections: { verra: 'verra-sandbox' } }, new Set(['verra', 'verra-sandbox']));
            assert.deepEqual(warnings, []);
            assert.deepEqual(config.externalDataSources.map((d) => d.connection), ['verra-sandbox', 'verra-sandbox']);
        });

        it('binds by name when the import has no metadata', () => {
            const config = policy();
            const warnings = applyConnections(config, undefined, new Set(['verra']));
            assert.deepEqual(warnings, []);
            assert.deepEqual(config.externalDataSources.map((d) => d.connection), ['verra', 'verra']);
        });

        it('leaves a missing connection unbound and warns, without failing', () => {
            const config = policy();
            const warnings = applyConnections(config, null, new Set());
            assert.equal(warnings.length, 1);
            assert.equal(warnings[0].type, 'connection');
            assert.equal(warnings[0].name, 'verra');
            assert.equal(config.externalDataSources[0].connection, 'verra');
        });

        it('warns when the chosen connection does not exist here', () => {
            const config = policy();
            const warnings = applyConnections(config, { connections: { verra: 'ghost' } }, new Set());
            assert.equal(warnings.length, 1);
            assert.equal(config.externalDataSources[0].connection, 'verra');
        });

        it('warns about a data source of a newer version', () => {
            const config = policy();
            config.externalDataSources[0].schemaVersion = 7;
            const warnings = applyConnections(config, null, new Set(['verra']));
            assert.deepEqual(warnings.map((w) => [w.type, w.uuid]), [['data-source', 'a']]);
        });

        it('does nothing to a policy without data sources', () => {
            const config = { blockType: 'x', children: [] };
            assert.deepEqual(applyConnections(config, null, new Set()), []);
        });
    });

    describe('a policy without data sources', () => {
        // the database is not set up in this test: any lookup would throw
        it('costs no lookup of connections when previewed or imported', async () => {
            const config = { blockType: 'x', children: [] };
            assert.deepEqual(await connectionsForPreview(config), []);
            assert.deepEqual(await bindImportedConnections(config, { connections: { a: 'b' } }), []);
        });
    });
});
