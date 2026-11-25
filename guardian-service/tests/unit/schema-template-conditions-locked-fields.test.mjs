import assert from 'node:assert/strict';
import {
    buildSchemaTemplateUpdatePreviewFromContext,
    buildTemplateSchemasSnapshot,
    preparePolicySchemaUpdate,
} from '../../dist/api/schema-template.service.js';
import { SchemaHelper } from '../../../interfaces/dist/helpers/schema-helper.js';

const field = (name, over = {}) => ({
    name, title: name, description: name, type: 'string', required: false,
    isArray: false, isRef: false, readOnly: false, ...over,
});
const templateField = (name) => field(name, { templateFieldId: `tpl-${name}` });
const customField = (name, over = {}) => field(name, over);

const baseSchema = () => ({ uuid: 'u-1', version: '1.0.0', name: 'N', description: 'D', contextURL: 'ctx:' });
const buildDoc = (fields, conditions = []) => SchemaHelper.buildDocument(baseSchema(), fields, conditions);
const stripEnvelope = (document) => {
    delete document.properties['@context'];
    delete document.properties.type;
    delete document.properties.id;
    return document;
};
const asSchema = (document) => ({
    document, name: 'N', description: 'D', entity: 'NONE', version: '1.0.0',
    templateSchemaId: 'tsid-1', id: 'schema-1',
});

const trigger = () => templateField('trigger');
const shown = () => templateField('shown');
const conditionOn = (triggerField, value, ...thenFields) => (
    { ifCondition: { field: triggerField, fieldValue: value }, thenFields, elseFields: [] }
);

const setup = ({ lock, templateFields, templateConditions = [], policyFields, policyConditions = [] }) => {
    const nextSchema = asSchema(buildDoc(templateFields, templateConditions));
    const nextSchemaConfig = { fields: {}, ...lock };
    const context = {
        policy: { id: 'policy-1' },
        binding: { templateId: 'template-1', templateName: 'T', templateVersion: '1.0.0' },
        snapshot: {
            schemas: buildTemplateSchemasSnapshot([asSchema(buildDoc(templateFields, templateConditions))]),
            config: { schemas: { 'tsid-1': { fields: {} } } },
        },
        nextSchemas: buildTemplateSchemasSnapshot([nextSchema]),
        template: { id: 'template-1', name: 'T', version: '1.0.1', config: { schemas: { 'tsid-1': nextSchemaConfig } } },
        templateSchemas: [nextSchema],
        policySchemaByTemplateId: new Map([
            ['tsid-1', asSchema(stripEnvelope(buildDoc(policyFields, policyConditions)))],
        ]),
    };
    const preview = buildSchemaTemplateUpdatePreviewFromContext(context);
    const apply = () => {
        const target = context.policySchemaByTemplateId.get('tsid-1');
        const source = asSchema(buildDoc(templateFields, templateConditions));
        preparePolicySchemaUpdate(
            target, source, 'template-1', nextSchemaConfig,
            preview.conflicts, new Map(), context.snapshot.schemas.schemas['tsid-1']
        );
        return target.document;
    };
    return { preview, apply };
};

const thenProps = (document) => document.allOf?.[0]?.then?.properties;

describe('conditionsLocked removes policy conditions and keeps their custom fields', () => {
    describe('the condition also exists in the template', () => {
        const build = () => setup({
            lock: { conditionsLocked: true },
            templateFields: [trigger(), shown()],
            templateConditions: [conditionOn(trigger(), 'yes', shown())],
            policyFields: [trigger(), shown(), customField('extra')],
            policyConditions: [conditionOn(trigger(), 'yes', shown(), customField('extra'))],
        });

        it('raises no conflict and does not list a removal', () => {
            const { preview } = build();
            assert.equal(preview.conflicts.length, 0);
            assert.equal(preview.changes.filter((c) => c.type === 'CUSTOM_FIELD_REMOVE').length, 0);
        });

        it('leaves the custom field inside the template condition branch', () => {
            const document = build().apply();
            assert.ok(thenProps(document).extra);
            assert.ok(document.properties.extra);
        });
    });

    describe('the condition exists only in the policy', () => {
        const build = () => setup({
            lock: { conditionsLocked: true },
            templateFields: [trigger(), shown()],
            templateConditions: [],
            policyFields: [trigger(), shown(), customField('extra')],
            policyConditions: [conditionOn(trigger(), 'yes', customField('extra'))],
        });

        it('says the field is kept as a regular field because the condition is removed', () => {
            const kept = build().preview.changes.find((c) => c.type === 'CUSTOM_FIELD_PRESERVE');
            assert.match(kept.message, /kept .* as a regular field.*removes the condition it was in/);
        });

        it('removes the condition but keeps the field at the root', () => {
            const document = build().apply();
            assert.equal(document.allOf, undefined, 'the policy-only condition is gone');
            assert.ok(document.properties.extra, 'the custom field stays');
        });
    });
});

describe('customFieldsLocked still removes every custom field', () => {
    const build = () => setup({
        lock: { customFieldsLocked: true },
        templateFields: [trigger(), shown()],
        templateConditions: [conditionOn(trigger(), 'yes', shown())],
        policyFields: [trigger(), shown(), customField('extra'), customField('inBranch')],
        policyConditions: [conditionOn(trigger(), 'yes', shown(), customField('inBranch'))],
    });

    it('reports each removal with the lock as the reason, with no conflict', () => {
        const { preview } = build();
        assert.equal(preview.conflicts.length, 0);
        const removals = preview.changes.filter((c) => c.type === 'CUSTOM_FIELD_REMOVE');
        assert.deepEqual(removals.map((c) => c.fieldName).sort(), ['extra', 'inBranch']);
        for (const removal of removals) {
            assert.match(removal.message, /because the template locks custom fields/);
        }
    });

    it('removes them from the document, including the branch field', () => {
        const document = build().apply();
        assert.equal(document.properties.extra, undefined);
        assert.equal(document.properties.inBranch, undefined);
        assert.equal(thenProps(document).inBranch, undefined);
    });
});
