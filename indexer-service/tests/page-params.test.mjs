import assert from 'node:assert/strict';
import { COMMON_CONNECTION_CONFIG, DataBaseUtils, Logs } from '@indexer/common';
import { entities } from '@indexer/common/dist/entities.js';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';

describe('Sort direction of a page request', () => {
    let orm;

    before(async () => {
        const memory = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        orm = memory.orm;
        await memory.database.collection('logs').insertMany([{ tag: 'b' }, { tag: 'a' }, { tag: 'c' }]);
    });

    for (const [direction, expected] of [
        ['ASC', 'abc'],
        ['asc', 'abc'],
        ['DESC', 'cba'],
        ['desc', 'cba'],
        ['ascending', 'cba'],
        ['1', 'cba'],
        ['any text', 'cba'],
    ]) {
        it(`${direction} returns ${expected}`, async () => {
            const { orderBy, limit, offset } = DataBaseUtils.pageParams(10, 0, 100, 'tag', direction);
            const rows = await orm.em.fork().find(Logs, {}, { orderBy, limit, offset });
            assert.equal(rows.map(({ tag }) => tag).join(''), expected);
        });
    }

    it('is left to the database when it is repeated', () => {
        const direction = ['DESC', 'ASC'];
        const { order, orderBy, aggregateOrderBy } = DataBaseUtils.pageParams(10, 0, 100, 'tag', direction);
        assert.deepEqual([order, orderBy, aggregateOrderBy], [{ tag: direction }, { tag: direction }, { tag: -1 }]);
    });

    it('is not set without a direction', () => {
        assert.deepEqual(DataBaseUtils.pageParams(10, 0, 100, 'tag', ''), { limit: 10, offset: 0, order: {} });
    });
});
