import { assert } from 'chai';
import { ObjectId } from '@mikro-orm/mongodb';
import { entities } from '../../../dist/entities.js';
import { ArtifactChunk } from '../../../dist/entity/artifact-chunk.js';
import { Record } from '../../../dist/entity/record.js';
import { Settings } from '../../../dist/entity/settings.js';
import { Token } from '../../../dist/entity/token.js';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '../../../dist/helpers/db-helper.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

const inserts = {
    save: (helper, row) => helper.save(row),
    saveMany: (helper, row) => helper.saveMany([row]),
    insertMany: (helper, row) => helper.insertMany([row]),
    insertOrUpdate: (helper, row, key) => helper.insertOrUpdate([row], key),
    createMuchData: (helper, row) => helper.createMuchData(row, 1),
};
const updates = {
    save: (helper, row) => helper.save(row),
    saveMany: (helper, row) => helper.saveMany([row]),
    update: (helper, row) => helper.update(row),
    updateMany: (helper, row) => helper.updateMany([row]),
    updateByKey: (helper, row, key) => helper.updateByKey([row], key),
    insertOrUpdate: (helper, row, key) => helper.insertOrUpdate([row], key),
};

async function getError(action) {
    try {
        await action();
    } catch (error) {
        return error.message;
    }
    return null;
}

describe('Values from requests', () => {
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

    beforeEach(() => {
        database.collections.clear();
        database.operations = [];
    });

    describe('in a text or number field', () => {
        const fields = [
            [Settings, 'settings', { name: 'first' }, 'name', 'value', 'string'],
            [ArtifactChunk, 'artifact_chunk', { uuid: 'first' }, 'uuid', 'number', 'number'],
        ];
        const values = ['text', '5', '', 5, 0, true, false, { a: 1 }, ['x', 1], null];

        for (const [entity, collection, row, key, field, type] of fields) {
            const label = `${entity.name}.${field}`;

            for (const [method, insert] of Object.entries(inserts)) {
                it(`${method} stores any value of a new document as it is, ${label}`, async () => {
                    for (const value of values) {
                        database.collections.clear();
                        await insert(new DataBaseHelper(entity), { ...row, [field]: value }, key);
                        assert.deepEqual(database.collection(collection).rows.map((stored) => stored[field]), [value]);
                    }
                });
            }

            it(`a missing value stays missing, ${label}`, async () => {
                await new DataBaseHelper(entity).save({ ...row });
                assert.notProperty(database.collection(collection).rows[0], field);
            });

            it(`a number and its text are different values, ${label}`, async () => {
                const helper = new DataBaseHelper(entity);
                await helper.saveMany([5, '5'].map((value) => ({ ...row, [field]: value })));
                for (const value of [5, '5']) {
                    const found = await helper.find({ [field]: value });
                    assert.deepEqual(found.map((stored) => stored[field]), [value]);
                }
            });

            for (const [method, update] of Object.entries(updates)) {
                const change = async (stored, changes) => {
                    database.collections.clear();
                    const _id = new ObjectId();
                    await database.collection(collection).insertOne({ _id, ...row, ...stored });
                    const error = await getError(() => update(new DataBaseHelper(entity), { id: String(_id), ...row, ...changes }, key));
                    return { error, stored: database.collection(collection).rows[0] };
                };

                it(`${method} stores a right value and null, ${label}`, async () => {
                    for (const value of [type === 'string' ? 'new' : 7, type === 'string' ? '' : 0, null]) {
                        const result = await change({ [field]: type === 'string' ? 'old' : 1 }, { [field]: value });
                        assert.isNull(result.error);
                        assert.strictEqual(result.stored[field], value);
                    }
                });

                it(`${method} refuses a value of a wrong type, ${label}`, async () => {
                    const old = type === 'string' ? 'old' : 1;
                    for (const value of [type === 'string' ? 5 : 'text', true, { a: 1 }, ['x', 1]]) {
                        const result = await change({ [field]: old }, { [field]: value });
                        assert.include(result.error, `Trying to set ${label} of type '${type}' to `);
                        assert.strictEqual(result.stored[field], old);
                    }
                });

                it(`${method} changes other fields of a document that holds a wrong value, ${label}`, async () => {
                    const wrong = type === 'string' ? 5 : 'text';
                    const result = await change({ [field]: wrong }, { createDate: new Date(0) });
                    assert.isNull(result.error);
                    assert.strictEqual(result.stored[field], wrong);
                    assert.equal(result.stored.createDate.getTime(), 0);
                });

                it(`${method} refuses to write the same wrong value again, ${label}`, async () => {
                    const wrong = type === 'string' ? 5 : 'text';
                    const result = await change({ [field]: wrong }, { [field]: wrong });
                    assert.include(result.error, `Trying to set ${label} of type '${type}' to `);
                });
            }
        }

        for (const [method, update] of Object.entries(updates)) {
            it(`${method} reads a number from its text in a number field`, async () => {
                for (const [value, stored] of [['7', 7], ['-7.5', -7.5], ['0', 0], ['', null], ['07', null], [' 7', null], ['7px', null]]) {
                    database.collections.clear();
                    const _id = new ObjectId();
                    await database.collection('artifact_chunk').insertOne({ _id, uuid: 'first', number: 1 });
                    const error = await getError(() =>
                        update(new DataBaseHelper(ArtifactChunk), { id: String(_id), uuid: 'first', number: value }, 'uuid'));
                    assert.strictEqual(error === null, stored !== null, `${value}: ${error}`);
                    assert.strictEqual(database.collection('artifact_chunk').rows[0].number, stored ?? 1);
                }
            });
        }

        it('a document that was only read is not written', async () => {
            await database.collection('settings').insertOne({ name: 'first', value: 5 });
            database.operations = [];
            const em = orm.em.fork();
            await em.find(Settings, {});
            await em.flush();
            assert.deepEqual(database.operations, []);
        });
    });

    describe('in a date field', () => {
        const timeZone = process.env.TZ;

        before(() => {
            process.env.TZ = 'Asia/Tokyo';
        });

        after(() => {
            if (timeZone === undefined) {
                delete process.env.TZ;
            } else {
                process.env.TZ = timeZone;
            }
        });

        for (const [value, stored] of [
            ['2026-01-01T10:00:00', '2026-01-01T01:00:00.000Z'],
            ['2026-01-01T10:00:00+03:00', '2026-01-01T07:00:00.000Z'],
            ['2026-01-01T10:00:00Z', '2026-01-01T10:00:00.000Z'],
            [1767261600000, '2026-01-01T10:00:00.000Z'],
            [true, '1970-01-01T00:00:00.001Z'],
        ]) {
            it(`${JSON.stringify(value)} is stored as ${stored} on a server in Tokyo`, async () => {
                await new DataBaseHelper(Record).save({ policyId: 'first', time: value });
                assert.equal(database.collection('record').rows[0].time.toISOString(), stored);
            });
        }

        for (const [method, insert] of Object.entries(inserts)) {
            it(`${method} replaces wrong dates of a new document with the current time`, async () => {
                for (const value of [true, false, ['x', 1]]) {
                    database.collections.clear();
                    const start = Date.now();
                    await insert(new DataBaseHelper(Settings), { name: 'first', createDate: value, updateDate: value }, 'name');
                    const [{ createDate, updateDate }] = database.collection('settings').rows;
                    assert.isAtLeast(createDate.getTime(), start);
                    assert.isAtLeast(updateDate.getTime(), start);
                }
            });
        }
    });

    describe('in the id of a new document', () => {
        const right = new ObjectId('876543218765432187654321');

        for (const [method, insert] of Object.entries(inserts)) {
            it(`${method} replaces a number with a new id`, async () => {
                for (const ids of [{ id: 5 }, { _id: 5 }, { id: 5, _id: right }, { id: null, _id: 5 }, { id: 0 }]) {
                    database.collections.clear();
                    await insert(new DataBaseHelper(Settings), { name: 'first', ...ids }, 'name');
                    const [row] = database.collection('settings').rows;
                    assert.match(String(row._id), /^[0-9a-f]{24}$/);
                    assert.notEqual(String(row._id), String(right));
                    assert.notProperty(row, 'id');
                }
            });

            if (method !== 'createMuchData') {
                it(`${method} keeps a right id and refuses other text`, async () => {
                    await insert(new DataBaseHelper(Settings), { name: 'first', id: String(right), _id: 5 }, 'name');
                    assert.equal(String(database.collection('settings').rows[0]._id), String(right));
                    database.collections.clear();
                    assert.isNotNull(await getError(() => insert(new DataBaseHelper(Settings), { name: 'first', id: '5' }, 'name')));
                    assert.deepEqual(database.collection('settings').rows, []);
                });
            }
        }

        it('create gives a new id in place of a number and leaves the request as it is', () => {
            for (const request of [{ name: 'first', id: 5 }, { name: 'first', _id: 5 }]) {
                const copy = { ...request };
                const { id } = new DataBaseHelper(Settings).create(request);
                assert.match(id, /^[0-9a-f]{24}$/);
                assert.deepEqual(request, copy);
            }
        });
    });

    describe('in a yes/no field of a stored document', () => {
        for (const [method, update] of Object.entries(updates)) {
            const change = async (stored, value) => {
                const row = { _id: new ObjectId(), tokenId: 'first', enableKYC: stored };
                await database.collection('token').insertOne(row);
                await update(new DataBaseHelper(Token), { id: String(row._id), tokenId: 'first', enableKYC: value }, 'tokenId');
                return database.collection('token').rows[0].enableKYC;
            };

            it(`${method} stores 0 as false and 1 as true`, async () => {
                assert.strictEqual(await change(true, 0), false);
                database.collections.clear();
                assert.strictEqual(await change(false, 1), true);
            });

            it(`${method} keeps null and refuses other numbers and text`, async () => {
                assert.strictEqual(await change(true, null), null);
                for (const value of [2, '1', 'true']) {
                    database.collections.clear();
                    assert.include(await getError(() => change(true, value)), 'Trying to set Token.enableKYC of type \'boolean\'');
                    assert.strictEqual(database.collection('token').rows[0].enableKYC, true);
                }
            });
        }
    });

    describe('in a sort direction', () => {
        const find = async (orderBy) => {
            await database.collection('settings').insertMany([{ name: 'b' }, { name: 'a' }, { name: 'c' }]);
            const rows = await new DataBaseHelper(Settings).find({}, { orderBy });
            return rows.map(({ name }) => name).join('');
        };

        for (const [direction, expected] of [
            ['ASC', 'abc'],
            ['asc', 'abc'],
            [1, 'abc'],
            ['DESC', 'cba'],
            ['desc', 'cba'],
            [-1, 'cba'],
            ['ascending', 'cba'],
            ['1', 'cba'],
            ['any text', 'cba'],
            ['', 'cba'],
        ]) {
            it(`${JSON.stringify(direction)} returns ${expected}`, async () => {
                assert.equal(await find({ name: direction }), expected);
            });
        }

        it('is read the same way from a list', async () => {
            assert.equal(await find([{ value: 'ascending' }, { name: 'ascending' }]), 'cba');
        });

        it('may be absent', async () => {
            assert.equal(await find(undefined), 'bac');
        });
    });
});
