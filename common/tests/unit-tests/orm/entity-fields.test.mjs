import { assert } from 'chai';
import { entities } from '../../../dist/entities.js';
import { VcDocument } from '../../../dist/entity/vc-document.js';
import { DatabaseServer } from '../../../dist/database-modules/database-server.js';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '../../../dist/helpers/db-helper.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

describe('Fields of an entity', () => {
    let originalOrm;
    let orm;
    let database;

    const getFields = (entity, isStored) => orm.getMetadata().get(entity).props
        .filter(({ persist }) => (persist !== false) === isStored)
        .map(({ name }) => name);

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

    for (const [label, getEntity] of [
        ['created', async (entity) => new DataBaseHelper(entity).create({})],
        ['loaded', async (entity) => {
            await database.collection(orm.getMetadata().get(entity).collection).insertOne({});
            const [loaded] = await new DataBaseHelper(entity).find({});
            return loaded;
        }],
    ]) {
        it(`an empty ${label} entity has all stored fields and no other ones`, async () => {
            for (const entity of entities) {
                const fields = Object.keys(await getEntity(entity));
                assert.includeMembers(fields, getFields(entity, true), entity.name);
                assert.deepEqual(getFields(entity, false).filter((name) => fields.includes(name)), [], entity.name);
            }
        });
    }

    it('a filled field that is not stored stays', () => {
        const _oldTableFileIds = ['file'];
        assert.deepEqual(new DataBaseHelper(VcDocument).create({ _oldTableFileIds })._oldTableFileIds, _oldTableFileIds);
    });

    it('the stored copy of a loaded document has its empty fields', async () => {
        await database.collection('vc_document').insertOne({ owner: 'did:owner' });
        const server = new DatabaseServer();
        const loaded = await server.getVcDocument({ owner: 'did:owner' });
        await server.saveDocumentState({ documentId: loaded.id, document: { ...loaded } });
        const [{ document }] = database.collection('document_state').rows;
        const empty = getFields(VcDocument, true).filter((name) => !['_id', 'owner'].includes(name));
        assert.deepEqual(document, {
            _id: database.collection('vc_document').rows[0]._id,
            owner: 'did:owner',
            ...Object.fromEntries(empty.map((name) => [name, null])),
        });
    });
});
