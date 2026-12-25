import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';
import { AnalyticsPolicyService } from '../dist/analytics/policy.service.js';
import { AnalyticsUtils } from '../dist/helpers/utils.js';

const folder = new URL('../dist/entity/', import.meta.url);
const files = readdirSync(folder).filter((file) => file.endsWith('.js'));
const modules = await Promise.all(files.map((file) => import(new URL(file, folder))));
const entities = modules.flatMap((module) => Object.values(module));

const filledByReport = ['AnalyticsDashboard', 'AnalyticsStatus', 'AnalyticsTokenCache', 'AnalyticsTopicCache'];
const serviceFields = ['_id', 'id', 'createDate', 'updateDate'];
const values = [5, '5', true, { a: 1 }, ['x', 1]];

describe('Wrong value types in the messages of a report', () => {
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
    });

    for (const entity of entities.filter(({ name }) => !filledByReport.includes(name))) {
        it(`${entity.name} stores a value of any type in every field as it is`, async () => {
            const server = new DatabaseServer();
            const { collection, props } = orm.getMetadata().get(entity);
            for (const { name } of props.filter((prop) => !serviceFields.includes(prop.name))) {
                for (const value of values) {
                    await server.save(entity, server.create(entity, { [name]: value }));
                    const stored = database.collection(collection).rows.at(-1)[name];
                    assert.deepEqual(stored, value, `${name}: ${JSON.stringify(value)}`);
                }
            }
        });
    }

    describe('a text instead of the number of schemas', () => {
        const { loadMessages } = AnalyticsUtils;

        afterEach(() => {
            AnalyticsUtils.loadMessages = loadMessages;
        });

        const createMessage = (index, schemas) => ({
            id: `1.${index}`,
            sequence_number: index,
            message: JSON.stringify({ type: 'Schema-Package', action: 'publish-schemas', schemas }),
        });

        for (const [label, search] of [
            ['a registry', (report) => AnalyticsPolicyService.searchByUser(report, { topicId: '0.0.2' })],
            ['a policy', (report) => AnalyticsPolicyService.searchByPolicy(report, { topicId: '0.0.2' })],
        ]) {
            it(`does not stop the reading of the topic of ${label}`, async () => {
                AnalyticsUtils.loadMessages = async () => ({ messages: [createMessage(1, '14'), createMessage(2, 14)] });

                const report = await search({ uuid: 'report' });

                assert.equal(report.error, undefined);
                assert.deepEqual(database.collection('analytics_schema_package').rows.map((row) => row.schemas), ['14', 14]);
                assert.deepEqual(database.collection('analytics_topic_cache').rows.map((row) => row.index), [2]);
            });
        }
    });
});
