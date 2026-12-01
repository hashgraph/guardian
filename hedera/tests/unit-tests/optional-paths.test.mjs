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

describe('makeOptional', () => {
    it('drops the required mark of a field inside a list of sub-schemas', () => {
        const doc = schema();
        makeOptional(doc, ['rows.params.fy']);
        assert.deepEqual(doc.$defs['#params'].required, ['oy']);
        assert.deepEqual(doc.$defs['#row'].required, ['params']);
        assert.deepEqual(doc.required, ['rows', 'owner']);
    });

    it('handles a root field and a field of a plain sub-schema', () => {
        const doc = schema();
        makeOptional(doc, ['rows', 'owner.name']);
        assert.deepEqual(doc.required, ['owner']);
        assert.deepEqual(doc.$defs['#owner'].required, []);
    });

    it('leaves the schema alone for unknown paths and no paths', () => {
        const doc = schema();
        makeOptional(doc, ['nope.x', 'rows.nope.y']);
        makeOptional(doc, undefined);
        makeOptional(doc, []);
        assert.deepEqual(doc, schema());
    });
});
