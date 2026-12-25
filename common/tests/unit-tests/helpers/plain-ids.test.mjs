import { assert } from 'chai';
import { ObjectId } from '@mikro-orm/mongodb';
import { cloneWithPlainIds, toPlainIds } from '../../../dist/helpers/plain-ids.js';

const text = '0102030405060708090a0b0c';
const plain = { buffer: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) };

describe('Ids in copies of documents', () => {
    it('are objects that hold the bytes of the id', () => {
        assert.deepEqual(cloneWithPlainIds(new ObjectId(text)), plain);
        assert.equal(
            JSON.stringify(cloneWithPlainIds({ _id: new ObjectId(text) })),
            '{"_id":{"buffer":{"0":1,"1":2,"2":3,"3":4,"4":5,"5":6,"6":7,"7":8,"8":9,"9":10,"10":11,"11":12}}}'
        );
    });

    it('are replaced on every level, everything else stays the same', () => {
        const date = new Date('2026-01-01T00:00:00Z');
        const source = {
            _id: new ObjectId(text),
            list: [new ObjectId(text), 'text', { fileId: new ObjectId(text), empty: null, missing: undefined }],
            date,
            bytes: Buffer.from('text'),
            lookup: new Map([['key', 1]]),
        };
        const copy = cloneWithPlainIds(source);
        assert.deepEqual(copy._id, plain);
        assert.deepEqual(copy.list, [plain, 'text', { fileId: plain, empty: null, missing: undefined }]);
        assert.deepEqual(copy.date, date);
        assert.equal(Buffer.from(copy.bytes).toString(), 'text');
        assert.equal(copy.lookup.get('key'), 1);
    });

    it('do not change the source', () => {
        const source = { _id: new ObjectId(text), list: [{ fileId: new ObjectId(text) }] };
        cloneWithPlainIds(source).list[0].name = 'copy';
        assert.instanceOf(source._id, ObjectId);
        assert.instanceOf(source.list[0].fileId, ObjectId);
        assert.notProperty(source.list[0], 'name');
    });

    it('a value without ids is returned as it is, its clone is a new object', () => {
        const source = { list: [{ a: 1 }] };
        assert.strictEqual(toPlainIds(source), source);
        assert.notStrictEqual(cloneWithPlainIds(source), source);
        assert.deepEqual(cloneWithPlainIds(source), source);
        for (const value of [null, undefined, 5, 'text', false]) {
            assert.strictEqual(cloneWithPlainIds(value), value);
        }
    });

    it('a value that refers to itself is copied', () => {
        const source = { _id: new ObjectId(text), children: [] };
        source.children.push({ parent: source });
        const copy = cloneWithPlainIds(source);
        assert.deepEqual(copy._id, plain);
        assert.lengthOf(copy.children, 1);
    });
});
