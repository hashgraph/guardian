import { assert } from 'chai';
import { MikroORM } from '@mikro-orm/core';
import { entities } from '../../../dist/entities.js';
import { connectDatabase } from '../../../dist/helpers/connect-database.js';
import { COMMON_CONNECTION_CONFIG } from '../../../dist/helpers/db-helper.js';
import { mongoForLoggingInitialization } from '../../../dist/helpers/mongo-logging-initialization.js';
import { createMemoryDriver, MemoryDatabase } from '../../helpers/memory-database.mjs';

const target = { dbName: 'test', clientUrl: 'mongodb://127.0.0.1:1' };
const starts = {
    'service database': {
        start: (options) => connectDatabase({ ...COMMON_CONNECTION_CONFIG, ...target, ensureIndexes: true, entities, ...options }),
        collections: ['policy', 'schema', 'token'],
    },
    'log database': {
        start: (options) => mongoForLoggingInitialization({ ...target, ...options }),
        collections: ['log'],
    },
};

describe('Database connection at start', () => {
    const environment = {};

    before(() => {
        for (const [name, value] of Object.entries({ DB_LOGGER_NAME: 'logger', DB_LOGGER_HOST: '127.0.0.1:1', TRANSPORTS: 'MONGO' })) {
            environment[name] = process.env[name];
            process.env[name] = value;
        }
    });

    after(() => {
        for (const [name, value] of Object.entries(environment)) {
            if (value === undefined) {
                delete process.env[name];
            } else {
                process.env[name] = value;
            }
        }
    });

    for (const [name, { start, collections }] of Object.entries(starts)) {
        describe(name, () => {
            let database;
            let driver;

            beforeEach(() => {
                database = new MemoryDatabase();
                driver = createMemoryDriver(database);
            });

            it('is ready only after its indexes are checked', async () => {
                let release;
                const gate = new Promise((resolve) => {
                    release = resolve;
                });
                const requested = new Promise((resolve) => {
                    database.beforeCreateIndex = () => {
                        resolve('index check');
                        return gate;
                    };
                });
                let isReady = false;
                const started = start({ driver }).then((orm) => {
                    isReady = true;
                    return orm;
                });
                assert.equal(await Promise.race([requested, started.then(() => 'ready')]), 'index check');
                await new Promise(setImmediate);
                assert.isFalse(isReady);
                release();
                assert.instanceOf(await started, MikroORM);
                for (const collection of collections) {
                    assert.isNotEmpty(database.collection(collection).indexes, collection);
                }
            });

            it('does not start when an index check fails', async () => {
                database.beforeCreateIndex = async () => {
                    throw new Error('index refused');
                };
                const result = await start({ driver }).then(() => 'ready', (error) => error.message);
                assert.include(result, 'index refused');
                assert.isTrue(database.operations.every(({ operation }) => !['insert', 'update'].includes(operation)));
            });

            it('does not start when the database is down', async () => {
                const result = await start({ driverOptions: { serverSelectionTimeoutMS: 100 } })
                    .then(() => 'ready', (error) => error.message);
                assert.include(result, 'ECONNREFUSED');
            });
        });
    }
});
