import assert from 'node:assert/strict';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper, Message } from '@indexer/common';
import { entities } from '@indexer/common/dist/entities.js';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';
import { MessageService } from '../dist/services/message-service.js';
import { Parser } from '../dist/utils/parser.js';

const cached = {
    topicId: '0.0.1',
    consensusTimestamp: '1.1',
    owner: '0.0.2',
    sequenceNumber: 1,
};

describe('Text fields of a network message', () => {
    let originalOrm;
    let orm;
    let database;
    let collection;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        ({ orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities }));
        DataBaseHelper.orm = orm;
        collection = database.collection('message');
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    beforeEach(() => {
        collection.rows = [];
    });

    const insert = (values) => {
        const data = JSON.stringify({ type: 'Topic', action: 'create-topic', id: 'first', ...values });
        const message = Parser.parseMassage({ ...cached, data });
        message.loaded = true;
        message.lastUpdate = 0;
        return MessageService.insertMessage(message, DataBaseHelper.getEntityManager());
    };

    for (const [field, stored, value] of [
        ['id', 'uuid', 5],
        ['status', 'status', { a: 1 }],
        ['reason', 'statusReason', true],
        ['statusMessage', 'statusMessage', ['x', 1]],
        ['lang', 'lang', 7],
        ['responseType', 'responseType', 7],
        ['id', 'uuid', null],
        ['id', 'uuid', 'text'],
    ]) {
        it(`${field} ${JSON.stringify(value)} is stored as it is`, async () => {
            const saved = await insert({ [field]: value });
            assert.equal(collection.rows.length, 1);
            assert.deepEqual(collection.rows[0][stored], value);
            assert.equal(collection.rows[0].consensusTimestamp, '1.1');
            assert.deepEqual(saved[stored], value);
        });
    }

    it('a text in a number field is stored as it is', async () => {
        const em = orm.em.fork();
        em.persist(em.create(Message, { ...cached, sequenceNumber: 'text', lastUpdate: 0 }));
        await em.flush();
        assert.deepEqual(collection.rows.map(({ sequenceNumber }) => sequenceNumber), ['text']);
    });

    it('a stored message with a number can still be changed', async () => {
        await collection.insertOne({ ...cached, uuid: 5, lastUpdate: 0 });
        const em = orm.em.fork();
        const [message] = await em.find(Message, {});
        message.lastUpdate = 9;
        await em.flush();
        assert.equal(collection.rows[0].lastUpdate, 9);
        assert.strictEqual(collection.rows[0].uuid, 5);
    });

    it('a message that was only read is not written', async () => {
        await collection.insertOne({ ...cached, uuid: 5, lastUpdate: 0 });
        database.operations = [];
        const em = orm.em.fork();
        await em.find(Message, {});
        await em.flush();
        assert.deepEqual(database.operations, []);
    });
});
