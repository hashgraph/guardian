import assert from 'node:assert/strict';
import { SchemaHelper } from '../dist/helpers/schema-helper.js';
import { SchemaToJson, JsonToSchema, ErrorContext } from '../dist/helpers/schema-json.js';
import { Schema } from '../dist/models/schema.js';
import { SCHEMA_FIELD_PROPERTIES } from '../dist/helpers/schema-field-properties.js';

const field = (extra = {}) => ({ name: 'project', description: 'Project', type: 'string',
    required: false, isArray: false, isRef: false, availableOptions: [],
    default: 'Verra', defaultReadOnly: true, ...extra });
const build = (extra) => SchemaHelper.buildField(field(extra), 'project', 'ctx');
const read = (prop) => SchemaHelper.parseField('project', prop, false, 'ctx');

describe('Schema read-only defaults', () => {
    it('stores a separate comment flag and keeps the existing system readOnly meaning', () => {
        const property = build();
        assert.equal(JSON.parse(property.$comment).defaultReadOnly, true);
        assert.equal(property.readOnly, false);
        assert.equal(read(property).defaultReadOnly, true);
        const system = SchemaHelper.buildField(field({ readOnly: true }), 'policyId', 'ctx');
        assert.equal(system.readOnly, true);
        assert.equal(JSON.parse(system.$comment).defaultReadOnly, undefined);
        assert.equal(SCHEMA_FIELD_PROPERTIES.defaultReadOnly.xlsx, 'Read-only Default');
    });

    for (const value of [undefined, null, '', false, 0]) {
        it(`omits the flag whenever saving omits the Default ${JSON.stringify(value)}`, () => {
            const property = build({ default: value });
            assert.equal(Object.hasOwn(property, 'default'), false);
            assert.equal(Object.hasOwn(JSON.parse(property.$comment), 'defaultReadOnly'), false);
            assert.equal(read({ type: 'string', default: value, $comment: '{"defaultReadOnly":true}' }).defaultReadOnly, undefined);
        });
    }

    for (const value of ['   ', 12, true, ['A', 'B']]) {
        it(`retains the saved Default ${JSON.stringify(value)} and its flag`, () => {
            const property = build({ default: value });
            assert.deepEqual(property.default, value);
            assert.equal(read(property).defaultReadOnly, true);
        });
    }

    for (const flag of [undefined, false, 'true', 1]) {
        it(`does not enable a flag other than true: ${JSON.stringify(flag)}`, () => {
            const property = build({ defaultReadOnly: flag });
            assert.equal(Object.hasOwn(JSON.parse(property.$comment), 'defaultReadOnly'), false);
            assert.equal(read({ ...property, $comment: JSON.stringify({ defaultReadOnly: flag }) }).defaultReadOnly, undefined);
        });
    }

    it('rejects the flag on a sub-schema but keeps it on GeoJSON and SentinelHUB', () => {
        for (const customType of ['subSchema', 'geo', 'sentinel']) {
            const prop = build({ isRef: true, type: '#Spatial', customType, default: { type: 'Point', coordinates: [1, 2] } });
            assert.equal(read(prop).defaultReadOnly, customType === 'subSchema' ? undefined : true);
        }
    });

    it('keeps the flag through schema save, serialization and a template copy', () => {
        const schema = new Schema({ iri: '#default', document: {
            $id: '#default', type: 'object', properties: { project: build() }, $defs: {},
        } });
        schema.update(schema.fields, schema.conditions);
        const copy = new Schema({ iri: schema.iri, document: JSON.parse(JSON.stringify(schema.document)) });
        assert.equal(copy.fields.find(f => f.name === 'project').defaultReadOnly, true);
        assert.equal(copy.document.properties.project.default, 'Verra');
    });

    it('preserves the flag in both JSON editor directions', () => {
        const json = SchemaToJson.fieldToJson(field(), 0);
        assert.equal(json.defaultReadOnly, true);
        const restored = JsonToSchema.fromField(json, 0, [], 'VC', new Set(), new ErrorContext());
        assert.equal(restored.defaultReadOnly, true);
        assert.equal(restored.default, 'Verra');
        assert.equal(SchemaToJson.fieldToJson(field({ default: undefined }), 0).defaultReadOnly, undefined);
        assert.equal(JsonToSchema.fromField({ ...json, default: undefined }, 0, [], 'VC', new Set(), new ErrorContext()).defaultReadOnly, undefined);
    });

    it('reads old and malformed metadata with the flag off', () => {
        for (const $comment of [undefined, '{bad', '{"hidden":true}']) {
            assert.equal(read({ type: 'string', default: 'A', $comment }).defaultReadOnly, undefined);
        }
    });

    it('keeps the empty list Default without the flag in JSON and JSON Schema', () => {
        const property = build({ isArray: true, default: [] });
        assert.deepEqual(property.default, []);
        assert.equal(JSON.parse(property.$comment).defaultReadOnly, undefined);
        assert.equal(read({ ...property, $comment: '{"defaultReadOnly":true}' }).defaultReadOnly, undefined);

        const json = SchemaToJson.fieldToJson(field({ isArray: true, default: [] }), 0);
        assert.equal(json.defaultReadOnly, undefined);
        const restored = JsonToSchema.fromField({ ...json, defaultReadOnly: true }, 0, [], 'VC', new Set(), new ErrorContext());
        assert.deepEqual(restored.default, []);
        assert.equal(restored.defaultReadOnly, undefined);
    });

    it('drops a flag on an empty list in a raw schema and keeps its other metadata', () => {
        const property = { type: 'array', items: { type: 'string' }, default: [], $comment: '{"hidden":true,"defaultReadOnly":true}' };
        const schema = { category: 'POLICY', document: { properties: { project: property } } };
        SchemaHelper.validateReadOnlyDefaults(schema);
        assert.deepEqual(property.default, []);
        assert.deepEqual(JSON.parse(property.$comment), { hidden: true });
    });

    it('allows a locked source and a count-only link into a list with locked children', () => {
        const document = {
            $comment: JSON.stringify({ arrayDependencies: [{
                on: ['source'], field: ['target'], kind: 'array'
            }] }),
            properties: {
                source: build({ isArray: true, default: ['Verra'] }),
                target: { type: 'array', items: { $ref: '#Entry' } }
            },
            $defs: { '#Entry': { properties: { project: build() } } }
        };
        assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
        document.properties.target = build({ isArray: true, default: ['Verra'] });
        assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }), /Field "target": remove the Repeatable Link/);
    });

    it('rejects a link from an embedded schema into part of a locked SentinelHUB field', () => {
        const source = { type: 'array', items: { $ref: '#Source' } };
        const target = { type: 'array', items: { $ref: '#Target' } };
        const image = build({ isRef: true, type: '#SentinelHUB', customType: 'sentinel', default: { layers: ['Layer'] } });
        const schema = { document: {
            properties: { section: { $ref: '#Section' } },
            $defs: {
                '#Section': {
                    properties: { source, target },
                    $comment: JSON.stringify({ arrayDependencies: [{
                        on: ['source'], field: ['target'], kind: 'array',
                        valueMappings: [{ source: ['layer'], target: ['image', 'layers'] }]
                    }] })
                },
                '#Source': { properties: { layer: { type: 'string' } } },
                '#Target': { properties: { image } }
            }
        } };
        assert.throws(() => SchemaHelper.validateReadOnlyDefaults(schema), /Field "section.target.image": remove the Repeatable Link/);
        assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document: schema.document.$defs['#Target'] }));
    });
});
