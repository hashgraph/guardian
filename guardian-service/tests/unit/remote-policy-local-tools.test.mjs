import assert from 'node:assert/strict';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { MessageIpfsError } from '@guardian/hedera/message/message-load.error';
import { PolicyImport } from '../../dist/helpers/import-helpers/policy/policy-import.js';
import { ImportMode } from '../../dist/helpers/import-helpers/common/import.interface.js';
import { restoreStubs, stub } from '../_handler-harness.mjs';

const notifier = {
    start() {}, complete() {}, setEstimate() {}, startStep() {}, completeStep() {},
    addStep() { return this; }
};
const ref = {
    messageId: '125.000000001', owner: 'did:owner', topicId: '0.0.123',
    uuid: 'tool-uuid', hash: 'published-hash', status: 'PUBLISHED', tools: [], config: { type: 'tool' }
};
const message = (body, index) => {
    const item = MessageServer.fromMessage(JSON.stringify(body), null);
    item.setId(index === 3 ? ref.messageId : '124.000000001');
    item.setTopicId(ref.topicId);
    item.setIndex(index);
    return item;
};

describe('remote policy legacy tool reuse', () => {
    let tool, schemas, events, requests, saved, result;
    beforeEach(() => {
        requests = [];
        saved = [];
        tool = structuredClone(ref);
        schemas = [{
            topicId: ref.topicId, category: 'TOOL', status: 'PUBLISHED',
            iri: '#s&1.0.0', document: { demo: 'doc' }, context: { demo: 'context' }
        }];
        events = [
            message({ type: 'Schema', action: 'publish-schema', uuid: 's', owner: ref.owner, version: '1.0.0',
                document_cid: 'QmT3uDpvAHveTjaJMTPC5oajzUYPrjbPjsMs2oVAgQm548',
                context_cid: 'QmQRDfbf5PPeeopGVjvuYEe5kn4ZMx2rT4H9UrJ3k8PhrK' }, 2),
            message({ ...ref, type: 'Tool', action: 'publish-tool', tagsTopicId: '0.0.456', cid: 'archive' }, 3)
        ];
        stub(DatabaseServer, 'getTools', async (filter) => {
            assert.deepEqual(filter, { messageId: ref.messageId });
            return tool ? [tool] : [];
        });
        stub(DatabaseServer, 'getSchemas', async (filter) => {
            assert.deepEqual(filter, { topicId: ref.topicId, category: 'TOOL' });
            return schemas;
        });
        stub(DatabaseServer, 'getTopicById', async () => null);
        stub(DatabaseServer, 'saveTopic', async row => saved.push(row.topicId));
        stub(MessageServer.prototype, 'getMessages', async ({ topicId }) => {
            assert.equal(topicId, ref.topicId);
            return events;
        });
        stub(MessageServer.prototype, 'getMessage', async opts => {
            requests.push(opts);
            throw new MessageIpfsError(opts.messageId);
        });
    });
    afterEach(restoreStubs);
    async function run(mode = ImportMode.VIEW, reference = ref) {
        const helper = new PolicyImport(mode, notifier);
        helper.root = {};
        await helper.importTools([structuredClone(reference)], { owner: 'did:approver' }, null, notifier, null);
        result = helper.toolsResult;
    }
    it('reuses the verified local copy without a ZIP and keeps tags-topic handling', async () => {
        await run();
        assert.deepEqual(requests, []);
        assert.deepEqual(result.errors, []);
        assert.equal(result.tools[0], tool);
        assert.deepEqual(saved, ['0.0.456']);
    });
    it('can verify an embedded definition independently of an unreadable archive link', async () => {
        tool.contentFileId = 'unreadable';
        let reads = 0;
        stub(DatabaseServer, 'loadFile', async () => { reads++; return null; });
        await run();
        assert.deepEqual(result.errors, []);
        assert.equal(reads, 0);
        assert.deepEqual(requests, []);
    });
    it('rejects a local dependency cycle before fetching IPFS or writing tags', async () => {
        tool.config.children = [{ blockType: 'tool', messageId: ref.messageId, hash: ref.hash }];
        tool.tools = [{ messageId: ref.messageId }];
        await run(ImportMode.VIEW, tool);
        assert.match(result.errors[0].error, /Circular tool reference/);
        assert.deepEqual(requests, []);
        assert.deepEqual(saved, []);
    });
    it('uses a full policy definition to verify a compact nested reference without a ZIP', async () => {
        const parent = { ...structuredClone(tool), messageId: '223.000000001', topicId: '0.0.456',
            uuid: 'parent', hash: 'parent-hash', tools: [{ messageId: ref.messageId }],
            config: { children: [{ blockType: 'tool', messageId: ref.messageId, hash: ref.hash }] } };
        const parentEvent = message({ ...parent, type: 'Tool', action: 'publish-tool', cid: 'parent-archive' }, 3);
        parentEvent.setId(parent.messageId);
        parentEvent.setTopicId(parent.topicId);
        const parentSchema = Object.assign(Object.create(Object.getPrototypeOf(events[0])), events[0]);
        parentSchema.setTopicId(parent.topicId);
        const lookups = [];
        stub(DatabaseServer, 'getTools', async ({ messageId }) => {
            lookups.push(messageId);
            return [messageId === parent.messageId ? parent : tool];
        });
        stub(DatabaseServer, 'getSchemas', async ({ topicId }) => [{ ...schemas[0], topicId }]);
        stub(MessageServer.prototype, 'getMessages', async ({ topicId }) =>
            topicId === parent.topicId ? [parentSchema, parentEvent] : events);
        const helper = new PolicyImport(ImportMode.VIEW, notifier);
        helper.root = {};
        await helper.importTools([structuredClone(parent), structuredClone(ref)], { owner: 'did:approver' },
            { tools: {} }, notifier, null);
        assert.deepEqual(helper.toolsResult.errors, []);
        assert.deepEqual(lookups, [parent.messageId, ref.messageId]);
        assert.deepEqual(helper.toolsResult.tools[0].tools, [{ messageId: ref.messageId, topicId: ref.topicId }]);
        assert.deepEqual(requests, []);
    });
    it('does not trust an empty tools list when the config references a child tool', async () => {
        tool.config.children = [{ blockType: 'tool', messageId: 'child' }];
        await run(ImportMode.VIEW, { ...ref, config: tool.config });
        assert.equal(requests.length, 1);
        assert.match(result.errors[0].error, /IPFS_UNAVAILABLE/);
        assert.deepEqual(saved, []);
    });
    function legacySchema() {
        const contextCid = 'QmYWqk6hydNKqgniPK421cbhenYPcJksxtgXVcYV8cMyq5';
        events[0] = message({
            type: 'Schema', action: 'publish-schema', uuid: 's', owner: ref.owner, version: '1.0.0',
            document_cid: 'QmewrNbRad9tmDB58r7EXJt1raQf8xpAN9tPtdTjPr6CLp', context_cid: contextCid
        }, 2);
        schemas[0].context = { '@context': { 's&1.0.0': {
            '@id': 'schema:s#s&1.0.0', '@context': { ref: { '@id': 'schema:s#field' } }
        } } };
        const prefix = 'ipfs://' + contextCid;
        schemas[0].document = {
            $id: '#s&1.0.0',
            $comment: '{ "@id": "' + prefix + '#s&1.0.0", "term": "s&1.0.0" }',
            allOf: [{ then: { properties: { ref: {
                $comment: '{"term":"ref","@id":"' + prefix + '#field"}'
            } } } }]
        };
    }
    it('verifies legacy root and conditional field references without changing the stored objects', async () => {
        legacySchema();
        const before = structuredClone(schemas);
        await run();
        assert.deepEqual(requests, []);
        assert.deepEqual(result.tools, [tool]);
        assert.deepEqual(schemas, before);
    });
    for (const [reason, change] of Object.entries({
        'a changed field': s => { s.document.allOf[0].then.properties.ref.type = 'number'; },
        'an unrelated URL': s => { s.document.$comment = s.document.$comment.replace('ipfs://', 'ipfs://other'); },
        'a different fragment': s => { s.document.$comment = s.document.$comment.replace('#s&', '#t&'); },
        'a different context': s => { s.context['@context']['s&1.0.0']['@id'] = 'schema:wrong'; },
        'a malformed comment': s => { s.document.$comment += '!'; }
    })) {
        it('rejects legacy reuse for ' + reason, async () => {
            legacySchema();
            change(schemas[0]);
            await run();
            assert.equal(requests.length, 1);
            assert.match(result.errors[0].error, /IPFS_UNAVAILABLE/);
            assert.deepEqual(saved, []);
        });
    }
    for (const [reason, change] of Object.entries({
        'no local copy': () => { tool = null; },
        'different policy config': () => { tool.config.type = 'different'; },
        'draft tool': () => { tool.status = 'DRAFT'; },
        'nested dependency': () => { tool.tools.push({ messageId: 'other' }); },
        'different Hedera owner': () => { events[1].owner = 'other'; },
        'different Hedera hash': () => { events[1].hash = 'other'; },
        'different schema topic': () => { events[0].setTopicId('0.0.999'); },
        'different Hedera timestamp': () => { events[1].id = 'other'; },
        'ambiguous publication': () => { events.push(events[1]); },
        'missing schema': () => { schemas.length = 0; },
        'misleading schema count': () => { schemas[0].iri = '#wrong&1.0.0'; },
        'draft schema': () => { schemas[0].status = 'DRAFT'; },
        'modified document': () => { schemas[0].document.demo = 'changed'; },
        'modified context': () => { schemas[0].context.demo = 'changed'; },
        'missing context': () => { delete schemas[0].context; },
        'unavailable mirror': () => { stub(MessageServer.prototype, 'getMessages', async () => { throw Error(); }); },
        'ordinary import': () => ImportMode.DEMO
    })) {
        it('uses the normal download and preserves its error for ' + reason, async () => {
            await run(change());
            assert.deepEqual(requests.map(r => [r.messageId, r.loadIPFS]), [[ref.messageId, true]]);
            assert.match(result.errors[0].error, /IPFS_UNAVAILABLE/);
            assert.deepEqual(result.tools, []);
            assert.deepEqual(saved, []);
        });
    }
});
