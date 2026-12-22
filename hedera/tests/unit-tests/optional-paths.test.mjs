import assert from 'node:assert/strict';
import { makeOptional } from '../../dist/vcjs/optional-paths.js';

const schema = () => ({
    properties: {
        rows: { type: 'array', items: { $ref: '#row' } },
        owner: { $ref: '#owner' },
    },
    required: ['rows', 'owner'],
    $defs: {
        '#row': {
            properties: { params: { $ref: '#params' } },
            required: ['params'],
        },
        '#params': {
            properties: { oy: { $ref: '#leaf' }, fy: { $ref: '#leaf' } },
            required: ['oy', 'fy'],
        },
        '#owner': { properties: { name: { type: 'string' } }, required: ['name'] },
        '#leaf': { properties: { v: { type: 'string' } }, required: ['v'] },
    },
});

// the sub-schema a path ends in, followed through the (possibly copied) references
const ownerOf = (doc, ...keys) => {
    let node = doc;
    for (const key of keys) {
        const property = node.properties[key];
        const item = property.items || property;
        node = item.$ref ? doc.$defs[item.$ref] : item;
    }
    return node;
};

describe('makeOptional', () => {
    it('drops the required mark of a field inside a list of sub-schemas', () => {
        const doc = schema();
        makeOptional(doc, ['rows.params.fy']);
        assert.deepEqual(ownerOf(doc, 'rows', 'params').required, ['oy']);
        assert.deepEqual(ownerOf(doc, 'rows').required, ['params']);
        assert.deepEqual(doc.required, ['rows', 'owner']);
    });

    it('handles a root field and a field of a plain sub-schema', () => {
        const doc = schema();
        makeOptional(doc, ['rows', 'owner.name']);
        assert.deepEqual(doc.required, ['owner']);
        assert.deepEqual(ownerOf(doc, 'owner').required, []);
    });

    it('keeps the required marks of other fields that share the sub-schema', () => {
        const doc = schema();
        doc.properties.other = { $ref: '#params' };
        doc.required.push('other');
        makeOptional(doc, ['rows.params.fy']);
        // the shared definition is untouched, the conditioned path uses its own copy
        assert.deepEqual(doc.$defs['#params'].required, ['oy', 'fy']);
        const ref = doc.$defs['#row'].properties.params.$ref;
        assert.equal(ref, schema().$defs['#row'].properties.params.$ref);
        const rowRef = doc.properties.rows.items.$ref;
        assert.notEqual(rowRef, '#row');
        const row = doc.$defs[rowRef];
        assert.deepEqual(doc.$defs[row.properties.params.$ref].required, ['oy']);
        assert.equal(doc.properties.other.$ref, '#params');
    });

    it('two paths into the same sub-schema both end up optional', () => {
        const doc = schema();
        makeOptional(doc, ['rows.params.fy', 'rows.params.oy']);
        const row = doc.$defs[doc.properties.rows.items.$ref];
        assert.deepEqual(doc.$defs[row.properties.params.$ref].required, []);
        assert.deepEqual(doc.$defs['#params'].required, ['oy', 'fy']);
    });

    it('leaves the schema alone for unknown paths and no paths', () => {
        const doc = schema();
        makeOptional(doc, ['nope.x', 'rows.nope.y']);
        makeOptional(doc, undefined);
        makeOptional(doc, []);
        assert.deepEqual(doc, schema());
    });
});
