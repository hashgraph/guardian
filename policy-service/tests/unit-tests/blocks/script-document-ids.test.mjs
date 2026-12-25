import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import esmock from 'esmock';
import { ObjectId } from '@mikro-orm/mongodb';
import { ScriptLanguageOption } from '@guardian/interfaces';
import { PolicyComponentsUtils } from '../../../dist/policy-engine/policy-components-utils.js';
import { makeBlock, makeUser, restoreHarness } from './_block-exec-harness.mjs';

let received;
class ScriptWorker extends EventEmitter {
    constructor(_file, { workerData }) {
        super();
        received = structuredClone(workerData);
        queueMicrotask(() => this.emit('message', { type: 'done', result: {}, final: true }));
    }
    async terminate() { return 0; }
}
const workers = { 'node:worker_threads': { Worker: ScriptWorker } };
const { CustomLogicBlock } = await esmock.p('../../../dist/policy-engine/blocks/custom-logic-block.js', workers);
const { DataTransformationAddon } = await esmock.p('../../../dist/policy-engine/blocks/data-transformation-addon.js', workers);

const createDocument = (id) => ({
    _id: new ObjectId(id.repeat(12)),
    document: { credentialSubject: [{ amount: 2 }] },
});
const createReceived = (byte) => ({
    _id: { buffer: new Uint8Array(12).fill(byte) },
    document: { credentialSubject: [{ amount: 2 }] },
});

describe('Ids of the documents that a script of a policy receives', () => {
    const originalTimeout = process.env.PYTHON_SANDBOX_TIMEOUT_MS;
    const originalMode = process.env.PYTHON_SANDBOX_MODE;
    let originalGetBlockRef;

    before(() => {
        originalGetBlockRef = PolicyComponentsUtils.GetBlockRef;
        PolicyComponentsUtils.GetBlockRef = (block) => block;
        process.env.PYTHON_SANDBOX_TIMEOUT_MS = '1000';
        process.env.PYTHON_SANDBOX_MODE = 'pyodide';
    });

    after(() => {
        PolicyComponentsUtils.GetBlockRef = originalGetBlockRef;
        for (const [name, value] of [['PYTHON_SANDBOX_TIMEOUT_MS', originalTimeout], ['PYTHON_SANDBOX_MODE', originalMode]]) {
            if (value === undefined) {
                delete process.env[name];
            } else {
                process.env[name] = value;
            }
        }
        restoreHarness();
    });

    for (const [label, BlockClass, options, run] of [
        [
            'JavaScript of a Custom Logic block',
            CustomLogicBlock,
            { unsigned: true },
            (block, data) => block.execute({ data }, makeUser(), async () => {}, 'user-1'),
        ],
        [
            'Python of a Custom Logic block',
            CustomLogicBlock,
            { unsigned: true, selectedScriptLanguage: ScriptLanguageOption.PYTHON },
            (block, data) => block.execute({ data }, makeUser(), async () => {}, 'user-1'),
        ],
        [
            'a Data Transformation addon',
            DataTransformationAddon,
            {},
            (block, data) => block.getTransformedData(block, makeUser(), data),
        ],
    ]) {
        it(`${label}: an id holds its bytes`, async () => {
            const { block } = makeBlock(BlockClass, { options });
            block.getSources = async () => [createDocument('02')];
            const document = createDocument('01');

            await run(block, [document]);

            assert.deepEqual(received.documents, [createReceived(1)]);
            assert.deepEqual(received.sources, [createReceived(2)]);
            assert.ok(document._id instanceof ObjectId);
        });
    }
});
