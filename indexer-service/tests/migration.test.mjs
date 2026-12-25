import assert from 'node:assert/strict';
import { Migration as BaseMigration } from '@mikro-orm/migrations-mongodb';
import { COMMON_CONNECTION_CONFIG, Logs, Migration } from '@indexer/common';
import { createMemoryDriver, MemoryDatabase } from '../../common/tests/helpers/memory-database.mjs';

const createMigration = (name) => ({
    name,
    class: class extends BaseMigration {
        async up() {
            await this.getCollection('changes').insertOne({ name });
        }
    },
});

describe('Indexer migration', () => {
    let database;

    beforeEach(() => {
        database = new MemoryDatabase();
    });

    const run = (names, oldNames) => Migration({
        ...COMMON_CONNECTION_CONFIG,
        driver: createMemoryDriver(database),
        dbName: 'test',
        clientUrl: 'mongodb://127.0.0.1:1',
        entities: [Logs],
        migrations: { migrationsList: names.map(createMigration), transactional: false },
    }, oldNames);
    const getNames = (collection) => database.collection(collection).rows.map(({ name }) => name);
    const setExecuted = (...names) => database.collection('mikro_orm_migrations')
        .insertMany(names.map((name) => ({ name, executed_at: new Date('2026-01-01T00:00:00Z') })));

    it('runs a pending migration once and records it once', async () => {
        await setExecuted('v1');
        await run(['v1', 'v2']);
        await run(['v1', 'v2']);
        assert.deepEqual(getNames('changes'), ['v2']);
        assert.deepEqual(getNames('mikro_orm_migrations'), ['v1', 'v2']);
    });

    it('runs the missing old migrations first, in the given order', async () => {
        await setExecuted('v3');
        await run(['v1', 'v2', 'v3', 'v4'], ['v3', 'v2', 'v1']);
        assert.deepEqual(getNames('changes'), ['v2', 'v1', 'v4']);
        assert.deepEqual(getNames('mikro_orm_migrations'), ['v3', 'v2', 'v1', 'v4']);
    });
});
