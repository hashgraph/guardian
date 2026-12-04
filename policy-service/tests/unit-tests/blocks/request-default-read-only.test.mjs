import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import Ajv from 'ajv';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { Schema } from '@guardian/interfaces';
import { RequestVcDocumentBlock } from '../../../dist/policy-engine/blocks/request-vc-document-block.js';
import { RequestVcDocumentBlockAddon } from '../../../dist/policy-engine/blocks/request-vc-document-block-addon.js';
import { PolicyUtils } from '../../../dist/policy-engine/helpers/utils.js';
import { RecordActionStep } from '../../../dist/policy-engine/record-action-step.js';
import { makeBlock, makeUser, restoreHarness } from './_block-exec-harness.mjs';
import { nestedDefaultCases } from './_read-only-default-fixtures.mjs';

async function prepare(schema, document, mode, discovery = false) {
    const { block } = makeBlock(RequestVcDocumentBlock);
    block._schema = schema;
    if (mode === 'addon') {
        block.onAddonEvent = async (_user, _tag, _ref, callback) => callback(null);
        const { block: addon } = makeBlock(RequestVcDocumentBlockAddon, { parent: block });
        addon._schema = schema;
        const stop = new Error('preset check reached');
        let result;
        addon.checkPreset = async (_ref, prepared) => {
            result = prepared;
            throw stop;
        };
        await assert.rejects(() => addon.setData(makeUser(), { document }, null, undefined), error => error === stop);
        return { document: result };
    }
    const step = mode === 'preview' ? new RecordActionStep(() => {}, 0, true, true, undefined, true) : undefined;
    const result = await block.prepareDocument({ document, previewFields: discovery }, step);
    return { document: result, source: step?.getPreviewSource() };
}

const country = { name: 'country', type: 'string', default: 'Verra', defaultReadOnly: true };
const formula = (name, expression) => ({ name, type: 'number', autocalculate: true, expression });
const condition = (field, fieldValue, target = country) => ({
    ifCondition: { field, fieldValue }, thenFields: [target], elseFields: []
});
const lockedNumber = { name: 'amount', type: 'number', default: '12.5', defaultReadOnly: true };
const number = { name: 'amount', type: 'number' };
const list = (name, fields, conditions = []) => ({ name, type: '#Row', isRef: true, isArray: true, fields, conditions });
const link = (on, field, source = ['amount'], target = ['amount']) => ({
    on: [on], field: [field], kind: 'array', valueMappings: [{ source, target }]
});
const linkedSchema = (fields, arrayDependencies, conditions = []) =>
    ({ iri: '#Defaults', fields, arrayDependencies, conditions });

describe('@unit Request blocks read-only defaults', () => {
    after(() => restoreHarness());

    it('enforces defaults only in submitted sections and submitted rows', () => {
        const fields = [{ name: 'section', isRef: true, fields: [country] }, list('rows', [country])];
        const inheritedSection = Object.freeze({});
        const inheritedRow = Object.freeze({});
        const document = Object.create({ section: inheritedSection });
        document.rows = [, {}];
        Object.setPrototypeOf(document.rows, Object.assign(Object.create(Array.prototype), { 0: inheritedRow }));

        const defaults = PolicyUtils.setReadOnlyDefaultFields(fields, document);
        defaults.finish();

        assert.equal(defaults.isLockedField(inheritedSection, 'country'), false);
        assert.equal(defaults.isLockedField(inheritedRow, 'country'), false);
        assert.equal(Object.hasOwn(document, 'section'), false);
        assert.equal(Object.hasOwn(document.rows, 0), false);
        assert.deepEqual(inheritedSection, {});
        assert.deepEqual(inheritedRow, {});
        assert.deepEqual(document.rows[1], { country: 'Verra' });
    });

    it('writes locked fields as own data in both the document and the preview', () => {
        const inherited = Object.freeze({ country: 'inherited' });
        const document = Object.create(inherited);
        const source = Object.create(inherited);

        PolicyUtils.setReadOnlyDefaultFields([country], document).finish(source);

        for (const result of [document, source]) {
            assert.deepEqual({ ...result }, { country: 'Verra' });
            assert.equal(Object.getPrototypeOf(result), inherited);
        }
    });

    it('creates missing preview containers only when discovery is requested', () => {
        const fields = [list('rows', [country])];
        const document = { rows: [{}, {}] };
        const inheritedRows = [{}, {}];
        const source = Object.create({ rows: inheritedRows });
        const defaults = PolicyUtils.setReadOnlyDefaultFields(fields, document);

        defaults.finish(source);
        assert.equal(Object.hasOwn(source, 'rows'), false);
        assert.deepEqual(inheritedRows, [{}, {}]);

        defaults.finish(source, true);
        assert.deepEqual({ ...source }, { rows: [{ country: 'Verra' }, { country: 'Verra' }] });
        assert.deepEqual(inheritedRows, [{}, {}]);
    });

    it('creates preview placeholders in an own section when the section name is inherited', async () => {
        const inherited = Object.freeze({ amount: 99 });
        const schema = { fields: [{ name: 'section', isRef: true, fields: [
            lockedNumber, { name: 'note', type: 'string' }, formula('total', 'this.amount * 2')
        ] }] };
        const { document, source } = await prepare(schema, Object.create({ section: inherited }), 'preview', true);
        assert.equal(Object.hasOwn(document, 'section'), true);
        assert.deepEqual(document.section, { amount: 12.5, note: '', total: 25 });
        assert.deepEqual(source.document.section, { amount: 12.5 });
        assert.deepEqual(inherited, { amount: 99 });
    });

    it('compacts empty preview rows without copying an inherited row into the document', async () => {
        const schema = { fields: [list('rows', [lockedNumber, formula('total', 'this.amount * 2')])] };
        const rows = [null, , { amount: 1 }];
        const inherited = { note: '' };
        Object.setPrototypeOf(rows, Object.assign(Object.create(Array.prototype), { 1: inherited }));
        const { document, source } = await prepare(schema, { rows }, 'preview');
        assert.deepEqual([...document.rows], [{ amount: 12.5, total: 25 }]);
        assert.deepEqual(source.document.rows, [{ amount: 12.5 }]);
        assert.deepEqual(inherited, { note: '' });
    });

    const examples = nestedDefaultCases();
    for (const mode of ['request', 'addon', 'preview']) {
        it(`${mode}: calculates submitted rows and owns the result when a field name is inherited`, async () => {
            const rowFields = [lockedNumber, formula('total', 'this.amount * 2')];
            const schema = { fields: [
                { name: 'section', isRef: true, fields: rowFields },
                list('rows', rowFields),
                formula('summary', '3')
            ] };
            const inheritedSection = Object.freeze({ amount: 99 });
            const inheritedRow = Object.freeze({ amount: 77 });
            const input = Object.create(Object.freeze({ section: inheritedSection, summary: 100 }));
            input.rows = [, { amount: 1 }];
            Object.setPrototypeOf(input.rows, Object.assign(Object.create(Array.prototype), { 0: inheritedRow }));

            const { document } = await prepare(schema, input, mode);

            assert.equal(Object.hasOwn(document, 'section'), false);
            assert.equal(Object.hasOwn(document, 'summary'), true);
            assert.equal(document.summary, 3);
            assert.deepEqual(document.rows.at(-1), { amount: 12.5, total: 25 });
            assert.equal(Object.hasOwn(inheritedRow, 'total'), false);
            assert.equal(Object.hasOwn(inheritedSection, 'total'), false);
        });

        it(`${mode}: reapplies a locked value in a sealed section without changing its descriptor`, async () => {
            const schema = { fields: [
                { name: 'section', isRef: true, fields: [lockedNumber] },
                formula('total', '(Object.seal(this.section).amount = 7)')
            ] };
            const { document } = await prepare(schema, { section: { amount: 1 } }, mode);
            assert.equal(document.total, 7);
            assert.deepEqual(Object.getOwnPropertyDescriptor(document.section, 'amount'), {
                value: 12.5, writable: true, enumerable: true, configurable: false
            });
        });

        for (const [keyword, forbiddenBranch, paired] of [
            ['allOf', 'then', false],
            ['anyOf', 'else', false],
            ['allOf', 'then', true],
        ]) {
            it(`${mode}: applies a locked Default only outside a false ${keyword} ${forbiddenBranch} rule${paired ? ' with a paired branch' : ''}`, async () => {
                const gate = { properties: { kind: { const: 'hidden' } }, required: ['kind'] };
                const rule = { if: gate, [forbiddenBranch]: { properties: { country: false, ordinary: false } } };
                if (paired) {
                    rule.else = { properties: { country: { type: 'string' } } };
                }

                for (const locked of [false, true]) {
                    const raw = {
                        type: 'object',
                        properties: {
                            kind: { type: 'string' },
                            country: { type: 'string', default: 'Verra', ...(locked && { $comment: '{"defaultReadOnly":true}' }) },
                            ordinary: { type: 'string', default: 'ordinary' },
                        },
                        [keyword]: [rule],
                    };
                    const schema = Schema.fromDocument(raw);
                    const validate = new Ajv({ strict: false }).compile(raw);
                    for (const kind of ['hidden', 'open']) {
                        const forbidden = (kind === 'hidden') === (forbiddenBranch === 'then');
                        const { document, source } = await prepare(schema, { kind }, mode);
                        const expected = { kind, ...(locked && !forbidden && { country: 'Verra' }) };
                        assert.deepEqual(document, expected);
                        assert.equal(validate(document), true, JSON.stringify(validate.errors));
                        if (mode === 'preview') {
                            assert.deepEqual(source.document, expected);
                            assert.deepEqual(source.unavailable, forbidden && (locked || paired) ? ['country'] : []);
                        }
                    }
                }
            });
        }

        it(`${mode}: omits a locked Default declared in one branch when another branch forbids it`, async () => {
            for (const locked of [false, true]) {
                const raw = {
                    type: 'object',
                    properties: { kind: { type: 'string' }, hide: { type: 'boolean' } },
                    allOf: [
                        {
                            if: { properties: { kind: { const: 'open' } }, required: ['kind'] },
                            then: { properties: { answer: { type: 'string', default: 'A', ...(locked && { $comment: '{"defaultReadOnly":true}' }) } } }
                        },
                        {
                            if: { properties: { hide: { const: true } }, required: ['hide'] },
                            then: { properties: { answer: false } }
                        }
                    ]
                };
                const schema = Schema.fromDocument(raw);
                const validate = new Ajv({ strict: false }).compile(raw);
                for (const hide of [true, false]) {
                    const { document } = await prepare(schema, { kind: 'open', hide }, mode);
                    const expected = { kind: 'open', hide, ...(locked && !hide && { answer: 'A' }) };
                    assert.deepEqual(document, expected);
                    assert.equal(validate(document), true, JSON.stringify(validate.errors));
                }
            }
        });

        it(`${mode}: applies a locked Default only in allowed rows of an embedded schema`, async () => {
            const raw = {
                type: 'object',
                properties: { rows: { type: 'array', items: { $ref: '#Row' } } },
                $defs: {
                    '#Row': {
                        $id: '#Row',
                        type: 'object',
                        properties: {
                            kind: { type: 'string' },
                            country: { type: 'string', default: 'Verra', $comment: '{"defaultReadOnly":true}' },
                        },
                        allOf: [{
                            if: { properties: { kind: { const: 'open' } }, required: ['kind'] },
                            else: { properties: { country: false } },
                        }],
                    },
                },
            };
            const schema = Schema.fromDocument(raw);
            const validate = new Ajv({ strict: false }).compile(raw);
            const prepared = await prepare(schema, { rows: [{ kind: 'hidden' }, { kind: 'open' }] }, mode);
            const expected = { rows: [{ kind: 'hidden' }, { kind: 'open', country: 'Verra' }] };
            assert.deepEqual(prepared.document, expected);
            assert.equal(validate(prepared.document), true, JSON.stringify(validate.errors));
            if (mode === 'preview') {
                assert.deepEqual(prepared.source.document, expected);
                assert.deepEqual(prepared.source.unavailable, ['rows.0.country']);
            }
        });

        for (const { name, schema, active, flagged, value, forbidsInactive, create, validate } of examples) {
            for (const kind of ['project', 'other']) {
                for (const incoming of [undefined, 'ABC']) {
                    it(`${mode}: ${name}, input ${kind}, ${incoming ?? 'missing'}`, async () => {
                        const prepared = await prepare(schema, create(kind, incoming), mode);
                        const expected = flagged && active(kind) ? 'Verra' : incoming;
                        assert.equal(value(prepared.document), expected);
                        const forbidden = forbidsInactive && !active(kind) && incoming !== undefined;
                        assert.equal(validate(prepared.document), !forbidden, JSON.stringify(validate.errors));
                        if (name === 'parent target in repeated entries') {
                            assert.equal(prepared.document.items[1].country, expected);
                        }
                    });
                }
            }
        }

        it(`${mode}: keeps separate branches for different rows in the same list`, async () => {
            const example = examples.find(item => item.name === 'local condition in repeated entries');
            const input = example.create('project', undefined);
            input.items.push({ ...input.items[0], kind: 'other' });
            const { document } = await prepare(example.schema, input, mode);
            assert.equal(document.items[0].country, 'Verra');
            assert.equal(document.items[1].country, undefined);
            assert.equal(example.validate(document), true, JSON.stringify(example.validate.errors));
        });

        it(`${mode}: leaves an absent parent object absent`, async () => {
            const schema = { iri: '#Defaults', fields: [{ name: 'section', isRef: true, fields: [country] }] };
            assert.deepEqual((await prepare(schema, {}, mode)).document, {});
        });

        it(`${mode}: follows a chain of conditions triggered by locked values`, async () => {
            const first = { ...country, name: 'first', default: 'yes' };
            const second = { ...country, name: 'second', default: 'yes' };
            const schema = { iri: '#Defaults', fields: [first, second, country], conditions: [
                condition(first, 'yes', second), condition(second, 'yes')
            ] };
            assert.deepEqual((await prepare(schema, {}, mode)).document, { first: 'yes', second: 'yes', country: 'Verra' });
        });

        it(`${mode}: preserves ordinary input and calculates an ordinary formula once`, async () => {
            const count = formula('count', '((this.calls = (this.calls || 0) + 1), this.calls)');
            const schema = { iri: '#Defaults', fields: [{ name: 'country', type: 'string', default: 'ordinary' }, count] };
            const prepared = await prepare(schema, { country: 'ABC', calls: 0 }, mode);
            assert.deepEqual(prepared.document, { country: 'ABC', count: 1, calls: 1 });
            if (mode === 'preview') {
                assert.deepEqual(prepared.source.document, { country: 'ABC', calls: 0 });
            }
        });

        it(`${mode}: converts locked Defaults before calculations and keeps ordinary input`, async () => {
            const amount = { name: 'amount', type: 'number', default: '12.5', defaultReadOnly: true };
            const rates = { name: 'rates', type: 'number', isArray: true, default: ['1', '2'], defaultReadOnly: true };
            const recordedAt = { name: 'recordedAt', type: 'string', format: 'date-time',
                default: '2026-11-29T14:30', defaultReadOnly: true };
            const ordinary = { name: 'ordinary', type: 'number', default: '6' };
            const total = formula('total', 'this.amount + this.rates[0] + this.rates[1]');
            const schema = { iri: '#Defaults', fields: [amount, rates, recordedAt, ordinary, total] };
            const expected = {
                amount: 12.5, rates: [1, 2], recordedAt: new Date(2026, 10, 29, 14, 30).toISOString(), ordinary: '5',
            };
            const prepared = await prepare(schema, { amount: 99, rates: [99], ordinary: '5' }, mode);
            assert.deepEqual(prepared.document, { ...expected, total: 15.5 });
            if (mode === 'preview') {
                assert.deepEqual(prepared.source.document, expected);
            }
            assert.equal(amount.default, '12.5');
            assert.deepEqual(rates.default, ['1', '2']);
            assert.equal(recordedAt.default, '2026-11-29T14:30');
        });

        it(`${mode}: gives the source and target of a Repeatable Link the same converted Number`, async () => {
            const schema = new Schema({ uuid: 'linked', iri: '#linked', document: {
                $id: '#linked', type: 'object',
                $comment: JSON.stringify({ arrayDependencies: [link('sources', 'targets')] }),
                properties: {
                    sources: { type: 'array', items: { $ref: '#Source' } },
                    targets: { type: 'array', items: { $ref: '#Target' } },
                    total: { type: 'number', $comment: JSON.stringify({
                        autocalculate: true, expression: 'this.sources[0].amount + this.targets[0].amount',
                    }) },
                },
                $defs: {
                    '#Source': { type: 'object', properties: { amount: {
                        type: 'number', default: '12.5', $comment: '{"defaultReadOnly":true}',
                    } } },
                    '#Target': { type: 'object', properties: { amount: { type: 'number' } } },
                },
            } });
            const input = { sources: [{ amount: '12.5' }], targets: [{ amount: '12.5' }] };
            const expected = { sources: [{ amount: 12.5 }], targets: [{ amount: 12.5 }] };
            const prepared = await prepare(schema, input, mode);
            assert.deepEqual(prepared.document, { ...expected, total: 25 });
            if (mode === 'preview') {
                assert.deepEqual(prepared.source.document, expected);
            }
        });

        it(`${mode}: keeps valid Time and DateTime strings in both Repeatable Link fields`, async () => {
            const at = { name: 'at', type: 'string', format: 'time' };
            const when = { name: 'when', type: 'string', format: 'date-time' };
            const expected = { at: '14:30:00Z', when: '2026-11-29T14:30:45Z' };
            const fields = [
                list('sources', [
                    { ...at, default: expected.at, defaultReadOnly: true },
                    { ...when, default: expected.when, defaultReadOnly: true },
                ]),
                list('targets', [at, when]),
            ];
            const dependency = link('sources', 'targets', ['at'], ['at']);
            dependency.valueMappings.push({ source: ['when'], target: ['when'] });
            const input = { sources: [{}], targets: [{ at: '14:30:00', when: '2026-11-29T14:30' }] };
            const prepared = await prepare(linkedSchema(fields, [dependency]), input, mode);
            assert.deepEqual(prepared.document, { sources: [expected], targets: [expected] });
            if (mode === 'preview') {
                assert.deepEqual(prepared.source.document, prepared.document);
            }
        });

        it(`${mode}: keeps a branch open when its locked DateTime condition includes seconds`, async () => {
            const timestamp = '2026-11-29T14:30:45.000Z';
            const schema = new Schema({ uuid: 'timestamps', iri: '#timestamps', document: {
                $id: '#timestamps', type: 'object',
                properties: {
                    when: { type: 'string', format: 'date-time', default: timestamp, $comment: '{"defaultReadOnly":true}' },
                    extra: { type: 'string', default: 'visible', $comment: '{"defaultReadOnly":true}' },
                },
                allOf: [{
                    if: { properties: { when: { const: timestamp } }, required: ['when'] },
                    then: { properties: { extra: { type: 'string' } } },
                    else: { properties: { extra: false } },
                }],
            } });
            const prepared = await prepare(schema, { when: timestamp }, mode);
            assert.deepEqual(prepared.document, { when: timestamp, extra: 'visible' });
            if (mode === 'preview') {
                assert.deepEqual(prepared.source.document, prepared.document);
            }
        });

        it(`${mode}: uses the locked Default while keeping a Table ready for calculation`, async () => {
            const getGridFile = DatabaseServer.getGridFile;
            const reads = [];
            DatabaseServer.getGridFile = async fileId => {
                reads.push(fileId);
                return { buffer: Buffer.from('Value\n1\n') };
            };
            try {
                const table = '{"type":"table","fileId":"fixture"}';
                const rowCount = formula('rowCount', '(this.gate.rows?.length ?? 0)');
                const total = formula('total', '(this.price ?? 0) * 2');
                for (const { input, locked, supplied, amount, expectedTotal } of [
                    { input: table, locked: true, supplied: 3, amount: 10, expectedTotal: 20 },
                    { input: table, locked: true, supplied: undefined, amount: 10, expectedTotal: 20 },
                    { input: table, locked: false, supplied: 3, amount: 3, expectedTotal: 6 },
                    { input: table, locked: false, supplied: undefined, amount: undefined, expectedTotal: 0 },
                    { input: 'open', locked: true, supplied: 3, amount: 10, expectedTotal: 20 },
                ]) {
                    const gate = { name: 'gate', type: 'string', ...(input === table ? { customType: 'table' } : {}) };
                    const price = { name: 'price', type: 'number', default: 10, defaultReadOnly: locked };
                    const schema = { iri: '#Prices', fields: [gate, price, rowCount, total], conditions: [condition(gate, input, price)] };
                    const submitted = { gate: input, ...(supplied === undefined ? {} : { price: supplied }) };
                    const result = await prepare(schema, submitted, mode);
                    assert.deepEqual(result.document, {
                        gate: input, ...(amount === undefined ? {} : { price: amount }),
                        rowCount: input === table ? 1 : 0, total: expectedTotal,
                    });
                    if (mode === 'preview' && locked) {
                        assert.deepEqual(result.source.document, { gate: input, price: amount });
                        assert.deepEqual(result.source.unavailable, []);
                    }
                }
                assert.deepEqual(reads, Array(4).fill('fixture'));
            } finally {
                DatabaseServer.getGridFile = getGridFile;
            }
        });

        for (const [choice, expectedTotal] of [['open', 20], ['closed', 0]]) {
            it(`${mode}: formulas use the locked Default only after the calculated gate opens (${choice})`, async () => {
                const gate = { ...formula('gate', 'this.choice'), type: 'string' };
                const price = { name: 'price', type: 'number', default: 10, defaultReadOnly: true };
                const total = formula('total', '(this.price ?? 0) * 2');
                const count = formula('count', '((this.calls = this.calls + 1), this.calls)');
                const schema = { iri: '#Prices', fields: [gate, price, total, count], conditions: [condition(gate, 'open', price)] };
                for (const submittedGate of [undefined, 'open', 'closed']) {
                    for (const submittedPrice of [undefined, 3]) {
                        const input = { choice, calls: 0 };
                        if (submittedGate !== undefined) { input.gate = submittedGate; }
                        if (submittedPrice !== undefined) { input.price = submittedPrice; }
                        const { document } = await prepare(schema, input, mode);
                        assert.deepEqual(document, {
                            choice, calls: 1, count: 1, gate: choice,
                            total: choice === 'closed' && submittedPrice !== undefined ? submittedPrice * 2 : expectedTotal,
                            ...(choice === 'open' ? { price: 10 }
                                : submittedPrice !== undefined ? { price: submittedPrice } : {})
                        });
                    }
                }
            });
        }

        for (const incoming of [undefined, 2]) {
            it(`${mode}: opens the branch on the calculated value when the API sends ${incoming ?? 'nothing'}`, async () => {
                const kind = formula('kind', '1');
                const count = formula('count', '((this.calls = (this.calls || 0) + 1), this.calls)');
                const schema = { iri: '#Defaults', fields: [kind, count, country], conditions: [condition(kind, 1)] };
                const input = incoming === undefined ? { calls: 0 } : { kind: incoming, country: 'ABC', calls: 0 };
                const prepared = await prepare(schema, input, mode);
                assert.deepEqual(prepared.document, { kind: 1, calls: 1, count: 1, country: 'Verra' });
                if (mode === 'preview') {
                    assert.equal(prepared.source.document.country, 'Verra');
                    assert.equal(prepared.source.document.kind, incoming);
                    assert.ok(prepared.source.unavailable.includes('country'));
                }
            });
        }

        for (const incoming of [undefined, 'ABC']) {
            it(`${mode}: restores the submission for a branch closed by calculation, input ${incoming ?? 'missing'}`, async () => {
                const kind = formula('kind', '2');
                const schema = { iri: '#Defaults', fields: [kind, country], conditions: [condition(kind, 1)] };
                const input = incoming === undefined ? { kind: 1 } : { kind: 1, country: incoming };
                const prepared = await prepare(schema, input, mode);
                assert.deepEqual(prepared.document, incoming === undefined ? { kind: 2 } : { kind: 2, country: incoming });
                if (mode === 'preview') {
                    assert.equal(prepared.source.document.country, incoming);
                }
            });
        }

        it(`${mode}: limits a circular formula and locked field to one calculation`, async () => {
            const kind = formula('kind', 'this.country === undefined ? 1 : 0');
            const schema = { iri: '#Defaults', fields: [kind, country], conditions: [condition(kind, 1)] };
            const prepared = await prepare(schema, {}, mode);
            assert.deepEqual(prepared.document, { kind: 1, country: 'Verra' });
        });

        it(`${mode}: uses the enforced Default in a formula and fills every existing list row`, async () => {
            const item = { name: 'items', isRef: true, isArray: true, fields: [country] };
            const count = formula('count', 'this.items.filter(row => row.country === "Verra").length');
            const schema = { iri: '#Defaults', fields: [item, count] };
            const prepared = await prepare(schema, { items: [{}, { country: 'from link' }] }, mode);
            assert.deepEqual(prepared.document, { items: [{ country: 'Verra' }, { country: 'Verra' }], count: 2 });
        });

        it(`${mode}: does not hydrate a table-shaped value sent to a locked field`, async () => {
            const kind = formula('kind', '1');
            const schema = { iri: '#Defaults', fields: [kind, country], conditions: [condition(kind, 1)] };
            const input = { kind: 2, country: '{"type":"table","fileId":"unused"}' };
            const prepared = await prepare(schema, input, mode);
            assert.deepEqual(prepared.document, { kind: 1, country: 'Verra' });
        });

        it(`${mode}: treats a table-shaped locked text Default as text`, async () => {
            const value = '{"type":"table","fileId":"unused"}';
            const field = { ...country, default: value };
            const label = formula('label', 'typeof this.country');
            const { document } = await prepare({ iri: '#Defaults', fields: [field, label] }, {}, mode);
            assert.deepEqual(document, { country: value, label: 'string' });
        });
    }

    it('follows a Repeatable Link chain regardless of declaration order', async () => {
        const fields = [list('sources', [lockedNumber]), list('copies', [number]), list('reports', [number])];
        const links = [link('copies', 'reports'), link('sources', 'copies')];
        const input = { sources: [{}], copies: [{ amount: 'first' }], reports: [{ amount: 'second' }] };
        const prepared = await prepare(linkedSchema(fields, links), input, 'request');
        assert.deepEqual(prepared.document, { sources: [{ amount: 12.5 }], copies: [{ amount: 12.5 }],
            reports: [{ amount: 12.5 }] });
    });

    it('keeps the locked value when a submitted schema has a cyclic mapping', async () => {
        const fields = [list('sources', [lockedNumber]), list('targets', [number])];
        const links = [link('targets', 'sources'), link('sources', 'targets')];
        const prepared = await prepare(linkedSchema(fields, links), { sources: [{}], targets: [{}] }, 'request');
        assert.deepEqual(prepared.document, { sources: [{ amount: 12.5 }], targets: [{ amount: 12.5 }] });
    });

    it('reads a Repeatable Link declared within an embedded schema', async () => {
        const fields = [{ name: 'section', isRef: true, fields: [
            list('sources', [lockedNumber]), list('targets', [number]),
        ] }];
        const schema = {
            ...linkedSchema(fields, []),
            document: {
                properties: { section: { $ref: '#Section' } },
                $defs: { '#Section': { $comment: JSON.stringify({ arrayDependencies: [link('sources', 'targets')] }) } },
            },
        };
        const input = { section: { sources: [{}], targets: [{ amount: '12.5' }] } };
        const prepared = await prepare(schema, input, 'request');
        assert.deepEqual(prepared.document, { section: { sources: [{ amount: 12.5 }], targets: [{ amount: 12.5 }] } });
    });

    it('uses the declared field rule when selecting a locked Default in a cloned sub-schema', async () => {
        const schema = new Schema({ uuid: 'alternatives', iri: '#alternatives', document: {
            $id: '#alternatives', type: 'object',
            properties: { rows: { type: 'array', items: { $ref: '#Row' } } },
            $defs: {
                '#Row': { type: 'object', properties: { amount: { oneOf: [
                    { type: 'number', default: '012.5', $comment: '{"defaultReadOnly":true}' },
                    { type: 'string', pattern: '^0' },
                ] } } },
            },
        } });
        const prepared = await prepare(schema, { rows: [{}] }, 'request');
        assert.deepEqual(prepared.document, { rows: [{ amount: '012.5' }] });
    });

    it('uses only the mapped locked source in a link with ordinary mappings', async () => {
        const note = { name: 'note', type: 'string' };
        const fields = [list('sources', [lockedNumber, note]), list('targets', [number, note])];
        const dependency = link('sources', 'targets');
        dependency.valueMappings.push({ source: ['note'], target: ['note'] });
        const input = { sources: [{ note: 'source' }], targets: [{ amount: '12.5', note: 'submitted' }] };
        const prepared = await prepare(linkedSchema(fields, [dependency]), input, 'request');
        assert.deepEqual(prepared.document, { sources: [{ amount: 12.5, note: 'source' }],
            targets: [{ amount: 12.5, note: 'submitted' }] });
    });

    it('keeps a count-only link and an ordinary linked source unchanged', async () => {
        const fields = [list('sources', [lockedNumber]), list('copies', [number]), list('ordinary', [number]),
            list('targets', [number])];
        const dependencies = [{ on: ['sources'], field: ['copies'], kind: 'array' }, link('ordinary', 'targets')];
        const input = { sources: [{}], copies: [{ amount: 4 }], ordinary: [{ amount: 7 }], targets: [{ amount: 9 }] };
        const prepared = await prepare(linkedSchema(fields, dependencies), input, 'request');
        assert.deepEqual(prepared.document, { sources: [{ amount: 12.5 }], copies: [{ amount: 4 }],
            ordinary: [{ amount: 7 }], targets: [{ amount: 9 }] });
    });

    it('copies only to existing target rows and does not create a missing nested parent', async () => {
        const section = { name: 'entry', isRef: true, fields: [number] };
        const fields = [list('sources', [lockedNumber]), list('targets', [section])];
        const dependencies = [link('sources', 'targets', ['amount'], ['entry', 'amount'])];
        const input = { sources: [{}, {}, {}], targets: [{ entry: {} }, {}] };
        const prepared = await prepare(linkedSchema(fields, dependencies), input, 'request');
        assert.deepEqual(prepared.document, { sources: [{ amount: 12.5 }, { amount: 12.5 }, { amount: 12.5 }],
            targets: [{ entry: { amount: 12.5 } }, {}] });
    });

    it('copies the same server-local DateTime and clones a mapped list', async () => {
        const date = { name: 'recordedAt', type: 'string', format: 'date-time' };
        const rates = { name: 'rates', type: 'integer', isArray: true };
        const fields = [
            list('sources', [
                { ...date, default: '2026-11-29T14:30', defaultReadOnly: true },
                { ...rates, default: ['1', '2'], defaultReadOnly: true },
            ]),
            list('targets', [date, rates]),
        ];
        const dependency = link('sources', 'targets', ['recordedAt'], ['recordedAt']);
        dependency.valueMappings.push({ source: ['rates'], target: ['rates'] });
        const input = { sources: [{}], targets: [{ recordedAt: '2026-11-29T09:30:00.000Z', rates: ['1', '2'] }] };
        const prepared = await prepare(linkedSchema(fields, [dependency]), input, 'preview');
        const values = { recordedAt: new Date(2026, 10, 29, 14, 30).toISOString(), rates: [1, 2] };
        assert.deepEqual(prepared.document, { sources: [values], targets: [values] });
        assert.deepEqual(prepared.source.document, prepared.document);
        assert.notEqual(prepared.document.sources[0].rates, prepared.document.targets[0].rates);
        assert.notEqual(prepared.source.document.targets[0].rates, prepared.document.targets[0].rates);
    });

    it('keeps the submitted target for a hidden source row', async () => {
        const gate = { name: 'gate', type: 'string' };
        const source = list('sources', [gate, lockedNumber], [condition(gate, 'open', lockedNumber)]);
        const fields = [source, list('targets', [number])];
        const input = { sources: [{ gate: 'open' }, { gate: 'closed' }],
            targets: [{ amount: '12.5' }, { amount: 9 }] };
        const prepared = await prepare(linkedSchema(fields, [link('sources', 'targets')]), input, 'request');
        assert.deepEqual(prepared.document, { sources: [{ gate: 'open', amount: 12.5 }, { gate: 'closed' }],
            targets: [{ amount: 12.5 }, { amount: 9 }] });
    });

    it('restores linked targets if a formula closes the source branch', async () => {
        const gate = { ...formula('gate', '"closed"'), type: 'string' };
        const source = list('sources', [gate, lockedNumber], [condition(gate, 'open', lockedNumber)]);
        const fields = [source, list('targets', [number])];
        const input = { sources: [{ gate: 'open' }, { gate: 'open' }], targets: [{ amount: 9 }, {}] };
        const prepared = await prepare(linkedSchema(fields, [link('sources', 'targets')]), input, 'preview');
        assert.deepEqual(prepared.document, { sources: [{ gate: 'closed' }, { gate: 'closed' }],
            targets: [{ amount: 9 }, {}] });
        assert.deepEqual(prepared.source.document, { sources: [{ gate: 'open' }, { gate: 'open' }],
            targets: [{ amount: 9 }, {}] });
    });

    it('does not run table hydration on text copied from its locked source', async () => {
        const value = '{"type":"table","fileId":"unused"}';
        const fields = [list('sources', [{ ...country, name: 'amount', default: value }]),
            list('targets', [{ name: 'amount', type: 'string' }])];
        const input = { sources: [{}], targets: [{}] };
        const prepared = await prepare(linkedSchema(fields, [link('sources', 'targets')]), input, 'request');
        assert.deepEqual(prepared.document, { sources: [{ amount: value }], targets: [{ amount: value }] });
    });

    it('applies the locked child Default before formulas when Preview discovery creates the parent', async () => {
        const rate = { name: 'rate', type: 'number', default: 7, defaultReadOnly: true };
        const section = { name: 'section', isRef: true, fields: [rate] };
        const total = formula('total', '(this.section?.rate ?? 0) * 2');
        const schema = { iri: '#Defaults', fields: [section, total] };
        for (const input of [{}, { section: {} }]) {
            const result = await prepare(schema, input, 'preview', true);
            assert.deepEqual(result.document, { section: { rate: 7 }, total: 14 });
            assert.deepEqual(result.source.document, { section: { rate: 7 } });
        }
    });

    it('resolves a chain of ten locks through twenty-six conditions within one second', async () => {
        const gate = formula('gate', '1');
        const fields = Array.from({ length: 10 }, (_, index) =>
            ({ ...country, name: `answer${index}`, type: 'number', default: 1 }));
        const conditions = fields.map((field, index) => condition(fields[index - 1] ?? gate, 1, field));
        const open = { name: 'choice', type: 'boolean' };
        const extras = Array.from({ length: 16 }, (_, index) => ({ name: `extra${index}`, type: 'string' }));
        conditions.push(...extras.map(field => condition(open, true, field)));
        const total = formula('total', 'this.answer0 + this.answer9');
        const counted = formula('count', 'this.total + 1');
        const schema = { iri: '#Defaults', fields: [gate, open, ...fields, ...extras, total, counted], conditions };
        const start = performance.now();
        const { document } = await prepare(schema, { choice: false }, 'request');
        assert.equal(document.total, 2);
        assert.equal(document.count, 3);
        assert.ok(fields.every(field => document[field.name] === 1));
        assert.ok(performance.now() - start < 1000);
    });

    it('keeps a closed locked field absent in Preview discovery', async () => {
        const kind = formula('kind', '2');
        const schema = { iri: '#Defaults', fields: [kind, country], conditions: [condition(kind, 1)] };
        const prepared = await prepare(schema, {}, 'preview', true);
        assert.deepEqual(prepared.document, { kind: 2 });
        assert.deepEqual(prepared.source.document, {});
    });
});
