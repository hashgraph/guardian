import { assert } from 'chai';
import { entities } from '@guardian/common/entities';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { createMemoryOrm } from '../../../../common/tests/helpers/memory-database.mjs';
import { SendToGuardianBlock } from '../../../dist/policy-engine/blocks/send-to-guardian-block.js';
import { PolicyUtils } from '../../../dist/policy-engine/helpers/utils.js';

describe('Empty fields of a loaded document', () => {
    const databaseServer = new DatabaseServer();
    let originalOrm;
    let database;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        const memory = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        DataBaseHelper.orm = memory.orm;
        database = memory.database;
        await database.collection('vc_document').insertOne({ policyId: 'policy-id', hash: 'hash', owner: 'did:owner' });
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    const load = () => databaseServer.getVcDocument({ hash: 'hash' });

    it('are stored in the history of the document', async () => {
        await PolicyUtils.saveDocumentState({ policyId: 'policy-id', databaseServer }, await load());
        const [{ document }] = database.collection('document_state').rows;
        assert.include(document, {
            hash: 'hash',
            owner: 'did:owner',
            comment: null,
            assignedTo: null,
            tokens: null,
            draft: null,
            initId: null,
            messageIds: null,
        });
        assert.notProperty(document, '_encryptedDocumentFileId');
    });

    it('replace the filled ones of the other copy', async () => {
        const stored = await load();
        stored.messageIds = ['1.1'];
        stored.comment = 'comment';
        const result = SendToGuardianBlock.prototype.mapDocument(stored, await load());
        assert.isUndefined(result.messageIds);
        assert.isUndefined(result.comment);
        assert.equal(result.owner, 'did:owner');
    });
});
