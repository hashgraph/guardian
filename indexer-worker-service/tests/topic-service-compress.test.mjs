import assert from 'node:assert/strict';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '@indexer/common';
import { entities } from '@indexer/common/dist/entities.js';
import { MessageStatus } from '@indexer/interfaces';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';
import { TopicService } from '../dist/services/topic-service.js';

const chunk = (group, number, text) => ({
    consensus_timestamp: `${group}.${number}`,
    topic_id: '0.0.1',
    message: Buffer.from(text).toString('base64'),
    sequence_number: number,
    payer_account_id: '0.0.2',
    chunk_info: { initial_transaction_id: { transaction_valid_start: group }, number, total: 2 },
});

describe('TopicService.compressMessages', () => {
    let originalOrm;
    let collection;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        const { orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        DataBaseHelper.orm = orm;
        collection = database.collection('message_cache');
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    beforeEach(() => {
        collection.rows = [];
    });

    const compress = async (...chunks) => TopicService.compressMessages(await TopicService.saveMessages(chunks));
    const getStored = () => Object.fromEntries(collection.rows
        .map(({ chunkId, chunkNumber, status, data }) => [`${chunkId}.${chunkNumber}`, [status, data]]));

    it('stores the status of every chunk and the joined text of every group', async () => {
        const compressed = await compress(chunk('b', 2, 'B2'), chunk('a', 1, 'A1'), chunk('b', 1, 'B1'), chunk('a', 2, 'A2'));

        assert.deepEqual(getStored(), {
            'a.1': [MessageStatus.COMPRESSED, 'A1A2'],
            'a.2': [MessageStatus.COMPRESSED, null],
            'b.1': [MessageStatus.COMPRESSED, 'B1B2'],
            'b.2': [MessageStatus.COMPRESSED, null],
        });
        assert.deepEqual(compressed.map(({ chunkId, data }) => [chunkId, data]), [['b', 'B1B2'], ['a', 'A1A2']]);
    });

    it('stores one group before it reads the next one', async () => {
        const find = collection.find;
        const reads = [];
        collection.find = (filter, options) => {
            const ready = collection.rows.filter(({ status }) => status === MessageStatus.COMPRESSED);
            reads.push([filter.chunkId, ready.map(({ chunkId, chunkNumber }) => `${chunkId}.${chunkNumber}`)]);
            return find.call(collection, filter, options);
        };
        try {
            await compress(chunk('a', 1, 'A1'), chunk('a', 2, 'A2'), chunk('b', 1, 'B1'), chunk('b', 2, 'B2'));
        } finally {
            collection.find = find;
        }
        assert.deepEqual(reads, [['a', []], ['b', ['a.1', 'a.2']]]);
    });

    it('leaves a group with a missing chunk as it is', async () => {
        assert.deepEqual(await compress(chunk('a', 2, 'A2')), []);
        assert.deepEqual(getStored(), { 'a.2': [MessageStatus.COMPRESSING, null] });
    });
});
