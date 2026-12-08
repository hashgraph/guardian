import assert from 'node:assert/strict';
import { RequestVcDocumentBlock } from '../../../dist/policy-engine/block-validators/blocks/request-vc-document-block.js';
import { RequestVcDocumentBlockAddon } from '../../../dist/policy-engine/block-validators/blocks/request-vc-document-block-addon.js';

const schemas = {
    '#Request': { iri: '#Request', uuid: 'Request', document: { type: 'object', properties: {
        name: { type: 'string' },
        rows: { type: 'array', items: { $ref: '#Row' } },
    }, $defs: { '#Row': { type: 'object', properties: { fy: { type: 'string' } } } } } },
    '#Preset': { iri: '#Preset', uuid: 'Preset', document: { type: 'object', properties: {
        q: { $ref: '#Q' },
    }, $defs: { '#Q': { type: 'object', properties: { flag: { type: 'string' } } } } } },
};

async function validate(Block, conditions, extra = {}) {
    const errors = [];
    let reads = 0;
    const validator = {
        checkBlockError(error) { if (error) { errors.push(error); } },
        validateSchemaVariable: () => null,
        addError: error => errors.push(error),
        getErrorMessage: error => error.message,
        getSchema: iri => { reads++; return schemas[iri]; }
    };
    await Block.validate(validator, { options: {
        schema: '#Request', presetSchema: '#Preset', buttonName: 'Add', dialogTitle: 'Document',
        presetConditions: conditions, ...extra
    } });
    return { errors, reads };
}

for (const Block of [RequestVcDocumentBlock, RequestVcDocumentBlockAddon]) {
    describe(`${Block.blockType} preset conditions validation`, () => {
        const ok = { source: 'q.flag', value: 'true', target: 'rows.fy' };

        it('accepts a condition whose source and target exist', async () => {
            assert.deepEqual((await validate(Block, [ok])).errors, []);
        });

        it('names a source that is not in the preset schema', async () => {
            const { errors } = await validate(Block, [{ ...ok, source: 'q.renamed' }]);
            assert.deepEqual(errors, ['Preset condition: source "q.renamed" is not a field of the preset schema.']);
        });

        it('names a target that is not in the block schema', async () => {
            const { errors } = await validate(Block, [{ ...ok, target: 'rows.gone' }]);
            assert.deepEqual(errors, ['Preset condition: target "rows.gone" is not a field of the schema.']);
        });

        it('reports each bad condition', async () => {
            const { errors } = await validate(Block, [{ ...ok, source: 'x' }, { ...ok, target: 'y' }]);
            assert.equal(errors.length, 2);
        });

        it('ignores an incomplete condition, like the form and the server do', async () => {
            const { errors } = await validate(Block, [{ source: '', target: 'rows.fy', value: 'true' }, { source: 'q.flag', target: 'rows.fy' }]);
            assert.deepEqual(errors, []);
        });

        it('does nothing without a preset schema, in edit mode, or without conditions', async () => {
            assert.deepEqual(await validate(Block, [{ ...ok, source: 'x' }], { presetSchema: undefined }), { errors: [], reads: 0 });
            assert.deepEqual((await validate(Block, [{ ...ok, source: 'x' }], { editType: 'edit' })).errors, []);
            assert.deepEqual(await validate(Block, [], {}), { errors: [], reads: 0 });
        });
    });
}
