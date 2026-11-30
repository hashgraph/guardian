import assert from 'node:assert/strict';
import { RequestVcDocumentBlock } from '../../../dist/policy-engine/block-validators/blocks/request-vc-document-block.js';
import { RequestVcDocumentBlockAddon } from '../../../dist/policy-engine/block-validators/blocks/request-vc-document-block-addon.js';

function schema(defaultReadOnly = true) {
    return { iri: '#Request', uuid: 'Request', document: { type: 'object', properties: {
        country: { type: 'string', default: 'Verra', $comment: JSON.stringify(defaultReadOnly ? { defaultReadOnly } : {}) },
        note: { type: 'string' },
        record: { $ref: '#Record' },
    }, $defs: { '#Record': { type: 'object', properties: {
        country: { type: 'string', default: 'Verra', $comment: JSON.stringify(defaultReadOnly ? { defaultReadOnly } : {}) },
    } } } } };
}

async function validate(Block, mappings, defaultReadOnly = true) {
    const errors = [];
    let reads = 0;
    const validator = {
        checkBlockError(error) { if (error) { errors.push(error); } },
        validateSchemaVariable: () => null,
        addError: error => errors.push(error),
        getErrorMessage: error => error.message,
        getSchema: () => { reads++; return schema(defaultReadOnly); }
    };
    await Block.validate(validator, { options: {
        schema: '#Request', presetSchema: '#Preset',
        buttonName: 'Add', dialogTitle: 'Document', presetFields: mappings
    } });
    return { errors, reads };
}

for (const Block of [RequestVcDocumentBlock, RequestVcDocumentBlockAddon]) {
    describe(`${Block.blockType} read-only preset validation`, () => {
        it('names the locked field in a direct or nested preset conflict', async () => {
            const { errors } = await validate(Block, [
                { name: 'country', value: 'country', readonly: true },
                { name: 'record', value: 'record', readonly: true }
            ]);
            assert.deepEqual(errors, [
                'Field "country": remove preset readonly or Read-only Default.',
                'Field "record.country": remove preset readonly or Read-only Default.'
            ]);
        });

        it('keeps ordinary presets and skips the schema lookup', async () => {
            const result = await validate(Block, [{ name: 'country', value: 'country', readonly: false }]);
            assert.deepEqual(result, { errors: [], reads: 0 });
        });

        for (const readonly of [true, 'true', 'false', 1, false, 0, undefined]) {
            it(`matches the runtime readonly check for ${JSON.stringify(readonly)}`, async () => {
                const result = await validate(Block, [{ name: 'country', value: 'country', readonly }]);
                assert.deepEqual(result, readonly
                    ? { errors: ['Field "country": remove preset readonly or Read-only Default.'], reads: 1 }
                    : { errors: [], reads: 0 });
            });
        }

        it('allows readonly preset mappings when the schema has no locks', async () => {
            const result = await validate(Block, [{ name: 'country', value: 'country', readonly: true }], false);
            assert.deepEqual(result, { errors: [], reads: 1 });
        });
    });
}
