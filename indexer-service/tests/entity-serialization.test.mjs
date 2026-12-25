import assert from 'node:assert/strict';
import { ObjectId } from '@mikro-orm/mongodb';
import { COMMON_CONNECTION_CONFIG } from '@indexer/common';
import { entities } from '@indexer/common/dist/entities.js';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';

const values = {
    string: (name) => `${name} text`,
    number: () => 7,
    boolean: () => true,
    Date: () => new Date('2026-01-01T00:00:00Z'),
    ObjectId: () => new ObjectId('876543218765432187654321'),
    array: () => ['a', 'b'],
    Array: () => ['a', 'b'],
    any: () => ({ nested: [1, null, 'x'] }),
    unknown: () => ({ nested: [1, null, 'x'] }),
};
const isStored = ({ persist, primary, serializedPrimaryKey }) => persist !== false && !primary && !serializedPrimaryKey;
const toJson = (value) => JSON.parse(JSON.stringify(value));

describe('Indexer entity serialization', () => {
    let orm;
    let database;

    before(async () => {
        ({ orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities }));
    });

    async function assertJson(entity, fields) {
        const collection = database.collection(orm.getMetadata().get(entity).collection);
        const _id = new ObjectId();
        collection.rows = [];
        await collection.insertOne({ _id, ...fields });
        const [item] = await orm.em.fork().find(entity, {});
        assert.deepEqual(toJson(item), { id: String(_id), ...toJson(fields) });
    }

    for (const entity of entities) {
        it(`${entity.name} returns its id and every stored field, and no _id`, async () => {
            const fields = orm.getMetadata().get(entity).props
                .filter(isStored)
                .map(({ name, runtimeType }) => [name, values[runtimeType](name)]);
            assert.notEqual(fields.length, 0);
            await assertJson(entity, Object.fromEntries(fields));
        });

        it(`${entity.name} returns only its id when nothing else is stored`, async () => {
            await assertJson(entity, {});
        });
    }
});
