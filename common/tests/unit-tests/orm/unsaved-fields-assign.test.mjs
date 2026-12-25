import { assert } from 'chai';
import { wrap } from '@mikro-orm/core';
import { ObjectId } from '@mikro-orm/mongodb';
import { entities } from '../../../dist/entities.js';
import { Policy } from '../../../dist/entity/policy.js';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '../../../dist/helpers/db-helper.js';
import { DatabaseServer } from '../../../dist/database-modules/database-server.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

describe('Entity fields that are not stored', () => {
    let originalOrm;
    let orm;
    let database;
    let collection;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        ({ orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities }));
        DataBaseHelper.orm = orm;
        collection = database.collection('policy');
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    beforeEach(() => {
        collection.rows = [];
    });

    it('can be copied from a new object to another one while they are empty', () => {
        const em = orm.em.fork();
        const failures = [];
        for (const entity of entities) {
            const { props } = orm.getMetadata().get(entity);
            const source = em.create(entity, {}, { partial: true });
            const target = em.create(entity, {}, { partial: true });
            for (const { name } of props.filter((prop) => prop.persist === false && !prop.serializedPrimaryKey)) {
                try {
                    wrap(target).assign({ [name]: source[name] });
                } catch (error) {
                    failures.push(error.message);
                }
            }
        }
        assert.deepEqual(failures, []);
    });

    it('do not stop a new policy object from being saved over a stored policy', async () => {
        const _id = new ObjectId();
        await collection.insertOne({ _id, name: 'stored' });
        const helper = new DataBaseHelper(Policy);
        await helper.save(helper.create({ _id, name: 'renamed' }));
        assert.deepEqual(collection.rows.map((row) => [String(row._id), row.name]), [[String(_id), 'renamed']]);
    });

    for (const [label, data, text] of [
        ['without config', { name: 'renamed' }, 'non-undefined'],
        ['with config null', { name: 'renamed', config: null }, 'non-null'],
    ]) {
        it(`a policy update ${label} is refused and writes nothing`, async () => {
            const _id = new ObjectId();
            await collection.insertOne({ _id, name: 'stored', policyRoles: ['role'] });
            database.operations = [];
            let failure;
            try {
                await DatabaseServer.updatePolicyConfig(String(_id), data);
            } catch (error) {
                failure = error;
            }
            assert.equal(failure?.message, `You must pass a ${text} value to the property config of entity Policy.`);
            assert.deepEqual(database.operations, []);
            assert.deepEqual(collection.rows, [{ _id, name: 'stored', policyRoles: ['role'] }]);
        });
    }
});
