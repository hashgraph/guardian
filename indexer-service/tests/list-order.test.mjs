import assert from 'node:assert/strict';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '@indexer/common';
import { entities } from '@indexer/common/dist/entities.js';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';
import { LogService } from '../dist/_dev/api/log.service.js';
import { AnalyticsService } from '../dist/api/analytics.service.js';
import { EntityService } from '../dist/api/entities.service.js';
import { LoadingQueueService } from '../dist/api/loading-queue.service.js';
import { SearchService } from '../dist/api/search.service.js';

const lists = [
    ...[
        'getRegistries',
        'getRegistryUsers',
        'getPolicies',
        'getTools',
        'getModules',
        'getSchemas',
        'getSchemasPackages',
        'getTokens',
        'getRoles',
        'getStatistics',
        'getStatisticDocuments',
        'getLabels',
        'getLabelDocuments',
        'getFormulas',
        'getDidDocuments',
        'getVpDocuments',
        'getVcDocuments',
        'getContracts',
        'getNFTs',
        'getTopics',
    ].map((name) => [EntityService, name]),
    [LoadingQueueService, 'getPriorityDataLoadingObjects'],
    [SearchService, 'search'],
    ...['getAllMessages', 'getAllTopics', 'getAllDocuments', 'getAllTokens', 'getAllNfts'].map((name) => [LogService, name]),
];

describe('Sort order in the reply of a list', () => {
    let originalOrm;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        DataBaseHelper.orm = (await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities })).orm;
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    for (const [Service, name] of lists) {
        for (const [label, sorting, order] of [
            ['is empty without sorting', {}, {}],
            ['is the requested one', { orderField: 'topicId', orderDir: 'asc' }, { topicId: 'asc' }],
        ]) {
            it(`${Service.name}.${name} ${label}`, async () => {
                const { body, error } = await new Service()[name]({ pageIndex: 1, pageSize: 10, search: 'text', ...sorting });
                assert.equal(error, null);
                assert.deepEqual(body.order, order);
            });
        }
    }

    for (const [label, sorting, order] of [
        ['is absent without sorting', {}, undefined],
        ['is the requested one', { orderField: 'topicId', orderDir: 'asc' }, { topicId: 'asc' }],
        ['is the requested one when it is repeated', { orderField: 'topicId', orderDir: ['DESC', 'ASC'] }, { topicId: ['DESC', 'ASC'] }],
    ]) {
        it(`AnalyticsService.getDerivations ${label}`, async () => {
            const { body, error } = await new AnalyticsService().getDerivations({ pageIndex: 1, pageSize: 10, messageId: 'id', ...sorting });
            assert.equal(error, null);
            assert.deepEqual(body.order, order);
        });
    }
});
