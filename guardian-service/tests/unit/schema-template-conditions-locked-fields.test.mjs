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

const setup = ({ lock, templateFields, previousTemplateFields = templateFields, templateConditions = [], policyFields, policyConditions = [], subSchema }) => {
    const withDefs = (document) => {
        if (subSchema) {
            document.$defs = { [subSchema.iri]: buildDoc(subSchema.fields) };
        }
        return document;
    };
    const nextSchema = asSchema(withDefs(buildDoc(templateFields, templateConditions)));
    const nextSchemaConfig = { fields: {}, ...lock };
    const policyDocument = withDefs(stripEnvelope(buildDoc(policyFields, policyConditions)));
    const context = {
        policy: { id: 'policy-1' },
        binding: { templateId: 'template-1', templateName: 'T', templateVersion: '1.0.0' },
        snapshot: {
            schemas: buildTemplateSchemasSnapshot([asSchema(withDefs(buildDoc(previousTemplateFields, templateConditions)))]),
            config: { schemas: { 'tsid-1': { fields: {} } } },
        },
        nextSchemas: buildTemplateSchemasSnapshot([
            nextSchema,
            ...(subSchema?.nextFields
                ? [{ ...asSchema(buildDoc(subSchema.nextFields)), templateSchemaId: 'tsid-2', iri: subSchema.iri }]
                : []),
        ]),
        template: {
            id: 'template-1', name: 'T', version: '1.0.1',
            config: { schemas: { 'tsid-1': nextSchemaConfig, ...(subSchema ? { 'tsid-2': subSchema.config } : {}) } }
        },
        templateSchemas: [nextSchema],
        policySchemaByTemplateId: new Map([
            ['tsid-1', asSchema(policyDocument)],
            ...(subSchema ? [['tsid-2', { ...asSchema(buildDoc(subSchema.fields)), templateSchemaId: 'tsid-2', iri: subSchema.iri }]] : []),
        ]),
    };
    const preview = buildSchemaTemplateUpdatePreviewFromContext(context);
    const apply = (resolutions = new Map()) => {
        const target = context.policySchemaByTemplateId.get('tsid-1');
        const source = asSchema(withDefs(buildDoc(templateFields, templateConditions)));
        preparePolicySchemaUpdate(
            target, source, 'template-1', nextSchemaConfig,
            preview.conflicts, resolutions, context.snapshot.schemas.schemas['tsid-1'],
            subSchema && {
                iriToTemplateSchemaId: new Map([[subSchema.iri, 'tsid-2']]),
                configOf: (id) => (id === 'tsid-2' ? subSchema.config : id === 'tsid-1' ? nextSchemaConfig : {}),
                templateFieldIdsOf: (id) => {
                    const list = id === 'tsid-1' ? templateFields : id === 'tsid-2' ? subSchema.nextFields : undefined;
                    return list ? new Set(list.map((item) => item.templateFieldId).filter(Boolean)) : undefined;
                },
            }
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

describe('a condition that only points at another schema follows conditionsLocked, not customFieldsLocked', () => {
    const zip = () => field('zip', { required: true });
    const crossOnlyCondition = () => ({
        ifCondition: { field: trigger(), fieldValue: 'yes' },
        thenFields: [],
        elseFields: [],
        thenTargets: [{ field: zip(), fieldPath: ['address', 'zip'] }],
    });
    const build = (lock) => setup({
        lock,
        templateFields: [trigger(), shown()],
        templateConditions: [],
        policyFields: [trigger(), shown(), customField('extra')],
        policyConditions: [crossOnlyCondition()],
    });
    const keepResolution = (preview) => new Map(
        preview.conflicts.map((c) => [c.id, 'KEEP_AS_CUSTOM_CONDITION'])
    );

    it('asks what to do with it when only custom fields are locked', () => {
        const { preview } = build({ customFieldsLocked: true, conditionsLocked: false });
        const conflicts = preview.conflicts.filter((c) => c.type === 'CONDITION_REMOVED_WITH_POLICY_USAGE');
        assert.equal(conflicts.length, 1);
        assert.match(conflicts[0].message, /still applies to: Fields in another schema\./);
    });

    it('keeps the condition when the user chooses to, while still removing custom fields', () => {
        const { preview, apply } = build({ customFieldsLocked: true, conditionsLocked: false });
        const document = apply(keepResolution(preview));
        assert.equal(document.allOf?.length, 1, 'the condition is carried over');
        assert.equal(document.properties.extra, undefined, 'the custom field is still removed');
    });

    it('drops the condition when the user does not keep it', () => {
        const { apply } = build({ customFieldsLocked: true, conditionsLocked: false });
        assert.equal(apply().allOf, undefined);
    });

    it('drops it with no question when conditions are locked', () => {
        const { preview, apply } = build({ customFieldsLocked: true, conditionsLocked: true });
        assert.equal(preview.conflicts.length, 0);
        assert.equal(apply(keepResolution(preview)).allOf, undefined);
    });

    it('prunes a removed custom field from a kept condition, leaving the cross-schema target', () => {
        const { preview, apply } = setup({
            lock: { customFieldsLocked: true, conditionsLocked: false },
            templateFields: [trigger(), shown()],
            templateConditions: [],
            policyFields: [trigger(), shown(), customField('extra')],
            policyConditions: [{ ...crossOnlyCondition(), thenFields: [customField('extra')] }],
        });
        const document = apply(keepResolution(preview));
        assert.equal(document.allOf?.length, 1);
        assert.equal(document.allOf[0].then.properties.extra, undefined);
        assert.ok(document.allOf[0].then.properties.address, 'the cross-schema target stays');
    });

    it('does not carry over a condition keyed on a custom field that the lock removes', () => {
        const { apply } = setup({
            lock: { customFieldsLocked: true, conditionsLocked: false },
            templateFields: [trigger(), shown()],
            templateConditions: [],
            policyFields: [trigger(), shown(), customField('extra')],
            policyConditions: [conditionOn(customField('extra'), 'yes', shown())],
        });
        assert.equal(apply().allOf, undefined);
    });
});

describe('cross-schema targets that no longer exist after the update', () => {
    const iri = '#sub&1.0.0';
    const address = () => field('address', { type: iri, isRef: true, fields: [] });
    const zipTpl = () => templateField('zip');
    const city = () => customField('city');
    const target = (name) => ({ field: field(name, { required: true }), fieldPath: ['address', name] });
    const cond = (...names) => ({
        ifCondition: { field: trigger(), fieldValue: 'yes' },
        thenFields: [],
        elseFields: [],
        thenTargets: names.map(target),
    });
    const build = ({ subLocked, subFields, names }) => setup({
        lock: { customFieldsLocked: false, conditionsLocked: false },
        templateFields: [trigger(), shown(), address()],
        policyFields: [trigger(), shown(), address()],
        policyConditions: [cond(...names)],
        subSchema: { iri, fields: subFields, config: { customFieldsLocked: subLocked } },
    });
    const keep = (preview) => new Map(preview.conflicts.map((c) => [c.id, 'KEEP_AS_CUSTOM_CONDITION']));
    const thenAddress = (document) => document.allOf?.[0]?.then?.properties?.address;

    it('warns which targets will be lost, in the question', () => {
        const { preview } = build({ subLocked: true, subFields: [zipTpl(), city()], names: ['zip', 'city'] });
        const [conflict] = preview.conflicts;
        assert.match(conflict.message, /If kept, it will lose: city \(no longer exists\)\./);
        assert.deepEqual(conflict.details.map((d) => d.before), ['city']);
    });

    it('keeps the surviving target and prunes the lost one when kept', () => {
        const { preview, apply } = build({ subLocked: true, subFields: [zipTpl(), city()], names: ['zip', 'city'] });
        const document = apply(keep(preview));
        assert.deepEqual(thenAddress(document).required, ['zip']);
    });

    it('asks nothing and reports the loss when every target is gone', () => {
        const { preview, apply } = build({ subLocked: true, subFields: [city()], names: ['city'] });
        assert.equal(preview.conflicts.length, 0);
        const removal = preview.changes.find((c) => c.type === 'CONDITION_REMOVE');
        assert.match(removal.message, /no longer exists after the update: city/);
        assert.equal(apply(keep(preview)).allOf, undefined);
    });

    it('does not warn when the other schema does not lock custom fields', () => {
        const { preview, apply } = build({ subLocked: false, subFields: [zipTpl(), city()], names: ['zip', 'city'] });
        assert.doesNotMatch(preview.conflicts[0].message, /no longer exist/);
        assert.deepEqual(thenAddress(apply(keep(preview))).required.sort(), ['city', 'zip']);
    });

    it('counts a target as lost when its template field was removed from the other schema', () => {
        const { preview, apply } = setup({
            lock: { customFieldsLocked: false, conditionsLocked: false },
            templateFields: [trigger(), shown(), address()],
            policyFields: [trigger(), shown(), address()],
            policyConditions: [cond('zip', 'city')],
            subSchema: {
                iri,
                fields: [zipTpl(), city()],
                nextFields: [],
                config: { customFieldsLocked: true },
            },
        });
        assert.equal(preview.conflicts.length, 0, 'both targets are gone, so there is nothing to ask');
        assert.equal(apply(keep(preview)).allOf, undefined);
    });

    describe('a target under a root field that the update removes', () => {
        const extraRef = () => customField('extra', { type: iri, isRef: true, fields: [] });
        const through = (root) => ({
            ifCondition: { field: trigger(), fieldValue: 'yes' },
            thenFields: [],
            elseFields: [],
            thenTargets: [{ field: field('zip', { required: true }), fieldPath: [root, 'zip'] }],
        });

        it('counts a target under a custom sub-schema field of a locked schema as lost', () => {
            const { preview, apply } = setup({
                lock: { customFieldsLocked: true, conditionsLocked: false },
                templateFields: [trigger(), shown()],
                policyFields: [trigger(), shown(), extraRef()],
                policyConditions: [through('extra')],
                subSchema: { iri, fields: [zipTpl()], config: { customFieldsLocked: false } },
            });
            assert.equal(preview.conflicts.length, 0, 'nothing is left in the condition to keep');
            assert.equal(apply(keep(preview)).allOf, undefined);
        });

        it('counts a target under a template field removed from the template as lost', () => {
            const goneRef = () => field('gone', { templateFieldId: 'tpl-gone', type: iri, isRef: true, fields: [] });
            const { preview, apply } = setup({
                lock: { customFieldsLocked: false, conditionsLocked: false },
                templateFields: [trigger(), shown()],
                previousTemplateFields: [trigger(), shown(), goneRef()],
                policyFields: [trigger(), shown(), goneRef()],
                policyConditions: [through('gone')],
                subSchema: { iri, fields: [zipTpl()], config: { customFieldsLocked: false } },
            });
            assert.equal(preview.conflicts.length, 0, 'nothing is left in the condition to keep');
            assert.equal(apply(keep(preview)).allOf, undefined);
        });

        it('prunes the target under the removed root field and keeps the one that survives', () => {
            const addressRef = () => field('address', { templateFieldId: 'tpl-address', type: iri, isRef: true, fields: [] });
            const both = {
                ifCondition: { field: trigger(), fieldValue: 'yes' },
                thenFields: [],
                elseFields: [],
                thenTargets: [
                    { field: field('zip', { required: true }), fieldPath: ['extra', 'zip'] },
                    { field: field('zip', { required: true }), fieldPath: ['address', 'zip'] },
                ],
            };
            const { preview, apply } = setup({
                lock: { customFieldsLocked: true, conditionsLocked: false },
                templateFields: [trigger(), shown(), addressRef()],
                policyFields: [trigger(), shown(), addressRef(), extraRef()],
                policyConditions: [both],
                subSchema: { iri, fields: [zipTpl()], config: { customFieldsLocked: false } },
            });
            const [conflict] = preview.conflicts;
            assert.match(conflict.message, /If kept, it will lose: zip \(no longer exists\)\./);
            const then = apply(keep(preview)).allOf[0].then.properties;
            assert.equal(then.extra, undefined, 'the removed root field is not kept');
            assert.deepEqual(then.address.required, ['zip']);
        });
    });

    it('drops the condition when the user chooses remove', () => {
        const { apply } = build({ subLocked: true, subFields: [zipTpl(), city()], names: ['zip', 'city'] });
        assert.equal(apply().allOf, undefined);
    });
});
