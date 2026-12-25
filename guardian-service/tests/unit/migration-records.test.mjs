import { assert } from 'chai';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ObjectId } from '@mikro-orm/mongodb';
import { entities } from '@guardian/common/entities';
import { COMMON_CONNECTION_CONFIG } from '@guardian/common/helpers/db-helper';
import { Migration } from '@guardian/common/helpers/migration';
import { createMemoryDriver, MemoryDatabase } from '../../../common/tests/helpers/memory-database.mjs';

const path = fileURLToPath(new URL('../../dist/migrations', import.meta.url));
const previousRelease = [
    'v2-4-0', 'v2-7-0', 'v2-9-0', 'v2-11-0', 'v2-12-0', 'v2-13-0', 'v2-16-0', 'v2-17-0', 'v2-18-0',
    'v2-20-0', 'v2-23-1', 'v2-27-1', 'v2-28-0', 'v3-3-1', 'v3-4-2', 'v3-7-0', 'v3-7-1', 'v3-8-1',
];

describe('Migration records of the previous release', () => {
    const run = async (names) => {
        const database = new MemoryDatabase();
        const records = database.collection('mikro_orm_migrations');
        records.rows = names.map((name) => ({ _id: new ObjectId(), name, executed_at: new Date('2026-01-01T00:00:00Z') }));
        await Migration({
            ...COMMON_CONNECTION_CONFIG,
            driver: createMemoryDriver(database),
            dbName: 'test',
            clientUrl: 'mongodb://127.0.0.1:1',
            migrations: { path, transactional: false },
            entities,
        }, previousRelease.slice(0, 13));
        const inserted = database.operations.filter(({ operation }) => operation === 'insert');
        return inserted.map(({ collection, row }) => [collection, row.name]);
    };

    it('name every migration of this release', () => {
        const files = readdirSync(path).filter((name) => name.endsWith('.js')).map((name) => name.slice(0, -3));
        assert.sameMembers(files, previousRelease);
    });

    it('stop every migration from running again', async () => {
        assert.deepEqual(await run(previousRelease), []);
    });

    it('let only the migration without a record run', async () => {
        assert.deepEqual(await run(previousRelease.slice(0, -1)), [['mikro_orm_migrations', 'v3-8-1']]);
    });
});
