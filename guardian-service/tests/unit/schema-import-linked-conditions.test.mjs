import assert from 'node:assert/strict';
import { Users } from '@guardian/common/helpers/users';
import { TopicConfig } from '@guardian/hedera/topic';
import { MessageAPI, Schema, SchemaCategory } from '@guardian/interfaces';
import { schemaAPI } from '../../dist/api/schema.service.js';
import { ImportMode } from '../../dist/helpers/import-helpers/common/import.interface.js';
import { SchemaImportExportHelper } from '../../dist/helpers/import-helpers/index.js';
import { PolicyImport } from '../../dist/helpers/import-helpers/policy/policy-import.js';
import { JsonToXlsx } from '../../dist/xlsx/json-to-xlsx.js';
import { callHandler, DatabaseServer, ok, register, restoreStubs, stub } from '../_handler-harness.mjs';
import { allLinks, brokenLinks, buildSchema, comparators, linkedLists, reference, rows, setLinks } from '../_linked-lists.mjs';

const owner = { owner: 'did:owner', creator: 'did:creator', id: 'owner-id' };
const notifier = {
    addStep() { return notifier; }, addEstimate() {}, getStep() { return notifier; },
    start() {}, complete() {}, startStep() {}, completeStep() {}, skipStep() {}, setId() {}, minimize() {}
};

describe('Conditions on linked lists after an import', () => {
    let handlers;
    let stored;

    before(async () => {
        handlers = await register(schemaAPI);
    });

    beforeEach(() => {
        stored = [];
        const put = (item) => {
            stored.push(structuredClone(JSON.parse(JSON.stringify(item))));
            return { id: `stored-${stored.length}`, ...item };
        };
        stub(Users.prototype, 'getHederaAccount', async () => ({ hederaAccountId: '0.0.1', hederaAccountKey: null }));
        stub(TopicConfig, 'fromObject', async () => ({ topicId: '0.0.7' }));
        stub(DatabaseServer, 'getTopicById', async () => null);
        stub(DatabaseServer, 'getTools', async () => []);
        stub(DatabaseServer, 'getTool', async () => null);
        stub(DatabaseServer, 'getSchemas', async () => []);
        stub(DatabaseServer, 'getSchema', async () => null);
        stub(DatabaseServer, 'getSchemasCount', async () => 0);
        stub(DatabaseServer, 'getSchemaTemplate', async () => null);
        stub(DatabaseServer, 'getPolicy', async () => null);
        stub(DatabaseServer, 'createSchema', (item) => ({ ...item }));
        stub(DatabaseServer, 'saveSchema', async (item) => put(item));
        stub(DatabaseServer, 'createAndSaveSchema', async (item) => put(item));
        stub(DatabaseServer, 'updateSchema', async (_id, item) => put(item));
    });

    afterEach(() => restoreStubs());

    const saved = (name) => stored.filter((row) => row.name === name).at(-1);
    const files = (options) => rows(Object.values(linkedLists(options)));
    const importFiles = (schemas, mode) => SchemaImportExportHelper.importSchemaByFiles(
        schemas, owner, { topicId: '0.0.7', category: SchemaCategory.POLICY, mode }, notifier, null
    );

    for (const comparator of ['contains', 'equals']) {
        it(`schema file import drops ${comparator} and reads each entry on its own`, async () => {
            const result = await callHandler(handlers, MessageAPI.IMPORT_SCHEMAS_BY_FILE, {
                owner, topicId: 'draft', files: { schemas: files({ comparator }), tags: [] }
            });
            assert.ok(ok(result), result.error);
            assert.deepEqual(comparators(saved('Report')), [undefined]);
            assert.deepEqual(saved('Report').document.allOf[0].if.properties.answers.properties.applicable, { const: 'Yes' });
            const { conditions } = new Schema(saved('Report'), true);
            assert.deepEqual(conditions[0].thenTargets.map((target) => target.fieldPath), [['params', 'value']]);
        });

        it(`schema file import keeps ${comparator} on lists without a link`, async () => {
            await importFiles(files({ comparator, links: [] }));
            assert.deepEqual(comparators(saved('Report')), [comparator]);
        });
    }

    it('stores the same document as for a condition that never had a comparator', async () => {
        const withoutIds = (row) => {
            const { groups, answers, params } = new Schema(row).fields.reduce(
                (types, field) => ({ ...types, [field.name]: field.type.slice(1) }), {}
            );
            return [row.uuid, groups, answers, params].reduce(
                (text, id, index) => text.replaceAll(id, `id-${index}`), JSON.stringify(row.document)
            );
        };
        await importFiles(files({ comparator: 'contains' }));
        const cleaned = withoutIds(saved('Report'));
        stored = [];
        await importFiles(files());
        assert.equal(cleaned, withoutIds(saved('Report')));
    });

    it('cleans a nested schema and its copy inside the parent', async () => {
        const lists = linkedLists({ comparator: 'contains' });
        const parent = buildSchema('Parent', [reference('box', lists.report, false)]);
        await importFiles(rows([parent, ...Object.values(lists)]));
        const [box] = new Schema(saved('Parent'), true).fields.filter((field) => field.name === 'box');
        assert.deepEqual(comparators(saved('Report')), [undefined]);
        assert.deepEqual(box.conditions.map(({ ifCondition }) => ifCondition.comparator), [undefined]);
    });

    it('policy import drops the comparator', async () => {
        const policyImport = new PolicyImport(ImportMode.COMMON, notifier);
        policyImport['toolsResult'] = { tools: [] };
        policyImport['topicRow'] = { topicId: '0.0.7' };
        await policyImport['importSchemas'](files({ comparator: 'contains' }), owner, notifier, null);
        assert.deepEqual(comparators(saved('Report')), [undefined]);
    });

    it('Excel import drops the comparator', async () => {
        const source = Object.values(linkedLists({ comparator: 'contains' }))
            .map((row) => ({ ...row, category: SchemaCategory.POLICY }));
        const data = await JsonToXlsx.generate(source, [], []);
        stub(DatabaseServer, 'getSchemaTemplate', async () => ({ topicId: 'draft' }));
        const result = await callHandler(handlers, MessageAPI.SCHEMA_IMPORT_XLSX, {
            owner, xlsx: { data: Buffer.from(data) }, topicId: 'draft'
        });
        assert.ok(ok(result), result.error);
        assert.equal(new Schema(saved('Report')).arrayDependencies.length, 2);
        assert.deepEqual(comparators(saved('Report')), [undefined]);
    });

    describe('files with a broken link', () => {
        const withLinks = (links) => {
            const schemas = files({ comparator: 'contains' });
            setLinks(schemas.find((row) => row.name === 'Report'), links);
            return schemas;
        };
        const links = () => JSON.parse(saved('Report').document.$comment).arrayDependencies;

        for (const [name, broken] of brokenLinks) {
            it(`imports the file and skips ${name}`, async () => {
                const result = await importFiles(withLinks([broken, allLinks[1]]));
                assert.deepEqual(result.errors, []);
                assert.deepEqual(links(), [broken, allLinks[1]]);
                assert.deepEqual(comparators(saved('Report')), ['contains']);
            });
        }

        it('still cleans the condition when the correct links are there too', async () => {
            await importFiles(withLinks([null, ...allLinks]));
            assert.deepEqual(comparators(saved('Report')), [undefined]);
        });
    });

    it('leaves the schemas of a published remote policy as they are', async () => {
        await importFiles(files({ comparator: 'contains' }), ImportMode.VIEW);
        assert.deepEqual(comparators(saved('Report')), ['contains']);
    });

    it('leaves the schemas of published tools as they are', async () => {
        const tool = files({ comparator: 'contains', id: (name) => `Tool${name}` });
        stub(DatabaseServer, 'getTools', async () => [{ topicId: 'tool' }]);
        stub(DatabaseServer, 'getSchemas', async (filter) => filter?.topicId?.$in ? structuredClone(tool) : []);
        const toolReport = linkedLists({ comparator: 'contains', id: (name) => `Tool${name}` }).report;
        await importFiles(rows([buildSchema('Parent', [reference('box', toolReport, false)])]));
        const [box] = new Schema(saved('Parent'), true).fields.filter((field) => field.name === 'box');
        assert.deepEqual(box.conditions.map(({ ifCondition }) => ifCondition.comparator), ['contains']);
    });
});
