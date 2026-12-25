import { assert } from 'chai';
import { entities } from '../../../dist/entities.js';
import { DatabaseServer } from '../../../dist/database-modules/database-server.js';
import { BlockState } from '../../../dist/entity/block-state.js';
import { Policy } from '../../../dist/entity/policy.js';
import { PolicyRoles } from '../../../dist/entity/policy-roles.js';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '../../../dist/helpers/db-helper.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

const policyId = 'policy-id';
const lookups = {
    getUsersByRole: [PolicyRoles, 'role', (role) => new DatabaseServer().getUsersByRole(policyId, role)],
    getAllUsersByRole: [PolicyRoles, 'role', (role) => new DatabaseServer().getAllUsersByRole(policyId, 'uuid', role)],
    getGlobalGroup: [PolicyRoles, 'groupName', (name) => new DatabaseServer().getGlobalGroup(policyId, name)],
    getBlockState: [BlockState, 'blockTag', (tag) => new DatabaseServer().getBlockState(policyId, 'new-block-id', tag)],
    getPolicyByTag: [Policy, 'policyTag', (tag) => DatabaseServer.getPolicyByTag(tag)],
};

describe('Search by a text field', () => {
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

    for (const [method, [entity, field, search]] of Object.entries(lookups)) {
        for (const values of [['7', 7, 'text'], [7, '7', 'text']]) {
            it(`${method} finds only the value itself among ${JSON.stringify(values)}`, async () => {
                for (const value of values) {
                    await new DataBaseHelper(entity).save({ policyId, uuid: 'uuid', [field]: value });
                }
                for (const value of values) {
                    const found = [await search(value)].flat();
                    assert.deepEqual(found.map((row) => row[field]), [value]);
                }
            });
        }
    }
});
