import { assert } from 'chai';
import { ObjectId } from '@mikro-orm/mongodb';
import { entities } from '../../../dist/entities.js';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '../../../dist/helpers/db-helper.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

const createDate = new Date('2026-01-01T00:00:00Z');

describe('DataBaseHelper.updateMany', () => {
    let originalOrm;
    let orm;
    let database;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        ({ orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities }));
        DataBaseHelper.orm = orm;
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    for (const entity of entities) {
        it(`writes null into every empty stored field of ${entity.name} and nothing else`, async () => {
            const { collection: name, props } = orm.getMetadata().get(entity);
            const collection = database.collection(name);
            const row = { _id: new ObjectId(), createDate };
            collection.rows = [];
            await collection.insertOne(row);

            await new DataBaseHelper(entity).updateMany([{ id: String(row._id) }]);

            const [{ updateDate, ...stored }] = collection.rows;
            const fields = props.filter(({ persist }) => persist !== false).map((prop) => prop.name);
            const empty = Object.fromEntries(fields.map((field) => [field, null]));
            const defaults = entity.name === 'Schema' ? { category: 'POLICY' } : {};
            delete empty.updateDate;
            assert.instanceOf(updateDate, Date);
            assert.deepEqual(stored, { ...empty, ...defaults, ...row });
        });
    }

    it('returns the empty fields after the next read', async () => {
        const entity = entities.find(({ name }) => name === 'Tag');
        const _id = new ObjectId();
        await database.collection('tag').insertOne({ _id, name: 'old', owner: 'owner' });
        await new DataBaseHelper(entity).updateMany([{ id: String(_id), name: 'new' }]);
        const json = JSON.parse(JSON.stringify(await new DataBaseHelper(entity).findOne({ _id })));
        assert.include(json, { id: String(_id), name: 'new', owner: 'owner', description: null, status: null });
    });
});
