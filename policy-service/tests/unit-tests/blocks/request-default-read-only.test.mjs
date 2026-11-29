import assert from 'node:assert/strict';
import { RequestVcDocumentBlock } from '../../../dist/policy-engine/blocks/request-vc-document-block.js';
import { RequestVcDocumentBlockAddon } from '../../../dist/policy-engine/blocks/request-vc-document-block-addon.js';
import { makeBlock, makeUser, restoreHarness } from './_block-exec-harness.mjs';

const schema = () => ({ iri: '#Defaults', fields: [
    { name: 'label', type: 'string', autocalculate: true, expression: 'country + "!"' },
    { name: 'country', type: 'string', default: 'Verra', defaultReadOnly: true },
] });

describe('@unit Request blocks read-only defaults', () => {
    after(() => restoreHarness());

    for (const input of [{ country: 'ABC' }, {}]) {
        it(`prepares a normal submission with the Default for ${JSON.stringify(input)}`, async () => {
            const { block } = makeBlock(RequestVcDocumentBlock);
            block._schema = schema();
            const document = await block.prepareDocument({ document: { ...input } });
            assert.deepEqual(document, { country: 'Verra', label: 'Verra!' });
        });

        it(`passes the enforced Default to add-on preset checks for ${JSON.stringify(input)}`, async () => {
            const { block: parent } = makeBlock(RequestVcDocumentBlock);
            parent.onAddonEvent = async (_user, _tag, _ref, callback) => callback(null);
            const { block } = makeBlock(RequestVcDocumentBlockAddon, { parent });
            block._schema = schema();
            const stop = new Error('preset check reached');
            let checked;
            block.checkPreset = async (_ref, document) => {
                checked = structuredClone(document);
                throw stop;
            };
            await assert.rejects(() => block.setData(makeUser(), { document: { ...input } }, null, undefined), error => error === stop);
            assert.deepEqual(checked, { country: 'Verra', label: 'Verra!' });
        });
    }
});
