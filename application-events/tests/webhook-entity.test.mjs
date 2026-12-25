import { expect } from 'chai';
import { ReflectMetadataProvider } from '@mikro-orm/decorators/legacy';
import { createMemoryOrm } from '../../common/tests/helpers/memory-database.mjs';
import MongodbAdapter from '../dist/connections/db/MongodbAdapter.js';
import { Webhook } from '../dist/entities/Webhook.js';

describe('Webhook', () => {
    let adapter;
    let collection;

    before(async () => {
        const { orm, database } = await createMemoryOrm({ metadataProvider: ReflectMetadataProvider, entities: [Webhook] });
        adapter = Object.create(MongodbAdapter.prototype);
        adapter.connection = orm;
        collection = database.collection('webhook');
    });

    beforeEach(() => {
        collection.rows = [];
    });

    const create = async (events) => {
        const webhook = Object.assign(new Webhook(), { url: 'https://example.com', events });
        await adapter.save(webhook);
        return webhook;
    };
    const toJson = (value) => JSON.parse(JSON.stringify(value));

    for (const events of [[], ['first', 'second']]) {
        it(`is stored and returned with ${events.length} events`, async () => {
            const { _id, createdAt } = await create(events);

            expect(collection.rows).to.deep.equal([{ _id, url: 'https://example.com', createdAt, events }]);
            expect(toJson(await adapter.getAll(Webhook))).to.deep.equal([
                { id: String(_id), url: 'https://example.com', createdAt: createdAt.toISOString(), events },
            ]);
        });
    }

    it('keeps the new list of events after an edit', async () => {
        const { _id, createdAt } = await create(['first']);
        const webhook = await adapter.find(String(_id), Webhook);
        await adapter.save(Object.assign(webhook, { url: 'https://example.org', events: ['second', 'third'] }));

        expect(collection.rows).to.deep.equal([
            { _id, url: 'https://example.org', createdAt, events: ['second', 'third'] },
        ]);
        expect(toJson(await adapter.find(String(_id), Webhook))).to.deep.equal({
            id: String(_id),
            url: 'https://example.org',
            createdAt: createdAt.toISOString(),
            events: ['second', 'third'],
        });
    });
});
