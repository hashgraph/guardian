import assert from 'node:assert/strict';
import {
    BlockPropertiesModel,
    Hash3,
    HashComparator,
    Sha256
} from '../../dist/analytics/index.js';

const BASE_URL = 'https://registry.example.com/api/base';

function policyFile({ url = BASE_URL, dataType = 'vc-documents', extraBlock = false } = {}) {
    const children = [
        {
            id: 'b1',
            blockType: 'requestVcDocumentBlock',
            tag: 'submit',
            permissions: ['Registrant'],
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
            blockType: 'sendToGuardianBlock',
            tag: 'save',
            permissions: ['Registrant'],
            dataType,
            entityType: 'project',
            children: [],
            events: []
        }
    ];
    if (extraBlock) {
        children.push({
            id: 'b4',
            blockType: 'informationBlock',
            tag: 'info',
            permissions: ['Registrant'],
            uiMetaData: { title: 'Done' },
            children: [],
            events: []
        });
    }
    return {
        policy: {
            id: 'policy-1',
            name: 'Hash test',
            description: 'Policy for the hash tests',
            version: '1.0.0',
            policyRoles: ['Registrant'],
            policyGroups: [],
            policyTopics: [],
            policyTokens: [],
            config: {
                id: 'root',
                blockType: 'interfaceContainerBlock',
                tag: 'root',
                permissions: ['ANY_ROLE'],
                children,
                events: []
            }
        },
        schemas: [],
        tokens: [],
        artifacts: []
    };
}

async function hashOf(file) {
    const model = await HashComparator.createModelByFile(file);
    return await HashComparator.createHashMap(model);
}

function blockPropertiesHash(properties) {
    return new BlockPropertiesModel({ blockType: 'httpRequestBlock', ...properties })
        .hash(HashComparator.options);
}

describe('Policy hash collision resistance', () => {
    describe('Hash3', () => {
        it('returns a base58 SHA-256 value', () => {
            const result = new Hash3().add('httpRequestBlock').result();
            assert.match(result, /^[1-9A-HJ-NP-Za-km-z]{43,44}$/);
        });

        it('gives equal results for equal input', () => {
            const first = new Hash3().add('a').add('b').result();
            const second = new Hash3().add('a').add('b').result();
            assert.equal(first, second);
        });

        it('keeps the boundary between pieces', () => {
            const first = new Hash3().add('ab').add('c').result();
            const second = new Hash3().add('a').add('bc').result();
            assert.notEqual(first, second);
        });

        it('starts from an empty list after clear', () => {
            const hash = new Hash3().add('x');
            hash.clear();
            assert.equal(hash.add('y').result(), new Hash3().add('y').result());
        });

        it('aggregate equals add of each argument followed by result', () => {
            assert.equal(Hash3.aggregate('a', 'b', 'c'), new Hash3().add('a').add('b').add('c').result());
        });
    });

    describe('Sha256.hash', () => {
        it('returns base58 of the digest', () => {
            assert.match(Sha256.hash(Buffer.from('artifact')), /^[1-9A-HJ-NP-Za-km-z]{43,44}$/);
        });

        it('gives different values for different data and equal values for equal data', () => {
            assert.notEqual(Sha256.hash(Buffer.from('a')), Sha256.hash(Buffer.from('b')));
            assert.equal(Sha256.hash(Buffer.from('a')), Sha256.hash(Buffer.from('a')));
        });

        it('hashes empty and missing data as an empty string without an error', () => {
            const empty = Sha256.hash('');
            assert.equal(Sha256.hash(undefined), empty);
            assert.equal(Sha256.hash(Buffer.from('')), empty);
            assert.notEqual(empty, '');
        });
    });

    describe('block properties', () => {
        it('a comma inside a value does not move the boundary between properties', () => {
            const twoProperties = blockPropertiesHash({ method: 'POST', url: 'https://good.example/api' });
            const oneProperty = blockPropertiesHash({ method: 'POST,url:https://good.example/api' });
            assert.notEqual(twoProperties, oneProperty);
        });

        it('a colon inside a property name does not move the boundary between name and value', () => {
            assert.notEqual(blockPropertiesHash({ 'a:b': 'c' }), blockPropertiesHash({ a: 'b:c' }));
        });

        it('preserves JSON types and distinguishes containers from their scalar markers', () => {
            const values = [false, 'false', true, 'true', 0, '0', null, 'null', [], {}];
            const hashes = values.map(value => blockPropertiesHash({ settings: { value } }));
            assert.equal(new Set(hashes).size, values.length);
        });

        it('equal properties give equal results', () => {
            assert.equal(
                blockPropertiesHash({ method: 'POST', url: 'https://good.example/api' }),
                blockPropertiesHash({ method: 'POST', url: 'https://good.example/api' })
            );
        });
    });

    describe('policy hash', () => {
        it('two URLs that collided on 32-bit weights give different policy hashes', async () => {
            const first = await hashOf(policyFile({ url: 'https://registry.example.com/api/58431' }));
            const second = await hashOf(policyFile({ url: 'https://registry.example.com/api/112617' }));
            assert.notEqual(first.hash, second.hash);
            assert.equal(HashComparator.compare(first, second), 85);
        });

        it('distinguishes boolean and string skipSaveState on a sendToGuardianBlock', async () => {
            const withSkipSaveState = (value) => {
                const file = policyFile();
                file.policy.config.children[2].skipSaveState = value;
                return hashOf(file);
            };
            const flag = await withSkipSaveState(false);
            const text = await withSkipSaveState('false');
            const copy = await withSkipSaveState(false);
            assert.notEqual(flag.hash, text.hash);
            assert.ok(HashComparator.compare(flag, text) < 100);
            assert.equal(flag.hash, copy.hash);
            assert.equal(HashComparator.compare(flag, copy), 100);
        });

        it('preserves role boundaries and ignores selection order', async () => {
            const withRoles = (permissions) => {
                const file = policyFile();
                file.policy.policyRoles = ['Registrant', 'Audit', 'Review', 'AuditReview'];
                file.policy.config.children[1].permissions = permissions;
                return hashOf(file);
            };
            const separate = await withRoles(['Audit', 'Review']);
            const combined = await withRoles(['AuditReview']);
            const reversed = await withRoles(['Review', 'Audit']);
            assert.notEqual(separate.hash, combined.hash);
            assert.ok(HashComparator.compare(separate, combined) < 100);
            assert.equal(separate.hash, reversed.hash);
            assert.equal(HashComparator.compare(separate, reversed), 100);
        });

        it('the same policy gives the same hash', async () => {
            const first = await hashOf(policyFile());
            const second = await hashOf(policyFile());
            assert.equal(first.hash, second.hash);
        });
    });

    describe('similarity rates stay as before', () => {
        let base;

        before(async () => {
            base = await hashOf(policyFile());
        });

        it('same policy: 100', async () => {
            assert.equal(HashComparator.compare(base, await hashOf(policyFile())), 100);
        });

        it('another URL: 85', async () => {
            const other = await hashOf(policyFile({ url: 'https://registry.example.com/api/other' }));
            assert.equal(HashComparator.compare(base, other), 85);
        });

        it('another dataType in sendToGuardianBlock: 85', async () => {
            const other = await hashOf(policyFile({ dataType: 'hedera' }));
            assert.equal(HashComparator.compare(base, other), 85);
        });

        it('one more block: 78', async () => {
            const other = await hashOf(policyFile({ extraBlock: true }));
            assert.equal(HashComparator.compare(base, other), 78);
        });
    });
});
