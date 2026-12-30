import assert from 'node:assert/strict';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { SchemaCategory, SchemaStatus, TopicType } from '@guardian/interfaces';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { MessageIpfsError, loadErrorCode } from '@guardian/hedera/message/message-load.error';
import { PolicyImport } from '../../dist/helpers/import-helpers/policy/policy-import.js';
import { ImportPolicyOptions } from '../../dist/helpers/import-helpers/policy/policy-import.interface.js';
import { SchemaImportExportHelper } from '../../dist/helpers/import-helpers/schema/schema-import-helper.js';
import { ImportMode } from '../../dist/helpers/import-helpers/common/import.interface.js';
import { restoreStubs, stub } from '../_handler-harness.mjs';

const owner = { owner: 'did:registry', creator: 'did:approver' };
const policy = {
    id: '6b2a6615246660dbd1bc39f2', uuid: '6d976f35-ba2f-4144-a3de-4e2785719070',
    topicId: '0.0.201', restoreTopicId: '0.0.202',
    actionsTopicId: '0.0.203', recordsTopicId: '0.0.204',
};
const token = { id: '6b2a65ff246660dbd1bc283b', tokenId: '0.0.205', policyId: null };
const systemSchemas = Array.from({ length: 14 }, (_, i) => ({ iri: '#schema-' + i, messageId: '150.000000001' }));
const notifier = {
    start() {}, complete() {}, startStep() {}, completeStep() {}, setEstimate() {},
    addStep() { return this; }, getStep() { return this; }
};
const unavailableTools = ['Tool A', 'Tool B'].map((name, i) => ({ name, messageId: (101 + i) + '.000000001' }));

// Run the actual VIEW orchestration, topic creation and token import. Keep the
// simulated unique indexes across attempts, including failures without a policy row.
describe('remote policy approval retry', () => {
    let topics, tokens, schemas, saves, failTokenWrite;

    beforeEach(() => {
        topics = new Map();
        tokens = new Map();
        schemas = [];
        saves = 0;
        failTokenWrite = false;
        stub(DatabaseServer, 'getTools', async () => []);
        stub(MessageServer.prototype, 'getMessage', async ({ messageId }) => { throw new MessageIpfsError(messageId); });
        stub(DatabaseServer, 'getTopicByType', async () => null);
        stub(DatabaseServer, 'getTopicById', async (id) => {
            return topics.get(id);
        });
        stub(DatabaseServer, 'saveTopic', async (row) => {
            assert.ok(!topics.has(row.topicId), 'duplicate topic');
            topics.set(row.topicId, row);
        });
        stub(DatabaseServer, 'getSchemas', async (filter) => {
            assert.deepEqual(filter, { topicId: policy.topicId, category: SchemaCategory.POLICY,
                owner: owner.owner, readonly: true, status: SchemaStatus.VIEW });
            return schemas;
        });
        stub(SchemaImportExportHelper, 'importSystemSchema', async (rows) => {
            schemas.push(...rows);
            return { errors: [] };
        });
        stub(DatabaseServer, 'getTokens', async (filter) => {
            const filters = filter.$or ?? [filter];
            return [...tokens.values()].filter(row =>
                filters.some(part => Object.entries(part).every(([key, condition]) => condition.$in.includes(row[key]))));
        });
        stub(DatabaseServer.prototype, 'create', (_, data) => data);
        stub(DatabaseServer.prototype, 'saveMany', async (_, rows) => {
            if (failTokenWrite) { throw new Error('interrupted'); }
            for (const row of rows) {
                assert.ok(!tokens.has(row.tokenId), 'duplicate token');
                tokens.set(row.tokenId, row);
            }
        });
    });
    afterEach(restoreStubs);

    async function attempt(tools = []) {
        const importer = new PolicyImport(ImportMode.VIEW, notifier);
        const options = new ImportPolicyOptions({}).setUser(owner)
            .setAdditionalPolicy({ messageId: '200.000000001' })
            .setComponents({ policy: { ...policy }, tokens: [token], schemas: [], systemSchemas, tools });
        importer.root = {};
        for (const method of ['resolveAccount', 'resolveSchemaTemplates', 'importSchemas', 'importArtifacts',
            'importTests', 'importFormulas', 'updateUUIDs', 'saveTopic', 'saveArtifacts', 'saveTests',
            'saveFormulas', 'saveSchemaTemplateSnapshots', 'saveHash', 'setSuggestionsConfig', 'importTags']) {
            importer[method] = async () => {};
        }
        importer.savePolicy = async row => { saves++; return row; };
        importer.getErrors = async () => importer.toolsResult.errors;
        const result = await importer.import(options, null);
        assert.equal(importer.tokenMapping[0].newID, token.id);
        assert.equal(importer.tokenMapping[0].newTokenID, token.tokenId);
        return result;
    }

    it('reports both tool failures on every retry and writes no policy data until recovery', async () => {
        for (let i = 0; i < 3; i++) {
            await assert.rejects(attempt(unavailableTools), error => {
                assert.equal(loadErrorCode(error), 422);
                assert.match(error.message, /Tool A: IPFS_UNAVAILABLE.*Tool B: IPFS_UNAVAILABLE/);
                return true;
            });
            assert.deepEqual([topics.size, schemas.length, tokens.size, saves], [0, 0, 0, 0]);
        }
        await attempt();
        assert.deepEqual([topics.size, schemas.length, tokens.size, saves], [4, 14, 1, 1]);
    });

    it('resumes with the orphan non-draft token, four topics and system schemas from older retries', async () => {
        failTokenWrite = true;
        await assert.rejects(attempt(), /interrupted/);
        failTokenWrite = false;
        const orphan = { ...token, draftToken: false, owner: null, creator: null };
        tokens.set(token.tokenId, orphan);
        await assert.rejects(attempt(unavailableTools), /IPFS_UNAVAILABLE/);
        await attempt();
        assert.equal(tokens.get(token.tokenId), orphan);
        assert.deepEqual([topics.size, schemas.length, tokens.size, saves], [4, 14, 1, 1]);
    });

    it('rejects a conflicting system schema instead of writing a duplicate IRI on retry', async () => {
        schemas.push({ ...systemSchemas[0], messageId: '999.000000001' });
        await assert.rejects(attempt(), /schema .*already in use/i);
        assert.deepEqual([schemas.length, tokens.size, saves], [1, 0, 0]);
    });

    it('refuses to take over a topic assigned to a different policy', async () => {
        topics.set(policy.topicId, { type: TopicType.PolicyTopic, owner: owner.owner,
            policyId: 'different', policyUUID: policy.uuid });
        await assert.rejects(attempt(), /Topic .*already in use/);
        assert.equal(topics.get(policy.topicId).policyId, 'different');
        assert.equal(saves, 0);
    });

    it('refuses to overwrite a locally owned or unrelated token', async () => {
        for (const fields of [{ owner: owner.owner }, { id: 'different' }, { draftToken: true }]) {
            const unrelated = { ...token, draftToken: false, ...fields };
            tokens.set(token.tokenId, unrelated);
            await assert.rejects(attempt(), /Token .*already in use/);
            assert.equal(tokens.get(token.tokenId), unrelated);
        }
        assert.equal(saves, 0);
    });

    it('rejects a different Hedera token with the same Guardian ID before saveMany can update it', async () => {
        const unrelated = { ...token, tokenId: '0.0.999', draftToken: false };
        tokens.set(unrelated.tokenId, unrelated);
        await assert.rejects(attempt(), /Token .*already in use/);
        assert.deepEqual([...tokens.values()], [unrelated]);
        assert.equal(saves, 0);
    });
});
