import { expect } from 'chai';
import { ReflectMetadataProvider } from '@mikro-orm/decorators/legacy';
import MongodbConnection from '../dist/singletons/MongodbConnection.js';
import { Webhook } from '../dist/entities/Webhook.js';

describe('MongodbConnection', () => {
    let orm;

    before(async () => {
        orm = await MongodbConnection.getInstance().getConnection();
    });

    after(() => orm.close(true));

    it('knows the fields of a webhook', () => {
        const { props } = orm.getMetadata().get(Webhook);
        expect(props.map(({ name }) => name)).to.deep.equal(['_id', 'id', 'url', 'createdAt', 'events']);
    });

    it('can take the type of a field from the code', () => {
        expect(orm.config.get('metadataProvider')).to.equal(ReflectMetadataProvider);
    });
});
