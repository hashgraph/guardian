import assert from 'node:assert/strict';
import { importer } from 'ipfs-unixfs-importer';
import { DatabaseServer as DB } from '@guardian/common/database-modules/database-server';
import { PolicyImportExport } from '@guardian/common/import-export/policy';
import { getToolSchemas } from '../../dist/helpers/import-helpers/tool/tool-import-helper.js';
import { ToolImportExport } from '@guardian/common/import-export/tool';
import { Hashing } from '@guardian/common/helpers/hashing';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { MessageIpfsError } from '@guardian/hedera/message/message-load.error';
import { ImportMode } from '../../dist/helpers/import-helpers/common/import.interface.js';
import { PolicyImport } from '../../dist/helpers/import-helpers/policy/policy-import.js';
import { restoreStubs, stub } from '../_handler-harness.mjs';

const step = { start() {}, complete() {}, startStep() {}, completeStep() {}, setEstimate() {}, addStep() { return this; } };
const owner = 'did:publisher';
const reference = tool => ({ name: tool.name, messageId: tool.messageId, hash: tool.hash, owner });

// Use the production ZIP writer. Nested archive entries have no config, UUID or topic.
async function fixture(n, children = [], count = 0, { creator = owner, entries = children } = {}) {
    const topicId = '0.0.' + n;
    const config = { blockType: 'tool', children: children.map(({ tool }) => ({
        blockType: 'tool', messageId: tool.messageId, hash: tool.hash
    })) };
    const tool = { name: 'tool-' + n, owner, creator, status: 'PUBLISHED',
        uuid: 'uuid-' + n, topicId, messageId: n + '.000000001', config,
        tools: children.map(({ tool: t }) => ({ messageId: t.messageId, topicId: t.topicId })) };
    const schemas = Array.from({ length: count }, (_, i) => ({
        id: 'publisher-' + i,
        documentFileId: 'publisher-doc', contextFileId: 'publisher-ctx', contentDocumentFileId: 'foreign-bytes',
        iri: '#schema-' + i, name: 'Schema ' + i, topicId, category: 'TOOL', status: 'PUBLISHED',
        document: { title: 'doc-' + i }, context: { term: 'context-' + i }
    }));
    const zip = await ToolImportExport.generateZipFile({
        tool, tools: entries.map(child => child.tool), schemas, tags: []
    });
    const bytes = await zip.generateAsync({ type: 'nodebuffer' });
    tool.hash = Hashing.base58.encode(Hashing.sha256.digest(bytes));
    tool.contentFileId = 'local-file-' + n;
    let cid;
    for await (const file of importer([{ content: bytes }], {}, { onlyHash: true, cidVersion: 0, rawLeaves: false })) {
        cid = file.cid.toString();
    }
    const message = MessageServer.fromMessage(JSON.stringify({
        ...tool, cid, type: 'Tool', action: 'publish-tool'
    }), null);
    message.setTopicId(topicId);
    message.setId(tool.messageId);
    message.setIndex(4);
    return { tool, bytes, message, schemas };
}

describe('VIEW tool archives and nested local resolution', () => {
    let tree, calls, writes, online, parent, child, leaf;
    beforeEach(async () => {
        calls = [];
        writes = [];
        online = new Set();
        leaf = await fixture(301, [], 2);
        child = await fixture(302, [leaf]);
        parent = await fixture(303, [child]);
        tree = [parent, child, leaf];
        const byId = id => tree.find(t => t.tool.messageId === id);
        stub(DB, 'getTools', async (query) => {
            if (query.messageId.$in) return query.messageId.$in.map(id => byId(id).tool);
            calls.push(['local', query.messageId]);
            const row = byId(query.messageId);
            return row && !row.missing ? [row.tool] : [];
        });
        stub(DB, 'getTool', async (query) => {
            const row = byId(query.messageId);
            return row.missing ? null : row.tool;
        });
        stub(DB, 'getSchemas', async ({ topicId }) => {
            if (topicId.$in) return tree.filter(t => topicId.$in.includes(t.tool.topicId)).flatMap(t => t.schemas);
            return tree.find(t => t.tool.topicId === topicId).schemas;
        });
        stub(DB, 'loadFile', async id => {
            calls.push(['gridfs', id]);
            return tree.find(t => t.tool.contentFileId === id)?.bytes;
        });
        stub(DB, 'createSchema', row => ({ ...row }));
        stub(DB, 'saveSchemas', async (rows) => {
            writes.push(...rows);
            for (const row of rows) tree.find(t => t.tool.topicId === row.topicId).schemas.push(row);
        });
        stub(MessageServer.prototype, 'getMessages', async () => []);
        stub(MessageServer.prototype, 'getMessage', async ({ messageId, loadIPFS }) => {
            calls.push([loadIPFS ? 'ipfs' : 'hedera', messageId]);
            const row = byId(messageId);
            if (loadIPFS) {
                if (!online.has(messageId)) throw new MessageIpfsError(messageId);
                row.message.document = row.remoteBytes ?? row.bytes;
            }
            return row.message;
        });
    });
    afterEach(restoreStubs);
    const reads = kind => calls.filter(c => c[0] === kind).map(c => c[1]);
    async function run(ref = structuredClone(parent.tool)) {
        const helper = new PolicyImport(ImportMode.VIEW, step);
        helper.root = {};
        await helper.importTools([ref], { owner: 'did:registry' }, null, step, null);
        return helper.toolsResult;
    }

    it('resolves a three-level graph using only local archives', async () => {
        const result = await run({ ...parent.tool, contentFileId: 'untrusted-policy-file' });
        assert.deepEqual(result.errors, []);
        assert.deepEqual(reads('local'), tree.map(t => t.tool.messageId));
        assert.deepEqual(reads('gridfs'), tree.map(t => t.tool.contentFileId));
        assert.deepEqual(reads('ipfs'), []);
        assert.deepEqual(result.tools[0].tools.map(t => t.topicId), [child.tool.topicId, leaf.tool.topicId]);
        assert.deepEqual(writes, []);
    });

    function download(row) {
        row.missing = true;
        online.add(row.tool.messageId);
        stub(DB, 'saveFile', async () => {
            calls.push(['save', row.tool.messageId]);
            return row.tool.contentFileId;
        });
        stub(DB, 'createTool', async (data) => {
            row.tool = { ...data, id: 'local' };
            row.missing = false;
            return row.tool;
        });
    }

    it('accepts both legacy creator references only when attested by the published ZIP', async () => {
        child = await fixture(302, [leaf], 0, { creator: 'did:employee' });
        parent = await fixture(303, [child], 0, { creator: 'did:author' });
        tree = [parent, child, leaf];
        const [ref] = PolicyImportExport.preparePolicyComponents({
            policy: { id: 'policy' }, tools: [structuredClone(parent.tool)], tokens: [], artifacts: [],
            schemas: [], systemSchemas: [], tags: [], formulas: [], tests: []
        }).tools;
        assert.equal(ref.owner, 'did:author');
        download(parent);
        assert.deepEqual((await run(ref)).errors, []);
        assert.equal(parent.tool.owner, owner);
        online.clear();
        assert.deepEqual((await run(ref)).errors, []);
        assert.deepEqual(reads('ipfs'), [ref.messageId]);
        online.add(ref.messageId);
        const forged = { ...ref, owner: 'did:other', creator: 'did:other' };
        parent.tool.creator = forged.creator;
        assert.match((await run(forged)).errors[0].error, /does not match/);
    });

    for (const fresh of [true, false]) {
        it(`preserves verified grandchildren through schema resolution and policy save (fresh=${fresh})`, async () => {
            child.tool.tools = [];
            parent.tool.tools = [];
            if (fresh) download(parent);
            const helper = new PolicyImport(ImportMode.VIEW, step);
            helper.root = {};
            await helper.importTools([structuredClone(parent.tool)], { owner }, null, step, null);
            assert.deepEqual(helper.toolsResult.errors, []);
            const schemas = await getToolSchemas(helper.toolsResult.tools);
            assert.deepEqual(schemas.map(s => s.iri), leaf.schemas.map(s => s.iri));
            if (fresh) assert.deepEqual(parent.tool.tools.map(t => t.topicId), [child.tool.topicId, leaf.tool.topicId]);
            let persisted;
            stub(DB, 'updatePolicy', async (row) => { persisted = row; return row; });
            const config = { children: [{ blockType: 'tool', messageId: parent.tool.messageId }] };
            await helper.saveHash({ id: 'policy', config }, { error: async () => {} }, step, null);
            assert.deepEqual(persisted.tools.map(t => t.topicId), tree.map(t => t.tool.topicId));
        });

        it(`rejects a ZIP missing its configured child before writes (fresh=${fresh})`, async () => {
            parent = await fixture(303, [child], 0, { entries: [] });
            tree = [parent, child, leaf];
            if (fresh) download(parent);
            online.add(parent.tool.messageId);
            for (let i = 0; i < 2; i++) {
                assert.match((await run()).errors[0].error, /does not match/);
            }
            assert.deepEqual(reads('save'), []);
            assert.deepEqual(writes, []);
        });
    }

    for (const [reason, change] of Object.entries({
        'hash': () => { parent.tool.hash = parent.message.hash = 'incorrect'; },
        'CID': () => parent.message.setUrls([{ cid: 'incorrect' }]),
        'schema conflict': () => { parent.schemas = leaf.schemas; },
        'owner': () => { parent.message.owner = 'did:unrelated'; },
    })) {
        it(`rejects a fresh ZIP with a mismatching ${reason} before saving blobs or tools`, async () => {
            download(parent);
            change();
            assert.match((await run()).errors[0].error, /does not match/);
            assert.deepEqual(reads('save'), []);
            assert.deepEqual(writes, []);
        });
    }

    it('checks a shared child once per approval, with no cross-request reuse', async () => {
        const sibling = await fixture(304, [leaf]);
        parent = await fixture(305, [child, sibling]);
        tree = [parent, child, sibling, leaf];
        for (let i = 0; i < 2; i++) {
            calls.length = 0;
            const result = await run();
            assert.deepEqual(result.errors, []);
            assert.equal(result.tools[0].tools.length, 3);
            assert.equal(reads('gridfs').filter(id => id === leaf.tool.contentFileId).length, 1);
            assert.deepEqual(reads('ipfs'), []);
        }
    });

    it('repairs only missing schemas from the authenticated archive, dropping publisher IDs', async () => {
        leaf.schemas.pop();
        assert.deepEqual((await run()).errors, []);
        assert.deepEqual((await run()).errors, []);
        assert.equal(writes.length, 1);
        const row = writes[0];
        assert.equal(row.topicId, leaf.tool.topicId);
        assert.equal(row.iri, '#schema-1');
        for (const key of ['id', 'documentFileId', 'contextFileId', 'contentDocumentFileId']) {
            assert.equal(row[key], undefined);
        }
        assert.deepEqual(reads('ipfs'), []);
    });

    it('fetches only the missing child ZIP and checks its child locally', async () => {
        child.tool.contentFileId = null;
        online.add(child.tool.messageId);
        const result = await run();
        assert.deepEqual(result.errors, []);
        assert.deepEqual(reads('ipfs'), [child.tool.messageId]);
        assert.deepEqual(reads('gridfs'), [parent.tool.contentFileId, leaf.tool.contentFileId]);
    });

    it('checks local storage before IPFS even when the parent is entirely new', async () => {
        parent.missing = true;
        online.add(parent.tool.messageId);
        stub(DB, 'saveFile', async () => 'saved');
        stub(DB, 'createTool', async (data) => ({ ...data, id: 'new-parent' }));
        const result = await run();
        assert.deepEqual(result.errors, []);
        assert.deepEqual(calls.slice(0, 2), [['local', parent.tool.messageId], ['ipfs', parent.tool.messageId]]);
        assert.deepEqual(reads('gridfs'), [child.tool.contentFileId, leaf.tool.contentFileId]);
    });

    it('does not persist a new parent when its child cannot be resolved', async () => {
        download(parent);
        child.missing = true;
        for (let i = 0; i < 2; i++) {
            const result = await run();
            assert.match(result.errors[0].error, /IPFS_UNAVAILABLE/);
            assert.equal(result.errors[0].messageId, child.tool.messageId);
            assert.deepEqual(result.tools, []);
        }
        assert.deepEqual(reads('save'), []);
        assert.deepEqual(writes, []);
    });

    it('uses IPFS to recover a corrupt local archive without trusting the corrupt bytes', async () => {
        leaf.remoteBytes = leaf.bytes;
        leaf.bytes = Buffer.from('wrong archive');
        online.add(leaf.tool.messageId);
        assert.deepEqual((await run()).errors, []);
        assert.deepEqual(reads('ipfs'), [leaf.tool.messageId]);
    });

    it('rejects conflicting local data even when the original ZIP downloads successfully', async () => {
        leaf.schemas[0].document.title = 'modified';
        online.add(leaf.tool.messageId);
        const result = await run();
        assert.match(result.errors[0].error, /does not match/);
        assert.deepEqual(result.tools, []);
        assert.deepEqual(writes, []);
    });

    for (const [name, change] of Object.entries({
        'unreadable file': () => { leaf.bytes = null; },
        'wrong archive hash': () => { leaf.bytes = parent.bytes; },
        'wrong CID': () => { leaf.message.setUrls([{ cid: 'wrong' }]); },
        'changed config': () => { leaf.tool.config.modified = true; },
        'wrong publication': () => { leaf.message.owner = 'other'; },
        'duplicate IRI': () => { leaf.schemas.push(leaf.schemas[0]); },
    })) {
        it('propagates the child failure and leaves the parent retryable for ' + name, async () => {
            change();
            const result = await run(reference(parent.tool));
            assert.deepEqual(reads('ipfs'), [leaf.tool.messageId]);
            assert.match(result.errors[0].error, /IPFS_UNAVAILABLE/);
            assert.deepEqual(result.tools, []);
            assert.deepEqual(writes, []);
        });
    }
});
