import assert from 'node:assert/strict';
import { RequestVcDocumentBlock } from '../../../dist/policy-engine/blocks/request-vc-document-block.js';
import { RequestVcDocumentBlockAddon } from '../../../dist/policy-engine/blocks/request-vc-document-block-addon.js';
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

describe('@unit Request blocks read-only defaults', () => {
    after(() => restoreHarness());

    const examples = nestedDefaultCases();
    for (const mode of ['request', 'addon', 'preview']) {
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
    }

    it('keeps a closed locked field absent in Preview discovery', async () => {
        const kind = formula('kind', '2');
        const schema = { iri: '#Defaults', fields: [kind, country], conditions: [condition(kind, 1)] };
        const prepared = await prepare(schema, {}, 'preview', true);
        assert.deepEqual(prepared.document, { kind: 2 });
        assert.deepEqual(prepared.source.document, {});
    });
});
