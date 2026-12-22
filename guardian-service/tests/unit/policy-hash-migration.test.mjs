import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { ReleaseMigration } from '../../dist/migrations/v3-8-1.js';
import { HashComparator, PolicyLoader } from '../../dist/analytics/index.js';

function matches(document, filter) {
    for (const [key, spec] of Object.entries(filter || {})) {
        const value = document[key];
        if (spec && typeof spec === 'object' && '$in' in spec) {
            if (!spec.$in.includes(value)) {
                return false;
            }
            continue;
        }
        if (value !== spec) {
            return false;
        }
    }
    return true;
}

function cursor(rows) {
    let index = 0;
    const result = {
        sort(order) {
            const [key, direction] = Object.entries(order)[0];
            rows.sort((left, right) => (left[key] - right[key]) * direction);
            return result;
        },
        async hasNext() {
            return index < rows.length;
        },
        async next() {
            return rows[index++];
        }
    };
    return result;
}

function fakeCollection(documents) {
    const calls = { find: [], updateOne: [] };
    return {
        calls,
        documents,
        find(filter, options) {
            calls.find.push({ filter, options });
            return cursor(documents.filter((document) => matches(document, filter)));
        },
        async updateOne(filter, update, options) {
            calls.updateOne.push({ filter, update, options });
            const document = documents.find((item) => item._id === filter._id);
            Object.assign(document, update.$set);
            return { acknowledged: true, matchedCount: 1 };
        }
    };
}

function fakeGridFS(files) {
    let counter = 0;
    const deleted = [];
    return {
        files,
        deleted,
        openDownloadStream(fileId) {
            if (!files.has(fileId)) {
                throw new Error(`File ${fileId} not found`);
            }
            const buffer = files.get(fileId);
            return (async function* () {
                yield buffer;
            })();
        },
        openUploadStream() {
            const id = `new-file-${++counter}`;
            const parts = [];
            const stream = new Writable({
                write(data, encoding, callback) {
                    parts.push(Buffer.from(data));
                    callback();
                },
                final(callback) {
                    files.set(id, Buffer.concat(parts));
                    callback();
                }
            });
            stream.id = id;
            return stream;
        },
        async delete(fileId) {
            deleted.push(fileId);
            files.delete(fileId);
        }
    };
}

const SCHEMA_IRI = '#project-schema';

const schemaDocument = {
    $id: SCHEMA_IRI,
    title: 'Project',
    description: 'Project',
    type: 'object',
    properties: {
        field0: {
            title: 'Name',
            description: 'Name',
            type: 'string',
            readOnly: false,
            $comment: '{"term": "field0", "@id": "https://www.schema.org/text"}'
        }
    },
    required: ['field0'],
    additionalProperties: false
};

function policyConfig(url) {
    return {
        id: 'root',
        blockType: 'interfaceContainerBlock',
        tag: 'root',
        permissions: ['ANY_ROLE'],
        events: [],
        children: [
            {
                id: 'b1',
                blockType: 'requestVcDocumentBlock',
                tag: 'submit',
                permissions: ['Registrant'],
                schema: SCHEMA_IRI,
                idType: 'UUID',
                children: [],
                events: []
            },
            {
                id: 'b2',
                blockType: 'httpRequestBlock',
                tag: 'fetch_data',
                permissions: ['Registrant'],
                url,
                method: 'POST',
                headers: [],
                children: [],
                events: []
            },
            {
                id: 'b3',
                blockType: 'mintDocumentBlock',
                tag: 'mint',
                permissions: ['Registrant'],
                tokenId: '0.0.5005',
                rule: '1',
                children: [],
                events: []
            }
        ]
    };
}

function setup() {
    const files = new Map();
    files.set('config-good', Buffer.from(JSON.stringify(policyConfig('https://registry.example.com/api/good'))));
    files.set('config-broken', Buffer.from('{ not json'));
    files.set('schema-document', Buffer.from(JSON.stringify(schemaDocument)));
    files.set('old-map-good', Buffer.from('{"old":true}'));
    files.set('old-map-broken', Buffer.from('{"old":true}'));

    const policies = fakeCollection([
        {
            _id: 'policy-broken',
            name: 'Broken',
            topicId: '0.0.100',
            configFileId: 'config-broken',
            hash: 'old-hash-broken',
            hashMapFileId: 'old-map-broken'
        },
        {
            _id: 'policy-good',
            name: 'Good',
            description: 'Policy with a file config',
            version: '1.0.0',
            topicId: '0.0.200',
            policyRoles: ['Registrant'],
            policyGroups: [],
            policyTopics: [],
            policyTokens: [],
            configFileId: 'config-good',
            hash: 'old-hash-good',
            hashMapFileId: 'old-map-good'
        },
        {
            _id: 'policy-without-config',
            name: 'Empty',
            topicId: '0.0.300',
            hash: 'old-hash-empty',
            hashMapFileId: 'old-map-empty'
        }
    ]);
    const schemas = fakeCollection([
        {
            _id: 'schema-1',
            name: 'Project',
            description: 'Project',
            iri: SCHEMA_IRI,
            topicId: '0.0.200',
            documentFileId: 'schema-document'
        },
        {
            _id: 'schema-other-policy',
            name: 'Other',
            iri: '#other',
            topicId: '0.0.999',
            documentFileId: 'schema-document'
        }
    ]);
    const tokens = fakeCollection([
        {
            _id: 'token-1',
            tokenId: '0.0.5005',
            tokenName: 'Carbon',
            tokenSymbol: 'CO2',
            tokenType: 'fungible',
            decimals: 2,
            initialSupply: 0,
            enableAdmin: true,
            enableFreeze: false,
            enableKYC: false,
            enableWipe: true
        },
        {
            _id: 'token-unused',
            tokenId: '0.0.6006',
            tokenName: 'Unused'
        }
    ]);
    const artifacts = fakeCollection([
        {
            _id: 'artifact-1',
            uuid: 'artifact-uuid',
            policyId: 'policy-good',
            name: 'logo',
            extention: 'png'
        }
    ]);
    const chunks = fakeCollection([
        { _id: 'chunk-2', uuid: 'artifact-uuid', number: 2, data: { buffer: Buffer.from('world') } },
        { _id: 'chunk-1', uuid: 'artifact-uuid', number: 1, data: { buffer: Buffer.from('hello ') } }
    ]);

    const collections = {
        Policy: policies,
        Schema: schemas,
        Token: tokens,
        Artifact: artifacts,
        ArtifactChunk: chunks
    };
    const gridFS = fakeGridFS(files);

    const migration = Object.create(ReleaseMigration.prototype);
    migration.ctx = 'session-1';
    migration.getCollection = (name) => {
        if (!collections[name]) {
            throw new Error(`Unexpected collection ${name}`);
        }
        return collections[name];
    };
    migration.createGridFS = () => gridFS;

    return { migration, collections, gridFS, files };
}

function setupTwoPolicies() {
    const state = setup();
    const [first, next] = state.collections.Policy.documents;
    Object.assign(first, { ...next, ...first, topicId: next.topicId });
    state.files.set(first.configFileId, state.files.get(next.configFileId));
    return { ...state, first, next };
}

async function assertNextMigrated(next, files) {
    const expected = await expectedHash();
    assert.equal(next.hash, expected.hash);
    assert.notEqual(next.hashMapFileId, 'old-map-good');
    assert.deepEqual(JSON.parse(files.get(next.hashMapFileId).toString()), JSON.parse(JSON.stringify(expected.hashMap)));
    assert.equal(files.has('old-map-good'), false);
}

async function expectedHash() {
    const data = {
        policy: {
            _id: 'policy-good',
            id: 'policy-good',
            name: 'Good',
            description: 'Policy with a file config',
            version: '1.0.0',
            topicId: '0.0.200',
            policyRoles: ['Registrant'],
            policyGroups: [],
            policyTopics: [],
            policyTokens: [],
            config: policyConfig('https://registry.example.com/api/good')
        },
        schemas: [{
            _id: 'schema-1',
            id: 'schema-1',
            name: 'Project',
            description: 'Project',
            iri: SCHEMA_IRI,
            topicId: '0.0.200',
            document: schemaDocument
        }],
        tokens: [{
            _id: 'token-1',
            tokenId: '0.0.5005',
            tokenName: 'Carbon',
            tokenSymbol: 'CO2',
            tokenType: 'fungible',
            decimals: 2,
            initialSupply: 0,
            enableAdmin: true,
            enableFreeze: false,
            enableKYC: false,
            enableWipe: true
        }],
        artifacts: [{
            uuid: 'artifact-uuid',
            name: 'logo',
            extention: 'png',
            data: Buffer.from('hello world')
        }],
        type: 'id'
    };
    const model = await PolicyLoader.create(data, HashComparator.options);
    return await HashComparator.createHashMap(model);
}

describe('Migration v3-8-1: recompute policy hashes', () => {
    let originalConsoleError;
    let errors;

    beforeEach(() => {
        errors = [];
        originalConsoleError = console.error;
        console.error = (...args) => {
            errors.push(args);
        };
    });

    afterEach(() => {
        console.error = originalConsoleError;
    });

    for (const phase of ['write', 'final']) {
        it(`keeps the old map after an asynchronous upload ${phase} error and continues`, async () => {
            const { migration, gridFS, files, first, next } = setupTwoPolicies();
            const open = gridFS.openUploadStream;
            gridFS.openUploadStream = () => {
                gridFS.openUploadStream = open;
                const stream = new Writable({
                    write(data, encoding, done) {
                        setImmediate(done, phase === 'write' ? new Error('upload failed') : null);
                    },
                    final(done) {
                        setImmediate(done, new Error('upload failed'));
                    }
                });
                stream.id = 'incomplete';
                return stream;
            };
            await migration.up();

            assert.equal(first.hash, 'old-hash-broken');
            assert.equal(first.hashMapFileId, 'old-map-broken');
            assert.ok(files.has(first.hashMapFileId));
            assert.equal(errors.length, 1);
            assert.match(errors[0][0], /policy-broken/);
            assert.match(errors[0][1].message, /upload failed/);
            await assertNextMigrated(next, files);
        });
    }

    for (const result of [
        { acknowledged: false, matchedCount: 1 },
        { acknowledged: true, matchedCount: 0 }
    ]) {
        it(`keeps both maps and continues for update result ${JSON.stringify(result)}`, async () => {
            const { migration, collections, files, first, next } = setupTwoPolicies();
            const db = collections.Policy;
            const update = db.updateOne.bind(db);
            const original = files.get(first.hashMapFileId);
            let proposed;
            db.updateOne = async (filter, changes, options) => {
                if (filter._id === first._id) {
                    proposed = changes.$set.hashMapFileId;
                    return result;
                }
                return update(filter, changes, options);
            };
            await migration.up();

            assert.equal(first.hash, 'old-hash-broken');
            assert.equal(first.hashMapFileId, 'old-map-broken');
            assert.deepEqual(files.get(first.hashMapFileId), original);
            assert.ok(proposed && proposed !== first.hashMapFileId);
            assert.ok(JSON.parse(files.get(proposed).toString()).tree);
            assert.equal(errors.length, 1);
            assert.match(errors[0][0], /policy-broken/);
            assert.equal(errors[0][2].oldHashMapFileId, first.hashMapFileId);
            assert.equal(errors[0][2].hashMapFileId, proposed);
            await assertNextMigrated(next, files);
        });
    }

    it('keeps both maps and continues when the policy update response is lost', async () => {
        const { migration, collections, files, first, next } = setupTwoPolicies();
        const db = collections.Policy;
        const update = db.updateOne.bind(db);
        db.updateOne = async (filter, changes, options) => {
            const result = await update(filter, changes, options);
            if (filter._id === first._id) {
                throw new Error('lost response');
            }
            return result;
        };
        await migration.up();

        assert.notEqual(first.hashMapFileId, 'old-map-broken');
        assert.ok(files.has('old-map-broken') && files.has(first.hashMapFileId));
        assert.equal(errors.length, 1);
        assert.match(errors[0][1].message, /lost response/);
        await assertNextMigrated(next, files);
    });

    it('reports failed cleanup separately, keeps the replacement and continues', async () => {
        const { migration, files, gridFS, first, next } = setupTwoPolicies();
        const remove = gridFS.delete.bind(gridFS);
        gridFS.delete = async id => {
            if (id === 'old-map-broken') {
                throw new Error('delete failed');
            }
            await remove(id);
        };
        await migration.up();

        assert.equal(first.hash, (await expectedHash()).hash);
        assert.notEqual(first.hashMapFileId, 'old-map-broken');
        assert.ok(files.has(first.hashMapFileId));
        assert.equal(errors.length, 1);
        assert.match(errors[0][0], /cleanup.*policy-broken.*old-map-broken/);
        assert.match(errors[0][1].message, /delete failed/);
        await assertNextMigrated(next, files);
    });

    it('writes the same hash and hashMap as the shared calculation for the same data', async () => {
        const { migration, collections, files } = setup();
        await migration.up();

        const expected = await expectedHash();
        const policy = collections.Policy.documents.find((item) => item._id === 'policy-good');
        assert.equal(policy.hash, expected.hash);
        assert.notEqual(policy.hash, 'old-hash-good');
        assert.deepEqual(JSON.parse(files.get(policy.hashMapFileId).toString()), JSON.parse(JSON.stringify(expected.hashMap)));
    });

    it('loads only the schemas of the policy topic, the tokens of the config and the artifact chunks in order', async () => {
        const { migration, collections } = setup();
        await migration.up();

        assert.deepEqual(collections.Schema.calls.find[0].filter, { topicId: '0.0.200' });
        assert.deepEqual(collections.Token.calls.find[0].filter, { tokenId: { $in: ['0.0.5005'] } });
        assert.deepEqual(collections.Artifact.calls.find[0].filter, { policyId: 'policy-good' });
        assert.deepEqual(collections.ArtifactChunk.calls.find[0].filter, { uuid: 'artifact-uuid' });
        for (const name of ['Policy', 'Schema', 'Token', 'Artifact', 'ArtifactChunk']) {
            for (const call of collections[name].calls.find) {
                assert.equal(call.options.session, 'session-1');
            }
        }
    });

    it('replaces the hashMap file and deletes the old one', async () => {
        const { migration, collections, gridFS, files } = setup();
        await migration.up();

        const policy = collections.Policy.documents.find((item) => item._id === 'policy-good');
        assert.notEqual(policy.hashMapFileId, 'old-map-good');
        assert.ok(files.has(policy.hashMapFileId));
        assert.ok(gridFS.deleted.includes('old-map-good'));
        assert.equal(files.has('old-map-good'), false);
    });

    it('leaves a policy that fails unchanged, logs the error and goes on with the next one', async () => {
        const { migration, collections, gridFS, files } = setup();
        await migration.up();

        const broken = collections.Policy.documents.find((item) => item._id === 'policy-broken');
        assert.equal(broken.hash, 'old-hash-broken');
        assert.equal(broken.hashMapFileId, 'old-map-broken');
        assert.ok(files.has('old-map-broken'));
        assert.equal(gridFS.deleted.includes('old-map-broken'), false);
        assert.equal(errors.length, 1);
        assert.match(String(errors[0][0]), /policy-broken/);

        const good = collections.Policy.documents.find((item) => item._id === 'policy-good');
        assert.notEqual(good.hash, 'old-hash-good');
    });

    it('skips a policy without a config', async () => {
        const { migration, collections, gridFS } = setup();
        await migration.up();

        const empty = collections.Policy.documents.find((item) => item._id === 'policy-without-config');
        assert.equal(empty.hash, 'old-hash-empty');
        assert.equal(empty.hashMapFileId, 'old-map-empty');
        assert.equal(gridFS.deleted.includes('old-map-empty'), false);
        assert.equal(
            collections.Policy.calls.updateOne.some((call) => call.filter._id === 'policy-without-config'),
            false
        );
    });

    it('writes no null hash', async () => {
        const { migration, collections } = setup();
        await migration.up();

        for (const call of collections.Policy.calls.updateOne) {
            assert.equal(typeof call.update.$set.hash, 'string');
            assert.ok(call.update.$set.hash.length > 0);
        }
    });
});
