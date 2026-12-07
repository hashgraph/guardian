import assert from 'node:assert/strict';
import { ModuleImportExport } from '@guardian/common/import-export/module';
import { SchemaConverterUtils } from '@guardian/common/helpers/schema-converter-utils';
import { Users } from '@guardian/common/helpers/users';
import { TopicConfig } from '@guardian/hedera/topic';
import { MessageAction } from '@guardian/hedera/message/message-action';
import { IwaVersion, MessageAPI, Schema, SchemaCategory, SchemaEntity, SchemaHelper } from '@guardian/interfaces';
import { modulesAPI } from '../../dist/api/module.service.js';
import { schemaAPI } from '../../dist/api/schema.service.js';
import { SchemaImportExportHelper } from '../../dist/helpers/import-helpers/index.js';
import { publishSchemasPackage } from '../../dist/helpers/import-helpers/schema/schema-publish-helper.js';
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
    ['invalid locked Default', () => makeSchema({ country: {
        ...scalar({ defaultReadOnly: true }, 'missing-at'), format: 'email'
    } }), /Field "country": the Read-only Default does not match the field's format/],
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

    it('preserves locked zero and false defaults in the published policy package and saved schema', async () => {
        const item = makeSchema({
            amount: { type: 'number', default: 0, $comment: '{"defaultReadOnly":true}' },
            approved: { type: 'boolean', default: false, $comment: '{"defaultReadOnly":true}' }
        });
        item.topicId = '0.0.123';
        stub(DatabaseServer, 'getTags', async () => []);
        stub(DatabaseServer.prototype, 'updateTags', async () => {});
        let publishedPackage;
        const ids = await publishSchemasPackage({
            name: 'Policy schemas', version: '1.0.0', type: MessageAction.PublishSchemas,
            schemas: [item], owner,
            notifier: { addStep() {}, startStep() {}, completeStep() {} },
            server: {
                getTopic: () => item.topicId,
                sendMessage: async message => message
            },
            onPackageDocuments: ({ document }) => { publishedPackage = JSON.parse(document); }
        });

        const publishedId = ids.get('#defaults');
        assert.equal(stored.length, 1);
        assert.equal(stored[0].iri, publishedId);
        for (const document of [publishedPackage[publishedId], stored[0].document]) {
            const fields = Schema.fromDocument(document).fields;
            for (const [name, value] of [['amount', 0], ['approved', false]]) {
                const field = fields.find(field => field.name === name);
                assert.equal(field.default, value);
                assert.equal(field.defaultReadOnly, true);
            }
        }
    });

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

    for (const value of [undefined, null, '', []]) {
        it(`creates and updates a Table with an empty Default of ${JSON.stringify(value)}`, async () => {
            const table = {
                type: 'string', $comment: '{"customType":"table","defaultReadOnly":true}',
                ...(value === undefined ? {} : { default: value }),
            };
            const item = makeSchema({ table });
            const create = await run(MessageAPI.CREATE_SCHEMA, { item: structuredClone(item) });
            const update = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...structuredClone(item), id: 'saved' } });
            assert.ok(ok(create), create.error);
            assert.ok(ok(update), update.error);
            assert.equal(stored.length, 2);
            for (const row of stored) {
                const property = row.document.properties.table;
                assert.deepEqual(JSON.parse(property.$comment), { customType: 'table' });
                assert.equal(Object.hasOwn(property, 'default'), value !== undefined);
                assert.deepEqual(property.default, value);
            }
        });
    }

    const unsupported = [
        ['Table', { ...scalar({ defaultReadOnly: true, customType: 'table' }), type: 'object', default: {} }],
        ['GeoJSON', { ...scalar({ defaultReadOnly: true, customType: 'geo' }), $ref: '#GeoJSON', type: undefined,
            default: { type: 'Point', coordinates: [1, 2] } }],
        ['SentinelHUB', { ...scalar({ defaultReadOnly: true, customType: 'sentinel' }), $ref: '#SentinelHUB', type: undefined,
            default: { layers: 'NATURAL-COLOR' } }],
        ['Rich Text with a file', scalar({ defaultReadOnly: true, customType: 'richText' }, '![sample](ipfs://sample)')],
    ];
    for (const [type, property] of unsupported) {
        it(`rejects a lock on ${type} through create, update, and file import`, async () => {
            const definitions = property.$ref
                ? { $defs: SchemaHelper.findRefs({ fields: [{ isRef: true, type: property.$ref }] }, []) }
                : {};
            const item = makeSchema({ project: property }, definitions);
            const message = /Field "project": Read-only Default is not supported for this field type/;
            const create = await run(MessageAPI.CREATE_SCHEMA, { item: structuredClone(item) });
            const update = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...structuredClone(item), id: 'saved' } });
            const file = await run(MessageAPI.IMPORT_SCHEMAS_BY_FILE, {
                files: { schemas: [structuredClone(item)], tags: [] }, topicId: 'draft'
            });
            for (const result of [create, update, file]) {
                assert.match(result.error, message);
            }
            assert.deepEqual(stored, []);
        });
    }

    it('saves numeric zero and Boolean false with their locks on raw updates and drops the lock on id', async () => {
        const flag = { defaultReadOnly: true };
        const item = makeSchema({
            amount: { ...scalar(flag, 0), type: 'number' },
            accepted: { ...scalar(flag, false), type: 'boolean' },
            id: scalar(flag, 'urn:uuid:example'),
            note: scalar({ ...flag, customType: 'richText' }, '**Plain formatting**'),
        });
        const result = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...item, id: 'saved' } });
        assert.ok(ok(result), result.error);
        const fields = stored[0].document.properties;
        assert.equal(fields.amount.default, 0);
        assert.equal(fields.accepted.default, false);
        for (const field of [fields.amount, fields.accepted, fields.note]) {
            assert.equal(JSON.parse(field.$comment).defaultReadOnly, true);
        }
        assert.equal(JSON.parse(fields.id.$comment).defaultReadOnly, undefined);
    });

    for (const [action, event] of [['create', MessageAPI.CREATE_SCHEMA], ['update', MessageAPI.UPDATE_SCHEMA]]) {
        it(`accepts a locked Number Default supplied as text on schema ${action}`, async () => {
            const amount = { ...scalar({ defaultReadOnly: true }, '12.5'), type: 'number' };
            const item = makeSchema({ amount });
            const expected = structuredClone(amount);
            const result = await run(event, { item: action === 'update' ? { ...item, id: 'saved' } : item });
            assert.ok(ok(result), result.error);
            assert.deepEqual(stored.map(row => row.document.properties.amount), [expected]);
        });

        it(`rejects an unconvertible locked Number Default on schema ${action}`, async () => {
            const amount = { ...scalar({ defaultReadOnly: true }, 'abc'), type: 'number' };
            const item = makeSchema({ amount });
            const result = await run(event, { item: action === 'update' ? { ...item, id: 'saved' } : item });
            assert.match(result.error, /Field "amount": the Read-only Default does not match the field's format/);
            assert.deepEqual(stored, []);
        });

        it(`keeps the time zone of a valid locked Time Default on schema ${action}`, async () => {
            const at = { ...scalar({ defaultReadOnly: true }, '14:30:00Z'), format: 'time' };
            const item = makeSchema({ at });
            const result = await run(event, { item: action === 'update' ? { ...item, id: 'saved' } : item });
            assert.ok(ok(result), result.error);
            assert.equal(stored[0].document.properties.at.default, '14:30:00Z');
            assert.equal(JSON.parse(stored[0].document.properties.at.$comment).defaultReadOnly, true);
        });
    }

    for (const [$ref, value] of [
        ['#/properties/allowed', 'A'],
        ['#/properties/allowed', 'B'],
        ['https://example.invalid/allowed.json', 'B'],
    ]) {
        it(`saves a Read-only Default of ${value} whose field rule references ${$ref}`, async () => {
            const item = makeSchema({
                allowed: { type: 'string', enum: ['A'] },
                answer: { ...scalar({ defaultReadOnly: true }, value), $ref },
            });
            const result = await run(MessageAPI.CREATE_SCHEMA, { item });
            assert.ok(ok(result), result.error);
            const answer = stored[0].document.properties.answer;
            assert.equal(answer.default, value);
            assert.equal(answer.$ref, $ref);
            assert.equal(JSON.parse(answer.$comment).defaultReadOnly, true);
        });
    }

    for (const [placement, place] of [
        ['root if/then', entry => entry],
        ['allOf inside a condition branch', entry => ({
            allOf: [{ if: entry.if, then: { allOf: [entry.then] } }],
        })],
    ]) {
        it(`keeps the lock on create and update with a rule in a ${placement}`, async () => {
            const item = makeSchema({
                kind: { type: 'string', enum: ['other'] },
                answer: scalar({ defaultReadOnly: true }, 'A'),
            }, place({
                if: { properties: { kind: { const: 'project' } }, required: ['kind'] },
                then: { properties: { answer: { enum: ['B'] } } },
            }));
            const create = await run(MessageAPI.CREATE_SCHEMA, { item: structuredClone(item) });
            const update = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...structuredClone(item), id: 'saved' } });
            assert.ok(ok(create), create.error);
            assert.ok(ok(update), update.error);
            assert.deepEqual(stored.map(row => row.document.properties.answer),
                [item.document.properties.answer, item.document.properties.answer]);
        });
    }

    for (const [description, branch, defaultReadOnly, rejects] of [
        ['rejects an incompatible inline condition rule', { enum: ['B'] }, true, true],
        ['accepts a compatible inline condition rule', { enum: ['A', 'B'] }, true, false],
        ['keeps existing behavior without Read-only', { enum: ['B'] }, false, false],
    ]) {
        it(`${description} on schema create and update`, async () => {
            const item = makeSchema({
                kind: { type: 'string' },
                answer: scalar(defaultReadOnly ? { defaultReadOnly: true } : {}, 'A'),
            }, {
                allOf: [{
                    if: { properties: { kind: { const: 'project' } } },
                    then: { properties: { answer: branch } },
                }],
            });
            const create = await run(MessageAPI.CREATE_SCHEMA, { item: structuredClone(item) });
            const update = await run(MessageAPI.UPDATE_SCHEMA, { item: { ...structuredClone(item), id: 'saved' } });
            if (rejects) {
                for (const result of [create, update]) {
                    assert.match(result.error, /Field "answer": the Read-only Default does not match the field's rule in a condition/);
                }
                assert.deepEqual(stored, []);
            } else {
                assert.ok(ok(create), create.error);
                assert.ok(ok(update), update.error);
                assert.deepEqual(stored.map(row => row.document.properties.answer), [item.document.properties.answer, item.document.properties.answer]);
            }
        });
    }

    for (const format of ['file', 'Excel']) {
        it(`preserves the locks on numeric zero and Boolean false during ${format} import`, async () => {
            const item = makeSchema({
                amount: { ...scalar({ defaultReadOnly: true }, 0), type: 'number' },
                accepted: { ...scalar({ defaultReadOnly: true }, false), type: 'boolean' },
            });
            const result = format === 'file'
                ? await run(MessageAPI.IMPORT_SCHEMAS_BY_FILE, { files: { schemas: [item], tags: [] }, topicId: 'draft' })
                : await run(MessageAPI.SCHEMA_IMPORT_XLSX, { xlsx: { data: await toWorkbook(item) }, topicId: 'draft' });
            assert.ok(ok(result), result.error);
            const { amount, accepted } = stored[0].document.properties;
            assert.equal(amount.default, 0);
            assert.equal(accepted.default, false);
            assert.equal(JSON.parse(amount.$comment).defaultReadOnly, true);
            assert.equal(JSON.parse(accepted.$comment).defaultReadOnly, true);
        });
    }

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
