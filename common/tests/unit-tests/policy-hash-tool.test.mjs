import assert from 'node:assert/strict';
import { ObjectId } from '@mikro-orm/mongodb';
import { DatabaseServer } from '../../dist/database-modules/database-server.js';
import { PolicyImportExport } from '../../dist/import-export/policy.js';

const createId = (digit) => new ObjectId(String(digit).repeat(24));

const createComponents = (tools) => ({
    policy: {
        _id: createId(1),
        id: String(createId(1)),
        name: 'Policy',
        uuid: 'policy-uuid',
        policyTag: 'Tag_1',
        topicId: '0.0.1',
        version: '1.0.0',
        config: { blockType: 'interfaceContainerBlock', children: [] },
    },
    schemas: [],
    systemSchemas: [],
    tokens: [],
    artifacts: [],
    tags: [],
    tools,
    tests: [],
    formulas: [],
});

describe('Checksum of a policy that was stored by a previous release', () => {
    it('is the same without tools', () => {
        assert.equal(
            PolicyImportExport.getPolicyHash(createComponents([])),
            '96ae371a80c5e0ff993e9e63bbc57a1d0455eb149f586b5fd5e5806a550da501'
        );
    });

    it('is the same with a tool, the ids of the tool take part in it', () => {
        const tool = {
            _id: createId(2),
            id: String(createId(2)),
            name: 'Tool',
            hash: 'tool-hash',
            messageId: '1.1',
            uuid: 'tool-uuid',
            configFileId: createId(3),
            contentFileId: createId(4),
        };
        assert.equal(
            PolicyImportExport.getPolicyHash(createComponents([tool])),
            'f405664fe2ce587e19258bd76b3c998584548f2de69739f576d56844431cff8c'
        );
    });
});

describe('Exported file of a policy', () => {
    let getSchemaByType;

    before(() => {
        getSchemaByType = DatabaseServer.getSchemaByType;
        DatabaseServer.getSchemaByType = async () => null;
    });

    after(() => {
        DatabaseServer.getSchemaByType = getSchemaByType;
    });

    it('holds the bytes of a stored file id', async () => {
        const components = createComponents([]);
        components.policy.contentFileId = createId(5);
        const zip = await PolicyImportExport.generateZipFile(components);
        const { contentFileId } = JSON.parse(await zip.file('policy.json').async('string'));
        assert.deepEqual(contentFileId, { buffer: { ...new Array(12).fill(0x55) } });
    });
});
