import assert from 'node:assert/strict';
import { entities } from '@guardian/common/entities';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { createMemoryOrm } from '../../../common/tests/helpers/memory-database.mjs';
import { VcDocumentLoader, VpDocumentLoader } from '../../dist/policy-engine/helpers/policy-data/loaders/index.js';

const policyId = 'policy-id';

describe('Number of the documents of a policy', () => {
    let originalOrm;
    let database;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        const memory = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        DataBaseHelper.orm = memory.orm;
        database = memory.database;
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    beforeEach(() => {
        database.collections.clear();
    });

    for (const [label, Loader, collection, dryRunClass] of [
        ['VC', VcDocumentLoader, 'vc_document', 'VcDocumentCollection'],
        ['VP', VpDocumentLoader, 'vp_document', 'VpDocumentCollection'],
    ]) {
        const rows = [
            { policyId, owner: 'did:first' },
            { policyId, owner: 'did:first' },
            { policyId, owner: 'did:second' },
            { policyId: 'other-policy', owner: 'did:first' },
        ];

        it(`${label} documents of a published policy are counted without options`, async () => {
            await database.collection(collection).insertMany(rows);
            const loader = new Loader(policyId, 'topic', 'topic', false);
            assert.equal(await loader.get({ owner: 'did:first' }, null, true), 2);
        });

        it(`${label} documents of a policy in dry run are counted without options`, async () => {
            await database.collection('dry_run').insertMany([
                ...rows.map((row) => ({ ...row, dryRunId: row.policyId, dryRunClass })),
                { policyId, dryRunId: policyId, dryRunClass: 'Message', owner: 'did:first' },
            ]);
            const loader = new Loader(policyId, 'topic', 'topic', true);
            assert.equal(await loader.get({ owner: 'did:first' }, null, true), 2);
        });
    }
});
