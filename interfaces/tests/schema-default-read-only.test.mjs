import assert from 'node:assert/strict';
import { SchemaHelper } from '../dist/helpers/schema-helper.js';
import { Schema } from '../dist/models/schema.js';
import { SCHEMA_FIELD_PROPERTIES } from '../dist/helpers/schema-field-properties.js';

const field = (extra = {}) => ({ name: 'project', description: 'Project', type: 'string',
    required: false, isArray: false, isRef: false,
    default: 'Verra', defaultReadOnly: true, ...extra });
const build = (extra) => SchemaHelper.buildField(field(extra), 'project', 'ctx');
const read = (prop) => SchemaHelper.parseField('project', prop, false, 'ctx');
const lock = (property) => ({ ...property, $comment: '{"defaultReadOnly":true}' });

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

    for (const value of [undefined, null, '']) {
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

    for (const [type, value] of [['number', 0], ['boolean', false]]) {
        it(`keeps the lock on a stored ${type} Default of ${value}`, () => {
            const property = lock({ type, default: value });
            const schema = { document: JSON.stringify({ properties: { project: property } }) };
            SchemaHelper.validateReadOnlyDefaults(schema);
            assert.equal(read(JSON.parse(schema.document).properties.project).defaultReadOnly, true);
            const rebuilt = build({ type, default: value });
            assert.equal(rebuilt.default, value);
            assert.equal(read(rebuilt).defaultReadOnly, true);
            const unlocked = build({ type, default: value, defaultReadOnly: false });
            assert.equal(Object.hasOwn(unlocked, 'default'), false);
            assert.equal(read(unlocked).defaultReadOnly, undefined);
        });
    }

    it('drops a lock on a generated credential subject identifier', () => {
        const property = { ...lock({ type: 'string', default: 'example' }),
            $comment: '{"defaultReadOnly":true,"advisoryText":"example"}' };
        SchemaHelper.validateReadOnlyDefaults({ document: { properties: { id: property } } });
        assert.deepEqual(JSON.parse(property.$comment), { advisoryText: 'example' });
    });

    for (const keyword of ['allOf', 'anyOf']) {
        it(`validates the first oneOf alternative in a root ${keyword} condition`, () => {
            const alternative = lock({ type: 'string', default: 'Verra' });
            const property = { oneOf: [alternative, { type: 'null' }] };
            const document = { properties: { gate: { type: 'string' } }, [keyword]: [{
                if: { properties: { gate: { const: 'open' } } },
                then: { properties: { country: property } },
            }] };
            assert.equal(SchemaHelper.hasDefaultReadOnlyComment(document), true);
            SchemaHelper.validateReadOnlyDefaults({ document });
            assert.equal(Schema.fromDocument(document).fields.find(field => field.name === 'country').defaultReadOnly, true);
            alternative.$comment = '{"defaultReadOnly":true,"isUpdatable":true}';
            assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }), /Field "country": remove Updatable field/);
            assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document, category: 'TAG' }),
                /Field "country": Read-only Default is only supported/);
        });

        it(`records standalone false branches separately from form fields in ${keyword}`, () => {
            const gate = { properties: { kind: { const: 'hidden' } }, required: ['kind'] };
            const properties = {
                kind: { type: 'string' },
                country: lock({ type: 'string', default: 'A' }),
                ordinary: { type: 'string', default: 'B' },
            };
            const forbidden = { properties: { country: false, ordinary: false } };
            const schema = Schema.fromDocument({ properties, [keyword]: [
                { if: gate, then: forbidden },
                { if: gate, else: forbidden },
                { if: gate, then: forbidden, else: { properties: { country: { type: 'string' } } } },
            ] });

            const [thenOnly, elseOnly, paired] = schema.conditions;
            assert.deepEqual(thenOnly.thenForbiddenDefaults, ['country']);
            assert.equal(thenOnly.elseForbiddenDefaults, undefined);
            assert.deepEqual(elseOnly.elseForbiddenDefaults, ['country']);
            assert.equal(elseOnly.thenForbiddenDefaults, undefined);
            assert.equal(paired.thenForbiddenDefaults, undefined);
            assert.deepEqual(thenOnly.thenFields, []);
            assert.deepEqual(elseOnly.elseFields, []);
            assert.deepEqual(paired.elseFields.map(field => field.name), ['country']);
        });

        it(`records a false branch for a locked field declared in another branch in ${keyword}`, () => {
            const schema = Schema.fromDocument({ properties: { kind: { type: 'string' }, hide: { type: 'boolean' } }, [keyword]: [
                { if: { properties: { kind: { const: 'open' } }, required: ['kind'] }, then: { properties: { answer: lock({ type: 'string', default: 'A' }) } } },
                { if: { properties: { hide: { const: true } }, required: ['hide'] }, then: { properties: { answer: false } } },
            ] });

            const [declares, forbids] = schema.conditions;
            assert.equal(declares.thenForbiddenDefaults, undefined);
            assert.deepEqual(forbids.thenForbiddenDefaults, ['answer']);
            assert.deepEqual(forbids.thenFields, []);
        });
    }

    it('takes lock settings from the declared field and ignores condition-only children', () => {
        const branch = () => ({
            if: { properties: { gate: { const: 'open' } } },
            then: { properties: { country: lock({ type: 'string', default: 'Verra' }) } }
        });
        const root = branch();
        const child = branch();
        const document = {
            properties: { gate: { type: 'string' }, country: { type: 'string' }, child: { $ref: '#Child' } },
            allOf: [root],
            $defs: { '#Child': { properties: { gate: { type: 'string' } }, anyOf: [child] } },
        };
        SchemaHelper.validateReadOnlyDefaults({ document });
        assert.deepEqual(JSON.parse(root.then.properties.country.$comment), {});
        assert.deepEqual(JSON.parse(child.then.properties.country.$comment), {});
    });

    it('rejects a condition that controls a named part of a locked object', () => {
        const document = {
            properties: { gate: { type: 'string' }, answer: lock({ type: 'object', default: { note: 'kept' } }) },
            allOf: [{
                if: { properties: { gate: { const: 'open' } } },
                else: { properties: { answer: { properties: { note: false } } } },
            }]
        };
        assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }),
            /Field "answer": remove the condition on its part "answer.note"/);
        delete document.properties.answer.$comment;
        assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
    });

    for (const [rules, goodValue, badValue] of [
        [{ type: 'string', format: 'email' }, 'valid@example.org', 'invalid'],
        [{ type: 'string', pattern: '^A' }, 'ABC', 'BA'],
        [{ type: 'string', enum: ['A', 'B'] }, 'A', 'C'],
        [{ type: 'boolean' }, false, 'false'],
    ]) {
        it(`checks a locked Default against ${JSON.stringify(rules)}`, () => {
            const property = lock({ ...rules, default: goodValue });
            const schema = { document: { properties: { project: property } } };
            SchemaHelper.validateReadOnlyDefaults(schema);
            property.default = badValue;
            assert.throws(() => SchemaHelper.validateReadOnlyDefaults(schema),
                /Field "project": the Read-only Default does not match the field's format/);
            delete property.$comment;
            assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults(schema));
        });
    }

    for (const [name, rule, value] of [
        ['Number', { type: 'number' }, '12.5'],
        ['Integer', { type: 'integer' }, '12'],
        ['list of Numbers', { type: 'array', items: { type: 'number' } }, ['1', '2']],
        ['DateTime', { type: 'string', format: 'date-time' }, '2026-11-29T14:30'],
        ['Time with a zone', { type: 'string', format: 'time' }, '14:30:00Z'],
        ['DateTime with seconds', { type: 'string', format: 'date-time' }, '2026-11-29T14:30:45Z'],
        ['API Number', { type: 'number' }, 12.5],
    ]) {
        it(`validates a locked ${name} Default without changing its stored value`, () => {
            const document = { properties: { answer: lock({ ...rule, default: value }) } };
            const original = structuredClone(document);
            assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
            assert.deepEqual(document, original);
        });
    }

    for (const [name, rule, value] of [
        ['Number', { type: 'number' }, 'abc'],
        ['Number list', { type: 'array', items: { type: 'number' } }, ['1', 'abc']],
        ['Time', { type: 'string', format: 'time' }, '14:30'],
    ]) {
        it(`names the field when a locked ${name} Default cannot meet the field rule`, () => {
            const answer = lock({ ...rule, default: value });
            const document = { properties: { answer } };
            const original = structuredClone(document);
            assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }),
                /Field "answer": the Read-only Default does not match the field's format/);
            assert.deepEqual(document, original);
            delete answer.$comment;
            assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
            assert.deepEqual(answer.default, value);
        });
    }

    it('validates a converted locked Number Default against a direct condition rule', () => {
        const answer = lock({ type: 'number', default: '12.5' });
        const branch = { enum: [12.5] };
        const document = {
            properties: { answer, kind: { type: 'string' } },
            allOf: [{
                if: { properties: { kind: { const: 'project' } } },
                then: { properties: { answer: branch } },
            }],
        };
        assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
        assert.equal(answer.default, '12.5');
        branch.enum = [12];
        assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }),
            /Field "answer": the Read-only Default does not match the field's rule in a condition/);
    });

    it('checks direct condition rules against the valid value chosen by the field rule', () => {
        const value = '2026-11-29T14:30:45Z';
        const when = lock({ type: 'string', format: 'date-time', default: value });
        const restriction = { const: value };
        const document = {
            properties: { when, kind: { type: 'string' } },
            allOf: [{
                if: { properties: { kind: { const: 'project' } } },
                then: { properties: { when: restriction } },
            }],
        };
        assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
        assert.equal(when.default, value);
        restriction.const = '2026-11-29T14:30:00.000Z';
        assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }),
            /Field "when": the Read-only Default does not match the field's rule in a condition/);
    });

    it('defers a reference in an array items rule to document validation', () => {
        const property = lock({
            type: 'array', items: { type: 'string', allOf: [{ $ref: '#/properties/allowed' }] },
            default: ['B'],
        });
        const schema = { document: { properties: { project: property, allowed: { enum: ['A'] } } } };
        assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults(schema));
        assert.equal(read(property).defaultReadOnly, true);
    });

    for (const keyword of ['allOf', 'anyOf']) {
        it(`checks the canonical Default against inline rules in both ${keyword} branches`, () => {
            const answer = lock({ type: 'string', default: 'A' });
            const thenAnswer = { enum: ['A', 'B'], default: 'B', $comment: '{"defaultReadOnly":true}' };
            const elseAnswer = { enum: ['B'] };
            const document = {
                properties: { answer, kind: { type: 'string' } },
                [keyword]: [{
                    if: { properties: { kind: { const: 'project' } } },
                    then: { properties: { answer: thenAnswer } },
                    else: { properties: { answer: elseAnswer } },
                }],
            };
            const error = /Field "answer": the Read-only Default does not match the field's rule in a condition/;
            assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }), error);
            elseAnswer.enum.push('A');
            assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
            assert.equal(SchemaHelper.parseField('answer', answer, true, '').default, 'A');
            assert.deepEqual(JSON.parse(thenAnswer.$comment), {});
        });
    }

    for (const [placement, place] of [
        ['root if/then', entry => entry],
        ['allOf inside a condition branch', entry => ({
            allOf: [{ if: entry.if, then: { allOf: [entry.then] } }],
        })],
    ]) {
        it(`defers the Default rule in a ${placement} to document validation`, () => {
            const answer = lock({ type: 'string', default: 'A' });
            const document = {
                properties: { answer, kind: { type: 'string', enum: ['other'] } },
                ...place({
                    if: { properties: { kind: { const: 'project' } }, required: ['kind'] },
                    then: { properties: { answer: { enum: ['B'] } } },
                }),
            };
            SchemaHelper.validateReadOnlyDefaults({ document });
            assert.equal(JSON.parse(answer.$comment).defaultReadOnly, true);
            assert.equal(answer.default, 'A');
        });
    }

    it('checks branch rules in a referenced child schema and names the full field path', () => {
        const answer = lock({ type: 'string', default: 'A' });
        const child = {
            properties: { answer, kind: { type: 'string' } },
            allOf: [{
                if: { properties: { kind: { const: 'project' } } },
                then: { properties: { answer: { enum: ['B'] } } },
            }],
        };
        const document = {
            properties: { child: { $ref: '#Child' } },
            $defs: { '#Child': child },
        };
        assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }),
            /Field "child.answer": the Read-only Default does not match the field's rule in a condition/);
        delete answer.$comment;
        assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
    });

    it('does not use a hidden branch marker as a restriction on the Default', () => {
        const document = {
            properties: { answer: lock({ type: 'string', default: 'A' }), kind: { type: 'string' } },
            allOf: [{
                if: { properties: { kind: { const: 'project' } } },
                then: { properties: { answer: { enum: ['A'] } } },
                else: { properties: { answer: false } },
            }],
        };
        assert.doesNotThrow(() => SchemaHelper.validateReadOnlyDefaults({ document }));
    });

    for (const flag of [undefined, false, 'true', 1]) {
        it(`does not enable a flag other than true: ${JSON.stringify(flag)}`, () => {
            const property = build({ defaultReadOnly: flag });
            assert.equal(Object.hasOwn(JSON.parse(property.$comment), 'defaultReadOnly'), false);
            assert.equal(read({ ...property, $comment: JSON.stringify({ defaultReadOnly: flag }) }).defaultReadOnly, undefined);
        });
    }

    it('does not write locks on references or unsupported field types', () => {
        for (const customType of ['subSchema', 'geo', 'sentinel']) {
            const prop = build({ isRef: true, type: '#Spatial', customType, default: { type: 'Point', coordinates: [1, 2] } });
            assert.equal(read(prop).defaultReadOnly, undefined);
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

    it('reads old and malformed metadata with the flag off', () => {
        for (const $comment of [undefined, '{bad', '{"hidden":true}']) {
            assert.equal(read({ type: 'string', default: 'A', $comment }).defaultReadOnly, undefined);
        }
    });

    it('keeps the empty list Default without the flag in JSON Schema', () => {
        const property = build({ isArray: true, default: [] });
        assert.deepEqual(property.default, []);
        assert.equal(JSON.parse(property.$comment).defaultReadOnly, undefined);
        assert.equal(read({ ...property, $comment: '{"defaultReadOnly":true}' }).defaultReadOnly, undefined);
    });

    it('drops a flag on an empty list in a raw schema and keeps its other metadata', () => {
        const property = { type: 'array', items: { type: 'string' }, default: [], $comment: '{"hidden":true,"defaultReadOnly":true}' };
        const schema = { category: 'POLICY', document: { properties: { project: property } } };
        SchemaHelper.validateReadOnlyDefaults(schema);
        assert.deepEqual(property.default, []);
        assert.deepEqual(JSON.parse(property.$comment), { hidden: true });
    });

    for (const value of [undefined, null, '', []]) {
        it(`drops the Table lock for an empty Default of ${JSON.stringify(value)}`, () => {
            const table = {
                type: 'string', $comment: '{"customType":"table","defaultReadOnly":true}',
                ...(value === undefined ? {} : { default: value }),
            };
            SchemaHelper.validateReadOnlyDefaults({ document: { properties: { table } } });
            assert.deepEqual(JSON.parse(table.$comment), { customType: 'table' });
            assert.equal(Object.hasOwn(table, 'default'), value !== undefined);
            assert.deepEqual(table.default, value);
        });
    }

    it('rejects a Table lock with a nonempty Default and names the field', () => {
        const table = { type: 'string', default: 'sample', $comment: '{"customType":"table","defaultReadOnly":true}' };
        assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document: { properties: { table } } }),
            /Field "table": Read-only Default is not supported for this field type/);
    });

    for (const category of ['TAG', 'SYSTEM']) {
        for (const value of [undefined, '', []]) {
            it(`drops a flag without a Default ${JSON.stringify(value)} in a ${category} schema`, () => {
                const property = { type: value ? 'array' : 'string', ...(value ? { items: { type: 'string' } } : {}),
                    ...(value === undefined ? {} : { default: value }), $comment: '{"hidden":true,"defaultReadOnly":true}' };
                const schema = { category, document: { properties: { project: property } } };
                SchemaHelper.validateReadOnlyDefaults(schema);
                assert.deepEqual(JSON.parse(property.$comment), { hidden: true });
            });
        }

        it(`still rejects a flag with a Default in a ${category} schema`, () => {
            const property = { type: 'string', default: 'Verra', $comment: '{"defaultReadOnly":true}' };
            assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ category, document: { properties: { project: property } } }),
                /only supported in policy, module, tool and template schemas/);
        });
    }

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

    it('rejects a link from an embedded schema into part of a locked object field', () => {
        const source = { type: 'array', items: { $ref: '#Source' } };
        const target = { type: 'array', items: { $ref: '#Target' } };
        const image = { type: 'object', default: { layers: ['Layer'] }, $comment: '{"defaultReadOnly":true}' };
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
