import assert from 'node:assert/strict';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '@indexer/common';
import { entities } from '@indexer/common/dist/entities.js';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';
import { HederaService } from '../dist/loaders/hedera-service.js';
import { LogService } from '../dist/services/log-service.js';
import { TokenService } from '../dist/services/token-service.js';
import { TopicService } from '../dist/services/topic-service.js';

describe('Saving of the network data', () => {
    let originalOrm;
    let database;

    const getRows = (name, ...fields) => database.collection(name).rows.map((row) => fields.map((field) => row[field]));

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

    it('a new topic is stored once', async () => {
        assert.equal(await TopicService.addTopic('0.0.1'), true);
        assert.equal(await TopicService.addTopic('0.0.1'), false);
        assert.deepEqual(getRows('topic_cache', 'topicId', 'messages', 'hasNext'), [['0.0.1', 0, false]]);
    });

    it('a new token is stored once', async () => {
        assert.equal(await TokenService.addToken('0.0.2'), true);
        assert.equal(await TokenService.addToken('0.0.2'), false);
        assert.deepEqual(getRows('token_cache', 'tokenId', 'serialNumber', 'hasNext'), [['0.0.2', 0, false]]);
    });

    it('an error is stored in the log, a duplicate key is not', async () => {
        assert.equal(await LogService.error(new Error('failed'), 'tag'), false);
        assert.equal(await LogService.error('E11000 duplicate key', 'tag'), true);
        assert.deepEqual(getRows('logs', 'error', 'tag'), [['failed', 'tag']]);
    });

    describe('update of a token', () => {
        const { randomToken } = TokenService;
        const { getToken } = HederaService;
        const info = {
            total_supply: '5',
            name: 'Token',
            symbol: 'T',
            type: 'FUNGIBLE_COMMON',
            treasury_account_id: '0.0.4',
            memo: '0.0.3',
            decimals: '0',
            created_timestamp: '1.1',
            modified_timestamp: '1.2',
        };

        afterEach(() => {
            TokenService.randomToken = randomToken;
            HederaService.getToken = getToken;
        });

        for (const [label, status, topics] of [
            ['a new token adds the topic from its memo', '', [['0.0.3']]],
            ['a known token adds no topic', 'UPDATED', []],
        ]) {
            it(label, async () => {
                await database.collection('token_cache').insertOne({ tokenId: '0.0.2', status, type: 'FUNGIBLE_COMMON' });
                TokenService.randomToken = async () => ({ tokenId: '0.0.2', status, type: 'FUNGIBLE_COMMON' });
                HederaService.getToken = async () => info;

                await TokenService.updateToken({ sleep() {} });

                assert.deepEqual(getRows('topic_cache', 'topicId'), topics);
                assert.deepEqual(getRows('token_cache', 'totalSupply', 'priorityStatus'), [['5', 'Finished']]);
                assert.deepEqual(getRows('logs', 'error'), []);
            });
        }
    });
});
