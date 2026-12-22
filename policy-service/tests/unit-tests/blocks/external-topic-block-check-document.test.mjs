import { assert } from 'chai';
import sinon from 'sinon';
import { VcHelper } from '@guardian/hedera/vc-helper';
import { ExternalTopicBlock } from '../../../dist/policy-engine/blocks/external-topic-block.js';

describe('ExternalTopicBlock.checkDocument', () => {
    const schemaId = 'schema:1#Monitoring';
    const item = { schemaId };
    const document = { '@context': [schemaId], credentialSubject: [{ type: 'Monitoring' }] };
    const block = Object.create(ExternalTopicBlock.prototype);

    const check = async (schemaOk, proofOk) => {
        sinon.stub(VcHelper.prototype, 'verifySchema').resolves({ ok: schemaOk });
        sinon.stub(VcHelper.prototype, 'verifyVC').resolves(proofOk);
        return await block.checkDocument(item, document);
    };

    afterEach(() => sinon.restore());

    it('accepts a document with a valid schema and a valid proof', async () => {
        assert.isNull(await check(true, true));
    });

    it('rejects a document that fails the schema check even when its proof is valid', async () => {
        assert.isNotNull(await check(false, true));
    });

    it('rejects a document with an invalid proof', async () => {
        assert.equal(await check(true, false), 'Invalid proof');
    });

    it('rejects a document that fails both checks', async () => {
        assert.isNotNull(await check(false, false));
    });
});
