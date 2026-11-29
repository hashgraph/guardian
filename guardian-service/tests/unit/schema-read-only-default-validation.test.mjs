import assert from 'node:assert/strict';
import { ModuleImportExport } from '@guardian/common/import-export/module';
import { SchemaConverterUtils } from '@guardian/common/helpers/schema-converter-utils';
import { Users } from '@guardian/common/helpers/users';
import { TopicConfig } from '@guardian/hedera/topic';
import { IwaVersion, MessageAPI, Schema, SchemaCategory, SchemaEntity } from '@guardian/interfaces';
import { modulesAPI } from '../../dist/api/module.service.js';
import { schemaAPI } from '../../dist/api/schema.service.js';
import { SchemaImportExportHelper } from '../../dist/helpers/import-helpers/index.js';
import { JsonToXlsx } from '../../dist/xlsx/json-to-xlsx.js';
import { Workbook } from '../../dist/xlsx/models/workbook.js';
import { callHandler, DatabaseServer, ok, register, restoreStubs, stub } from '../_handler-harness.mjs';

const owner = { owner: 'did:owner', creator: 'did:creator', id: 'owner-id' };
const scalar = (comment = {}, value = 'Verra') => ({
    type: 'string', default: value, $comment: JSON.stringify(comment)
});
const array = items => ({ type: 'array', items });
const locked = extra => scalar({ defaultReadOnly: true, ...extra });
const makeSchema = (properties, extra = {}, uuid = 'defaults') => ({
    uuid, iri: `#${uuid}`, name: uuid, topicId: 'draft', owner: owner.owner,
    version: '', category: SchemaCategory.POLICY, entity: SchemaEntity.VC, iwaVersion: IwaVersion.V1,
    codeVersion: SchemaConverterUtils.VERSION,
    contextURL: `schema:${uuid}`,
    document: { $id: `#${uuid}`, type: 'object', title: uuid, properties, ...extra }
});
const withComment = link => ({ $comment: JSON.stringify({ arrayDependencies: [link] }) });

const conflicts = [
    ['Auto Calculate', () => makeSchema({ country: locked({ autocalculate: true, expression: '"other"' }) }), /Field "country": remove Auto Calculate/],
    ['Updatable field', () => makeSchema({ country: locked({ isUpdatable: true }) }), /Field "country": remove Updatable field/],
    ['Repeatable Link', () => makeSchema({
        sources: array({ $ref: '#source-entry' }), targets: array({ $ref: '#target-entry' })
    }, {
        ...withComment({ on: ['sources'], field: ['targets'], kind: 'array', valueMappings: [{ source: ['country'], target: ['country'] }] }),
        $defs: {
            '#source-entry': makeSchema({ country: scalar() }, {}, 'source-entry').document,
            '#target-entry': makeSchema({ country: locked() }, {}, 'target-entry').document,
        }
    }), /Field "targets.country": remove the Repeatable Link/],
];

function toWorkbook(item) {
    const workbook = new Workbook();
    const schema = new Schema(item);
    JsonToXlsx.writeSchema(workbook.createWorksheet(schema.name), schema, null, new Map(), new Map(), new Map());
    return workbook.write();
}

describe('Read-only Default validation on schema save paths', () => {
    let handlers;
    let calls;
    let stored;

    before(async () => {
        handlers = { ...await register(schemaAPI), ...await register(modulesAPI) };
    });

    beforeEach(() => {
        calls = [];
        stored = [];
        const put = (operation, item) => {
            calls.push(operation);
            stored.push(structuredClone(item));
            return { id: 'stored', ...item };
        };
        stub(Users.prototype, 'getHederaAccount', async () => ({ hederaAccountId: '0.0.1', hederaAccountKey: null }));
        stub(TopicConfig, 'fromObject', async () => null);
        stub(DatabaseServer, 'getTopicById', async () => null);
        stub(DatabaseServer, 'getTopicByType', async () => ({ topicId: '0.0.1' }));
        stub(DatabaseServer, 'getSchemasCount', async () => 0);
        stub(DatabaseServer, 'getTools', async () => []);
        stub(DatabaseServer, 'getTool', async () => null);
        stub(DatabaseServer, 'getSchemaTemplate', async () => ({ topicId: 'draft' }));
        stub(DatabaseServer, 'getSchemas', async () => []);
        stub(DatabaseServer, 'getSchema', async query => {
            calls.push(query === 'saved' ? 'read schema' : 'read parent');
            return query === 'saved' ? { id: 'saved', ...makeSchema({ country: scalar() }) } : null;
        });
        stub(DatabaseServer, 'createSchema', item => ({ ...item }));
        stub(DatabaseServer, 'saveSchema', async item => put('save schema', item));
        stub(DatabaseServer, 'createAndSaveSchema', async item => put('create schema', item));
        stub(DatabaseServer, 'updateSchema', async (_id, item) => put('update schema', item));
        stub(DatabaseServer, 'getModule', async () => null);
        stub(DatabaseServer, 'createModules', async item => put('create module', item));
        stub(DatabaseServer, 'saveSchemas', async items => items.map(item => put('save module schema', item)));
    });

    afterEach(() => restoreStubs());

    const run = (event, data) => callHandler(handlers, event, { owner, ...data });
    const makeImportFiles = (schema) => [
        makeSchema({ note: scalar() }, {}, 'other'),
        schema,
        ...Object.entries(schema.document.$defs || {}).map(([iri, document]) =>
            ({ ...makeSchema({}, {}, iri.slice(1)), document }))
    ];
    const moduleImport = (schemas) => {
        stub(ModuleImportExport, 'parseZipFile', async () => ({ module: { name: 'Schema module' }, schemas }));
        return run(MessageAPI.MODULE_IMPORT_FILE, { zip: { data: [0] } });
    };

    for (const [name, make, message] of conflicts) {
        it(`rejects ${name} on create and update before saving`, async () => {
            const create = await run(MessageAPI.CREATE_SCHEMA, { item: make() });
            const update = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...make(), id: 'saved' } });
            assert.match(create.error, message);
            assert.match(update.error, message);
            assert.deepEqual(calls, ['read schema']);
            assert.deepEqual(stored, []);
        });

        it(`rejects ${name} in schema file import before saving any schema`, async () => {
            const result = await run(MessageAPI.IMPORT_SCHEMAS_BY_FILE, {
                files: { schemas: makeImportFiles(make()) }, topicId: 'draft'
            });
            assert.match(result.error, message);
            assert.deepEqual(stored, []);
        });

        it(`rejects ${name} in Excel import before saving any schema`, async () => {
            const result = await run(MessageAPI.SCHEMA_IMPORT_XLSX, {
                xlsx: { data: await toWorkbook(make()) }, topicId: 'draft'
            });
            assert.match(result.error, message);
            assert.deepEqual(stored, []);
        });

        it(`rejects ${name} in a module file before saving the module or any schema`, async () => {
            const result = await moduleImport(makeImportFiles(make()));
            assert.match(result.error, message);
            assert.deepEqual(calls, []);
            assert.deepEqual(stored, []);
        });
    }

    for (const [category, create] of [
        [SchemaCategory.TAG, MessageAPI.CREATE_TAG_SCHEMA],
        [SchemaCategory.SYSTEM, MessageAPI.CREATE_SYSTEM_SCHEMA]
    ]) {
        it(`rejects a lock by field name when creating or updating a ${category} schema`, async () => {
            const item = makeSchema({ country: locked() });
            const existing = { id: 'saved', ...makeSchema({ country: scalar() }), category };
            stub(DatabaseServer, 'getSchema', async () => existing);
            const created = await run(create, { item: structuredClone(item), user: owner });
            const updated = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...item, id: 'saved' } });
            assert.equal(created.error, 'Field "country": Read-only Default is only supported in policy, module, tool and template schemas.');
            assert.equal(updated.error, created.error);
            assert.deepEqual(stored, []);
        });

        it(`still accepts the existing dotted field key on ${category} create`, async () => {
            const item = makeSchema({ 'a.b': scalar() });
            const result = await run(create, { item, user: owner });
            assert.ok(ok(result), result.error);
            assert.deepEqual(stored[0].document.properties, item.document.properties);
        });
    }

    it('keeps ordinary fields and the existing module write order', async () => {
        const item = makeSchema({ country: scalar({ advisoryText: 'Example' }) });
        const result = await moduleImport([item]);
        assert.ok(ok(result), result.error);
        assert.deepEqual(calls, ['create module', 'save module schema']);
        assert.deepEqual(stored[1].document, item.document);
    });

    it('persists a regular schema through create and update using the original document fields', async () => {
        const item = makeSchema({ country: scalar({ advisoryText: 'Example' }) });
        const created = await run(MessageAPI.CREATE_SCHEMA, { item: structuredClone(item) });
        const updated = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...item, id: 'saved' } });
        assert.ok(ok(created), created.error);
        assert.ok(ok(updated), updated.error);
        assert.deepEqual(calls, ['save schema', 'read schema', 'update schema']);
        assert.deepEqual(stored.map(row => row.document.properties), [item.document.properties, item.document.properties]);
    });

    it('stores the normal reconstructed document on file import without a lock', async () => {
        const item = makeSchema({ country: scalar({ advisoryText: 'Example' }) });
        const validateDefs = SchemaImportExportHelper.validateDefs.bind(SchemaImportExportHelper);
        let prepared;
        stub(SchemaImportExportHelper, 'validateDefs', (...args) => {
            const result = validateDefs(...args);
            prepared = structuredClone(args[2].get(args[0]).document);
            return result;
        });
        const result = await run(MessageAPI.IMPORT_SCHEMAS_BY_FILE, {
            files: { schemas: [item], tags: [] }, topicId: 'draft'
        });
        assert.ok(ok(result), result.error);
        assert.deepEqual(calls, ['save schema']);
        assert.deepEqual(stored[0].document, prepared);
    });

    it('drops an invalid raw flag on an empty Default and preserves the list on update', async () => {
        const tags = { ...array({ type: 'string' }), default: [], $comment: '{"defaultReadOnly":true,"hidden":true}' };
        const result = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...makeSchema({ tags }), id: 'saved' } });
        assert.ok(ok(result), result.error);
        assert.deepEqual(stored[0].document.properties.tags.default, []);
        assert.deepEqual(JSON.parse(stored[0].document.properties.tags.$comment), { hidden: true });
    });

    it('stores an ordinary Excel schema with its original Default', async () => {
        const result = await run(MessageAPI.SCHEMA_IMPORT_XLSX, {
            xlsx: { data: await toWorkbook(makeSchema({ country: scalar({ advisoryText: 'Example' }) })) },
            topicId: 'draft'
        });
        assert.ok(ok(result), result.error);
        assert.deepEqual(calls, ['save schema']);
        const country = stored[0].document.properties.country;
        assert.equal(country.default, 'Verra');
        assert.equal(JSON.parse(country.$comment).advisoryText, 'Example');
        assert.equal(JSON.parse(country.$comment).defaultReadOnly, undefined);
    });
});
