import { assert } from 'chai';
import { ObjectId } from '@mikro-orm/mongodb';
import { entities } from '../../../dist/entities.js';
import { COMMON_CONNECTION_CONFIG } from '../../../dist/helpers/db-helper.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

const values = {
    string: (name) => `${name} text`,
    number: () => 7,
    boolean: () => true,
    Date: () => new Date('2026-01-01T00:00:00Z'),
    ObjectId: () => new ObjectId('876543218765432187654321'),
    Binary: () => Buffer.from('bytes'),
    array: () => ['a', 'b'],
    Array: () => ['a', 'b'],
    any: () => ({ nested: [1, null, 'x'] }),
    unknown: () => ({ nested: [1, null, 'x'] }),
};
const defaults = { Schema: { category: 'POLICY' } };
const isStored = ({ persist, primary, serializedPrimaryKey }) => persist !== false && !primary && !serializedPrimaryKey;
const isFile = ({ name, runtimeType }) => /fileId$/i.test(name) || runtimeType === 'Buffer' || name === 'oldId';
const toJson = (value) => JSON.parse(JSON.stringify(value));

describe('Entity serialization', () => {
    let orm;
    let database;

    before(async () => {
        ({ orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities }));
    });

    async function assertJson(entity, row) {
        const collection = database.collection(orm.getMetadata().get(entity).collection);
        collection.rows = [];
        await collection.insertOne(row);
        const [item] = await orm.em.fork().find(entity, {});
        assert.deepEqual(toJson(item), { ...defaults[entity.name], ...toJson(collection.rows[0]), id: String(row._id) });
    }

    for (const entity of entities) {
        it(`${entity.name} returns its id and every stored field`, async () => {
            const fields = orm.getMetadata().get(entity).props
                .filter((prop) => isStored(prop) && !isFile(prop))
                .map(({ name, runtimeType }) => [name, values[runtimeType](name)]);
            assert.isNotEmpty(fields);
            await assertJson(entity, { _id: new ObjectId(), ...Object.fromEntries(fields) });
        });

        it(`${entity.name} returns only its id when nothing else is stored`, async () => {
            await assertJson(entity, { _id: new ObjectId() });
        });
    }
});
