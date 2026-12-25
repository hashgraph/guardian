import { assert } from 'chai';
import { ObjectId } from '@mikro-orm/mongodb';
import { entities } from '../../../dist/entities.js';
import { Settings } from '../../../dist/entity/settings.js';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '../../../dist/helpers/db-helper.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

const inserts = {
    save: (helper, row) => helper.save(row),
    saveMany: (helper, row) => helper.saveMany([row]),
    insertMany: (helper, row) => helper.insertMany([row]),
    insertOrUpdate: (helper, row) => helper.insertOrUpdate([row], 'name'),
    createMuchData: (helper, row) => helper.createMuchData(row, 1),
};
const updates = {
    save: (helper, row) => helper.save(row),
    saveMany: (helper, row) => helper.saveMany([row]),
    update: (helper, row) => helper.update(row),
    updateMany: (helper, row) => helper.updateMany([row]),
    updateByKey: (helper, row) => helper.updateByKey([row], 'name'),
    insertOrUpdate: (helper, row) => helper.insertOrUpdate([row], 'name'),
};

describe('DataBaseHelper saves changes', () => {
    let originalOrm;
    let helper;
    let collection;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        const { orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        DataBaseHelper.orm = orm;
        helper = new DataBaseHelper(Settings);
        collection = database.collection('settings');
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    beforeEach(() => {
        collection.rows = [];
    });

    for (const [method, insert] of Object.entries(inserts)) {
        it(`${method} writes a new document`, async () => {
            await insert(helper, { name: 'first', value: 'new' });
            assert.lengthOf(collection.rows, 1);
            const [{ _id, name, value, createDate }] = collection.rows;
            assert.instanceOf(_id, ObjectId);
            assert.instanceOf(createDate, Date);
            assert.deepEqual([name, value], ['first', 'new']);
        });
    }

    for (const [method, update] of Object.entries(updates)) {
        it(`${method} writes the change of a stored document and keeps its other fields`, async () => {
            const createDate = new Date('2026-01-01T00:00:00Z');
            await collection.insertMany([
                { name: 'first', value: 'old', createDate, updateDate: createDate },
                { name: 'second', value: 'old', createDate, updateDate: createDate },
            ]);
            const [first, second] = structuredClone(collection.rows.map(({ _id, ...row }) => row));
            await update(helper, { id: String(collection.rows[0]._id), name: 'first', value: 'new' });
            const [{ _id, updateDate, ...changed }, { _id: secondId, ...untouched }] = collection.rows;
            assert.lengthOf(collection.rows, 2);
            assert.deepEqual(changed, { name: 'first', value: 'new', createDate: first.createDate });
            assert.isAbove(updateDate.getTime(), createDate.getTime());
            assert.deepEqual(untouched, second);
        });
    }

    for (const [label, choose, left] of [
        ['one document', ([first]) => first, ['second', 'third']],
        ['a list of documents', ([first, second]) => [first, second], ['third']],
    ]) {
        it(`remove deletes ${label} and keeps the rest`, async () => {
            await collection.insertMany([{ name: 'first' }, { name: 'second' }, { name: 'third' }]);
            await helper.remove(choose(await helper.find({})));
            assert.deepEqual(collection.rows.map(({ name }) => name), left);
        });
    }

    it('updateByKey writes each document before it reads the next one', async () => {
        await collection.insertMany([{ name: 'first', value: 'old' }, { name: 'second', value: 'old' }]);
        const find = collection.find;
        collection.find = (filter) => {
            if (filter.name === 'broken') {
                throw new Error('read failed');
            }
            return find.call(collection, filter);
        };
        let failure;
        try {
            await helper.updateByKey([
                { name: 'first', value: 'new-1' },
                { name: 'second', value: 'new-2' },
                { name: 'broken', value: 'new-3' },
            ], 'name');
        } catch (error) {
            failure = error;
        } finally {
            collection.find = find;
        }
        assert.include(failure?.message, 'read failed');
        assert.deepEqual(collection.rows.map(({ value }) => value), ['new-1', 'new-2']);
    });
});
