import { ApiResponse } from '../api/helpers/api-response.js';
import { Controller } from '@nestjs/common';
import { BinaryMessageResponse, MessageError, MessageResponse } from '@guardian/common/models/message-response';
import { DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { IAuthUser } from '@guardian/common/interfaces/auth.interface';
import { NewNotifier } from '@guardian/common/notification/notifier';
import { NotificationStep } from '@guardian/common/notification/notification-step';
import { PinoLogger } from '@guardian/common/helpers/pino-logger';
import { RunFunctionAsync } from '@guardian/common/helpers/run-function-async';
import { Schema as SchemaCollection } from '@guardian/common/entity/schema';
import { ImportExportUtils } from '@guardian/common/import-export/utils';
import { Users } from '@guardian/common/helpers/users';
import { JsonToXlsx, XlsxToJson } from '../xlsx/index.js';
import {
    IOwner,
    GenerateUUIDv4,
    ISchema,
    ISchemaTemplateConfig,
    ISchemaTemplateSchemaConfig,
    IChildSchemaDeletionBlock,
    MessageAPI,
    ModuleStatus,
    Schema,
    SchemaCategory,
    SchemaEntity,
    DefaultFieldDictionary,
    SchemaField,
    SchemaHelper,
    SchemaNode,
    SchemaStatus,
    SchemaReferenceValidationRequest,
    TopicType,
    IwaVersion,
    resolveIwaVersion
} from '@guardian/interfaces';
import {
    checkForCircularDependency,
    copySchemaAsync,
    createSchemaAndArtifacts,
    deleteSchema,
    findAndPublishSchema,
    getSchemaCategory,
    getSchemaTarget,
    importSubTools,
    importTagsByFiles,
    PolicyImportExportHelper,
    prepareSchemaPreview,
    previewToolByMessage,
    SchemaImportExportHelper,
    updateSchemaDefs,
    updateToolConfig,
    readSchemaTemplateXlsx
} from '../helpers/import-helpers/index.js'
import { getPublishedTopics } from '../helpers/import-helpers/schema/schema-publish-helper.js';
import { checkSchemaReferences } from '../helpers/import-helpers/schema/schema-reference-validation.js';
import { validateSchemaDependencies } from '../helpers/import-helpers/schema/schema-dependency-validator.js';
import { validateSchemaFieldKeys } from '../helpers/import-helpers/schema/schema-field-key-validator.js';
import { getFormulaWarnings, validateFormulaLinksForReplace } from '../helpers/import-helpers/schema/schema-formula-validator.js';
import { PolicyAccessCode, PolicyEngine } from '../policy-engine/policy-engine.js';
import { getPageOptions } from './helpers/index.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { FilterObject } from '@mikro-orm/core';

@Controller()
export class SchemaService { }

interface TemplateSchemaValidationContext {
    schemaConfig: ISchemaTemplateSchemaConfig;
}

function getSchemaFields(schema: ISchema): SchemaField[] {
    return new Schema(schema, true).fields || [];
}

/**
 * Content hash for one condition - "structure" (trigger/operator/rows + branch field
 * identity/target paths), not the branch fields' own content, which has its own independent
 * per-field lock. Used by the per-condition lock, alongside signature-based match/removal
 * detection (which alone would miss a same-signature content change, e.g. a predicate's
 * comparator changing without its field/value changing). Shared with the update-preview
 * builder in schema-template.service.ts, which needs the identical notion of "changed".
 * @param condition
 */
function conditionComparableHash(condition: any): string {
    return SchemaHelper.getConditionComparableHash(condition);
}

function getConditionConfig(schemaConfig: ISchemaTemplateSchemaConfig, condition: any): any {
    const signature = SchemaHelper.getConditionTriggerSignature(condition);
    if (!signature) {
        return null;
    }
    return schemaConfig.conditions?.[signature.join(',')] || null;
}

function getArrayDependencyConfig(schemaConfig: ISchemaTemplateSchemaConfig, fields: SchemaField[], dependency: any): any {
    const templateFieldId = SchemaHelper.resolveFieldByPath(fields, dependency?.field || [])?.templateFieldId;
    return templateFieldId ? (schemaConfig.repeatableLinks?.[templateFieldId] || null) : null;
}

function arrayDependencyComparableHash(dependency: any): string {
    return SchemaHelper.stableStringify(dependency);
}

/**
 * Flattens a field tree. Children are included only for template fields, because the
 * children of a custom field belong to the schema it references.
 */
function flattenFields(fields: SchemaField[], result: SchemaField[] = []): SchemaField[] {
    for (const field of fields || []) {
        result.push(field);
        if (field.templateFieldId && Array.isArray(field.fields)) {
            flattenFields(field.fields, result);
        }
    }
    return result;
}

function getFieldConfig(schemaConfig: ISchemaTemplateSchemaConfig, field: SchemaField): any {
    const templateFieldId = field.templateFieldId || '';
    const name = field.name || '';
    return (templateFieldId ? schemaConfig.fields?.[templateFieldId] : null)
        || (name ? schemaConfig.fields?.[name] : null)
        || null;
}

function isTemplateFieldLocked(schemaConfig: ISchemaTemplateSchemaConfig, field: SchemaField): boolean {
    if (!field.templateFieldId || FIELD_LOCK_IGNORED_NAMES.has(field.name)) {
        return false;
    }
    return getFieldConfig(schemaConfig, field)?.locked !== false;
}

// System fields (DefaultFieldDictionary) are owned by the schema editor, which rebuilds them on every save, so they are never template-locked.
const FIELD_LOCK_IGNORED_NAMES = new Set(
    DefaultFieldDictionary.getDefaultFields(SchemaEntity.VC).map((field: SchemaField) => field.name)
);

const FIELD_HASH_IGNORED_KEYS = new Set(['path', 'fullPath', 'fullType', 'arrayLvl', 'errors', 'order', 'conditionUserOrdered']);

function fieldComparableHash(field: SchemaField): string {
    const clone = SchemaHelper.cloneSchemaRuntimeValue(field, FIELD_HASH_IGNORED_KEYS);
    clone.comment = SchemaHelper.cleanCommentForHash(clone.comment);
    clone.$comment = SchemaHelper.cleanCommentForHash(clone.$comment);
    return SchemaHelper.stableStringify(clone);
}

function getConfigForTemplateSchema(
    config: ISchemaTemplateConfig | null | undefined,
    schema: ISchema
): ISchemaTemplateSchemaConfig {
    const schemas = config?.schemas;
    if (!schemas) {
        return {};
    }
    return schemas[schema.templateSchemaId || '']
        || schemas[schema.id || '']
        || schemas[(schema as any)._id || '']
        || {};
}

async function getTemplateSchemaValidationContext(
    schema: ISchema
): Promise<TemplateSchemaValidationContext | null> {
    if (
        schema.category !== SchemaCategory.POLICY ||
        !schema.topicId ||
        !schema.templateId ||
        !schema.templateSchemaId
    ) {
        return null;
    }

    const policy = await DatabaseServer.getPolicy({ topicId: schema.topicId });
    // A policy can hold several bindings, so match on the schema's own templateId to find the right one.
    const binding = policy?.schemaTemplates?.find((item) => item.templateId === schema.templateId);
    if (!binding?.templateId) {
        return null;
    }

    let config: ISchemaTemplateConfig | null | undefined;
    if (binding.snapshotId) {
        const snapshot = await DatabaseServer.getSchemaTemplateSnapshotById(binding.snapshotId);
        config = snapshot?.config;
    }
    if (!config) {
        const template = await DatabaseServer.getSchemaTemplateById(binding.templateId);
        config = template?.config;
    }

    return {
        schemaConfig: getConfigForTemplateSchema(config, schema)
    };
}

async function validateTemplateSchemaDelete(schema: ISchema): Promise<void> {
    if (schema.category === SchemaCategory.TEMPLATE) {
        if (!schema.templateId) {
            throw new Error('Schema template id is required.');
        }
        const template = await DatabaseServer.getSchemaTemplateById(schema.templateId);
        if (!template) {
            throw new Error('Invalid schema template.');
        }
        if (template.status === ModuleStatus.PUBLISHED) {
            throw new Error(`Schema template "${template.name}" is published and cannot be edited.`);
        }
        return;
    }

    const context = await getTemplateSchemaValidationContext(schema);
    if (!context) {
        return;
    }
    throw new Error(`Schema "${schema.name}" belongs to an applied schema template. Detach the template before deleting this schema.`);
}

function getSchemaSettingsHash(schema: ISchema): string {
    return SchemaHelper.stableStringify({
        name: schema.name,
        description: schema.description,
        entity: schema.entity
    });
}

export function validateTemplateSchemaUpdateByConfig(
    previous: ISchema,
    next: ISchema,
    schemaConfig: ISchemaTemplateSchemaConfig
): void {
    if (schemaConfig.schemaSettingsLocked && getSchemaSettingsHash(previous) !== getSchemaSettingsHash(next)) {
        throw new Error(`Schema settings for "${previous.name}" are locked by schema template and cannot be edited.`);
    }

    const previousConditions = new Schema(previous, true).conditions || [];
    const nextConditions = new Schema(next, true).conditions || [];

    // Mirrors customFieldsLocked exactly: blocks adding a brand-new condition, not editing or
    // removing an existing one - that's the per-condition lock's job, below. Count-based, not
    // identity-based: a condition has no stable key independent of its own content (unlike a
    // field's `path`), so matching by trigger field names/operator would misclassify a
    // legitimate structural edit to an individually-unlocked condition (e.g. changing its
    // operator or trigger field) as "a new condition was added".
    if (schemaConfig.conditionsLocked && nextConditions.length > previousConditions.length) {
        throw new Error(`Schema "${previous.name}" does not allow new conditions because it is locked by schema template.`);
    }

    // Per-individual-condition lock - independent of conditionsLocked above. Unlike per-field
    // locks, a condition with no config entry defaults to *unlocked*: this is an opt-in extra
    // restriction, not a default-safe state every condition starts in.
    for (const previousCondition of previousConditions) {
        if (getConditionConfig(schemaConfig, previousCondition)?.locked !== true) {
            continue;
        }
        const signature = SchemaHelper.getConditionTriggerSignature(previousCondition);
        const matchIndex = SchemaHelper.findConditionIndexBySignature(nextConditions, signature);
        if (matchIndex === -1) {
            throw new Error(`A condition in "${previous.name}" is locked by schema template and cannot be removed.`);
        }
        if (conditionComparableHash(previousCondition) !== conditionComparableHash(nextConditions[matchIndex])) {
            throw new Error(`A condition in "${previous.name}" is locked by schema template and cannot be edited.`);
        }
    }

    const previousFieldTree = getSchemaFields(previous);
    const nextFieldTree = getSchemaFields(next);
    const previousLinks = new Schema(previous, true).arrayDependencies || [];
    const nextLinks = new Schema(next, true).arrayDependencies || [];

    // Mirrors customFieldsLocked/conditionsLocked: blocks adding a brand-new repeatable link,
    // not editing or removing an existing one - that's the per-link lock's job, below.
    // Count-based for the same reason as conditions above: re-pointing an individually-unlocked
    // link to a different source/dependent array is a legitimate edit, not an addition, even
    // though it changes the field/on pair that would otherwise identify the link.
    if (schemaConfig.repeatableLinksLocked && nextLinks.length > previousLinks.length) {
        throw new Error(`Schema "${previous.name}" does not allow new repeatable links because it is locked by schema template.`);
    }

    // Per-individual-repeatable-link lock, same opt-in-only default as conditions above.
    for (const previousLink of previousLinks) {
        if (getArrayDependencyConfig(schemaConfig, previousFieldTree, previousLink)?.locked !== true) {
            continue;
        }
        const templateFieldId = SchemaHelper.resolveFieldByPath(previousFieldTree, previousLink.field || [])?.templateFieldId;
        const matchIndex = nextLinks.findIndex((candidate) =>
            SchemaHelper.resolveFieldByPath(nextFieldTree, candidate.field || [])?.templateFieldId === templateFieldId
        );
        if (matchIndex === -1) {
            throw new Error(`A repeatable link in "${previous.name}" is locked by schema template and cannot be removed.`);
        }
        if (arrayDependencyComparableHash(previousLink) !== arrayDependencyComparableHash(nextLinks[matchIndex])) {
            throw new Error(`A repeatable link in "${previous.name}" is locked by schema template and cannot be edited.`);
        }
    }

    const previousFields = flattenFields(getSchemaFields(previous));
    const nextFields = flattenFields(getSchemaFields(next));
    const previousTemplateFields = new Map<string, SchemaField>();
    const nextTemplateFields = new Map<string, SchemaField>();
    const previousCustomPaths = new Set<string>();

    for (const field of previousFields) {
        if (field.templateFieldId) {
            previousTemplateFields.set(field.templateFieldId, field);
        } else if (field.path) {
            previousCustomPaths.add(field.path);
        }
    }
    for (const field of nextFields) {
        if (field.templateFieldId) {
            nextTemplateFields.set(field.templateFieldId, field);
        }
    }

    for (const previousField of previousTemplateFields.values()) {
        if (!isTemplateFieldLocked(schemaConfig, previousField)) {
            continue;
        }
        const nextField = nextTemplateFields.get(previousField.templateFieldId);
        if (!nextField) {
            throw new Error(`Field "${previousField.title || previousField.name}" is locked by schema template and cannot be removed.`);
        }
        if (fieldComparableHash(previousField) !== fieldComparableHash(nextField)) {
            throw new Error(`Field "${previousField.title || previousField.name}" is locked by schema template and cannot be edited.`);
        }
    }

    if (schemaConfig.customFieldsLocked) {
        for (const field of nextFields) {
            if (!field.templateFieldId && field.path && !previousCustomPaths.has(field.path)) {
                throw new Error(`Schema "${previous.name}" does not allow custom fields because it is locked by schema template.`);
            }
        }
    }
}

async function validateTemplateSchemaUpdate(previous: ISchema, next: ISchema): Promise<void> {
    const context = await getTemplateSchemaValidationContext(previous);
    if (!context) {
        return;
    }

    validateTemplateSchemaUpdateByConfig(previous, next, context.schemaConfig);
}

function normalizeSchemaReference(value: unknown): string[] {
    if (typeof value !== 'string' || !value) {
        return [];
    }
    const result = new Set<string>([value]);
    if (value.startsWith('#')) {
        result.add(value.substring(1));
    } else {
        result.add(`#${value}`);
    }
    return Array.from(result);
}

function addSchemaReference(map: Map<string, SchemaCollection>, schema: SchemaCollection): void {
    const keys = [
        schema.id,
        (schema as any)._id,
        schema.uuid,
        schema.iri,
        schema.document?.$id
    ];
    for (const key of keys) {
        for (const normalized of normalizeSchemaReference(key)) {
            map.set(normalized, schema);
        }
    }
}

function getSchemaRefFields(schema: SchemaCollection): SchemaField[] {
    try {
        return new Schema(schema, true)
            .getFields()
            .filter((field) => !!field.isRef && !!field.type);
    } catch {
        return [];
    }
}

function getStoredSchemaDefs(schema: SchemaCollection): string[] {
    if (!schema.defs) {
        return [];
    }
    return Array.isArray(schema.defs) ? schema.defs : [schema.defs];
}

function collectDocumentSchemaReferences(document: any, refs: Set<string>): void {
    if (!document || typeof document !== 'object') {
        return;
    }

    if (typeof document.$ref === 'string') {
        normalizeSchemaReference(document.$ref).forEach((ref) => refs.add(ref));
    }

    if (typeof document.type === 'string' && document.type.startsWith('#')) {
        normalizeSchemaReference(document.type).forEach((ref) => refs.add(ref));
    }

    for (const value of Object.values(document)) {
        collectDocumentSchemaReferences(value, refs);
    }
}

export function getSchemaReferenceIris(schema: SchemaCollection): Set<string> {
    const refs = new Set<string>();

    for (const def of getStoredSchemaDefs(schema)) {
        normalizeSchemaReference(def).forEach((ref) => refs.add(ref));
    }

    collectDocumentSchemaReferences(schema.document, refs);

    for (const field of getSchemaRefFields(schema)) {
        normalizeSchemaReference(field.type).forEach((ref) => refs.add(ref));
    }

    return refs;
}

function getSchemaDependencyScopeFilter(schema: SchemaCollection, owner: IOwner): any {
    const filter: any = {
        owner: owner.owner,
        readonly: false,
        system: false,
        status: ModuleStatus.DRAFT
    };

    if (schema.topicId) {
        filter.topicId = schema.topicId;
    }
    if (schema.category) {
        filter.category = schema.category;
    }
    if (schema.category === SchemaCategory.TEMPLATE && schema.templateId) {
        filter.templateId = schema.templateId;
    }

    return filter;
}

async function getUsedPolicySchemaIds(
    topicId: string,
    schemas: SchemaCollection[]
): Promise<Set<string>> {
    const policy = await DatabaseServer.getPolicy({ topicId });
    if (!policy) {
        return new Set<string>();
    }

    const schemaByReference = new Map<string, SchemaCollection>();
    for (const schema of schemas) {
        addSchemaReference(schemaByReference, schema);
    }

    const initialReferences = ImportExportUtils.findAllSchemas(policy.config);
    if (policy.projectSchema) {
        initialReferences.push(policy.projectSchema);
    }

    const usedIds = new Set<string>();
    const queue = initialReferences.flatMap((value) => normalizeSchemaReference(value));
    const visitedReferences = new Set<string>();

    while (queue.length) {
        const reference = queue.shift() || '';
        if (!reference || visitedReferences.has(reference)) {
            continue;
        }
        visitedReferences.add(reference);

        const schema = schemaByReference.get(reference);
        if (!schema) {
            continue;
        }

        usedIds.add(String(schema.id || (schema as any)._id));
        for (const field of getSchemaRefFields(schema)) {
            queue.push(...normalizeSchemaReference(field.type));
        }
    }

    return usedIds;
}

async function applyPolicySchemaGridFilters(
    filter: any,
    options: {
        templateSchemasOnly?: boolean,
        unusedInPolicyOnly?: boolean
    }
): Promise<void> {
    if (
        filter.category !== SchemaCategory.POLICY ||
        (!options.templateSchemasOnly && !options.unusedInPolicyOnly)
    ) {
        return;
    }

    const schemas = await DatabaseServer.getSchemas(filter, {
        orderBy: { createDate: 'DESC' }
    });
    const schemasByTopic = new Map<string, SchemaCollection[]>();
    for (const schema of schemas) {
        if (!schema.topicId) {
            continue;
        }
        if (!schemasByTopic.has(schema.topicId)) {
            schemasByTopic.set(schema.topicId, []);
        }
        schemasByTopic.get(schema.topicId)!.push(schema);
    }

    const usedIds = new Set<string>();
    if (options.unusedInPolicyOnly) {
        for (const [topicId, topicSchemas] of schemasByTopic.entries()) {
            const topicUsedIds = await getUsedPolicySchemaIds(topicId, topicSchemas);
            for (const id of topicUsedIds) {
                usedIds.add(id);
            }
        }
    }

    const ids = schemas
        .filter((schema) => {
            const fromTemplate = !!(schema.templateId || schema.templateSchemaId);
            if (options.templateSchemasOnly && !fromTemplate) {
                return false;
            }
            const id = String(schema.id || (schema as any)._id);
            if (options.unusedInPolicyOnly && usedIds.has(id)) {
                return false;
            }
            (schema as any).usedInPolicyFlow = usedIds.has(id);
            return true;
        })
        .map((schema) => schema.id || (schema as any)._id)
        .filter((id) => !!id);

    filter._id = { $in: ids };
}

function prepareSchemaTemplateMetadata(item: ISchema, previous?: ISchema): void {
    if (item.category === SchemaCategory.TEMPLATE) {
        item.templateSchemaId = previous?.templateSchemaId || GenerateUUIDv4();
        SchemaHelper.prepareTemplateFieldIds(item.document, previous?.document);
    } else if (previous?.templateSchemaId) {
        item.templateId = previous.templateId;
        item.templateSchemaId = previous.templateSchemaId;
        SchemaHelper.preserveTemplateFieldIds(item.document, previous.document);
    } else if (item.category === SchemaCategory.POLICY && item.templateId && item.templateSchemaId) {
        // Policy schema copied from a schema template. Its document already carries
        // templateFieldId values from the template and must keep them.
    } else {
        delete item.templateId;
        delete item.templateSchemaId;
        SchemaHelper.removeTemplateFieldIds(item.document);
    }
}

async function resolveTemplateSchemaContext(item: ISchema, owner: IOwner): Promise<void> {
    if (item.category !== SchemaCategory.TEMPLATE) {
        return;
    }
    if (!item.templateId) {
        throw new Error('Schema template id is required.');
    }
    const template = await DatabaseServer.getSchemaTemplateById(item.templateId);
    if (!template || template.owner !== owner.owner) {
        throw new Error('Invalid schema template.');
    }
    if (template.status === ModuleStatus.PUBLISHED) {
        throw new Error('Schema template published.');
    }
    if (!template.topicId || item.topicId !== template.topicId) {
        throw new Error('Invalid schema template topic.');
    }
}

/**
 * Connect to the message broker methods of working with schemas.
 */
export async function schemaAPI(logger: PinoLogger): Promise<void> {
    ApiResponse(MessageAPI.VALIDATE_SCHEMA_REFERENCES,
        async (msg: { request: SchemaReferenceValidationRequest; owner: IOwner; category?: 'system' | 'regular' }) => {
            try {
                const { request, owner, category } = msg;
                const scope: FilterObject<SchemaCollection> = category === 'system'
                    ? { category: SchemaCategory.SYSTEM }
                    : category === 'regular' ? { category: { $ne: SchemaCategory.SYSTEM } } : {};
                const findings = await checkSchemaReferences(request, owner, {
                    findSchemasByIds: ids => DatabaseServer.getSchemas({ ...scope, id: { $in: ids } }),
                    findDraftParents: async iris => {
                        const filter = { ...scope, defs: { $in: iris }, status: { $ne: SchemaStatus.PUBLISHED } };
                        const [own, system] = await Promise.all([
                            DatabaseServer.getSchemas({ ...filter, owner: owner.owner }),
                            DatabaseServer.getSchemas({ ...filter, system: true })
                        ]);
                        return [...new Map([...own, ...system].map(schema => [schema.id, schema])).values()];
                    },
                    canAccessPolicy: async policyId => await new PolicyEngine(logger).accessPolicyCode(
                        await DatabaseServer.getPolicyById(policyId), owner) === PolicyAccessCode.AVAILABLE,
                    findPackage: async input => {
                        const item = 'policyId' in input
                            ? await DatabaseServer.getPolicyById(input.policyId)
                            : await DatabaseServer.getToolById(input.toolId);
                        if (!item?.topicId || item.owner !== owner.owner) {
                            throw new Error('Policy or tool not found.');
                        }
                        return {
                            topicId: item.topicId,
                            schemas: await DatabaseServer.getSchemas({ topicId: item.topicId })
                        };
                    },
                    findPackageChildren: async (iris, topicId) => DatabaseServer.getSchemas({
                        iri: { $in: iris },
                        topicId: { $in: await getPublishedTopics(topicId) }
                    })
                });
                return new MessageResponse(findings);
            } catch (error) {
                return new MessageError(error);
            }
        });

    /**
     * Create schema
     *
     * @param {ISchema} payload - schema
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.CREATE_SCHEMA,
        async (msg: {
            item: ISchema,
            owner: IOwner
        }) => {
            try {
                const { item, owner } = msg;
                validateSchemaFieldKeys(item);
                await resolveTemplateSchemaContext(item, owner);
                prepareSchemaTemplateMetadata(item);
                const created = await createSchemaAndArtifacts(item.category, item, owner, NewNotifier.empty());
                const list = await DatabaseServer.getSchemas({ owner: owner.owner }, { limit: 100 });
                const schemas = list.some(s => s.id === created.id) ? list : [...list, created];
                return new MessageResponse(schemas);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.CREATE_SCHEMA_ASYNC,
        async (msg: {
            item: ISchema,
            owner: IOwner,
            task: any
        }) => {
            const { item, owner, task } = msg;
                const notifier = await NewNotifier.create(task);
                RunFunctionAsync(async () => {
                    await resolveTemplateSchemaContext(item, owner);
                    prepareSchemaTemplateMetadata(item);
                    const schema = await createSchemaAndArtifacts(item.category, item, owner, notifier);
                notifier.result(schema.id);
            }, async (error) => {
                await logger.error(error, ['GUARDIAN_SERVICE'], owner?.id);
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    ApiResponse(MessageAPI.COPY_SCHEMA_ASYNC,
        async (msg: {
            iri: string,
            topicId: string,
            name: string,
            owner: IOwner,
            task: any,
            copyNested: boolean,
        }) => {
            const { iri, topicId, name, owner, task, copyNested } = msg;
            const notifier = await NewNotifier.create(task);
            RunFunctionAsync(async () => {
                const schema = await copySchemaAsync(iri, topicId, name, owner, copyNested);
                notifier.result(schema.iri);
            }, async (error) => {
                await logger.error(error, ['GUARDIAN_SERVICE'], owner?.id);
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    /**
     * Update schema
     *
     * @param {ISchema} payload - schema
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.UPDATE_SCHEMA,
        async (msg: {
            item: ISchema,
            owner: IOwner
        }) => {
            try {
                const { item, owner } = msg;
                const id = item.id as string;
                const row = await DatabaseServer.getSchema(id);
                if (!row || row.owner !== owner.owner) {
                    throw new Error('Invalid schema');
                }
                const previous = {
                    templateId: row.templateId,
                    templateSchemaId: row.templateSchemaId,
                    document: row.document
                } as ISchema;
                const next = {
                    ...row,
                    name: item.name,
                    description: item.description,
                    entity: item.entity,
                    document: item.document ? JSON.parse(JSON.stringify(item.document)) : item.document
                } as ISchema;
                if (checkForCircularDependency(next)) {
                    throw new Error(`There is circular dependency in schema: ${next.iri}`);
                }
                validateSchemaFieldKeys(next);
                validateSchemaDependencies(next);
                SchemaHelper.validateReadOnlyDefaults(next);
                await resolveTemplateSchemaContext(next, owner);
                prepareSchemaTemplateMetadata(next, previous);
                await validateTemplateSchemaUpdate(row, next);
                row.name = next.name;
                row.description = next.description;
                row.entity = next.entity;
                row.document = next.document;
                row.templateId = next.templateId;
                row.templateSchemaId = next.templateSchemaId;
                row.status = SchemaStatus.DRAFT;
                row.errors = [];
                SchemaHelper.setVersion(row, row.version, row.version);
                SchemaHelper.updateIRI(row);
                await DatabaseServer.updateSchema(row.id, row);
                await updateSchemaDefs(row.iri);
                const schemas = await DatabaseServer.getSchemas({ owner: owner.owner }, { limit: 100 });
                return new MessageResponse(schemas);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schema
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_SCHEMA,
        async (msg: {
            user: IAuthUser,
            type: string,
            id: string,
            owner: string
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }
                if (msg.id) {
                    const schema = await DatabaseServer.getSchema(msg.id);
                    return new MessageResponse(schema);
                }
                if (msg.type) {
                    if (msg.owner) {
                        const iri = `#${msg.type}`;
                        const schema = await DatabaseServer.getSchema({ iri, owner: msg.owner });
                        return new MessageResponse(schema);
                    } else {
                        const iri = `#${msg.type}`;
                        const schema = await DatabaseServer.getSchema({ iri });
                        return new MessageResponse(schema);
                    }
                }
                return new MessageError('Invalid load schema parameter');
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.user?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return parent schemas
     *
     * @param {Object} [msg] - payload
     *
     * @returns {ISchema[]} - Parent schemas
     */
    ApiResponse(MessageAPI.GET_SCHEMA_PARENTS,
        async (msg: {
            id: string,
            owner: IOwner
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }

                const { id, owner } = msg;
                if (!id) {
                    return new MessageError('Invalid schema id');
                }
                if (!owner) {
                    return new MessageError('Invalid schema owner');
                }

                const schema = await DatabaseServer.getSchema({
                    id,
                    owner: owner.owner
                });
                if (!schema) {
                    return new MessageError('Schema is not found');
                }

                const candidates = await DatabaseServer.getSchemas(getSchemaDependencyScopeFilter(schema, owner));
                const parents = candidates.filter((item) =>
                    item.iri !== schema.iri &&
                    getSchemaReferenceIris(item).has(schema.iri)
                );

                return new MessageResponse(parents);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Load a draft schema that is eligible for an IWA v3 upgrade.
     *
     * Published schemas are excluded: their document is frozen on IPFS, so the
     * only way forward there is to create a new version and upgrade that draft.
     */
    async function loadUpgradableSchema(
        schemaId: string,
        owner: IOwner
    ): Promise<{ schema?: SchemaCollection, error?: string, code?: number }> {
        const schema = await DatabaseServer.getSchemaById(schemaId);
        if (!schema) {
            return { error: 'Schema is not found', code: 404 };
        }
        if (schema.owner !== owner.owner) {
            return { error: 'Invalid schema owner', code: 403 };
        }
        if (schema.status !== SchemaStatus.DRAFT && schema.status !== SchemaStatus.ERROR) {
            return {
                error: 'Only a draft schema can be upgraded. Create a new version first.',
                code: 422
            };
        }
        if (resolveIwaVersion(schema) === IwaVersion.V3) {
            return { error: 'Schema is already on IWA v3', code: 422 };
        }
        return { schema };
    }

    ApiResponse(MessageAPI.GET_SCHEMA_IWA_UPGRADE_PREVIEW,
        async (msg: { schemaId: string, owner: IOwner }) => {
            try {
                if (!msg?.schemaId || !msg?.owner) {
                    return new MessageError('Invalid upgrade preview parameters', 400);
                }
                const { schema, error, code } = await loadUpgradableSchema(msg.schemaId, msg.owner);
                if (error) {
                    return new MessageError(error, code);
                }
                const report = SchemaHelper.remapIwaPropertiesToV3(schema.document, false);
                return new MessageResponse(report);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.UPGRADE_SCHEMA_TO_IWA_V3,
        async (msg: { schemaId: string, owner: IOwner }) => {
            try {
                if (!msg?.schemaId || !msg?.owner) {
                    return new MessageError('Invalid upgrade parameters', 400);
                }
                const { schema, error, code } = await loadUpgradableSchema(msg.schemaId, msg.owner);
                if (error) {
                    return new MessageError(error, code);
                }
                const document = schema.document;
                const report = SchemaHelper.remapIwaPropertiesToV3(document, true);
                schema.document = document;
                schema.iwaVersion = IwaVersion.V3;
                await DatabaseServer.updateSchema(schema.id, schema);
                await updateSchemaDefs(schema.iri);
                return new MessageResponse({ report, schema });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return child schemas
     *
     * @param {Object} [msg] - payload
     *
     * @returns {ISchemaDeletionPreview} - Schema deletion preview
     */
    ApiResponse(MessageAPI.GET_SCHEMA_DELETION_PREVIEW,
        async (msg: {
            schemaIds: string[],
            owner: IOwner
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }

                const { schemaIds, owner } = msg;
                if (!schemaIds || schemaIds?.length <= 0) {
                    return new MessageError('Invalid schema ids');
                }
                if (!owner) {
                    return new MessageError('Invalid schema owner');
                }

                const schemas = await DatabaseServer.getSchemas({
                    id: { $in: schemaIds },
                    owner: owner.owner
                });
                if (!schemas || schemas?.length <= 0) {
                    return new MessageError('Schemas is not found');
                }

                const childSchemas = new Map<string, SchemaCollection>();
                const blockedChildren: IChildSchemaDeletionBlock[] = [];
                const blockedSchemaIds = new Set<string>();
                const policySchemas = new Map<string, SchemaCollection[]>();
                const schemaDefIds = new Set<string>();

                for (const schema of schemas) {
                    getSchemaReferenceIris(schema).forEach(def => schemaDefIds.add(def));
                }
                const childSchemasFilter: any = {
                    iri: { $in: [...schemaDefIds] },
                    status: ModuleStatus.DRAFT,
                }
                const childSchemasDefs = await DatabaseServer.getSchemas(childSchemasFilter, {
                    fields: [
                        'id',
                        'iri',
                        'name',
                        'owner',
                        'topicId',
                        'category',
                        'templateId',
                        'templateSchemaId',
                        'version',
                        'sourceVersion',
                        'status'
                    ]
                })
                for (const childSchema of childSchemasDefs) {
                    childSchemas.set(childSchema.iri, childSchema);
                }

                for (const schema of schemas) {
                    const topicId = schema.topicId;

                    if (topicId) {
                        let allPolicySchemas: SchemaCollection[] = [];
                        if (policySchemas.has(topicId)) {
                            allPolicySchemas = policySchemas.get(topicId);
                        } else {
                            const policySchemasFilter = getSchemaDependencyScopeFilter(schema, owner);
                            allPolicySchemas = await DatabaseServer.getSchemas(policySchemasFilter);
                            policySchemas.set(topicId, allPolicySchemas);
                        }

                        if (allPolicySchemas?.length > 0) {
                            allPolicySchemas.forEach(policySchema => {
                                if (schema.iri !== policySchema.iri
                                    && !childSchemas.has(policySchema.iri)
                                    && !schemas.some(item => item.iri === policySchema.iri)) {

                                    const schemaDefs = getSchemaReferenceIris(policySchema);

                                    if (schemaDefs.has(schema.iri)) {
                                        const alreadyExist = blockedChildren.find(x => x.schema.iri === schema.iri);
                                        if (alreadyExist) {
                                            alreadyExist.blockingSchemas.push(policySchema);
                                        } else {
                                            blockedChildren.push({
                                                schema,
                                                blockingSchemas: [policySchema]
                                            });

                                            blockedSchemaIds.add(schema.iri);
                                        }
                                    } else {
                                        for (const childSchema of Array.from(childSchemas.values())) {
                                            if (!schemaDefs.has(childSchema.iri)) {
                                                continue;
                                            }

                                            const alreadyExist = blockedChildren.find(x => x.schema.iri === childSchema.iri);
                                            if (alreadyExist) {
                                                if (!alreadyExist.blockingSchemas.some(s => s.iri === policySchema.iri)) {
                                                    alreadyExist.blockingSchemas.push(policySchema);
                                                }
                                            } else {
                                                blockedChildren.push({
                                                    schema: childSchema,
                                                    blockingSchemas: [policySchema]
                                                });

                                                blockedSchemaIds.add(childSchema.iri);
                                            }
                                        }
                                    }
                                }
                            })
                        }
                    }
                }

                for (const childSchema of Array.from(childSchemas.values())) {

                    for (const blockedChild of blockedChildren) {
                        const blockedSchema = blockedChild.schema as SchemaCollection;
                        const schemaDefs = getSchemaReferenceIris(blockedSchema);

                        if (schemaDefs.has(childSchema.iri)) {
                            const alreadyExist = blockedChildren.find(x => x.schema.iri === childSchema.iri);
                            if (alreadyExist) {
                                if (!alreadyExist.blockingSchemas.some(s => s.iri === blockedSchema.iri)) {
                                    alreadyExist.blockingSchemas.push(blockedSchema);
                                }
                            } else {
                                blockedChildren.push({
                                    schema: childSchema,
                                    blockingSchemas: [blockedSchema]
                                });

                                blockedSchemaIds.add(childSchema.iri);
                            }
                        }
                    }
                }

                const deletableChildren = Array.from(childSchemas.values())
                    .filter(child =>
                        !blockedSchemaIds.has(child.iri)
                        && !schemas.some(schema => schema.iri === child.iri))

                const blockedChildrenResult = blockedChildren.map(item => ({
                    schema: item.schema.name,
                    blockingSchemas: item.blockingSchemas.map(schema => schema.name)
                }));

                return new MessageResponse({
                    deletableChildren,
                    blockedChildren: blockedChildrenResult
                });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schema tree
     *
     * @param {Object} [msg] - payload
     *
     * @returns {any} - Schema tree
     */
    ApiResponse(MessageAPI.GET_SCHEMA_TREE,
        async (msg: {
            id: string,
            owner: IOwner
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }

                const { id, owner } = msg;
                if (!id) {
                    return new MessageError('Invalid schema id');
                }
                if (!owner) {
                    return new MessageError('Invalid schema owner');
                }

                const schema = await DatabaseServer.getSchemaById(id);
                if (!schema || (schema.owner && schema.owner !== owner.owner)) {
                    return new MessageError('Schema is not found');
                }

                // tslint:disable-next-line:no-shadowed-variable
                const getChildrenTypes = (schema: any) => {
                    return (new Schema(schema))
                        .fields
                        .filter(field => field.isRef && field.type !== '#GeoJSON' && field.type !== '#SentinelHUB')
                        .map(field => field.type);
                }
                // tslint:disable-next-line:no-shadowed-variable
                const createNode = async (schema: any) => {
                    const nestedSchemas = getChildrenTypes(schema);
                    const node: SchemaNode = {
                        name: schema.name,
                        type: schema.iri,
                        children: await getNestedSchemas(nestedSchemas)
                    };
                    return node;
                }
                const getNestedSchemas = async (types: string[]) => {
                    const result = [];
                    if (!Array.isArray(types)) {
                        return result;
                    }
                    for (const type of types) {
                        // tslint:disable-next-line:no-shadowed-variable
                        const schema = await DatabaseServer.getSchema({
                            iri: type
                        });
                        if (schema && !result.some(item => item.type === schema.iri)) {
                            result.push(await createNode(schema));
                        }
                    }
                    return result;
                }
                return new MessageResponse(await createNode(schema));
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schema tree in PlantUML format
     *
     * @param {Object} [msg] - payload
     *
     * @returns {string} - PlantUML code
     */
    ApiResponse(MessageAPI.GET_SCHEMA_TREE_PLANTUML,
        async (msg: {
            id: string,
            owner: IOwner,
            includeFields?: boolean,
            includeFormulas?: boolean,
            includeDependencies?: boolean
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }

                const { id, owner, includeFields = true, includeFormulas = false, includeDependencies = false } = msg;
                if (!id) {
                    return new MessageError('Invalid schema id');
                }
                if (!owner) {
                    return new MessageError('Invalid schema owner');
                }

                const schema = await DatabaseServer.getSchemaById(id);
                if (!schema || (schema.owner && schema.owner !== owner.owner)) {
                    return new MessageError('Schema is not found');
                }

                const classes: string[] = [];
                const refLinks: string[] = [];
                const formulaPackages: string[] = [];
                const formulaLinks: string[] = [];
                const visitedIRIs = new Set<string>();
                const iriToAlias = new Map<string, string>();

                const sanitizeAlias = (name: string): string => {
                    return name.replaceAll(/[^a-zA-Z0-9_]/g, '_');
                };

                const sanitizeFieldName = (name: string): string => {
                    return name.replaceAll('.', '_');
                };

                const buildSchemaClass = (schemaDoc: any, alias: string): string => {
                    let classBlock = `class "${schemaDoc.name}" as ${alias} <<schema>> {\n`;
                    if (includeFields) {
                        const schemaObj = new Schema(schemaDoc);
                        const fields = schemaObj.fields.filter(
                            (f: any) => f.type !== '#GeoJSON' && f.type !== '#SentinelHUB' && f.type !== null
                        );
                        for (const field of fields) {
                            const desc = (field.description || '').replaceAll(/[\r\n]+/g, ' ').trim();
                            const fieldName = sanitizeFieldName(field.name);
                            classBlock += `  {field} ${fieldName} (${desc})\n`;
                        }
                    }
                    classBlock += '}';
                    return classBlock;
                };

                const resolveSchemaAlias = async (iri: string, addMissing: boolean): Promise<string | null> => {
                    let alias = iriToAlias.get(iri);
                    if (!alias && addMissing) {
                        const linkedSchema = await DatabaseServer.getSchema({ iri });
                        if (linkedSchema) {
                            alias = sanitizeAlias(linkedSchema.name);
                            iriToAlias.set(iri, alias);
                            classes.push(buildSchemaClass(linkedSchema, alias));
                        }
                    }
                    return alias || null;
                };

                const resolveFieldPath = async (
                    schemaIri: string, fieldPath: string, addMissing: boolean
                ): Promise<{ alias: string, field: string } | null> => {
                    const parts = fieldPath.split('.');
                    if (parts.length === 1) {
                        const alias1 = await resolveSchemaAlias(schemaIri, addMissing);
                        return alias1 ? { alias: alias1, field: sanitizeFieldName(parts[0]) } : null;
                    }
                    let currentIri = schemaIri;
                    for (let i = 0; i < parts.length - 1; i++) {
                        const schemaDoc = await DatabaseServer.getSchema({ iri: currentIri });
                        if (!schemaDoc) {
                            return null;
                        }
                        const schemaObj = new Schema(schemaDoc);
                        const refField = schemaObj.fields.find(
                            (f: any) => f.name === parts[i] && f.isRef
                        );
                        if (!refField) {
                            return null;
                        }
                        currentIri = refField.type;
                    }
                    const alias = await resolveSchemaAlias(currentIri, addMissing);
                    return alias ? { alias, field: sanitizeFieldName(parts[parts.length - 1]) } : null;
                };

                const buildPlantUML = async (schemaDoc: any): Promise<void> => {
                    const iri = schemaDoc.iri || '';
                    if (visitedIRIs.has(iri)) {
                        return;
                    }
                    visitedIRIs.add(iri);

                    const alias = sanitizeAlias(schemaDoc.name);
                    iriToAlias.set(iri, alias);
                    classes.push(buildSchemaClass(schemaDoc, alias));

                    const schemaObj = new Schema(schemaDoc);
                    const refFields = schemaObj.fields.filter(
                        (f: any) => f.isRef && f.type !== '#GeoJSON' && f.type !== '#SentinelHUB'
                    );
                    for (const field of refFields) {
                        const childSchema = await DatabaseServer.getSchema({ iri: field.type });
                        if (childSchema) {
                            const childAlias = sanitizeAlias(childSchema.name);
                            refLinks.push(
                                `${alias}::${sanitizeFieldName(field.name)} --> ${childAlias}`
                            );
                            await buildPlantUML(childSchema);
                        }
                    }
                };

                await buildPlantUML(schema);

                if (includeFormulas) {
                    const topicId = schema.topicId;
                    if (topicId) {
                        const policies = await DatabaseServer.getPolicies({ topicId } as any);
                        const allFormulas: any[] = [];
                        const formulaByUuid = new Map<string, any>();

                        for (const policy of policies) {
                            const formulas = await DatabaseServer.getFormulas({ policyId: policy.id } as any);
                            for (const f of formulas) {
                                allFormulas.push(f);
                                if (f.uuid) {
                                    formulaByUuid.set(f.uuid, f);
                                }
                            }
                        }

                        // `links` when present, otherwise the single `link` of older items
                        const itemLinks = (item: any): any[] => Array.isArray(item?.links)
                            ? item.links.filter((l: any) => !!l)
                            : (item?.link ? [item.link] : []);

                        const formulaReferencesSchema = (f: any): boolean => {
                            const items = f.config?.formulas || [];
                            return items.some((item: any) =>
                                itemLinks(item).some((link: any) => link.type === 'schema' && iriToAlias.has(link.entityId))
                            );
                        };

                        const directFormulaUuids = new Set<string>();
                        const relevantFormulaUuids = new Set<string>();
                        for (const f of allFormulas) {
                            if (formulaReferencesSchema(f)) {
                                directFormulaUuids.add(f.uuid);
                                relevantFormulaUuids.add(f.uuid);
                            }
                        }

                        if (includeDependencies) {
                            let changed = true;
                            while (changed) {
                                changed = false;
                                for (const f of allFormulas) {
                                    if (relevantFormulaUuids.has(f.uuid)) {
                                        const items1 = f.config?.formulas || [];
                                        for (const item of items1) {
                                            for (const link of itemLinks(item)) {
                                                if (link.type === 'formula' && !relevantFormulaUuids.has(link.entityId)) {
                                                    const dep = formulaByUuid.get(link.entityId);
                                                    if (dep) {
                                                        relevantFormulaUuids.add(dep.uuid);
                                                        changed = true;
                                                    }
                                                }
                                            }
                                        }
                                        continue;
                                    }
                                    const items = f.config?.formulas || [];
                                    const linksToRelevant = items.some((item: any) =>
                                        itemLinks(item).some((link: any) => link.type === 'formula' && relevantFormulaUuids.has(link.entityId))
                                    );
                                    if (linksToRelevant) {
                                        relevantFormulaUuids.add(f.uuid);
                                        changed = true;
                                    }
                                }
                            }
                        }

                        const filteredFormulas = allFormulas.filter((f: any) => relevantFormulaUuids.has(f.uuid));

                        const resolveFormulaLink = (link: any): string | null => {
                            if (!link || link.type !== 'formula') {
                                return null;
                            }
                            const targetFormula = formulaByUuid.get(link.entityId);
                            if (!targetFormula) {
                                return null;
                            }
                            const targetItems = targetFormula.config?.formulas || [];
                            const targetItem = targetItems.find((i: any) => i.uuid === link.item);
                            if (targetItem) {
                                return sanitizeAlias(`${targetFormula.name}_${targetItem.name}`);
                            }
                            return null;
                        };

                        for (const formula of filteredFormulas) {
                            const isDirect = directFormulaUuids.has(formula.uuid);
                            const items = formula.config?.formulas || [];
                            const itemMap = new Map<string, any>();
                            for (const item of items) {
                                itemMap.set(item.uuid, item);
                            }

                            const packageLines: string[] = [];

                            for (const item of items) {
                                const compAlias = sanitizeAlias(`${formula.name}_${item.name}`);
                                const stereotype = item.type || 'unknown';
                                const desc = (item.description || '').replaceAll(/[\r\n]+/g, ' ').trim();
                                const val = item.value !== null && item.value !== undefined && item.value !== '' ? String(item.value).replaceAll(/[\r\n]+/g, ' ').trim() : '';

                                packageLines.push(`  class "${item.name}" as ${compAlias} <<${stereotype}>> {`);
                                packageLines.push(`    description : ${desc || 'Empty'}`);
                                if (item.type === 'constant') {
                                    packageLines.push(`    value : ${val || 'Empty'}`);
                                } else if (item.type === 'formula') {
                                    packageLines.push(`    formula : ${val || 'Empty'}`);
                                } else if (item.type === 'text') {
                                    packageLines.push(`    text : ${val || 'Empty'}`);
                                }
                                packageLines.push('  }');

                                if (item.type === 'formula' && val) {
                                    packageLines.push(`  note right of ${compAlias} : <latex>${val}</latex>`);
                                }

                                const isInput = item.type === 'variable';
                                for (const link of itemLinks(item)) {
                                    if (link.type === 'schema') {
                                        const resolved = await resolveFieldPath(link.entityId, link.item, isDirect);
                                        if (resolved) {
                                            if (isInput) {
                                                formulaLinks.push(
                                                    `${resolved.alias}::${resolved.field} --> ${compAlias}`
                                                );
                                            } else {
                                                formulaLinks.push(
                                                    `${compAlias} --> ${resolved.alias}::${resolved.field}`
                                                );
                                            }
                                        }
                                    } else if (link.type === 'formula') {
                                        const targetAlias = resolveFormulaLink(link);
                                        if (targetAlias) {
                                            if (isInput) {
                                                formulaLinks.push(
                                                    `${targetAlias} --> ${compAlias}`
                                                );
                                            } else {
                                                formulaLinks.push(
                                                    `${compAlias} --> ${targetAlias}`
                                                );
                                            }
                                        }
                                    }
                                }

                                if (item.relationships && item.relationships.length) {
                                    for (const relUuid of item.relationships) {
                                        const relItem = itemMap.get(relUuid);
                                        if (relItem) {
                                            const relAlias = sanitizeAlias(`${formula.name}_${relItem.name}`);
                                            formulaLinks.push(
                                                `${relAlias} --> ${compAlias}`
                                            );
                                        }
                                    }
                                }
                            }

                            if (packageLines.length > 0) {
                                formulaPackages.push(`package "Formula: ${formula.name}" {`);
                                formulaPackages.push(...packageLines);
                                formulaPackages.push('}');
                            }
                        }
                    }
                }

                const skinparam = [
                    'hide empty members',
                    'hide circle',
                    '',
                    'skinparam class {',
                    '  BackgroundColor<<schema>> #F9FAFC',
                    '  BorderColor<<schema>> #4A90D9',
                    '  BackgroundColor<<constant>> #e1e7fa',
                    '  BorderColor<<constant>> #8893b8',
                    '  BackgroundColor<<variable>> #fff6e3',
                    '  BorderColor<<variable>> #c4a84e',
                    '  BackgroundColor<<formula>> #fbd9ef',
                    '  BorderColor<<formula>> #c47aa3',
                    '  BackgroundColor<<text>> #d7f5e2',
                    '  BorderColor<<text>> #6db87e',
                    '}',
                ];

                const lines: string[] = [
                    '@startuml Schema Tree: ' + schema.name,
                    `' Uncomment the next line to hide classes not linked to formulas`,
                    `' remove @unlinked`,
                    `' Guardian Schema Tree Export`,
                    `' Schema: ${schema.name}`,
                    `' IRI: ${schema.iri || ''}`,
                    `' Generated: ${new Date().toISOString()}`,
                    `' Options: fields=${includeFields}, formulas=${includeFormulas}, dependencies=${includeDependencies}`,
                    '',
                    ...skinparam,
                    '',
                    ...classes,
                    '',
                    ...refLinks,
                ];

                if (formulaPackages.length > 0) {
                    lines.push('');
                    lines.push(...formulaPackages);
                    lines.push('');
                    lines.push(...formulaLinks);
                }

                lines.push('');
                lines.push('@enduml');

                return new MessageResponse(lines.join('\n'));
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_SCHEMAS,
        async (msg: {
            options: any,
            owner: IOwner
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }
                const { options, owner } = msg;
                const otherOptions: any = getPageOptions(options);
                const filter: any = {
                    readonly: false,
                    system: false
                }
                if (owner) {
                    filter.owner = owner.owner;
                }
                if (Array.isArray(options.category)) {
                    filter.category = { $in: options.category };
                } else if (typeof options.category === 'string') {
                    filter.category = options.category;
                }
                if (options.policyId) {
                    filter.category = SchemaCategory.POLICY;
                    const userPolicy = await DatabaseServer.getPolicyCache({
                        id: options.policyId,
                        userId: owner.owner
                    });
                    if (userPolicy) {
                        filter.cacheCollection = 'schemas';
                        filter.cachePolicyId = options.policyId;
                        // tslint:disable-next-line:no-shadowed-variable
                        const [items, count] =
                            await DatabaseServer.getAndCountPolicyCacheData(
                                filter,
                                otherOptions
                            );
                        return new MessageResponse({ items, count });
                    }
                    const policy = await DatabaseServer.getPolicyById(options.policyId);
                    filter.topicId = policy?.topicId;
                } else if (options.moduleId) {
                    filter.category = SchemaCategory.MODULE;
                    const module = await DatabaseServer.getModuleById(options.moduleId);
                    filter.topicId = module?.topicId;
                } else if (options.toolId) {
                    filter.category = SchemaCategory.TOOL;
                    const tool = await DatabaseServer.getToolById(options.toolId);
                    filter.topicId = tool?.topicId;
                    if (tool && tool.status === ModuleStatus.PUBLISHED) {
                        delete filter.owner;
                    }
                } else if (options.templateId) {
                    filter.category = SchemaCategory.TEMPLATE;
                    const template = await DatabaseServer.getSchemaTemplateById(options.templateId);
                    filter.topicId = template?.topicId;
                    filter.templateId = template?.id;
                }
                if (options.topicId) {
                    if (options.topicId === 'not-binded') {
                        filter.category = SchemaCategory.POLICY;
                        const policies = await DatabaseServer.getPolicies({}, { fields: ['topicId'] });
                        const policyTopicIds = policies.map(p => p.topicId).filter(id => !!id);
                        filter.topicId = { $nin: policyTopicIds };
                    } else {
                        filter.topicId = options.topicId;
                    }
                    if (filter.category === SchemaCategory.TOOL && options.topicId !== 'not-binded') {
                        const tool = await DatabaseServer.getTool({ topicId: options.topicId });
                        if (tool && tool.status === ModuleStatus.PUBLISHED) {
                            delete filter.owner;
                        }
                    }
                } else {
                    if (filter.category === SchemaCategory.TOOL) {
                        const tools = await DatabaseServer.getTools({
                            $or: [{
                                owner: owner.owner
                            }, {
                                status: ModuleStatus.PUBLISHED
                            }]
                        }, {
                            fields: ['topicId']
                        });
                        const ids = tools.map(t => t.topicId);
                        delete filter.owner;
                        filter.topicId = { $in: ids }
                    }
                }
                const [items, count] = await DatabaseServer.getSchemasAndCount(filter, otherOptions);
                const pipeline = [
                    { $match: filter },
                    { $group: { _id: '$topicId', count: { $sum: 1 } } }
                ] as unknown[];
                const countByTopic = await new DataBaseHelper(SchemaCollection).aggregate(pipeline) as unknown[] as { _id: string, count: number }[];
                items.forEach((item) => {
                    const topicId = item.topicId;
                    item.topicCount = countByTopic.find(t => t._id === topicId)?.count;
                });
                return new MessageResponse({ items, count });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas without document 31.05.2024 V2
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_SCHEMAS_V2,
        async (msg: {
            options: {
                pageIndex?: number | string,
                pageSize?: number | string,
                category?: string,
                policyId?: string,
                moduleId?: string,
                toolId?: string,
                templateId?: string,
                topicId?: string,
                search?: string
                searchOptions?: string[],
                templateSchemasOnly?: boolean,
                unusedInPolicyOnly?: boolean
            },
            owner: IOwner,
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }
                const { options, owner } = msg;
                const otherOptions: any = getPageOptions(options);
                otherOptions.orderBy = { templateFeatured: 'DESC', ...otherOptions.orderBy };
                const filter: any = {
                    readonly: false,
                    system: false
                }

                //owner
                if (owner) {
                    filter.owner = owner.owner;
                }

                //category
                if (options.policyId) {
                    filter.category = SchemaCategory.POLICY;
                    const userPolicy = await DatabaseServer.getPolicyCache({
                        id: options.policyId,
                        userId: owner.owner
                    });
                    if (userPolicy) {
                        filter.cacheCollection = 'schemas';
                        filter.cachePolicyId = options.policyId;
                        // tslint:disable-next-line:no-shadowed-variable
                        const [items, count] = await DatabaseServer.getAndCountPolicyCacheData(filter, otherOptions);
                        return new MessageResponse({ items, count });
                    }
                    const policy = await DatabaseServer.getPolicyById(options.policyId);
                    filter.topicId = policy?.topicId;
                } else if (options.moduleId) {
                    filter.category = SchemaCategory.MODULE;
                    const module = await DatabaseServer.getModuleById(options.moduleId);
                    filter.topicId = module?.topicId;
                } else if (options.toolId) {
                    filter.category = SchemaCategory.TOOL;
                    const tool = await DatabaseServer.getToolById(options.toolId);
                    filter.topicId = tool?.topicId;
                    if (tool && tool.status === ModuleStatus.PUBLISHED) {
                        delete filter.owner;
                    }
                } else if (options.templateId) {
                    filter.category = SchemaCategory.TEMPLATE;
                    const template = await DatabaseServer.getSchemaTemplateById(options.templateId);
                    filter.topicId = template?.topicId;
                    filter.templateId = template?.id;
                } else if (Array.isArray(options.category)) {
                    filter.category = { $in: options.category };
                } else if (typeof options.category === 'string') {
                    filter.category = options.category;
                }

                //topicId
                if (options.topicId) {
                    if (options.topicId === 'not-binded') {
                        filter.category = SchemaCategory.POLICY;
                        const policies = await DatabaseServer.getPolicies({}, { fields: ['topicId'] });
                        const policyTopicIds = policies.map(p => p.topicId).filter(id => !!id);
                        filter.topicId = { $nin: policyTopicIds };
                    } else {
                        filter.topicId = options.topicId;
                    }
                }
                if (filter.category === SchemaCategory.TOOL) {
                    if (options.topicId && options.topicId !== 'not-binded') {
                        const tool = await DatabaseServer.getTool({ topicId: options.topicId });
                        if (tool && tool.status === ModuleStatus.PUBLISHED) {
                            delete filter.owner;
                        }
                        filter.topicId = options.topicId;
                    } else if (!options.topicId) {
                        const tools = await DatabaseServer.getTools({
                            $or: [{
                                owner: owner.owner
                            }, {
                                status: ModuleStatus.PUBLISHED
                            }]
                        }, {
                            fields: ['topicId']
                        });
                        const ids = tools.map(t => t.topicId);
                        delete filter.owner;
                        filter.topicId = { $in: ids };
                    }
                }

                //search
                if (options.search) {
                    let search = options.search.toLowerCase();
                    if (search.startsWith('@') || search.startsWith('#')) {
                        search = search.substring(1);
                    }
                    const searchOptions = options.searchOptions || ['uuid', 'name', 'description', 'references', 'fields'];
                    const fields = ['_id'];
                    if (searchOptions.includes('uuid')) {
                        fields.push('iri');
                    }
                    if (searchOptions.includes('name')) {
                        fields.push('name');
                    }
                    if (searchOptions.includes('description')) {
                        fields.push('description');
                    }
                    if (searchOptions.includes('references') || searchOptions.includes('fields')) {
                        fields.push('documentFileId');
                    }
                    let schemas = await DatabaseServer.getSchemas(filter, {
                        orderBy: { createDate: 'DESC' },
                        fields
                    });
                    schemas = schemas.filter((s) => {
                        if (searchOptions.includes('uuid')) {
                            if (s.iri && s.iri.toLowerCase().includes(search)) {
                                return true;
                            }
                        }
                        if (searchOptions.includes('name')) {
                            if (s.name && s.name.toLowerCase().includes(search)) {
                                return true;
                            }
                        }
                        if (searchOptions.includes('description')) {
                            if (s.description && s.description.toLowerCase().includes(search)) {
                                return true;
                            }
                        }
                        if (searchOptions.includes('references')) {
                            if (s.document?.$defs) {
                                const text = JSON.stringify(s.document.$defs).toLowerCase();
                                if (text.includes(search)) {
                                    return true;
                                }
                            }
                        }
                        if (searchOptions.includes('fields')) {
                            if (s.document) {
                                delete s.document.$defs;
                                const text = JSON.stringify(s.document).toLowerCase();
                                if (text.includes(search)) {
                                    return true;
                                }
                            }
                        }
                        return false;
                    })
                    const ids = schemas.map((s) => s._id);
                    filter._id = { $in: ids };
                }

                await applyPolicySchemaGridFilters(filter, {
                    templateSchemasOnly: options.templateSchemasOnly,
                    unusedInPolicyOnly: options.unusedInPolicyOnly
                });

                const [items, count] = await DatabaseServer.getSchemasAndCount(filter, otherOptions);
                const pipeline = [
                    { $match: filter },
                    { $group: { _id: '$topicId', count: { $sum: 1 } } }
                ] as unknown[];
                const countByTopic = await new DataBaseHelper(SchemaCollection).aggregate(pipeline) as unknown[] as { _id: string, count: number }[];
                items.forEach((item) => {
                    const topicId = item.topicId;
                    item.topicCount = countByTopic.find(t => t._id === topicId)?.count;
                });
                return new MessageResponse({ items, count });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_SCHEMAS_BY_UUID,
        async (msg: {
            owner: IOwner,
            uuid: string
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }
                const items = await DatabaseServer.getSchemas({
                    uuid: msg.uuid,
                    readonly: false,
                    system: false
                });
                return new MessageResponse(items);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas
     *
     * @param {Object} [payload] - filters
     *
     * @returns {any[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_SUB_SCHEMAS,
        async (msg: {
            category: string,
            topicId: string,
            owner: IOwner
        }) => {
            try {
                const { topicId, owner, category } = msg;
                if (!owner) {
                    return new MessageError('Invalid schema owner');
                }

                const topicMaps = new Set<string>();
                const nameMaps = new Map<string, string>();
                if (topicId) {
                    topicMaps.add(topicId);
                    nameMaps.set(topicId, 'Current');
                }

                let parents: any[] = [];
                const options = {
                    fields: [
                        'name',
                        'topicId',
                        'tools'
                    ]
                };
                if (category === SchemaCategory.POLICY) {
                    parents = await DatabaseServer.getPolicies({ owner: owner.owner, topicId }, options);
                } else if (category === SchemaCategory.TOOL) {
                    parents = await DatabaseServer.getTools({ owner: owner.owner, topicId }, options);
                }
                if (Array.isArray(parents)) {
                    for (const parent of parents) {
                        if (Array.isArray(parent.tools)) {
                            for (const tool of parent.tools) {
                                if (tool.topicId) {
                                    topicMaps.add(tool.topicId);
                                    nameMaps.set(tool.topicId, tool.name);
                                }
                            }
                        }
                    }
                }
                const topicIds = Array.from(topicMaps.values());
                const schemas = await DatabaseServer.getSchemas({
                    $or: [{
                        owner: owner.owner,
                        system: false,
                        readonly: false,
                        topicId
                    }, {
                        system: false,
                        readonly: false,
                        topicId: { $in: topicIds },
                        category: SchemaCategory.TOOL,
                        status: { $in: [SchemaStatus.PUBLISHED, SchemaStatus.DRAFT] }
                    }]
                } as FilterObject<SchemaCollection>);
                for (const schema of schemas) {
                    (schema as any).__component = nameMaps.get(schema.topicId);
                }
                return new MessageResponse(schemas);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Change the status of a schema on PUBLISHED.
     *
     * @param {Object} payload - filters
     * @param {string} payload.id - schema id
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.PUBLISH_SCHEMA,
        async (msg: {
            id: string,
            version: string,
            owner: IOwner
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid id');
                }
                const { id, version, owner } = msg;
                const users = new Users();
                const root = await users.getHederaAccount(owner.creator, owner.id);
                const item = await findAndPublishSchema(
                    id, version, owner, root, NewNotifier.empty(), null, owner.id
                );
                return new MessageResponse(item);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                console.error(error);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.PUBLISH_SCHEMA_ASYNC,
        async (msg: {
            id: string,
            version: string,
            owner: IOwner,
            task: any
        }) => {
            const { id, version, owner, task } = msg;
            const notifier = await NewNotifier.create(task);
            RunFunctionAsync(async () => {
                // <-- Steps
                const STEP_RESOLVE_ACCOUNT = 'Resolve Hedera account';
                const STEP_PUBLISH_SCHEMAS = 'Publish schemas';
                // Steps -->

                if (!msg) {
                    notifier.fail('Invalid id');
                }
                notifier.addStep(STEP_RESOLVE_ACCOUNT);
                notifier.addStep(STEP_PUBLISH_SCHEMAS);
                notifier.start();

                notifier.startStep(STEP_RESOLVE_ACCOUNT);
                const users = new Users();
                const root = await users.getHederaAccount(owner.creator, owner.id);
                notifier.completeStep(STEP_RESOLVE_ACCOUNT);

                notifier.startStep(STEP_PUBLISH_SCHEMAS);
                const item = await findAndPublishSchema(
                    id,
                    version,
                    owner,
                    root,
                    notifier.getStep(STEP_PUBLISH_SCHEMAS),
                    null,
                    owner.id
                );
                notifier.completeStep(STEP_PUBLISH_SCHEMAS);

                notifier.result(item.id);
            }, async (error) => {
                await logger.error(error, ['GUARDIAN_SERVICE'], owner.id);
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    /**
     * Delete a schema.
     *
     * @param {Object} payload - filters
     * @param {string} payload.id - schema id
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse<any>(MessageAPI.DELETE_SCHEMAS,
        async (msg: {
            schemaIds: string[],
            owner: IOwner,
            task: any,
            includeChildren: boolean
        }) => {
            if (!msg) {
                return new MessageError('Invalid delete schema parameter');
            }

            const { schemaIds, owner, task, includeChildren } = msg;
            const notifier = await NewNotifier.create(task);

            RunFunctionAsync(async () => {
                // the returned value is discarded here, so these have to be thrown:
                // the caller only learns about them through the task, and a task that
                // is never failed is polled until it times out
                if (!schemaIds || schemaIds?.length <= 0) {
                    throw new Error('Invalid schema ids');
                }
                if (!owner) {
                    throw new Error('Invalid schema owner');
                }

                const schemas = await DatabaseServer.getSchemas({
                    id: { $in: schemaIds },
                    owner: owner.owner
                });
                if (!schemas || schemas?.length <= 0) {
                    throw new Error('Schemas is not found');
                }

                const childSchemas = new Map<string, SchemaCollection>();
                const blockedChildren: IChildSchemaDeletionBlock[] = [];
                const blockedSchemaIds = new Set<string>();
                const policySchemas = new Map<string, SchemaCollection[]>();
                const schemaDefIds = new Set<string>();

                for (const schema of schemas) {
                    getSchemaReferenceIris(schema).forEach(def => schemaDefIds.add(def));
                }
                const childSchemasFilter: any = {
                    iri: { $in: [...schemaDefIds] },
                    status: ModuleStatus.DRAFT,
                }
                const childSchemasDefs = await DatabaseServer.getSchemas(childSchemasFilter, {
                    fields: [
                        'iri',
                        'name',
                        'version',
                        'sourceVersion',
                        'status'
                    ]
                })
                for (const childSchema of childSchemasDefs) {
                    childSchemas.set(childSchema.iri, childSchema);
                }

                for (const schema of schemas) {
                    const topicId = schema.topicId;

                    if (topicId) {
                        let allPolicySchemas: SchemaCollection[] = [];
                        if (policySchemas.has(topicId)) {
                            allPolicySchemas = policySchemas.get(topicId);
                        } else {
                            const policySchemasFilter = getSchemaDependencyScopeFilter(schema, owner);
                            allPolicySchemas = await DatabaseServer.getSchemas(policySchemasFilter);
                            policySchemas.set(topicId, allPolicySchemas);
                        }

                        if (allPolicySchemas?.length > 0) {
                            allPolicySchemas.forEach(policySchema => {
                                if (schema.iri !== policySchema.iri
                                    && !childSchemas.has(policySchema.iri)
                                    && !schemas.some(item => item.iri === policySchema.iri)) {

                                    const schemaDefs = getSchemaReferenceIris(policySchema);

                                    if (schemaDefs.has(schema.iri)) {
                                        const alreadyExist = blockedChildren.find(x => x.schema.iri === schema.iri);
                                        if (alreadyExist) {
                                            if (!alreadyExist.blockingSchemas.some(s => s.iri === policySchema.iri)) {
                                                alreadyExist.blockingSchemas.push(policySchema);
                                            }
                                        } else {
                                            blockedChildren.push({
                                                schema,
                                                blockingSchemas: [policySchema]
                                            });

                                            blockedSchemaIds.add(schema.iri);
                                        }
                                    } else {
                                        for (const childSchema of Array.from(childSchemas.values())) {
                                            if (!schemaDefs.has(childSchema.iri)) {
                                                continue;
                                            }

                                            const alreadyExist = blockedChildren.find(x => x.schema.iri === childSchema.iri);
                                            if (alreadyExist) {
                                                if (!alreadyExist.blockingSchemas.some(s => s.iri === policySchema.iri)) {
                                                    alreadyExist.blockingSchemas.push(policySchema);
                                                }
                                            } else {
                                                blockedChildren.push({
                                                    schema: childSchema,
                                                    blockingSchemas: [policySchema]
                                                });

                                                blockedSchemaIds.add(childSchema.iri);
                                            }
                                        }
                                    }
                                }
                            })
                        }
                    }
                }

                for (const childSchema of Array.from(childSchemas.values())) {
                    for (const blockedChild of blockedChildren) {
                        const blockedSchema = blockedChild.schema as SchemaCollection;
                        const schemaDefs = getSchemaReferenceIris(blockedSchema);

                        if (schemaDefs.has(childSchema.iri)) {
                            const alreadyExist = blockedChildren.find(x => x.schema.iri === childSchema.iri);
                            if (alreadyExist) {
                                if (!alreadyExist.blockingSchemas.some(s => s.iri === blockedSchema.iri)) {
                                    alreadyExist.blockingSchemas.push(blockedSchema);
                                }
                            } else {
                                blockedChildren.push({
                                    schema: childSchema,
                                    blockingSchemas: [blockedSchema]
                                });

                                blockedSchemaIds.add(childSchema.iri);
                            }
                        }
                    }
                }

                const stepMap = new Map<string, NotificationStep>();
                const results: { id: string, name: string, deleted: boolean }[] = [];
                // A schema still referenced by a policy schema is skipped below via
                // blockedSchemaIds; without this the caller is never told, and the task
                // reports success for a delete that did not happen. Only schemas that
                // were delete candidates count: with includeChildren off, a blocked
                // child was never going to be deleted, so reporting it is noise.
                const requestedIris = new Set(schemas.map(schema => schema.iri));
                const errors = blockedChildren
                    .filter(blocked => includeChildren || requestedIris.has(blocked.schema.iri))
                    .map(blocked => ({
                        type: 'schema',
                        uuid: blocked.schema.iri,
                        name: blocked.schema.name,
                        error: 'Still referenced by ' + blocked.blockingSchemas.map(s => s.name).join(', ')
                    }));
                const schemasToDelete: SchemaCollection[] = [];

                if (includeChildren) {
                    const deletableChildren = Array.from(childSchemas.values())
                        .filter(child =>
                            !blockedSchemaIds.has(child.iri)
                            && !schemas.some(schema => schema.iri === child.iri))

                    for (const schema of deletableChildren) {
                        const STEP_DELETE_SCHEMA = 'DELETE SCHEMA (' + schema.name + ')';
                        const deleteSchemaStep = notifier.addStep(STEP_DELETE_SCHEMA);
                        stepMap.set(schema.id, deleteSchemaStep);

                        schemasToDelete.push(schema);
                    }
                }

                for (const schema of schemas) {
                    if (blockedSchemaIds.has(schema.iri)) {
                        continue;
                    }

                    const STEP_DELETE_SCHEMA = 'DELETE SCHEMA (' + schema.name + ')';
                    const deleteSchemaStep = notifier.addStep(STEP_DELETE_SCHEMA);
                    stepMap.set(schema.id, deleteSchemaStep);

                    schemasToDelete.push(schema);
                }

                for (const schema of schemasToDelete) {
                    await validateTemplateSchemaDelete(schema);
                }

                for (const schema of schemasToDelete) {

                    const deleteSchemaStep = stepMap.get(schema.id);
                    const deleted = await deleteSchema(schema.id, owner, deleteSchemaStep);
                    results.push({ id: schema.id, name: schema.name, deleted: !!deleted });
                }

                notifier.result({ results, errors });
            }, async (error) => {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    /**
     * Delete policy schemas.
     *
     * @param {Object} payload - filters
     * @param {string} payload.topicId - topic id
     *
     * @returns {any} - result
     */
    ApiResponse<any>(MessageAPI.DELETE_SCHEMAS_BY_TOPIC,
        async (msg: {
            topicId: string,
            owner: IOwner
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid delete schema parameter');
                }

                const { topicId, owner } = msg;

                if (!topicId) {
                    return new MessageError('Invalid topic id');
                }
                if (!owner) {
                    return new MessageError('Invalid schema owner');
                }

                const schemasToDelete = await DatabaseServer.getSchemas({
                    topicId,
                    readonly: false,
                    status: SchemaStatus.DRAFT
                });
                if (schemasToDelete?.length <= 0) {
                    return new MessageError('Schemas not found', 404);
                }
                for (const schema of schemasToDelete) {
                    await validateTemplateSchemaDelete(schema);
                }
                for (const schema of schemasToDelete) {
                    await deleteSchema(
                        schema.id,
                        owner,
                        NewNotifier.empty()
                    );
                }

                return new MessageResponse(true);
            } catch (error) {
                return new MessageError(error);
            }
        });

    /**
     * Load schema by message identifier
     *
     * @param {string} [payload.messageId] Message identifier
     *
     * @returns {Schema} Found or uploaded schema
     */
    ApiResponse(MessageAPI.IMPORT_SCHEMAS_BY_MESSAGES,
        async (msg: {
            messageIds: string[],
            owner: IOwner,
            topicId: string,
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid import schema parameter');
                }
                const { owner, messageIds, topicId } = msg;
                if (!owner || !messageIds) {
                    return new MessageError('Invalid import schema parameter');
                }

                const category = await getSchemaCategory(topicId);

                const schemasMap = await SchemaImportExportHelper.importSchemasByMessages(
                    messageIds,
                    owner,
                    {
                        category,
                        topicId
                    },
                    logger,
                    NewNotifier.empty(),
                    owner?.id
                );
                return new MessageResponse(schemasMap);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                console.error(error);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.IMPORT_SCHEMAS_BY_MESSAGES_ASYNC,
        async (msg: {
            messageIds: string[],
            owner: IOwner,
            topicId: string,
            task: any,
            schemasIds?: string[]
        }) => {
            const { owner, messageIds, topicId, task, schemasIds } = msg;
            const notifier = await NewNotifier.create(task);
            RunFunctionAsync(async () => {
                if (!msg) {
                    notifier.fail('Invalid import schema parameter');
                }
                if (!owner || !messageIds) {
                    notifier.fail('Invalid import schema parameter');
                }

                const schemaTarget = await getSchemaTarget(topicId);
                const category = schemaTarget?.category || SchemaCategory.POLICY;
                const target = schemaTarget?.target || null;

                const schemasMap = await SchemaImportExportHelper.importSchemasByMessages(
                    messageIds,
                    owner,
                    {
                        category,
                        topicId
                    },
                    logger,
                    notifier,
                    owner?.id,
                    schemasIds,
                );

                let validation = null;
                if (category === SchemaCategory.POLICY && target) {
                    await PolicyImportExportHelper.updatePolicyComponents(target, logger, owner?.id);
                    validation = await PolicyImportExportHelper.validatePolicyAfterImport(new PolicyEngine(logger), target.id, logger, owner?.id);
                }

                const formulaWarnings = await getFormulaWarnings(logger, category, target?.id, topicId, schemasMap?.schemasMap, owner?.id);

                notifier.result({
                    ...schemasMap,
                    policyId: category === SchemaCategory.POLICY ? target?.id : null,
                    validation,
                    formulaWarnings
                });
            }, async (error) => {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    /**
     * Load schema by files
     *
     * @param {string} [payload.files] files
     *
     * @returns {Schema} Found or uploaded schema
     */
    ApiResponse(MessageAPI.IMPORT_SCHEMAS_BY_FILE,
        async (msg: {
            files: any,
            owner: IOwner,
            topicId: string
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid import schema parameter');
                }
                const { owner, files, topicId } = msg;
                if (!owner || !files) {
                    return new MessageError('Invalid import schema parameter');
                }
                const { schemas, tags } = files;
                const notifier = NewNotifier.empty();

                const category = await getSchemaCategory(topicId);
                let result = await SchemaImportExportHelper.importSchemaByFiles(
                    schemas,
                    owner,
                    {
                        category,
                        topicId
                    },
                    notifier,
                    owner?.id
                );
                result = await importTagsByFiles(result, tags, notifier);

                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                console.error(error);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.IMPORT_SCHEMAS_BY_FILE_ASYNC,
        async (msg: {
            files: any,
            owner: IOwner,
            topicId: string,
            task: any,
            schemasIds?: string[]
        }) => {
            const { owner, files, topicId, task, schemasIds } = msg;
            const { schemas, tags } = files;

            const notifier = await NewNotifier.create(task);
            RunFunctionAsync(async () => {
                if (!msg) {
                    notifier.fail('Invalid import schema parameter');
                }
                if (!owner || !files) {
                    notifier.fail('Invalid import schema parameter');
                }

                const schemaTarget = await getSchemaTarget(topicId);
                const category = schemaTarget?.category || SchemaCategory.POLICY;
                const target = schemaTarget?.target || null;
                let result = await SchemaImportExportHelper.importSchemaByFiles(
                    schemas,
                    owner,
                    {
                        category,
                        topicId
                    },
                    notifier,
                    owner?.id,
                    schemasIds,
                );
                result = await importTagsByFiles(result, tags, notifier);

                let validation = null;
                if (category === SchemaCategory.POLICY && target) {
                    await PolicyImportExportHelper.updatePolicyComponents(target, logger, owner?.id);
                    validation = await PolicyImportExportHelper.validatePolicyAfterImport(new PolicyEngine(logger), target.id, logger, owner?.id);
                }

                const formulaWarnings = await getFormulaWarnings(logger, category, target?.id, topicId, result?.schemasMap, owner?.id);

                notifier.result({
                    ...result,
                    policyId: category === SchemaCategory.POLICY ? target?.id : null,
                    validation,
                    formulaWarnings
                });
            }, async (error) => {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    /**
     * Preview schema by message identifier
     *
     * @param {string} [payload.messageId] Message identifier
     *
     * @returns {Schema} Found or uploaded schema
     */
    ApiResponse(MessageAPI.PREVIEW_SCHEMA,
        async (msg: {
            owner: IOwner,
            messageIds: string[]
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid preview schema parameters');
                }
                const { owner, messageIds } = msg;
                if (!messageIds) {
                    return new MessageError('Invalid preview schema parameters');
                }

                const result = await prepareSchemaPreview(messageIds, NewNotifier.empty(), logger, owner?.id);
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                console.error(error);
                return new MessageError(error);
            }
        });

    /**
     * Async preview schema by message identifier
     *
     * @param {string} [payload.messageId] Message identifier
     *
     * @returns {Schema} Found or uploaded schema
     */
    ApiResponse(MessageAPI.PREVIEW_SCHEMA_ASYNC,
        async (msg: {
            owner: IOwner,
            messageIds: string[],
            task: any
        }) => {
            const { owner, messageIds, task } = msg;
            const notifier = await NewNotifier.create(task);
            RunFunctionAsync(async () => {
                if (!msg) {
                    notifier.fail('Invalid preview schema parameters');
                    return;
                }
                if (!messageIds) {
                    notifier.fail('Invalid preview schema parameters');
                    return;
                }

                const result = await prepareSchemaPreview(messageIds, notifier, logger, owner?.id);
                notifier.result(result);
            }, async (error) => {
                await logger.error(error, ['GUARDIAN_SERVICE'], owner?.id);
                notifier.fail(error);
            });

            return new MessageResponse(task);
        });

    /**
     * Export schemas
     *
     * @param {Object} payload - filters
     * @param {string[]} payload.ids - schema ids
     *
     * @returns {any} - Response result
     */
    ApiResponse(MessageAPI.EXPORT_SCHEMAS,
        async (msg: {
            ids: string[],
            owner: IOwner
        }) => {
            try {
                const { ids } = msg;
                return new MessageResponse(await SchemaImportExportHelper.exportSchemas(ids));
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Create schema
     *
     * @param {ISchema} payload - schema
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.CREATE_SYSTEM_SCHEMA,
        async (msg: {
            user: IAuthUser,
            item: ISchema
        }) => {
            try {
                const { item } = msg;
                const schemaObject = item;
                if (schemaObject.uuid) {
                    schemaObject.contextURL = `schema:${schemaObject.uuid}`;
                }
                SchemaHelper.setVersion(schemaObject, null, null);
                SchemaHelper.updateIRI(schemaObject);
                schemaObject.status = SchemaStatus.DRAFT;
                schemaObject.topicId = null;
                schemaObject.iri = schemaObject.iri || `${schemaObject.uuid}`;
                schemaObject.system = true;
                schemaObject.active = false;
                schemaObject.category = SchemaCategory.SYSTEM;
                schemaObject.readonly = false;
                SchemaHelper.validateReadOnlyDefaults(schemaObject);
                const result = await DatabaseServer.createAndSaveSchema(schemaObject);
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.user?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_SYSTEM_SCHEMAS,
        async (msg: {
            user: IAuthUser,
            pageIndex?: any,
            pageSize?: any,
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }

                const { pageIndex, pageSize } = msg;
                const filter = { system: true }
                const otherOptions: any = {};
                const _pageSize = parseInt(pageSize, 10);
                const _pageIndex = parseInt(pageIndex, 10);
                if (Number.isInteger(_pageSize) && Number.isInteger(_pageIndex)) {
                    otherOptions.orderBy = { createDate: 'DESC' };
                    otherOptions.limit = _pageSize;
                    otherOptions.offset = _pageIndex * _pageSize;
                } else {
                    otherOptions.orderBy = { createDate: 'DESC' };
                    otherOptions.limit = 100;
                }
                const [items, count] = await DatabaseServer.getSchemasAndCount(filter, otherOptions);
                return new MessageResponse({
                    items,
                    count
                });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.user?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas V2 03.06.2024
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_SYSTEM_SCHEMAS_V2,
        async (msg: {
            user: IAuthUser,
            fields: string[],
            pageIndex?: any,
            pageSize?: any
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }

                const { fields, pageIndex, pageSize } = msg;
                const filter = { system: true }
                const otherOptions: any = { fields };
                const _pageSize = parseInt(pageSize, 10);
                const _pageIndex = parseInt(pageIndex, 10);
                if (Number.isInteger(_pageSize) && Number.isInteger(_pageIndex)) {
                    otherOptions.orderBy = { createDate: 'DESC' };
                    otherOptions.limit = _pageSize;
                    otherOptions.offset = _pageIndex * _pageSize;
                } else {
                    otherOptions.orderBy = { createDate: 'DESC' };
                    otherOptions.limit = 100;
                }
                const [items, count] = await DatabaseServer.getSchemasAndCount(filter, otherOptions);

                return new MessageResponse({
                    items,
                    count
                });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.user?.id);
                return new MessageError(error);
            }
        });

    /**
     * Delete a schema.
     *
     * @param {Object} payload - filters
     * @param {string} payload.id - schema id
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.ACTIVE_SCHEMA,
        async (msg: {
            id: string,
            owner: IOwner
        }) => {
            try {
                if (msg && msg.id) {
                    const item = await DatabaseServer.getSchema(msg.id);
                    if (item) {
                        const schemas = await DatabaseServer.getSchemas({
                            entity: item.entity
                        });
                        for (const schema of schemas) {
                            schema.active = schema.id.toString() === item.id.toString();
                        }
                        await DatabaseServer.saveSchemas(schemas);
                    }
                }
                return new MessageResponse(null);
            } catch (error) {
                return new MessageError(error);
            }
        });

    /**
     * Return schema
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_SYSTEM_SCHEMA,
        async (msg: {
            user: IAuthUser,
            entity: string
        }) => {
            try {
                if (!msg || !msg.entity) {
                    return new MessageError('Invalid load schema parameter');
                }
                const schema = await DatabaseServer.getSchema({
                    entity: msg.entity,
                    system: true,
                    active: true
                } as FilterObject<SchemaCollection>);
                return new MessageResponse(schema);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.user?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas
     *
     * @param {Object} [payload] - filters
     *
     * @returns {any[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_LIST_SCHEMAS,
        async (msg: {
            owner: IOwner
        }) => {
            try {
                if (!msg || !msg.owner) {
                    return new MessageError('Invalid schema owner');
                }
                const schema = await DatabaseServer.getSchemas({
                    owner: msg.owner.owner,
                    system: false,
                    readonly: false,
                    category: { $ne: SchemaCategory.TAG }
                }, {
                    fields: [
                        'id',
                        'name',
                        'description',
                        'topicId',
                        'version',
                        'sourceVersion',
                        'status',
                    ]
                });
                return new MessageResponse(schema);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_TAG_SCHEMAS,
        async (msg: {
            owner: IOwner,
            pageIndex?: any,
            pageSize?: any
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }
                const filter: any = {
                    system: false,
                    category: SchemaCategory.TAG
                }
                if (msg.owner) {
                    filter.owner = msg.owner.owner;
                }
                const otherOptions: any = getPageOptions(msg);
                const [items, count] = await DatabaseServer.getSchemasAndCount(filter, otherOptions);
                return new MessageResponse({ items, count });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas V2 03.06.2024
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_TAG_SCHEMAS_V2,
        async (msg: {
            owner: IOwner,
            pageIndex?: any,
            pageSize?: any
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid load schema parameter');
                }
                const filter: any = {
                    system: false,
                    category: SchemaCategory.TAG
                }
                if (msg.owner) {
                    filter.owner = msg.owner.owner;
                }
                const otherOptions: any = getPageOptions(msg);
                const [items, count] = await DatabaseServer.getSchemasAndCount(filter, otherOptions);

                return new MessageResponse({ items, count });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Create schema
     *
     * @param {Object} [payload] - schema
     *
     * @returns {ISchema} - schema
     */
    ApiResponse(MessageAPI.CREATE_TAG_SCHEMA,
        async (msg: {
            item: ISchema,
            owner: IOwner
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid schema');
                }
                const { item, owner } = msg;
                const schemaObject = item as ISchema;
                if (schemaObject.uuid) {
                    schemaObject.contextURL = `schema:${schemaObject.uuid}`;
                }
                SchemaHelper.setVersion(schemaObject, null, null);
                SchemaHelper.updateIRI(schemaObject);
                schemaObject.status = SchemaStatus.DRAFT;
                schemaObject.iri = schemaObject.iri || `${schemaObject.uuid}`;
                schemaObject.category = SchemaCategory.TAG;
                schemaObject.readonly = false;
                schemaObject.system = false;
                schemaObject.owner = owner.owner;
                schemaObject.creator = owner.creator;
                SchemaHelper.validateReadOnlyDefaults(schemaObject);
                const topic = await DatabaseServer.getTopicByType(schemaObject.owner, TopicType.UserTopic);
                schemaObject.topicId = topic.topicId;
                const result = await DatabaseServer.createAndSaveSchema(schemaObject);
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Publish Schema
     *
     * @param {Object} [payload] - filters
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.PUBLISH_TAG_SCHEMA,
        async (msg: {
            id: string,
            version: string,
            owner: IOwner
        }) => {
            try {
                if (!msg) {
                    return new MessageError('Invalid id');
                }
                const { id, version, owner } = msg;
                const users = new Users();
                const root = await users.getHederaAccount(owner.creator, owner?.id);
                const item = await findAndPublishSchema(id, version, owner, root, NewNotifier.empty(), null, owner?.id);
                return new MessageResponse(item);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Return schemas
     *
     * @returns {ISchema[]} - all schemas
     */
    ApiResponse(MessageAPI.GET_PUBLISHED_TAG_SCHEMAS,
        async (msg: {
            user: IAuthUser
        }) => {
            try {
                const schemas = await DatabaseServer.getSchemas({
                    system: false,
                    readonly: false,
                    category: SchemaCategory.TAG,
                    status: SchemaStatus.PUBLISHED
                }, {
                    fields: [
                        'id',
                        'name',
                        'description',
                        'topicId',
                        'uuid',
                        'version',
                        'iri',
                        'documentFileId'
                    ]
                });
                return new MessageResponse(schemas);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.user?.id);
                return new MessageError(error);
            }
        });

    /**
     * Export schemas
     */
    ApiResponse(MessageAPI.SCHEMA_EXPORT_XLSX,
        async (msg: {
            owner: IOwner,
            ids: string[]
        }) => {
            try {
                const { ids } = msg;
                const schemas = await SchemaImportExportHelper.exportSchemas(ids);
                const template = await readSchemaTemplateXlsx();
                const buffer = await JsonToXlsx.generate(schemas, [], [], { template });
                return new BinaryMessageResponse(buffer);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Load schema by xlsx
     */
    ApiResponse(MessageAPI.SCHEMA_IMPORT_XLSX,
        async (msg: {
            owner: IOwner,
            topicId: string,
            xlsx: any
        }) => {
            try {
                const { owner, xlsx, topicId } = msg;
                const notifier = NewNotifier.empty();

                if (!xlsx) {
                    throw new Error('file in body is empty');
                }
                const { category, target } = await getSchemaTarget(topicId);
                if (!target) {
                    throw new Error('Unknown target');
                }

                const users = new Users();
                const root = await users.getHederaAccount(owner.creator, owner?.id);
                const xlsxResult = await XlsxToJson.parse(Buffer.from(xlsx.data));
                const { tools, errors } = await importSubTools(
                    root,
                    xlsxResult.getToolIds(),
                    owner,
                    notifier,
                    owner.id
                );
                for (const tool of tools) {
                    const subSchemas = await DatabaseServer.getSchemas({ topicId: tool.topicId });
                    xlsxResult.updateTool(tool, subSchemas);
                }
                xlsxResult.updateSchemas(false);
                xlsxResult.updatePolicy(target);
                xlsxResult.addErrors(errors);

                const result = await SchemaImportExportHelper.importSchemaByFiles(
                    xlsxResult.schemas,
                    owner,
                    {
                        category,
                        topicId,
                        skipGenerateId: true
                    },
                    notifier,
                    owner?.id
                );

                let validation = null;
                if (category === SchemaCategory.TOOL) {
                    await updateToolConfig(target);
                    await DatabaseServer.updateTool(target);
                } else if (category === SchemaCategory.POLICY) {
                    await PolicyImportExportHelper.updatePolicyComponents(target, logger, owner?.id);
                    validation = await PolicyImportExportHelper.validatePolicyAfterImport(new PolicyEngine(logger), target.id, logger, owner?.id);
                }

                return new MessageResponse({
                    schemas: xlsxResult.schemas,
                    validation,
                    errors: result.errors,
                    warnings: result.warnings
                });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Load schema by xlsx
     */
    ApiResponse(MessageAPI.SCHEMA_IMPORT_XLSX_ASYNC,
        async (msg: {
            owner: IOwner,
            topicId: string,
            xlsx: any,
            task: any,
            schemasIds?: string[],
        }) => {
            const { owner, xlsx, topicId, task, schemasIds } = msg;
            const notifier = await NewNotifier.create(task);
            RunFunctionAsync(async () => {
                // <-- Steps
                const STEP_PARS_FILE = 'File parsing';
                const STEP_IMPORT_TOOLS = 'Import tools';
                const STEP_IMPORT_SCHEMAS = 'Import schemas';
                // Steps -->

                notifier.addStep(STEP_PARS_FILE);
                notifier.addStep(STEP_IMPORT_TOOLS);
                notifier.addStep(STEP_IMPORT_SCHEMAS);
                notifier.start();

                const { category, target } = await getSchemaTarget(topicId);

                if (!xlsx) {
                    throw new Error('file in body is empty');
                }
                if (!target) {
                    throw new Error('Unknown target');
                }

                await logger.info(`Import policy by xlsx`, ['GUARDIAN_SERVICE'], owner?.id);
                const users = new Users();
                const root = await users.getHederaAccount(owner.creator, owner?.id);

                notifier.startStep(STEP_PARS_FILE);
                const xlsxResult = await XlsxToJson.parse(Buffer.from(xlsx.data));
                notifier.completeStep(STEP_PARS_FILE);

                notifier.startStep(STEP_IMPORT_TOOLS);
                const { tools, errors } = await importSubTools(
                    root,
                    xlsxResult.getToolIds(),
                    owner,
                    notifier.getStep(STEP_IMPORT_TOOLS),
                    owner.id
                );
                for (const tool of tools) {
                    const subSchemas = await DatabaseServer.getSchemas({ topicId: tool.topicId });
                    xlsxResult.updateTool(tool, subSchemas);
                }
                xlsxResult.updateSchemas(false);
                xlsxResult.updatePolicy(target);
                xlsxResult.addErrors(errors);
                notifier.completeStep(STEP_IMPORT_TOOLS);

                notifier.startStep(STEP_IMPORT_SCHEMAS);
                const result = await SchemaImportExportHelper.importSchemaByFiles(
                    xlsxResult.schemas,
                    owner,
                    {
                        category,
                        topicId,
                        skipGenerateId: true
                    },
                    notifier.getStep(STEP_IMPORT_SCHEMAS),
                    owner?.id,
                    schemasIds,
                );
                notifier.completeStep(STEP_IMPORT_SCHEMAS);

                let validation = null;
                if (category === SchemaCategory.TOOL) {
                    await updateToolConfig(target);
                    await DatabaseServer.updateTool(target);
                } else if (category === SchemaCategory.POLICY) {
                    await PolicyImportExportHelper.updatePolicyComponents(target, logger, owner?.id);
                    validation = await PolicyImportExportHelper.validatePolicyAfterImport(new PolicyEngine(logger), target.id, logger, owner?.id);
                }
                notifier.complete();

                const formulaWarnings = await getFormulaWarnings(logger, category, target?.id, topicId, result?.schemasMap, owner?.id);

                notifier.result({
                    schemas: xlsxResult.schemas,
                    policyId: category === SchemaCategory.POLICY ? target.id : null,
                    validation,
                    formulaWarnings,
                    errors: result.errors,
                    warnings: result.warnings
                });
            }, async (error) => {
                await logger.error(error, ['GUARDIAN_SERVICE'], owner?.id);
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    /**
     * Preview schema by xlsx
     */
    ApiResponse(MessageAPI.SCHEMA_IMPORT_XLSX_PREVIEW,
        async (msg: {
            owner: IOwner,
            xlsx: any
        }) => {
            try {
                const { owner, xlsx } = msg;
                if (!xlsx) {
                    throw new Error('file in body is empty');
                }
                const xlsxResult = await XlsxToJson.parse(Buffer.from(xlsx.data), { preview: true });
                for (const toolId of xlsxResult.getToolIds()) {
                    try {
                        const tool = await previewToolByMessage(toolId.messageId, owner?.id);
                        xlsxResult.updateTool(tool.tool, tool.schemas);
                    } catch (error) {
                        xlsxResult.addErrors([{
                            text: `Failed to load tool (${toolId.messageId})`,
                            worksheet: toolId.worksheet,
                            message: error?.toString()
                        }]);
                    }
                }
                xlsxResult.updateSchemas(false);

                return new MessageResponse(xlsxResult.toJson());
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Check for schemas duplicates
     */
    ApiResponse(MessageAPI.SCHEMA_IMPORT_CHECK_FOR_DUPLICATES,
        async (msg: {
            schemaNames: string[];
            schemas?: ISchema[];
            owner?: IOwner;
            policyId?: string;
        }) => {
            try {
                const { schemaNames, policyId, schemas } = msg;
                if (!schemaNames?.length) {
                    throw new Error('files in body is empty');
                }

                const schemasCanBeReplaced = schemaNames.length ? await DatabaseServer.getSchemas({
                    topicId: policyId,
                    category: SchemaCategory.POLICY,
                    readonly: false,
                    system: false,
                    status: {
                        $nin: [SchemaStatus.PUBLISHED, SchemaStatus.UNPUBLISHED]
                    },
                    name: {
                        $in: schemaNames
                    }
                }, {}) : []

                let formulaWarnings = [];
                if (schemasCanBeReplaced.length && schemas?.length) {
                    try {
                        formulaWarnings = await validateFormulaLinksForReplace(policyId, schemasCanBeReplaced, schemas);
                    } catch (error) {
                        await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                    }
                }

                return new MessageResponse({
                    schemasCanBeReplaced,
                    formulaWarnings,
                });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    /**
     * Preview schema by xlsx
     */
    ApiResponse(MessageAPI.GET_TEMPLATE,
        async (msg: {
            owner: IOwner,
            filename: string
        }) => {
            try {
                const { filename } = msg;
                const filePath = path.join(process.cwd(), 'artifacts', filename);
                const file = await readFile(filePath);
                return new BinaryMessageResponse(file.buffer);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });
}
