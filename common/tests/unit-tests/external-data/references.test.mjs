import assert from 'node:assert/strict';
import { findExternalReferences } from '../../../dist/external-data/index.js';

const source = (id, connection) => ({ id, name: id, connection, schemaVersion: 1 });

describe('findExternalReferences', () => {
    it('returns nothing for a config without references', () => {
        assert.deepEqual(findExternalReferences({ blockType: 'interfaceContainerBlock', children: [] }),
            { dataSources: [], connections: [], references: [] });
        assert.deepEqual(findExternalReferences(null).connections, []);
    });
    it('collects data sources and unique connection names from the root config', () => {
        const r = findExternalReferences({
            blockType: 'interfaceContainerBlock',
            externalDataSources: [source('a', 'verra'), source('b', 'verra'), source('c', 'other')],
            children: []
        });
        assert.deepEqual(r.connections.sort(), ['other', 'verra']);
        assert.equal(r.dataSources.length, 3);
    });
    it('finds references in nested children by option shape, for any block type', () => {
        const r = findExternalReferences({
            externalDataSources: [source('a', 'verra')],
            children: [{ children: [{ blockType: 'someFutureBlock', tag: 't1', dataSource: 'a', children: [] }] },
                { blockType: 'externalTableBlock', tag: 't2', dataSource: 'a' }]
        });
        assert.deepEqual(r.references.map(x => [x.tag, x.dataSourceId]), [['t1', 'a'], ['t2', 'a']]);
    });
    it('ignores empty or non-string dataSource values', () => {
        const r = findExternalReferences({ children: [{ tag: 'x', dataSource: '' }, { tag: 'y', dataSource: { a: 1 } }] });
        assert.deepEqual(r.references, []);
    });
    it('finds data sources in tool and module roots as well, via nested config', () => {
        const r = findExternalReferences({ config: { externalDataSources: [source('t', 'tool-conn')], children: [] } });
        assert.deepEqual(r.connections, ['tool-conn']);
    });
    it('copes with cycles', () => {
        const root = { externalDataSources: [source('a', 'x')], children: [] };
        root.children.push(root);
        assert.deepEqual(findExternalReferences(root).connections, ['x']);
    });
});
