import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '@indexer/common';
import { entities } from '@indexer/common/dist/entities.js';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';
import { SynchronizationAnalytics } from '../dist/helpers/synchronizers/synchronize-analytics.js';
import { SynchronizationTask } from '../dist/helpers/synchronization-task.js';
import '../dist/prototypes/date-prototype.js';

const day = 24 * 60 * 60 * 1000;

class Task extends SynchronizationTask {
    constructor(sync) {
        super('task', '0 0 0 1 1 *');
        this.sync = sync;
    }
}

describe('Synchronization of the Indexer', () => {
    let originalOrm;
    let database;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        const memory = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        DataBaseHelper.orm = memory.orm;
        database = memory.database;
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    beforeEach(() => {
        database.collections.clear();
    });

    const getTasks = () => database.collection('synchronization_task').rows.map(({ taskName }) => taskName);

    const run = async (sync) => {
        const task = new Task(sync);
        task.start(true);
        await delay(50);
        task.stop();
    };

    for (const [label, finish] of [
        ['a finished', () => {}],
        ['a failed', () => { throw new Error('sync failed'); }],
    ]) {
        it(`${label} task is stored only while it runs`, async () => {
            let running;
            await run(async () => {
                running = getTasks();
                finish();
            });
            assert.deepEqual(running, ['task']);
            assert.deepEqual(getTasks(), []);
        });
    }

    for (const [label, age, left] of [
        ['a task started two days ago is removed', 2 * day, []],
        ['a task started an hour ago stays', day / 24, ['task']],
    ]) {
        it(`${label} and the new one does not run`, async () => {
            let runs = 0;
            await database.collection('synchronization_task').insertOne({ taskName: 'task', date: new Date(Date.now() - age) });
            await run(async () => { runs++; });
            assert.equal(runs, 0);
            assert.deepEqual(getTasks(), left);
        });
    }

    it('the numbers of the landing page are stored', async () => {
        await database.collection('message').insertMany([
            { type: 'Standard Registry' },
            { type: 'Standard Registry' },
            { type: 'Policy', action: 'create-policy' },
            { type: 'Policy', action: 'publish-policy' },
            { type: 'VC-Document', action: 'create-vc-document' },
        ]);
        await database.collection('token_cache').insertMany([
            { type: 'FUNGIBLE_COMMON', decimals: '0', totalSupply: '5' },
            { type: 'NON_FUNGIBLE_UNIQUE', decimals: '0', totalSupply: '3' },
        ]);

        await new SynchronizationAnalytics('0 0 0 1 1 *').sync();

        const [{ _id, date, ...numbers }, ...rest] = database.collection('analytics').rows;
        assert.deepEqual(rest, []);
        assert.ok(date instanceof Date);
        assert.deepEqual(numbers, {
            registries: 2,
            methodologies: 1,
            projects: 1,
            totalIssuance: 8,
            totalSerialized: 3,
            totalFungible: 5,
        });
    });
});
