import { assert } from 'chai';
import { Migration as BaseMigration } from '@mikro-orm/migrations-mongodb';
import { Settings } from '../../../dist/entity/settings.js';
import { COMMON_CONNECTION_CONFIG } from '../../../dist/helpers/db-helper.js';
import { Migration } from '../../../dist/helpers/migration.js';
import { createMemoryDriver, MemoryDatabase } from '../../helpers/memory-database.mjs';

const createMigration = (name, action) => ({
    name,
    class: class extends BaseMigration {
        async up() {
            await action?.();
            await this.getCollection('changes').insertOne({ name });
        }
    },
});

describe('Migration', () => {
    let database;

    beforeEach(() => {
        database = new MemoryDatabase();
    });

    const run = (migrationsList, oldNames) => Migration({
        ...COMMON_CONNECTION_CONFIG,
        driver: createMemoryDriver(database),
        dbName: 'test',
        clientUrl: 'mongodb://127.0.0.1:1',
        entities: [Settings],
        migrations: { migrationsList, transactional: false },
    }, oldNames);
    const getNames = (collection) => database.collection(collection).rows.map(({ name }) => name);
    const setExecuted = (...names) => database.collection('mikro_orm_migrations')
        .insertMany(names.map((name) => ({ name, executed_at: new Date('2026-01-01T00:00:00Z') })));
    const getError = (promise) => promise.then(() => null, (error) => error.message);
    const isLockFree = () => {
        const [{ holder }] = database.collection('_migration_lock').rows;
        return holder === null;
    };

    it('runs a pending migration once and records it once', async () => {
        const list = [createMigration('v1'), createMigration('v2')];
        await setExecuted('v1');
        await run(list);
        await run(list);
        assert.deepEqual(getNames('changes'), ['v2']);
        assert.deepEqual(getNames('mikro_orm_migrations'), ['v1', 'v2']);
    });

    it('runs the missing old migrations first, in the given order', async () => {
        const list = ['v1', 'v2', 'v3', 'v4'].map((name) => createMigration(name));
        await setExecuted('v3');
        await run(list, ['v3', 'v2', 'v1']);
        assert.deepEqual(getNames('changes'), ['v2', 'v1', 'v4']);
        assert.deepEqual(getNames('mikro_orm_migrations'), ['v3', 'v2', 'v1', 'v4']);
    });

    it('creates the indexes after the migrations and before the lock is released', async () => {
        await run([createMigration('v1')]);
        const steps = database.operations
            .map(({ operation, collection, change }) => {
                if (collection === '_migration_lock') {
                    return change.$set && (change.$set.holder ? 'lock' : 'release');
                }
                return operation === 'createIndex' ? 'index' : collection;
            })
            .filter((step, index, all) => step && step !== all[index - 1]);
        assert.deepEqual(steps, ['lock', 'changes', 'mikro_orm_migrations', 'index', 'release']);
        assert.isNotEmpty(database.collection('settings').indexes);
        assert.isTrue(isLockFree());
    });

    it('releases the lock and creates no indexes when a migration fails', async () => {
        const failed = createMigration('v2', async () => {
            throw new Error('migration refused');
        });
        assert.include(await getError(run([createMigration('v1'), failed])), 'migration refused');
        assert.deepEqual(getNames('mikro_orm_migrations'), ['v1']);
        assert.isEmpty(database.collection('settings').indexes);
        assert.isTrue(isLockFree());
    });

    it('releases the lock and does not start when an index check fails', async () => {
        database.beforeCreateIndex = async () => {
            throw new Error('index refused');
        };
        assert.include(await getError(run([createMigration('v1')])), 'index refused');
        assert.deepEqual(getNames('mikro_orm_migrations'), ['v1']);
        assert.isTrue(isLockFree());
    });
});
