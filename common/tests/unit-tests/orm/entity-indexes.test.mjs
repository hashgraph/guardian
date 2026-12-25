import { assert } from 'chai';
import { readFileSync } from 'node:fs';
import { entities } from '../../../dist/entities.js';
import { COMMON_CONNECTION_CONFIG } from '../../../dist/helpers/db-helper.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

const expected = JSON.parse(readFileSync(new URL('../../fixtures/orm/entity-indexes.json', import.meta.url), 'utf8'));

const toComparable = (indexes) => indexes
    .map(({ collection, spec, options }) => ({ collection, key: Object.entries(spec), options }))
    .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));

describe('Entity indexes', () => {
    it('are the same as in the previous release, with the same order of fields', async () => {
        const { orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        await orm.schema.ensureIndexes();
        const created = database.operations.filter(({ operation }) => operation === 'createIndex');
        assert.deepEqual(toComparable(JSON.parse(JSON.stringify(created))), toComparable(expected));
    });
});
