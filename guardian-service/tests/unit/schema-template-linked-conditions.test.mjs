import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MessageAPI, ModuleStatus, PolicyStatus, Schema, SchemaCategory } from '@guardian/interfaces';
import { buildTemplateSchemasSnapshot } from '../../dist/api/schema-template.service.js';
import { loadAPI, ok } from '../_handler-harness.mjs';
import {
    allLinks, brokenLinks, buildSchema, comparators, field, linkedLists, reference, rows, setLinks, showParam
} from '../_linked-lists.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const importHelpersPath = path.resolve(__dirname, '../../dist/helpers/import-helpers/index.js');
const lockPath = path.resolve(__dirname, '../../dist/helpers/policy-template-lock.js');
const owner = { id: 'user-1', owner: 'did:owner', creator: 'did:owner' };

const templateRows = (options, wrap = (lists) => Object.values(lists)) => rows(wrap(linkedLists({
    id: (name) => `Tpl${name}`, version: '1.0.0', ...options,
    extra: (name) => ({ id: `t-${name}`, templateSchemaId: name, category: SchemaCategory.TEMPLATE, topicId: '0.0.20' })
})));

const withoutConditions = (options) => templateRows(options).map((row) => {
    delete row.document.allOf;
    return row;
});

const policyRows = (schemas) => {
    let text = JSON.stringify(schemas);
    for (const { uuid } of schemas) {
        text = text.replaceAll(uuid, uuid.replace('tpl', 'own'));
    }
    return JSON.parse(text).map((row) => ({
        ...row, id: `p-${row.templateSchemaId}`, templateId: 'template-1', category: SchemaCategory.POLICY, topicId: '0.0.10'
    }));
};

const db = {};
let handlers;

async function loadHandlers() {
    ({ handlers } = await loadAPI('../dist/api/schema-template.service.js', 'schemaTemplatesAPI', {
        '@guardian/common': {
            DatabaseServer: db,
            NewNotifier: Object.assign(() => {}, { empty: () => ({}) })
        },
        [lockPath]: { withPolicyTemplateLock: (_policyId, run) => run() },
        [importHelpersPath]: {
            createSchemaAndArtifacts: async (_category, copy) => ({ ...copy, id: `p-${copy.templateSchemaId}`, iri: `#${copy.uuid}` }),
            deleteSchema: async () => {},
            SchemaImportExportHelper: class {},
            updateSchemaDefs: async () => {}
        }
    }));
}

function arrange({ template, policySchemas = [], previous = template }) {
    const store = new Map(policySchemas.map((row) => [row.id, structuredClone(row)]));
    const templateWrites = [];
    let snapshot = { id: 'snap-0', config: { schemas: {} }, schemas: buildTemplateSchemasSnapshot(structuredClone(previous)) };
    const schemaMap = Object.fromEntries(policySchemas.map((row) => [row.templateSchemaId, row.id]));
    Object.assign(db, {
        getSchemaTemplateById: async () => ({
            id: 'template-1', name: 'Template', owner: owner.owner, status: ModuleStatus.PUBLISHED,
            topicId: '0.0.20', config: { schemas: {} }
        }),
        getPolicyById: async () => ({
            id: 'policy-1', owner: owner.owner, topicId: '0.0.10', status: PolicyStatus.DRAFT,
            schemaTemplates: policySchemas.length ? [{ templateId: 'template-1', snapshotId: 'snap-0', schemaMap }] : []
        }),
        getSchemaTemplateSnapshotById: async () => snapshot,
        getSchemas: async (filter) => structuredClone(
            filter.category === SchemaCategory.TEMPLATE ? template : [...store.values()]
        ),
        updateSchema: async (id, value) => {
            if (value.category === SchemaCategory.TEMPLATE) {
                templateWrites.push(structuredClone(value));
            } else {
                store.set(id, structuredClone(value));
            }
        },
        updateSchemaTemplate: async (value) => value,
        saveSchemaTemplateSnapshot: async (value) => {
            snapshot = { ...value, id: 'snap-1' };
            return snapshot;
        },
        removeSchemaTemplateSnapshot: async () => {},
        updatePolicy: async (value) => value
    });
    const run = async (event, options) => {
        const response = await handlers[event]({ templateId: 'template-1', policyId: 'policy-1', owner, options });
        assert.ok(ok(response), response.error);
        return response.body;
    };
    return {
        store,
        snapshot: () => snapshot,
        storedTemplates: () => templateWrites.filter((row) => row.templateSchemaId === 'Report').flatMap(comparators),
        apply: () => run(MessageAPI.APPLY_SCHEMA_TEMPLATE),
        preview: () => run(MessageAPI.PREVIEW_SCHEMA_TEMPLATE_UPDATE),
        update: (options) => run(MessageAPI.UPDATE_APPLIED_SCHEMA_TEMPLATE, options)
    };
}

const targetPaths = (row) => new Schema(row, true).conditions
    .map((condition) => condition.thenTargets.map((target) => target.fieldPath.join('.')));
const nestedComparators = (row, name) => new Schema(row, true).fields
    .find((item) => item.name === name).conditions.map(({ ifCondition }) => ifCondition.comparator);
const withParent = (lists) => [...Object.values(lists), {
    ...buildSchema('TplParent', [{ ...reference('box', lists.report, false), templateFieldId: 'parent-box' }], { version: '1.0.0' }),
    id: 't-Parent', templateSchemaId: 'Parent', category: SchemaCategory.TEMPLATE, topicId: '0.0.20'
}];

const addOwnTargets = (policySchemas, names) => {
    const [answers, params, report] = ['Answers', 'Params', 'Report']
        .map((id) => policySchemas.find((row) => row.templateSchemaId === id));
    const parsed = new Schema(params, true);
    parsed.update([...parsed.fields, { ...field('extra'), order: 9 }], [], true);
    params.document.properties = parsed.document.properties;
    const { $defs, ...document } = params.document;
    report.document.$defs[params.iri] = document;
    const [node] = buildSchema('Any', [
        reference('answers', new Schema(answers)), reference('params', new Schema(params))
    ], { conditions: [showParam(new Schema(answers), new Schema(params), 'contains', names)] }).document.allOf;
    report.document.allOf = [node];
};

const updateKeepingConditions = async (run) => {
    const { conflicts } = await run.preview();
    await run.update({ resolutions: conflicts.map(({ id }) => ({ conflictId: id, action: 'KEEP_AS_CUSTOM_CONDITION' })) });
};

describe('Conditions on linked lists after a template apply or update', () => {
    before(async function () {
        this.timeout(20000);
        await loadHandlers();
    });

    for (const comparator of ['contains', 'equals']) {
        it(`apply drops ${comparator} from the copy, its parent and the snapshot, not from the template`, async () => {
            const run = arrange({ template: templateRows({ comparator }, withParent) });
            await run.apply();
            assert.deepEqual(comparators(run.store.get('p-Report')), [undefined]);
            assert.deepEqual(targetPaths(run.store.get('p-Report')), [['params.value']]);
            assert.deepEqual(nestedComparators(run.store.get('p-Parent'), 'box'), [undefined]);
            assert.equal(run.snapshot().schemas.schemas.Report.conditions[0].ifCondition.comparator, undefined);
            assert.ok(run.storedTemplates().every((item) => item === comparator));
        });

        it(`update drops ${comparator} when the new template version links the lists`, async () => {
            const previous = templateRows({ comparator, links: [] }, withParent);
            const run = arrange({
                template: templateRows({ comparator }, withParent), previous, policySchemas: policyRows(previous)
            });
            await run.update();
            assert.deepEqual(comparators(run.store.get('p-Report')), [undefined]);
            assert.deepEqual(targetPaths(run.store.get('p-Report')), [['params.value']]);
            assert.deepEqual(nestedComparators(run.store.get('p-Parent'), 'box'), [undefined]);
            assert.ok(run.storedTemplates().every((item) => item === comparator));
        });

        it(`apply and update keep ${comparator} on lists without a link`, async () => {
            const template = templateRows({ comparator, links: [] });
            const applied = arrange({ template });
            await applied.apply();
            const updated = arrange({ template, policySchemas: policyRows(template) });
            await updated.update();
            assert.deepEqual(comparators(applied.store.get('p-Report')), [comparator]);
            assert.deepEqual(comparators(updated.store.get('p-Report')), [comparator]);
        });
    }

    it('update cleans a condition that the policy added before the template linked the lists', async () => {
        const previous = withoutConditions({ links: [] });
        const policySchemas = policyRows(previous);
        const own = linkedLists({ comparator: 'contains' });
        const report = policySchemas.find((row) => row.templateSchemaId === 'Report');
        report.document.allOf = structuredClone(own.report.document.allOf);
        const run = arrange({ template: withoutConditions(), previous, policySchemas });
        await updateKeepingConditions(run);
        assert.deepEqual(comparators(run.store.get('p-Report')), [undefined]);
        assert.deepEqual(targetPaths(run.store.get('p-Report')), [['params.value']]);
    });

    it('update keeps targets that point at fields the policy added to a nested schema', async () => {
        const previous = templateRows({ comparator: 'contains', links: [] });
        const policySchemas = policyRows(previous);
        addOwnTargets(policySchemas, ['value', 'extra']);
        const run = arrange({ template: templateRows({ comparator: 'contains' }), previous, policySchemas });
        await run.update();
        const stored = run.store.get('p-Report');
        const own = run.store.get('p-Params');
        stored.document.$defs[own.iri] = own.document;
        assert.deepEqual(comparators(stored), [undefined]);
        assert.deepEqual(targetPaths(stored), [['params.value', 'params.extra']]);
        assert.deepEqual(stored.document.allOf[0].else, { properties: { params: { properties: { value: false, extra: false } } } });
    });

    describe('conditions without an old comparator that read or fill a missing field', () => {
        const secondRow = (condition, comparator) => ({
            ...condition,
            ifCondition: { AND: [condition.ifCondition, {
                field: field('second'), fieldValue: 'Yes', fieldPath: ['answers', 'second'], ...(comparator ? { comparator } : {})
            }] }
        });
        const onlySecond = (condition) => ({ ...condition, ifCondition: secondRow(condition).ifCondition.AND[1] });
        const missingTarget = (condition) => ({
            ...condition, thenTargets: [...condition.thenTargets, { field: field('gone'), fieldPath: ['params', 'gone'] }]
        });
        const nodes = (change, comparator) => {
            const { answers, params } = linkedLists();
            return buildSchema('Any', [reference('answers', answers), reference('params', params)], {
                conditions: [change(showParam(answers, params, comparator))]
            }).document.allOf;
        };
        const withNodes = (schemas, allOf) => {
            schemas.find((row) => row.templateSchemaId === 'Report').document.allOf = structuredClone(allOf);
            return schemas;
        };
        const report = (run) => run.store.get('p-Report').document.allOf;

        for (const [name, change] of [
            ['one of two rows', secondRow], ['the only row', onlySecond], ['one of two targets', missingTarget]
        ]) {
            it(`apply keeps the condition when ${name} points at a missing field`, async () => {
                const stored = nodes(change);
                const run = arrange({ template: withNodes(templateRows(), stored) });
                await run.apply();
                assert.deepEqual(report(run), stored);
            });

            it(`update keeps the policy condition when ${name} points at a missing field`, async () => {
                const stored = nodes(change);
                const template = withoutConditions();
                const run = arrange({ template, policySchemas: withNodes(policyRows(template), stored) });
                await updateKeepingConditions(run);
                assert.deepEqual(report(run), stored);
            });
        }

        it('update keeps the missing target and gives all targets the shape of a clean condition', async () => {
            const template = withNodes(templateRows(), nodes((condition) => condition));
            const run = arrange({ template, policySchemas: withNodes(policyRows(template), nodes(missingTarget, 'contains')) });
            await run.update();
            assert.deepEqual(comparators(run.store.get('p-Report')), [undefined]);
            assert.deepEqual(report(run)[0].else, { properties: { params: { properties: { value: false, gone: false } } } });
        });

        it('a condition with an old comparator is cleaned next to a broken one that stays', async () => {
            const [old] = nodes((condition) => condition, 'contains');
            const [broken] = nodes(secondRow);
            const run = arrange({ template: withNodes(templateRows(), [broken, old]) });
            await run.apply();
            assert.deepEqual(report(run), [broken, ...nodes((condition) => condition)]);
        });
    });

    it('apply keeps conditions on unlinked lists as stored when other lists of the schema are linked', async () => {
        const template = templateRows({ comparator: 'contains', links: [allLinks[0]] });
        const { document } = template.find((row) => row.templateSchemaId === 'Report');
        const entryByEntry = structuredClone(document.allOf[0]);
        const { contains } = entryByEntry.if.properties.answers;
        entryByEntry.if.properties.answers = contains;
        document.allOf.push(entryByEntry);
        const run = arrange({ template });
        await run.apply();
        assert.deepEqual(run.store.get('p-Report').document.allOf, document.allOf);
    });

    it('apply gives the targets of a clean condition one shape when the lists are inside a nested schema', async () => {
        const template = templateRows({}, withParent);
        const { document } = template.find((row) => row.templateSchemaId === 'Parent');
        document.$comment = JSON.stringify({
            ...JSON.parse(document.$comment), arrayDependencies: [{ on: ['box', 'answers'], field: ['box', 'params'], kind: 'array' }]
        });
        const inBox = (node) => ({ properties: { box: node } });
        const [{ if: read }] = template.find((row) => row.templateSchemaId === 'Report').document.allOf;
        const rule = { title: 'without an if' };
        document.allOf = [rule, {
            if: { ...inBox(read), required: ['box'] },
            else: inBox({ properties: { params: { properties: { value: false }, items: { properties: { note: false } } } } })
        }];
        const run = arrange({ template });
        await run.apply();
        assert.deepEqual(run.store.get('p-Parent').document.allOf, [rule, {
            if: document.allOf[1].if,
            else: inBox({ properties: { params: { properties: { value: false, note: false } } } })
        }]);
    });

    it('update cleans a policy condition whose only target is a field the policy added to a nested schema', async () => {
        const previous = withoutConditions({ links: [] });
        const policySchemas = policyRows(previous);
        addOwnTargets(policySchemas, ['extra']);
        const run = arrange({ template: withoutConditions(), previous, policySchemas });
        await updateKeepingConditions(run);
        const stored = run.store.get('p-Report');
        const own = run.store.get('p-Params');
        stored.document.$defs[own.iri] = own.document;
        assert.deepEqual(comparators(stored), [undefined]);
        assert.deepEqual(targetPaths(stored), [['params.extra']]);
    });

    describe('templates and policies with broken data', () => {
        const reportOf = (schemas) => schemas.find((row) => row.templateSchemaId === 'Report');
        const change = (schemas, edit) => {
            edit(reportOf(schemas));
            return schemas;
        };
        const stored = (run) => run.store.get('p-Report').document;
        const links = ({ $comment }) => JSON.parse($comment).arrayDependencies;

        for (const [name, broken] of brokenLinks) {
            it(`apply keeps the schema and skips ${name}`, async () => {
                const template = change(templateRows({ comparator: 'contains' }), (row) => setLinks(row, [broken, allLinks[1]]));
                const run = arrange({ template });
                await run.apply();
                assert.deepEqual(stored(run).allOf, reportOf(template).document.allOf);
                assert.deepEqual(links(stored(run)), [broken, allLinks[1]]);
            });
        }

        for (const place of ['template', 'policy']) {
            it(`preview and update skip a link that is null in the ${place}`, async () => {
                const broken = change(templateRows(), (row) => setLinks(row, [null, ...allLinks]));
                const run = arrange({
                    template: place === 'template' ? broken : templateRows(), previous: templateRows(),
                    policySchemas: policyRows(place === 'policy' ? broken : templateRows())
                });
                await updateKeepingConditions(run);
                assert.deepEqual(comparators(run.store.get('p-Report')), [undefined]);
                assert.deepEqual(targetPaths(run.store.get('p-Report')), [['params.value']]);
            });
        }

        const nodes = (row) => row.document.allOf;
        for (const [name, edit] of [
            ['"allOf" of the schema that is a text', (row) => { row.document.allOf = 'text'; }],
            ['"allOf" of the schema that is an object with a length', (row) => { row.document.allOf = { ...nodes(row), length: 1 }; }],
            ['"if.allOf" that is an object', (row) => { nodes(row)[0].if = { allOf: { 0: nodes(row)[0].if } }; }],
            ['"if.anyOf" that is an object', (row) => { nodes(row)[0].if = { anyOf: { 0: nodes(row)[0].if } }; }]
        ]) {
            it(`apply, preview and update accept ${name}`, async () => {
                const template = change(templateRows(), edit);
                const applied = arrange({ template });
                await applied.apply();
                assert.deepEqual(stored(applied).allOf, reportOf(template).document.allOf);
                const updated = arrange({ template, previous: templateRows(), policySchemas: policyRows(templateRows()) });
                await updateKeepingConditions(updated);
                assert.ok(stored(updated));
            });
        }
    });

    it('preview reports the cleanup of an old copy and nothing for a clean copy', async () => {
        const conditionRows = ({ changes }) => changes
            .flatMap((change) => change.details || []).filter((detail) => detail.label === 'Condition');
        const template = templateRows({ comparator: 'contains' });
        const old = arrange({ template, policySchemas: policyRows(template) });
        assert.equal(conditionRows(await old.preview()).length, 1);
        const clean = arrange({ template, policySchemas: policyRows(templateRows()) });
        assert.deepEqual(conditionRows(await clean.preview()), []);
    });
});
