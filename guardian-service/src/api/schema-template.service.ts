import { FilterObject } from '@mikro-orm/core';
import { BinaryMessageResponse, MessageError, MessageResponse } from '@guardian/common/models/message-response';
import { DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { INotificationStep } from '@guardian/common/notification/notification-step.interface';
import { NewNotifier } from '@guardian/common/notification/notifier';
import { PinoLogger } from '@guardian/common/helpers/pino-logger';
import { Policy } from '@guardian/common/entity/policy';
import { RunFunctionAsync } from '@guardian/common/helpers/run-function-async';
import { Schema } from '@guardian/common/entity/schema';
import { SchemaTemplateImportExport } from '@guardian/common/import-export/schema-template';
import { SchemaTemplate } from '@guardian/common/entity/schema-template';
import { Users } from '@guardian/common/helpers/users';
import { MessageAction } from '@guardian/hedera/message/message-action';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { MessageType } from '@guardian/hedera/message/message-type';
import { SchemaTemplateMessage } from '@guardian/hedera/message/schema-template-message';
import { TopicConfig } from '@guardian/hedera/topic';
import { TopicHelper } from '@guardian/hedera/topic-helper';
import { createHash } from 'node:crypto';
import {
    GenerateUUIDv4,
    IOwner,
    ISchema,
    ISchemaArrayDependency,
    ISchemaTemplate,
    IPolicySchemaTemplateBinding,
    ISchemaTemplateConfig,
    ISchemaTemplateSchemaConfig,
    ISchemaTemplateDetachBlockedSchema,
    ISchemaTemplateFieldBrief,
    ISchemaTemplateDetachPreview,
    ISchemaTemplateSnapshot,
    ISchemaTemplateSnapshotField,
    ISchemaTemplateSnapshotSchema,
    ISchemaTemplateSnapshotSchemas,
    ISchemaTemplateUpdateChange,
    ISchemaTemplateUpdateConflict,
    ISchemaTemplateUpdateOptions,
    ISchemaTemplateUpdatePreview,
    SchemaTemplateUpdateChangeType,
    SchemaTemplateUpdateConflictType,
    SchemaTemplateUpdateResolutionAction,
    MessageAPI,
    ModelHelper,
    ModuleStatus,
    PolicyStatus,
    Schema as InterfaceSchema,
    SchemaCategory,
    SchemaCondition,
    SchemaField,
    SchemaHelper,
    SchemaStatus,
    TopicType,
    FieldTypesDictionary,
} from '@guardian/interfaces';
import { ApiResponse } from './helpers/api-response.js';
import { withPolicyTemplateLock } from '../helpers/policy-template-lock.js';
import { createSchemaAndArtifacts, deleteSchema, SchemaImportExportHelper, updateSchemaDefs } from '../helpers/import-helpers/index.js';
import { getSchemaReferenceIris } from './schema.service.js';

async function createTemplateTopic(
    template: SchemaTemplate,
    owner: IOwner,
    logger: PinoLogger
): Promise<void> {
    if (template.topicId) {
        return;
    }

    const users = new Users();
    const root = await users.getHederaAccount(owner.creator, owner.id);
    const parent = await TopicConfig.fromObject(
        await DatabaseServer.getTopicByType(owner.owner, TopicType.UserTopic),
        true,
        owner.id
    );
    const topicHelper = new TopicHelper(root.hederaAccountId, root.hederaAccountKey, root.signOptions);

    await logger.info('Create schema template: create topic', ['GUARDIAN_SERVICE'], owner.id);
    const topic = await topicHelper.create(
        {
            type: TopicType.SchemaTemplateTopic,
            name: template.name || TopicType.SchemaTemplateTopic,
            description: template.description || TopicType.SchemaTemplateTopic,
            owner: owner.owner,
            targetId: template.id.toString(),
            targetUUID: template.uuid
        },
        {
            admin: true,
            submit: true
        },
        {
            userId: owner.id
        }
    );
    await topic.saveKeys(owner.id);
    template.topicId = topic.topicId;

    const messageServer = new MessageServer({
        operatorId: root.hederaAccountId,
        operatorKey: root.hederaAccountKey,
        signOptions: root.signOptions
    });
    const message = new SchemaTemplateMessage(
        MessageType.SchemaTemplate,
        MessageAction.CreateSchemaTemplate
    );
    message.setDocument(template);
    const messageStatus = await messageServer
        .setTopicObject(parent)
        .sendMessage(message, {
            sendToIPFS: true,
            memo: null,
            userId: owner.id,
            interception: null
        });

    await topicHelper.twoWayLink({
        topic,
        parent,
        rationale: messageStatus.getId(),
        userId: owner.id
    });
    await DatabaseServer.saveTopic(topic.toObject());
    await DatabaseServer.updateSchemaTemplate(template);
}

async function createSchemaTemplate(
    payload: ISchemaTemplate,
    owner: IOwner,
    logger: PinoLogger
): Promise<SchemaTemplate> {
    if (!payload) {
        throw new Error('Invalid schema template');
    }

    /*
     * A legitimate export never carries these, so a hand-crafted zip is the only
     * source. Two are dangerous rather than untidy:
     *  - contentFileId / configFileId reach gridFS.delete() via deleteFiles(),
     *    so a forged value deletes someone else's file.
     *  - topicId makes createTemplateTopic() return early, binding the import to
     *    an existing topic; a later publish then signs with that topic's key.
     */
    delete payload._id;
    delete payload.id;
    delete payload.status;
    delete payload.owner;
    delete payload.creator;
    delete payload.messageId;
    delete payload.version;
    delete payload.previousVersion;
    delete payload.topicId;
    delete (payload as any).contentFileId;
    delete (payload as any).configFileId;
    delete (payload as any)._configFileId;
    // setDefaults() only generates a uuid when missing, so a forged one would be
    // kept and propagate into targetUUID / templateUUID.
    delete payload.uuid;

    payload.creator = owner.creator;
    payload.owner = owner.owner;
    payload.status = ModuleStatus.DRAFT;
    payload.config = payload.config || {};

    const template = await DatabaseServer.saveSchemaTemplate(payload);

    try {
        await createTemplateTopic(template, owner, logger);
        return template;
    } catch (error) {
        await DatabaseServer.removeSchemaTemplate(template);
        throw error;
    }
}

function prepareTemplateSchemaVersionCopy(
    source: Schema,
    template: SchemaTemplate
): ISchema {
    const copy: any = JSON.parse(JSON.stringify(source));
    delete copy._id;
    delete copy.hash;
    delete copy.status;
    delete copy.messageId;
    delete copy.documentURL;
    delete copy.documentFileId;
    delete copy.contextURL;
    delete copy.contextFileId;
    delete copy.contentDocumentFileId;
    delete copy.contentContextFileId;
    delete copy.createDate;
    delete copy.updateDate;
    delete copy.topicCount;
    delete copy.defs;
    delete copy.errors;

    copy.topicId = template.topicId;
    copy.category = SchemaCategory.TEMPLATE;
    copy.templateId = template.id;
    copy.templateSchemaId = source.templateSchemaId;
    copy.readonly = false;
    copy.system = false;
    return copy;
}

async function createSchemaTemplateVersion(
    id: string,
    owner: IOwner,
    logger: PinoLogger,
    notifier: INotificationStep
): Promise<SchemaTemplate> {
    const STEP_VALIDATE = 'Find and validate schema template';
    const STEP_CREATE_TEMPLATE = 'Create draft template version';
    const STEP_COPY_SCHEMAS = 'Copy template schemas';
    const STEP_UPDATE_REFS = 'Update schema references';
    const STEP_SAVE_CONFIG = 'Save template config';

    notifier.addStep(STEP_VALIDATE);
    notifier.addStep(STEP_CREATE_TEMPLATE);
    notifier.addStep(STEP_COPY_SCHEMAS);
    notifier.addStep(STEP_UPDATE_REFS);
    notifier.addStep(STEP_SAVE_CONFIG);
    notifier.start();

    let draft: SchemaTemplate | null = null;
    try {
        notifier.startStep(STEP_VALIDATE);
        const source = await DatabaseServer.getSchemaTemplateById(id);
        if (!source || source.owner !== owner.owner) {
            throw new Error('Invalid schema template');
        }
        if (source.status !== ModuleStatus.PUBLISHED) {
            throw new Error('Schema template is not published');
        }
        if (!source.topicId) {
            throw new Error('Schema template has no topic');
        }
        const existingDraft = await DatabaseServer.getSchemaTemplate({
            topicId: source.topicId,
            status: ModuleStatus.DRAFT,
            owner: owner.owner
        });
        if (existingDraft) {
            throw new Error('Draft schema template version already exists');
        }
        const sourceSchemas = await DatabaseServer.getSchemas({
            topicId: source.topicId,
            category: SchemaCategory.TEMPLATE,
            templateId: source.id,
            readonly: false
        });
        for (const schema of sourceSchemas as Schema[]) {
            await ensureTemplateSchemaReferences(schema, true);
        }
        notifier.completeStep(STEP_VALIDATE);

        notifier.startStep(STEP_CREATE_TEMPLATE);
        const templatePayload: ISchemaTemplate = {
            uuid: source.uuid,
            name: source.name,
            description: source.description,
            creator: owner.creator,
            owner: owner.owner,
            status: ModuleStatus.DRAFT,
            previousVersion: source.version,
            topicId: source.topicId,
            config: cloneJson(source.config || {})
        };
        draft = await DatabaseServer.saveSchemaTemplate(templatePayload);
        notifier.completeStep(STEP_CREATE_TEMPLATE);

        notifier.startStep(STEP_COPY_SCHEMAS);
        const iriMap = new Map<string, string>();
        const copiedSchemas: Schema[] = [];
        for (const schema of sourceSchemas as Schema[]) {
            const copy = prepareTemplateSchemaVersionCopy(schema, draft);
            const saved = await createSchemaAndArtifacts(
                SchemaCategory.TEMPLATE,
                copy,
                owner,
                NewNotifier.empty()
            );
            iriMap.set(schema.iri, saved.iri);
            copiedSchemas.push(saved);
        }
        notifier.completeStep(STEP_COPY_SCHEMAS);

        notifier.startStep(STEP_UPDATE_REFS);
        await updateCopiedSchemaRefs(copiedSchemas, iriMap);
        notifier.completeStep(STEP_UPDATE_REFS);

        notifier.startStep(STEP_SAVE_CONFIG);
        await normalizeSchemaTemplateConfig(draft, true);
        const result = await DatabaseServer.updateSchemaTemplate(draft);
        notifier.completeStep(STEP_SAVE_CONFIG);
        notifier.complete();
        return result;
    } catch (error) {
        if (draft) {
            const schemas = await DatabaseServer.getSchemas({
                topicId: draft.topicId,
                category: SchemaCategory.TEMPLATE,
                templateId: draft.id,
                readonly: false
            });
            for (const schema of schemas as Schema[]) {
                await deleteSchema(schema.id, owner, NewNotifier.empty());
            }
            await DatabaseServer.removeSchemaTemplate(draft);
        }
        throw error;
    }
}

async function prepareTemplatePreviewMessage(
    messageId: string,
    owner: IOwner
): Promise<any> {
    if (!messageId) {
        throw new Error('Message ID in body is empty');
    }

    const users = new Users();
    const root = await users.getHederaAccount(owner.creator, owner.id);
    const messageServer = new MessageServer({
        operatorId: root.hederaAccountId,
        operatorKey: root.hederaAccountKey,
        signOptions: root.signOptions
    });
    const message = await messageServer.getMessage<SchemaTemplateMessage>({
        messageId,
        loadIPFS: true,
        userId: owner.id,
        interception: null
    });

    if (message.type !== MessageType.SchemaTemplate) {
        throw new Error('Invalid Message Type');
    }
    if (message.action !== MessageAction.PublishSchemaTemplate) {
        throw new Error('Invalid Message Action');
    }
    if (!message.document) {
        throw new Error('file in body is empty');
    }

    const result: any = await SchemaTemplateImportExport.parseZipFile(message.document);
    result.messageId = messageId;
    result.templateTopicId = message.schemaTemplateTopicId;
    return result;
}

async function importSchemaTemplateByComponents(
    components: any,
    owner: IOwner,
    logger: PinoLogger,
    notifier: any
): Promise<SchemaTemplate> {
    const STEP_CREATE_TEMPLATE = 'Create schema template and topic';
    const STEP_IMPORT_SCHEMAS = 'Import template schemas';
    const STEP_SAVE_CONFIG = 'Save template config';

    notifier.addStep(STEP_CREATE_TEMPLATE);
    notifier.addStep(STEP_IMPORT_SCHEMAS);
    notifier.addStep(STEP_SAVE_CONFIG);
    notifier.start();

    const templatePayload = cloneJson(components.template || {});
    const schemaPayloads = cloneJson(components.schemas || []);
    templatePayload.config = templatePayload.config || {};

    notifier.startStep(STEP_CREATE_TEMPLATE);
    const template = await createSchemaTemplate(templatePayload, owner, logger);
    notifier.completeStep(STEP_CREATE_TEMPLATE);

    notifier.startStep(STEP_IMPORT_SCHEMAS);
    for (const schema of schemaPayloads) {
        schema.topicId = template.topicId;
        schema.category = SchemaCategory.TEMPLATE;
        schema.templateId = template.id;
        schema.templateSchemaId = schema.templateSchemaId || GenerateUUIDv4();
        SchemaHelper.ensureTemplateFieldIds(schema.document);
    }
    await SchemaImportExportHelper.importSchemaByFiles(
        schemaPayloads,
        owner,
        {
            category: SchemaCategory.TEMPLATE,
            topicId: template.topicId
        },
        notifier.getStep(STEP_IMPORT_SCHEMAS),
        owner.id
    );
    notifier.completeStep(STEP_IMPORT_SCHEMAS);

    notifier.startStep(STEP_SAVE_CONFIG);
    await normalizeSchemaTemplateConfig(template, true);
    const result = await DatabaseServer.updateSchemaTemplate(template);
    await syncTemplateSchemasFeatured(result);
    notifier.completeStep(STEP_SAVE_CONFIG);
    notifier.complete();
    return result;
}

function ensureEditable(
    template: SchemaTemplate | null,
    owner: IOwner
): asserts template is SchemaTemplate {
    if (!template || template.owner !== owner.owner) {
        throw new Error('Invalid schema template');
    }
    if (template.status === ModuleStatus.PUBLISHED) {
        throw new Error('Schema template published');
    }
}

/**
 * The policy's binding for one specific template. A policy can hold several, so
 * every template operation has to find its own rather than take the first.
 */
function findSchemaTemplateBinding(
    policy: any,
    templateId: any
): IPolicySchemaTemplateBinding | undefined {
    return (policy?.schemaTemplates || []).find((binding: any) =>
        binding?.templateId === templateId || binding?.templateId === templateId?.toString()
    );
}

function policyUsesTemplate(policy: any, templateId: any): boolean {
    return !!findSchemaTemplateBinding(policy, templateId);
}

async function getPoliciesUsingSchemaTemplate(
    template: SchemaTemplate,
    owner: string
): Promise<any[]> {
    const policies = await DatabaseServer.getPolicies(
        { owner },
        { fields: ['id', 'name', 'schemaTemplates'] } as any
    );
    return (policies as any[]).filter((policy) => policyUsesTemplate(policy, template.id));
}

/**
 * `owner` gates usedByPolicyNames: the names come from the template owner's
 * policies, drafts included. The count stays public - it says how widely a
 * template is used without naming anything.
 */
async function addSchemaCounts(templates: SchemaTemplate[], owner: IOwner): Promise<any[]> {
    const ownerPoliciesCache = new Map<string, any[]>();
    const getCachedPolicies = async (ownerId: string) => {
        if (!ownerPoliciesCache.has(ownerId)) {
            const policies = await DatabaseServer.getPolicies(
                { owner: ownerId },
                { fields: ['id', 'name', 'schemaTemplates'] } as any
            );
            ownerPoliciesCache.set(ownerId, policies as any[]);
        }
        return ownerPoliciesCache.get(ownerId)!;
    };

    const result = [];
    for (const template of templates) {
        const item: any = template;
        const allPolicies = template.owner ? await getCachedPolicies(template.owner) : [];
        const usedByPolicies = allPolicies.filter((policy) => policyUsesTemplate(policy, template.id));
        item.schemasCount = template.topicId
            ? await DatabaseServer.getSchemasCount({
                topicId: template.topicId,
                category: SchemaCategory.TEMPLATE,
                templateId: template.id
            })
            : 0;
        item.usedByPoliciesCount = usedByPolicies.length;
        item.usedByPolicyNames = owner && template.owner === owner.owner
            ? usedByPolicies
                .map((policy) => policy.name || policy.id)
                .filter((name) => !!name)
                .slice(0, 5)
            : [];
        result.push(item);
    }
    return result;
}

async function publishSchemaTemplate(
    id: string,
    version: string,
    owner: IOwner,
    notifier: INotificationStep,
    logger: PinoLogger
): Promise<SchemaTemplate> {
    const STEP_VALIDATE = 'Find and validate schema template';
    const STEP_GENERATE_FILE = 'Generate schema template package';
    const STEP_SAVE_FILE = 'Save package in database';
    const STEP_PUBLISH = 'Publish schema template';
    const STEP_SAVE = 'Save template status';

    notifier.addStep(STEP_VALIDATE);
    notifier.addStep(STEP_GENERATE_FILE);
    notifier.addStep(STEP_SAVE_FILE);
    notifier.addStep(STEP_PUBLISH);
    notifier.addStep(STEP_SAVE);
    notifier.start();

    let template: SchemaTemplate | null = null;
    let validationPassed = false;
    try {
        notifier.startStep(STEP_VALIDATE);
        template = await DatabaseServer.getSchemaTemplateById(id);
        if (!template || template.owner !== owner.owner) {
            throw new Error('Invalid schema template');
        }
        if (template.status === ModuleStatus.PUBLISHED) {
            throw new Error('Schema template already published');
        }
        if (!ModelHelper.checkVersionFormat(version)) {
            throw new Error('Invalid version format');
        }
        if (!template.topicId) {
            await createTemplateTopic(template, owner, logger);
        }
        const publishedTemplates = await DatabaseServer.getSchemaTemplates({
            topicId: template.topicId,
            owner: owner.owner,
            status: ModuleStatus.PUBLISHED
        });
        const lastPublishedVersion = (publishedTemplates as SchemaTemplate[])
            .filter((item) => item.id !== template.id && !!item.version)
            .map((item) => item.version as string)
            .sort((left, right) => ModelHelper.versionCompare(right, left))[0];
        const previousVersion = template.previousVersion || template.version || lastPublishedVersion;
        template.previousVersion = previousVersion;
        if (previousVersion && ModelHelper.versionCompare(version, previousVersion) <= 0) {
            throw new Error('Version must be greater than ' + previousVersion);
        }
        const sameVersionTemplates = await DatabaseServer.getSchemaTemplates({
            topicId: template.topicId,
            version,
            owner: owner.owner
        });
        if ((sameVersionTemplates as SchemaTemplate[])
            ?.some((item) => item.id !== template.id)) {
            throw new Error('Schema template with current version already was published');
        }
        await normalizeSchemaTemplateConfig(template, true);
        notifier.completeStep(STEP_VALIDATE);
        validationPassed = true;

        notifier.startStep(STEP_GENERATE_FILE);
        template.version = version;
        const zip = await SchemaTemplateImportExport.generate(template);
        const buffer = await zip.generateAsync({
            type: 'arraybuffer',
            compression: 'DEFLATE',
            compressionOptions: {
                level: 3
            },
            platform: 'UNIX'
        });
        notifier.completeStep(STEP_GENERATE_FILE);

        notifier.startStep(STEP_SAVE_FILE);
        // Delete the superseded file after the new one is stored, best-effort so a cleanup failure can't fail the publish.
        const supersededContentFileId = template.contentFileId;
        template.contentFileId = await DatabaseServer.saveFile(GenerateUUIDv4(), Buffer.from(buffer));
        if (supersededContentFileId) {
            try {
                await DataBaseHelper.gridFS.delete(supersededContentFileId);
            } catch (error) {
                await logger?.error?.(error, ['GUARDIAN_SERVICE'], owner?.id);
            }
        }
        notifier.completeStep(STEP_SAVE_FILE);

        notifier.startStep(STEP_PUBLISH);
        const users = new Users();
        const root = await users.getHederaAccount(owner.creator, owner.id);
        const topic = await TopicConfig.fromObject(
            await DatabaseServer.getTopicById(template.topicId),
            true,
            owner.id
        );
        const messageServer = new MessageServer({
            operatorId: root.hederaAccountId,
            operatorKey: root.hederaAccountKey,
            signOptions: root.signOptions
        }).setTopicObject(topic);
        const message = new SchemaTemplateMessage(
            MessageType.SchemaTemplate,
            MessageAction.PublishSchemaTemplate
        );
        message.setDocument(template, buffer);
        const messageStatus = await messageServer.sendMessage(message, {
            sendToIPFS: true,
            memo: null,
            userId: owner.id,
            interception: owner.id
        });
        notifier.completeStep(STEP_PUBLISH);

        notifier.startStep(STEP_SAVE);
        template.messageId = messageStatus.getId();
        template.status = ModuleStatus.PUBLISHED;
        const schemas = await DatabaseServer.getSchemas({
            topicId: template.topicId,
            category: SchemaCategory.TEMPLATE,
            templateId: template.id,
            readonly: false
        });
        for (const schema of schemas as Schema[]) {
            schema.status = SchemaStatus.PUBLISHED;
        }
        await DatabaseServer.updateSchemas(schemas as Schema[]);
        const result = await DatabaseServer.updateSchemaTemplate(template);
        notifier.completeStep(STEP_SAVE);
        notifier.complete();
        return result;
    } catch (error) {
        if (template && validationPassed) {
            template.status = ModuleStatus.PUBLISH_ERROR;
            await DatabaseServer.updateSchemaTemplate(template);
        }
        throw error;
    }
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cloneJson<T>(value: T): T {
    return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** The trigger field ids inside a condition lock key (`COMBINATOR,id:value,id:value`), as a sorted set key. */
function conditionLockKeyFieldSet(key: string): string {
    const ids: string[] = [];
    for (const match of key.matchAll(/(?:^|,)([^,:]+):/g)) {
        ids.push(match[1]);
    }
    return ids.sort().join(',');
}

/**
 * A condition's lock is keyed by its trigger signature (field ids + compared values + combinator),
 * so editing the value, field set or IF / IF ALL / IF ANY of a locked condition leaves its lock
 * under a key nothing matches any more - the edited condition would silently come back unlocked.
 * Moves such an entry onto the one current condition that has the same trigger fields and no
 * entry of its own. Only an unambiguous 1:1 match is moved; anything else is left alone. A value
 * containing a comma can add a bogus id to the parsed key, which only makes it fail to match.
 */
function reconcileConditionLockKeys(schemaConfig: ISchemaTemplateSchemaConfig | undefined, schema: Schema): void {
    const locks = schemaConfig?.conditions;
    if (!locks || !Object.keys(locks).length) {
        return;
    }
    let conditions: any[];
    try {
        conditions = new InterfaceSchema(schema as ISchema, true).conditions || [];
    } catch {
        return;
    }
    const currentByKey = new Map<string, string>();
    for (const condition of conditions) {
        const signature = SchemaHelper.getConditionTriggerSignature(condition);
        const fieldKey = conditionTriggerFieldKey(condition);
        if (signature && fieldKey !== null) {
            currentByKey.set(signature.join(','), fieldKey.split(',').sort().join(','));
        }
    }
    const staleByFieldSet = new Map<string, string[]>();
    for (const key of Object.keys(locks)) {
        if (!currentByKey.has(key)) {
            const fieldSet = conditionLockKeyFieldSet(key);
            staleByFieldSet.set(fieldSet, [...(staleByFieldSet.get(fieldSet) || []), key]);
        }
    }
    const unlockedByFieldSet = new Map<string, string[]>();
    for (const [key, fieldSet] of currentByKey) {
        if (!locks[key]) {
            unlockedByFieldSet.set(fieldSet, [...(unlockedByFieldSet.get(fieldSet) || []), key]);
        }
    }
    for (const [fieldSet, staleKeys] of staleByFieldSet) {
        const candidates = unlockedByFieldSet.get(fieldSet);
        if (staleKeys.length === 1 && candidates?.length === 1) {
            locks[candidates[0]] = locks[staleKeys[0]];
            delete locks[staleKeys[0]];
        }
    }
}

export function normalizeTemplateConfigKeys(
    config: ISchemaTemplateConfig | null | undefined,
    schemas: Schema[]
): ISchemaTemplateConfig {
    const normalized = cloneJson(config || { schemas: {} });
    normalized.schemas = normalized.schemas || {};
    for (const schema of schemas || []) {
        const stableKey = schema.templateSchemaId || '';
        const dbKey = schema.id || (schema as any)?._id || '';
        if (!stableKey || !dbKey || stableKey === dbKey) {
            continue;
        }
        if (!normalized.schemas[stableKey] && normalized.schemas[dbKey]) {
            normalized.schemas[stableKey] = cloneJson(normalized.schemas[dbKey]);
        }
        delete normalized.schemas[dbKey];
    }
    for (const schema of schemas || []) {
        reconcileConditionLockKeys(normalized.schemas[schema.templateSchemaId || ''], schema);
    }
    return normalized;
}

async function normalizeSchemaTemplateConfig(
    template: SchemaTemplate,
    persist: boolean = false
): Promise<void> {
    if (!template?.topicId) {
        return;
    }
    const schemas = await DatabaseServer.getSchemas({
        topicId: template.topicId,
        category: SchemaCategory.TEMPLATE,
        templateId: template.id
    });
    for (const schema of schemas as Schema[]) {
        await ensureTemplateSchemaReferences(schema, persist);
    }
    template.config = normalizeTemplateConfigKeys(template.config, schemas as Schema[]);
}

export function createTemplateStateHash(config: ISchemaTemplateConfig, schemas: ISchemaTemplateSnapshotSchemas): string {
    return createHash('sha256')
        .update(SchemaHelper.stableStringify({ config, schemas }))
        .digest('hex');
}

function buildTemplateSchemaIriMap(templateSchemas: Schema[]): Map<string, string> {
    const result = new Map<string, string>();
    for (const schema of templateSchemas || []) {
        if (!schema?.templateSchemaId) {
            continue;
        }
        const aliases = [
            schema.iri,
            schema.document?.$id,
            schema.uuid && schema.version ? `#${schema.uuid}&${schema.version}` : ''
        ];
        for (const alias of aliases) {
            if (alias) {
                result.set(alias, schema.templateSchemaId);
            }
        }
    }
    return result;
}

function toSnapshotField(
    field: any,
    templateSchemaByIri: Map<string, string>
): ISchemaTemplateSnapshotField {
    const snapshotField = SchemaHelper.cloneSchemaRuntimeValue(field || {});
    const refTemplateSchemaId = field?.isRef && field?.type
        ? templateSchemaByIri.get(field.type)
        : '';
    if (refTemplateSchemaId) {
        snapshotField.refTemplateSchemaId = refTemplateSchemaId;
        delete snapshotField.fields;
    }
    return snapshotField;
}

// `@context`/`type`/`id` are the fixed VC envelope, not template-authored content; excluded so the diff only
// ever covers fields a template author can actually add, change, or remove.
const SYSTEM_ENVELOPE_FIELD_NAMES = new Set(['@context', 'type', 'id']);

// Normalises stored snapshots the same way, at read time, in case they were written before this filter existed.
function normalizeSnapshotSchemas(
    schemas: Record<string, ISchemaTemplateSnapshotSchema>
): Record<string, ISchemaTemplateSnapshotSchema> {
    const result: Record<string, ISchemaTemplateSnapshotSchema> = {};
    for (const [templateSchemaId, schema] of Object.entries(schemas || {})) {
        const fields = schema?.fields || [];
        const filtered = fields.filter((field) => !SYSTEM_ENVELOPE_FIELD_NAMES.has(field?.name));
        result[templateSchemaId] = filtered.length === fields.length
            ? schema
            : { ...schema, fields: filtered };
    }
    return result;
}

function toSnapshotIfCondition(ifCondition: any, templateSchemaByIri: Map<string, string>): any {
    if (!ifCondition || typeof ifCondition !== 'object') {
        return ifCondition;
    }
    const result = { ...ifCondition };
    if (result.field) {
        result.field = toSnapshotField(result.field, templateSchemaByIri);
    }
    for (const group of ['AND', 'OR']) {
        if (Array.isArray(result[group])) {
            result[group] = result[group].map((item: any) => toSnapshotIfCondition(item, templateSchemaByIri));
        }
    }
    return result;
}

// A sub-schema field inside a condition branch is stored by its template schema id, like a
// top-level one, so it does not change just because the template was imported again.
function toSnapshotConditions(conditions: any[], templateSchemaByIri: Map<string, string>): any[] {
    return (conditions || []).map((condition) => ({
        ...condition,
        ifCondition: toSnapshotIfCondition(condition?.ifCondition, templateSchemaByIri),
        thenFields: (condition?.thenFields || []).map((field: any) => toSnapshotField(field, templateSchemaByIri)),
        elseFields: (condition?.elseFields || []).map((field: any) => toSnapshotField(field, templateSchemaByIri))
    }));
}

function toSnapshotSchema(
    schema: Schema,
    templateSchemaByIri: Map<string, string>
): ISchemaTemplateSnapshotSchema {
    const parsed = new InterfaceSchema(schema as ISchema, true);
    return {
        templateSchemaId: schema.templateSchemaId,
        name: schema.name,
        description: schema.description,
        entity: schema.entity,
        version: schema.version,
        fields: (parsed.fields || [])
            .filter((field) => !SYSTEM_ENVELOPE_FIELD_NAMES.has(field?.name))
            .map((field) => toSnapshotField(field, templateSchemaByIri)),
        conditions: toSnapshotConditions(SchemaHelper.cloneSchemaRuntimeValue(parsed.conditions || []), templateSchemaByIri),
        arrayDependencies: SchemaHelper.cloneSchemaRuntimeValue(parsed.arrayDependencies || [])
    };
}

export function buildTemplateSchemasSnapshot(templateSchemas: Schema[]): ISchemaTemplateSnapshotSchemas {
    const schemas: Record<string, ISchemaTemplateSnapshotSchema> = {};
    const templateSchemaByIri = buildTemplateSchemaIriMap(templateSchemas);
    for (const schema of templateSchemas) {
        schemas[schema.templateSchemaId] = toSnapshotSchema(schema, templateSchemaByIri);
    }
    return { schemas };
}

async function saveApplySnapshot(
    template: SchemaTemplate,
    policy: any,
    templateSchemas: Schema[],
    schemaMap: Record<string, string>,
    appliedAt: string
) {
    const config = normalizeTemplateConfigKeys(template.config, templateSchemas);
    const schemas = buildTemplateSchemasSnapshot(templateSchemas);
    const snapshot: ISchemaTemplateSnapshot = {
        policyId: policy.id,
        policyUUID: policy.uuid,
        templateId: template.id,
        templateUUID: template.uuid,
        templateName: template.name,
        templateVersion: template.version,
        templateStatus: template.status,
        templateMessageId: template.messageId,
        templateStateHash: createTemplateStateHash(config, schemas),
        appliedAt,
        schemaMap,
        config,
        schemas
    };
    return await DatabaseServer.saveSchemaTemplateSnapshot(snapshot);
}

function createChange(
    type: SchemaTemplateUpdateChangeType,
    message: string,
    data: Partial<ISchemaTemplateUpdateChange> = {}
): ISchemaTemplateUpdateChange {
    return {
        type,
        message,
        ...data
    };
}

function createConflict(
    type: SchemaTemplateUpdateConflictType,
    message: string,
    data: Partial<ISchemaTemplateUpdateConflict> = {}
): ISchemaTemplateUpdateConflict {
    const id = [
        type,
        data.templateSchemaId || '',
        data.templateFieldId || '',
        data.fieldName || ''
    ].join(':');
    return {
        id,
        type,
        message,
        allowedActions: [],
        ...data
    };
}

function getSnapshotSchemaConfig(
    config: ISchemaTemplateConfig | null | undefined,
    templateSchemaId: string
) {
    return config?.schemas?.[templateSchemaId] || {};
}

/*
 * Denormalizes config.schemas[id].featured onto the template's Schemas, since
 * SchemaTemplate.config (GridFS-backed) isn't queryable outside the config editor.
 */
async function syncTemplateSchemasFeatured(template: SchemaTemplate): Promise<void> {
    if (!template?.topicId) {
        return;
    }
    const schemas = await DatabaseServer.getSchemas({
        topicId: template.topicId,
        category: SchemaCategory.TEMPLATE,
        templateId: template.id
    });
    for (const schema of schemas as Schema[]) {
        const featured = !!getSnapshotSchemaConfig(template.config, schema.templateSchemaId).featured;
        if (!!schema.templateFeatured !== featured) {
            schema.templateFeatured = featured;
            await DatabaseServer.updateSchema(schema.id, schema);
        }
    }
}

function fieldsByTemplateId(fields: (ISchemaTemplateSnapshotField | any)[]): Map<string, any> {
    const result = new Map<string, any>();
    for (const field of fields || []) {
        if (field?.templateFieldId) {
            result.set(String(field.templateFieldId), field);
        }
    }
    return result;
}

function customFields(fields: (ISchemaTemplateSnapshotField | any)[]): any[] {
    return (fields || []).filter((field) => !field?.templateFieldId);
}

function flattenRuntimeFields(fields: any[], result: any[] = []): any[] {
    for (const field of fields || []) {
        result.push(field);
        if (Array.isArray(field.fields)) {
            flattenRuntimeFields(field.fields, result);
        }
    }
    return result;
}

function customFieldsFromParsedFields(fields: any[]): any[] {
    return flattenRuntimeFields(fields || []).filter((field) => !field?.templateFieldId);
}

export function getRuntimeCustomFields(schema: Schema): any[] {
    const parsed = new InterfaceSchema(schema as ISchema, true);
    return customFieldsFromParsedFields(parsed.fields || []);
}

/**
 * Matches by name, not object identity - the fields/conditions here can come from
 * independent parses (e.g. a snapshot clone), where the same logical field is a
 * different object instance in each.
 */
export function findFieldConditionMembership(
    conditions: any[],
    fieldName: string
): { conditionIndex: number; branch: 'thenFields' | 'elseFields' } | null {
    if (!fieldName) {
        return null;
    }
    for (let i = 0; i < (conditions || []).length; i++) {
        const condition = conditions[i];
        if ((condition?.thenFields || []).some((f: any) => f?.name === fieldName)) {
            return { conditionIndex: i, branch: 'thenFields' };
        }
        if ((condition?.elseFields || []).some((f: any) => f?.name === fieldName)) {
            return { conditionIndex: i, branch: 'elseFields' };
        }
    }
    return null;
}

export interface IConditionClassification {
    /** oldConditionIndex, mapped to its matching index in sourceConditions, for every condition that still matches. */
    matchedIndexByOldIndex: Map<number, number>;
    /** Indices whose trigger has no templateFieldId - built from scratch by a policy developer, never template-derived. */
    whollyCustomIndices: Set<number>;
    /** Indices whose trigger has a templateFieldId, but nothing in sourceConditions matches it anymore. */
    orphanedIndices: Set<number>;
}

/** Classifies every condition in `previousConditions` against `sourceConditions`, once, for reuse by both field and cross-target restoration. */
export function classifyConditionsAgainstSource(previousConditions: any[], sourceConditions: any[]): IConditionClassification {
    const matchedIndexByOldIndex = new Map<number, number>();
    const whollyCustomIndices = new Set<number>();
    const orphanedIndices = new Set<number>();
    for (let i = 0; i < (previousConditions || []).length; i++) {
        const signature = SchemaHelper.getConditionTriggerSignature(previousConditions[i]);
        if (signature === null) {
            whollyCustomIndices.add(i);
            continue;
        }
        const matchedIndex = SchemaHelper.findConditionIndexBySignature(sourceConditions || [], signature);
        if (matchedIndex === -1) {
            orphanedIndices.add(i);
        } else {
            matchedIndexByOldIndex.set(i, matchedIndex);
        }
    }
    return { matchedIndexByOldIndex, whollyCustomIndices, orphanedIndices };
}

function arrayDependencyDependentTemplateFieldId(fields: any[], dependency: ISchemaArrayDependency): string | null {
    return SchemaHelper.resolveFieldByPath(fields, dependency?.field || [])?.templateFieldId || null;
}

/**
 * True when some ancestor of `path` exists in `fields` but has no nested `fields` to descend into.
 * That is how a template snapshot stores a sub-schema array (toSnapshotField drops the nested
 * fields), so a failed lookup under such an ancestor means "not recorded here", not "not there".
 */
function pathEndsInUnrecordedSubSchema(fields: any[], path: string[]): boolean {
    let current = fields || [];
    for (let i = 0; i < (path?.length || 0) - 1; i++) {
        const next = current.find((field) => field?.name === path[i]);
        if (!next) {
            return false;
        }
        if (!Array.isArray(next.fields) || !next.fields.length) {
            return true;
        }
        current = next.fields;
    }
    return false;
}

/**
 * Dependent templateFieldId of a link, looked up in `fields`. A template snapshot cannot resolve a
 * path that runs through a sub-schema array, so for those only, `fallbackFields` (the policy side,
 * which keeps nested fields) supplies the identity. A top-level path is always resolved against
 * `fields` alone, so a field the template really removed is never mistaken for a nested one.
 */
function resolveLinkDependentTemplateFieldId(
    fields: any[],
    dependency: ISchemaArrayDependency,
    fallbackFields: any[]
): string | null {
    const direct = arrayDependencyDependentTemplateFieldId(fields, dependency);
    if (direct) {
        return direct;
    }
    return pathEndsInUnrecordedSubSchema(fields, dependency?.field || [])
        ? arrayDependencyDependentTemplateFieldId(fallbackFields, dependency)
        : null;
}

export interface IArrayDependencyClassification {
    matchedIndexByOldIndex: Map<number, number>;
    whollyCustomIndices: Set<number>;
    orphanedIndices: Set<number>;
}

/**
 * Same three-way split as `classifyConditionsAgainstSource`, identity keyed on the dependent
 * field's templateFieldId instead of a trigger signature - a link has no sub-structure a
 * policy author could add onto an otherwise-matched one, so there is no branch/cross-target
 * equivalent to restore for the matched case.
 *
 * A link only counts as orphaned (removed from the template) when `previousSnapshot` shows the
 * template actually had a link for that dependent field. One the template never had - the policy
 * author added it on a template array field - is policy-authored, same as one on a custom field.
 * @param previousLinks
 * @param previousFields
 * @param sourceLinks
 * @param sourceFields
 * @param previousSnapshot the previous template version's links and fields, when known
 */
export function classifyArrayDependenciesAgainstSource(
    previousLinks: ISchemaArrayDependency[],
    previousFields: any[],
    sourceLinks: ISchemaArrayDependency[],
    sourceFields: any[],
    previousSnapshot?: { links: ISchemaArrayDependency[]; fields: any[] }
): IArrayDependencyClassification {
    const matchedIndexByOldIndex = new Map<number, number>();
    const whollyCustomIndices = new Set<number>();
    const orphanedIndices = new Set<number>();
    for (let i = 0; i < (previousLinks || []).length; i++) {
        const templateFieldId = arrayDependencyDependentTemplateFieldId(previousFields, previousLinks[i]);
        if (!templateFieldId) {
            whollyCustomIndices.add(i);
            continue;
        }
        const matchedIndex = (sourceLinks || []).findIndex((candidate) =>
            resolveLinkDependentTemplateFieldId(sourceFields, candidate, previousFields) === templateFieldId
        );
        if (matchedIndex !== -1) {
            matchedIndexByOldIndex.set(i, matchedIndex);
            continue;
        }
        const templateHadLink = !previousSnapshot || (previousSnapshot.links || []).some((candidate) =>
            resolveLinkDependentTemplateFieldId(previousSnapshot.fields, candidate, previousFields) === templateFieldId
        );
        if (templateHadLink) {
            orphanedIndices.add(i);
        } else {
            whollyCustomIndices.add(i);
        }
    }
    return { matchedIndexByOldIndex, whollyCustomIndices, orphanedIndices };
}

/** Top-level field names a link is anchored on: the first segment of its dependent and source paths. */
function arrayDependencyRootFieldNames(dependency: ISchemaArrayDependency): string[] {
    return [dependency?.field?.[0], dependency?.on?.[0]].filter((name): name is string => !!name);
}

/** True when both root fields of a link are still properties of the (already rebuilt) document. */
function arrayDependencyFieldsSurviveInDocument(document: any, dependency: ISchemaArrayDependency): boolean {
    return arrayDependencyRootFieldNames(dependency).every((name) => !!document?.properties?.[name]);
}

export interface IConditionFieldPlacement {
    field: any;
    conditionIndex: number;
    branch: 'thenFields' | 'elseFields';
    /** null: the owning condition is wholly policy-authored (not matchable to any template condition). */
    triggerIds: string[] | null;
    /** Index in `sourceConditions`, or -1 when triggerIds is set but nothing there matches (removed). */
    matchedIndex: number;
}

export function analyzeConditionFieldPlacements(
    previousConditions: any[],
    sourceConditions: any[],
    fields: any[]
): IConditionFieldPlacement[] {
    const classification = classifyConditionsAgainstSource(previousConditions, sourceConditions);
    const result: IConditionFieldPlacement[] = [];
    for (const field of fields || []) {
        const membership = findFieldConditionMembership(previousConditions, field?.name);
        if (!membership) {
            continue;
        }
        const triggerIds = classification.whollyCustomIndices.has(membership.conditionIndex)
            ? null
            : SchemaHelper.getConditionTriggerSignature(previousConditions[membership.conditionIndex]);
        const matchedIndex = classification.matchedIndexByOldIndex.get(membership.conditionIndex) ?? -1;
        result.push({ field, conditionIndex: membership.conditionIndex, branch: membership.branch, triggerIds, matchedIndex });
    }
    return result;
}

/** Restores a field's branch membership alongside, not instead of, mergeCustomFieldsIntoDocument's root-properties restoration. */
function restoreConditionBranchMembership(
    targetDocument: any,
    previousDocument: any,
    oldConditionIndex: number,
    newConditionIndex: number,
    branch: 'thenFields' | 'elseFields',
    fieldName: string
): void {
    const branchKey = branch === 'thenFields' ? 'then' : 'else';
    const oldBranchNode = previousDocument?.allOf?.[oldConditionIndex]?.[branchKey];
    const property = oldBranchNode?.properties?.[fieldName];
    if (!property || isCrossTargetWrapper(property)) {
        return;
    }
    const newEntry = targetDocument?.allOf?.[newConditionIndex];
    if (!newEntry) {
        return;
    }
    const newBranchNode = newEntry[branchKey] || (newEntry[branchKey] = {});
    newBranchNode.properties = newBranchNode.properties || {};
    if (newBranchNode.properties[fieldName] === undefined) {
        newBranchNode.properties[fieldName] = cloneJson(property);
    }
}

/**
 * A cross-schema condition target (SchemaConditionTarget, wired via addThenTarget/
 * addElseTarget) serializes to a properties entry with neither `type` nor `$ref` -
 * every real field carries one or the other. This is how buildDocument's own
 * buildCrossRequired/buildCrossForbidden wrappers are told apart from real fields
 * inside the same then/else properties object.
 */
function isCrossTargetWrapper(property: any): boolean {
    return !!property && typeof property === 'object' && property.type === undefined && property.$ref === undefined;
}

function hasUnwrappedTargetContent(wrapper: any): boolean {
    return !!wrapper && typeof wrapper === 'object' &&
        (Array.isArray(wrapper.required) || (!!wrapper.properties && typeof wrapper.properties === 'object'));
}

/**
 * Older policy schemas hold a repeatable sub-schema target unwrapped, today's builder nests it
 * under `items`. Re-nests the unwrapped side when its counterpart has `items`.
 */
function alignLegacyCrossTargetShape(wrapper: any, counterpart: any): any {
    if (
        wrapper && typeof wrapper === 'object' && wrapper.items === undefined &&
        hasUnwrappedTargetContent(wrapper) &&
        counterpart && typeof counterpart === 'object' && isCrossTargetWrapper(counterpart.items)
    ) {
        return { items: wrapper };
    }
    return wrapper;
}

function mergeCrossTargetWrapper(target: any, source: any): void {
    if (!target || typeof target !== 'object' || !source || typeof source !== 'object') {
        return;
    }
    source = alignLegacyCrossTargetShape(source, target);
    if (
        target.items === undefined && hasUnwrappedTargetContent(target) &&
        source.items && typeof source.items === 'object'
    ) {
        const legacy: any = {};
        if (target.required !== undefined) { legacy.required = target.required; delete target.required; }
        if (target.properties !== undefined) { legacy.properties = target.properties; delete target.properties; }
        target.items = legacy;
    }
    if (Array.isArray(source.required)) {
        target.required = Array.isArray(target.required) ? target.required : [];
        for (const name of source.required) {
            if (!target.required.includes(name)) {
                target.required.push(name);
            }
        }
    }
    if (source.properties && typeof source.properties === 'object') {
        target.properties = target.properties || {};
        for (const [key, value] of Object.entries<any>(source.properties)) {
            if (target.properties[key] === undefined) {
                target.properties[key] = cloneJson(value);
            } else if (value !== false) {
                mergeCrossTargetWrapper(target.properties[key], value);
            }
        }
    }
    // A repeatable sub-schema nests its constraint under `items`.
    if (source.items && typeof source.items === 'object') {
        target.items = target.items || {};
        mergeCrossTargetWrapper(target.items, source.items);
    }
}

function hasCrossTargetWrapperContent(wrapper: any): boolean {
    return !!wrapper &&
        typeof wrapper === 'object' &&
        (
            (Array.isArray(wrapper.required) && wrapper.required.length > 0) ||
            (wrapper.properties && typeof wrapper.properties === 'object' && Object.keys(wrapper.properties).length > 0) ||
            hasCrossTargetWrapperContent(wrapper.items)
        );
}

function subtractCrossTargetWrapper(source: any, baseline: any): any {
    if (!isCrossTargetWrapper(source)) {
        return undefined;
    }
    if (!isCrossTargetWrapper(baseline)) {
        return cloneJson(source);
    }
    source = alignLegacyCrossTargetShape(source, baseline);
    baseline = alignLegacyCrossTargetShape(baseline, source);
    const result: any = {};
    if (Array.isArray(source.required)) {
        const baselineRequired = new Set(Array.isArray(baseline.required) ? baseline.required : []);
        const required = source.required.filter((name: string) => !baselineRequired.has(name));
        if (required.length) {
            result.required = required;
        }
    }
    if (source.properties && typeof source.properties === 'object') {
        const properties: Record<string, any> = {};
        for (const [key, value] of Object.entries<any>(source.properties)) {
            const baselineValue = baseline.properties?.[key];
            if (value === false) {
                if (baselineValue !== false) {
                    properties[key] = false;
                }
                continue;
            }
            if (isCrossTargetWrapper(value)) {
                const nested = subtractCrossTargetWrapper(value, baselineValue);
                if (hasCrossTargetWrapperContent(nested)) {
                    properties[key] = nested;
                }
            } else if (baselineValue === undefined) {
                properties[key] = cloneJson(value);
            }
        }
        if (Object.keys(properties).length) {
            result.properties = properties;
        }
    }
    if (isCrossTargetWrapper(source.items)) {
        const items = subtractCrossTargetWrapper(source.items, baseline.items);
        if (items) {
            result.items = items;
        }
    }
    return hasCrossTargetWrapperContent(result) ? result : undefined;
}

function buildSnapshotSchemaDocument(schema?: ISchemaTemplateSnapshotSchema): any {
    if (!schema) {
        return undefined;
    }
    return SchemaHelper.buildDocument(
        {
            uuid: schema.templateSchemaId,
            name: schema.name,
            description: schema.description,
            version: schema.version,
            fields: schema.fields || [],
            conditions: schema.conditions || []
        } as any,
        (schema.fields as any[]) || [],
        (schema.conditions as any[]) || []
    );
}

/**
 * Restores cross-schema targets (require/forbid a field in another schema, held as
 * then/else wrapper entries keyed by ref field name) into a matched condition.
 * Snapshot wrappers are subtracted first so targets removed from the template do not
 * come back on every later update; only policy-added targets are carried forward.
 */
function restoreConditionCrossTargets(
    targetDocument: any,
    previousDocument: any,
    oldConditionIndex: number,
    newConditionIndex: number,
    previousSnapshotDocument?: any,
    previousSnapshotConditionIndex: number = -1
): void {
    const oldEntry = previousDocument?.allOf?.[oldConditionIndex];
    const newEntry = targetDocument?.allOf?.[newConditionIndex];
    if (!oldEntry || !newEntry) {
        return;
    }
    for (const branchKey of ['then', 'else'] as const) {
        const oldProps = oldEntry[branchKey]?.properties;
        if (!oldProps) {
            continue;
        }
        const snapshotProps = previousSnapshotConditionIndex >= 0
            ? previousSnapshotDocument?.allOf?.[previousSnapshotConditionIndex]?.[branchKey]?.properties
            : undefined;
        for (const [key, value] of Object.entries<any>(oldProps)) {
            if (!isCrossTargetWrapper(value)) {
                continue;
            }
            const policyAddedWrapper = subtractCrossTargetWrapper(value, snapshotProps?.[key]);
            if (!policyAddedWrapper) {
                continue;
            }
            const newBranchNode = newEntry[branchKey] || (newEntry[branchKey] = {});
            newBranchNode.properties = newBranchNode.properties || {};
            if (newBranchNode.properties[key] === undefined) {
                newBranchNode.properties[key] = policyAddedWrapper;
            } else if (newBranchNode.properties[key] !== false) {
                mergeCrossTargetWrapper(newBranchNode.properties[key], policyAddedWrapper);
            }
        }
    }
}

function conditionHasPolicyAddedCrossTargets(
    previousDocument: any,
    conditionIndex: number,
    previousSnapshotDocument?: any,
    previousSnapshotConditionIndex: number = -1
): boolean {
    const oldEntry = previousDocument?.allOf?.[conditionIndex];
    if (!oldEntry) {
        return false;
    }
    for (const branchKey of ['then', 'else'] as const) {
        const oldProps = oldEntry[branchKey]?.properties;
        if (!oldProps) {
            continue;
        }
        const snapshotProps = previousSnapshotConditionIndex >= 0
            ? previousSnapshotDocument?.allOf?.[previousSnapshotConditionIndex]?.[branchKey]?.properties
            : undefined;
        for (const [key, value] of Object.entries<any>(oldProps)) {
            if (isCrossTargetWrapper(value) && subtractCrossTargetWrapper(value, snapshotProps?.[key])) {
                return true;
            }
        }
    }
    return false;
}

/** True if any then/else branch of this condition holds a cross-schema target (see isCrossTargetWrapper). */
function conditionHasCrossTargets(document: any, conditionIndex: number): boolean {
    const entry = document?.allOf?.[conditionIndex];
    if (!entry) {
        return false;
    }
    for (const branchKey of ['then', 'else'] as const) {
        const props = entry[branchKey]?.properties;
        if (!props) {
            continue;
        }
        if (Object.values<any>(props).some(isCrossTargetWrapper)) {
            return true;
        }
    }
    return false;
}

/** Cross-schema target paths of a parsed or snapshot condition, from both branches. */
function conditionTargetPaths(condition: any): string[][] {
    const seen = new Set<string>();
    const paths: string[][] = [];
    for (const target of [...(condition?.thenTargets || []), ...(condition?.elseTargets || [])]) {
        const path: string[] = target?.fieldPath || [];
        const key = path.join('\u0000');
        if (path.length > 1 && !seen.has(key)) {
            seen.add(key);
            paths.push(path);
        }
    }
    return paths;
}

/** Readable name of a cross-schema target: the title of the field it points at. */
function conditionTargetTitle(condition: any, fieldPath: string[]): string {
    const key = fieldPath.join('\u0000');
    const match = [...(condition?.thenTargets || []), ...(condition?.elseTargets || [])]
        .find((target) => (target?.fieldPath || []).join('\u0000') === key);
    return match?.field ? getFieldDisplayName(match.field) : fieldPath[fieldPath.length - 1];
}

export interface ICrossTargetSurvivalLookups {
    /** Policy sub-schema IRI (and aliases) to the template schema id it was created from. */
    iriToTemplateSchemaId: Map<string, string>;
    /** Lock configuration of a template schema after the update. */
    configOf: (templateSchemaId: string) => any;
    /** Template field ids a schema has after the update, when known. */
    templateFieldIdsOf?: (templateSchemaId: string) => Set<string> | undefined;
}

/** Lookups for createCrossTargetSurvival, built from the update context and the next template config. */
function buildCrossTargetSurvivalLookups(
    context: { nextSchemas?: any; policySchemaByTemplateId: Map<string, Schema> },
    nextConfig: any
): ICrossTargetSurvivalLookups {
    const nextSchemaFieldsById: Record<string, any[]> = {};
    for (const [id, schema] of Object.entries<any>(context.nextSchemas?.schemas || {})) {
        nextSchemaFieldsById[id] = schema?.fields || [];
    }
    return {
        iriToTemplateSchemaId: buildTemplateSchemaIriMap(Array.from(context.policySchemaByTemplateId.values())),
        configOf: (id: string) => getSnapshotSchemaConfig(nextConfig, id),
        templateFieldIdsOf: (id: string) => {
            const fields = nextSchemaFieldsById[id];
            return fields ? new Set(Array.from(fieldsByTemplateId(fields).keys())) : undefined;
        }
    };
}

/**
 * Builds a check for whether a cross-schema target still names a field after the update. A target
 * is lost when any field on its path is gone: a template field removed from its schema, or a
 * custom field of a schema that locks custom fields. Each segment is checked against the schema
 * that owns it, starting with the schema being updated (rootTemplateSchemaId). Anything that
 * cannot be resolved counts as surviving, so a target is never pruned on a guess.
 */
export function createCrossTargetSurvival(
    fields: any[],
    lookups?: ICrossTargetSurvivalLookups,
    rootTemplateSchemaId?: string
): (fieldPath: string[]) => boolean {
    return (fieldPath: string[]): boolean => {
        if (!lookups) {
            return true;
        }
        let current: any[] = fields || [];
        let owner: string | undefined = rootTemplateSchemaId;
        for (const name of fieldPath) {
            const field = current.find((item) => item?.name === name);
            if (!field) {
                return true;
            }
            if (owner) {
                if (field.templateFieldId) {
                    const ids = lookups.templateFieldIdsOf?.(owner);
                    if (ids && !ids.has(String(field.templateFieldId))) {
                        return false;
                    }
                } else if (lookups.configOf(owner)?.customFieldsLocked) {
                    return false;
                }
            }
            owner = field.type ? lookups.iriToTemplateSchemaId.get(field.type) : undefined;
            current = field.fields || [];
        }
        return true;
    };
}

const unwrapTargetItems = (node: any): any =>
    node?.items && isCrossTargetWrapper(node.items) ? node.items : node;

function isEmptyTargetWrapper(node: any): boolean {
    if (!node || typeof node !== 'object') {
        return true;
    }
    const inner = unwrapTargetItems(node);
    const hasContent = (item: any) => !!item && (
        (Array.isArray(item.required) && item.required.length > 0) ||
        (!!item.properties && Object.keys(item.properties).length > 0)
    );
    return !hasContent(inner) && Object.keys(node).every((key) => key === 'items' || key === 'required' || key === 'properties');
}

/** Removes one cross-schema target (root field + path inside it) from a then/else branch, with any wrapper it leaves empty. */
function pruneCrossTargetPath(branch: any, fieldPath: string[]): void {
    if (!branch?.properties || fieldPath.length < 2) {
        return;
    }
    const chain: { container: any; key: string }[] = [{ container: branch.properties, key: fieldPath[0] }];
    let node = branch.properties[fieldPath[0]];
    for (let i = 1; i < fieldPath.length - 1; i++) {
        const holder = unwrapTargetItems(node);
        const next = holder?.properties?.[fieldPath[i]];
        if (!next) {
            return;
        }
        chain.push({ container: holder.properties, key: fieldPath[i] });
        node = next;
    }
    const owner = unwrapTargetItems(node);
    const leaf = fieldPath[fieldPath.length - 1];
    if (!owner || typeof owner !== 'object') {
        return;
    }
    if (Array.isArray(owner.required)) {
        owner.required = owner.required.filter((name: string) => name !== leaf);
        if (!owner.required.length) {
            delete owner.required;
        }
    }
    if (owner.properties) {
        delete owner.properties[leaf];
        if (!Object.keys(owner.properties).length) {
            delete owner.properties;
        }
    }
    for (let i = chain.length - 1; i >= 0; i--) {
        const { container, key } = chain[i];
        if (!isEmptyTargetWrapper(container[key])) {
            break;
        }
        delete container[key];
    }
}

/** Carries a whole condition (trigger + then + else) over wholesale - no template counterpart to merge into. */
function carryOverCustomCondition(
    targetDocument: any,
    previousDocument: any,
    oldConditionIndex: number,
    removedFieldNames: Set<string> = new Set(),
    deadTargetPaths: string[][] = []
): void {
    const entry = previousDocument?.allOf?.[oldConditionIndex];
    if (!entry) {
        return;
    }
    const carried = cloneJson(entry);
    for (const fieldPath of deadTargetPaths) {
        pruneCrossTargetPath(carried.then, fieldPath);
        pruneCrossTargetPath(carried.else, fieldPath);
    }
    if (removedFieldNames.size) {
        // A branch must not point at a field that no longer exists in the rebuilt schema.
        for (const branchKey of ['then', 'else'] as const) {
            const branch = carried[branchKey];
            if (!branch) {
                continue;
            }
            const isRemovedField = (name: string): boolean =>
                removedFieldNames.has(name) && !isCrossTargetWrapper(branch.properties?.[name]);
            for (const name of Object.keys(branch.properties || {})) {
                if (isRemovedField(name)) {
                    delete branch.properties[name];
                }
            }
            if (Array.isArray(branch.required)) {
                branch.required = branch.required.filter((name: string) => !isRemovedField(name));
            }
        }
    }
    targetDocument.allOf = Array.isArray(targetDocument.allOf) ? targetDocument.allOf : [];
    targetDocument.allOf.push(carried);
}

function parseFieldComment(comment: any): any {
    if (!comment) {
        return undefined;
    }
    if (typeof comment === 'object') {
        return SchemaHelper.cloneSchemaRuntimeValue(comment);
    }
    if (typeof comment !== 'string') {
        return comment;
    }
    try {
        return JSON.parse(comment);
    } catch {
        return comment;
    }
}

function normalizeFieldCommentForDiff(comment: any, refTemplateSchemaId?: string): any {
    const parsed = parseFieldComment(comment);
    if (!parsed || typeof parsed !== 'object') {
        return parsed;
    }
    const result = SchemaHelper.cloneSchemaRuntimeValue(parsed);
    if (refTemplateSchemaId && result['@id']) {
        result['@id'] = `template-schema:${refTemplateSchemaId}`;
    }
    return result;
}

export function normalizeFieldForDiff(field: any): any {
    const result = SchemaHelper.cloneSchemaRuntimeValue(field || {});
    const refTemplateSchemaId = result.refTemplateSchemaId || '';
    const comment = normalizeFieldCommentForDiff(result.comment ?? result.$comment, refTemplateSchemaId);
    if (comment !== undefined) {
        result.comment = comment;
    }
    delete result.$comment;
    const advisoryText = comment && typeof comment === 'object' ? comment.advisoryText : undefined;
    if (result.advisoryText === undefined && typeof advisoryText === 'string' && advisoryText.trim()) {
        result.advisoryText = advisoryText.trim();
    }
    if (refTemplateSchemaId) {
        result.$ref = `template-schema:${refTemplateSchemaId}`;
        result.type = 'subSchema';
        delete result.context;
        delete result.fields;
        delete result.conditions;
    }
    return result;
}

function fieldHash(field: any): string {
    return SchemaHelper.stableStringify(normalizeFieldForDiff(field));
}

function normalizeIfConditionForDiff(ifCondition: any): any {
    if (!ifCondition || typeof ifCondition !== 'object') {
        return ifCondition;
    }
    const result = { ...ifCondition };
    if (result.field) {
        result.field = normalizeFieldForDiff(result.field);
    }
    for (const group of ['AND', 'OR']) {
        if (Array.isArray(result[group])) {
            result[group] = result[group].map((item: any) => normalizeIfConditionForDiff(item));
        }
    }
    return result;
}

function normalizeConditionsForDiff(conditions: any[] | undefined): any[] {
    return (conditions || []).map((condition) => ({
        ...condition,
        ifCondition: normalizeIfConditionForDiff(condition?.ifCondition),
        thenFields: (condition?.thenFields || []).map((field: any) => normalizeFieldForDiff(field)),
        elseFields: (condition?.elseFields || []).map((field: any) => normalizeFieldForDiff(field))
    }));
}

function snapshotSchemaHash(schema: ISchemaTemplateSnapshotSchema | undefined): string {
    return SchemaHelper.stableStringify({
        name: schema?.name,
        description: schema?.description,
        entity: schema?.entity,
        fields: (schema?.fields || []).map((field) => normalizeFieldForDiff(field)),
        conditions: normalizeConditionsForDiff(schema?.conditions)
    });
}

function formatDiffValue(value: any): string {
    if (value === undefined || value === null || value === '') {
        return '-';
    }
    if (typeof value === 'boolean') {
        return value ? 'Yes' : 'No';
    }
    return String(value);
}

function formatSchemaSummary(schema: ISchemaTemplateSnapshotSchema | undefined): string {
    if (!schema) {
        return 'Not present';
    }
    const parts = [
        `Name: ${formatDiffValue(schema.name || 'Unnamed schema')}`,
        schema.version ? `Version: ${schema.version}` : '',
        schema.entity ? `Entity: ${schema.entity}` : ''
    ].filter(Boolean);
    return parts.join(' | ');
}

function fieldBrief(field: any): ISchemaTemplateFieldBrief | undefined {
    if (!field) {
        return undefined;
    }
    return {
        key: field.name || '',
        title: field.description || field.title || field.name || '',
        type: field.type || field.refTemplateSchemaId ? FieldTypesDictionary.getLabel(field) : 'String',
        required: !!field.required,
        isArray: !!field.isArray,
        hidden: !!field.hidden,
        autocalculate: !!field.autocalculate
    };
}

function formatFieldSummary(field: any): string {
    if (!field) {
        return 'Not present';
    }
    return [
        field.type ? FieldTypesDictionary.getLabel(field) : '',
        field.required ? 'required' : '',
        field.isArray ? 'array' : '',
        field.hidden ? 'hidden' : '',
        field.autocalculate ? 'auto calculate' : ''
    ].filter(Boolean).join(', ');
}

function getFieldDisplayName(field: any): string {
    return field?.description || field?.title || field?.name || 'Unnamed field';
}

function buildDetails(
    previous: any,
    next: any,
    properties: { key: string, label: string }[]
): ISchemaTemplateUpdateChange['details'] {
    return properties
        .map(({ key, label }) => ({
            label,
            before: formatDiffValue(previous?.[key]),
            after: formatDiffValue(next?.[key])
        }))
        .filter((item) => item.before !== item.after);
}

function formatDiffJson(value: any): string {
    if (value === undefined || value === null) {
        return '-';
    }
    if (typeof value === 'string') {
        return value || '-';
    }
    return SchemaHelper.stableStringify(value);
}

function fieldDetailsSource(field: any): any {
    const normalized = normalizeFieldForDiff(field);
    const comment = normalized.comment && typeof normalized.comment === 'object'
        ? normalized.comment
        : {};
    return {
        ...normalized,
        fieldName: normalized.description || normalized.title || normalized.name,
        semanticId: comment['@id'],
        term: comment.term,
        defaultReadOnly: comment.defaultReadOnly || normalized.defaultReadOnly || undefined,
        customType: comment.customType || normalized.customType,
        // `type` alone is ambiguous (null is Help Text, string may be Date/Email/Enum), so the
        // diff shows what the schema editor shows.
        typeLabel: FieldTypesDictionary.getLabel({
            ...normalized,
            customType: comment.customType || normalized.customType
        }),
        availableOptions: formatDiffJson(comment.availableOptions || normalized.availableOptions),
        orderPosition: comment.orderPosition ?? normalized.order
    };
}

function buildSchemaChangeDetails(
    previous: ISchemaTemplateSnapshotSchema,
    next: ISchemaTemplateSnapshotSchema
): ISchemaTemplateUpdateChange['details'] {
    return buildDetails(previous, next, [
        { key: 'name', label: 'Name' },
        { key: 'description', label: 'Description' },
        { key: 'entity', label: 'Entity type' }
    ]);
}

/** Diffs the per-schema template-config lock toggles - the update preview otherwise only shows their downstream effects (a field preserved/removed), never the toggle change itself. */
function buildSchemaConfigChangeDetails(previous: any, next: any): ISchemaTemplateUpdateChange['details'] {
    return buildDetails(previous, next, [
        { key: 'schemaSettingsLocked', label: 'Schema settings locked' },
        { key: 'customFieldsLocked', label: 'Custom fields locked' },
        { key: 'conditionsLocked', label: 'Conditions locked' },
        { key: 'repeatableLinksLocked', label: 'Repeatable links locked' }
    ]);
}

/** A field with no config entry, or `locked` not explicitly false, is locked by default - mirrors isTemplateFieldLocked's own rule. */
function isFieldLockedByConfig(schemaConfig: any, templateFieldId: string): boolean {
    return schemaConfig?.fields?.[templateFieldId]?.locked !== false;
}

/** Diffs one field's per-field lock toggle - same blind spot as the schema-level toggles: only the field's own content was ever diffed, never whether it got individually locked/unlocked. */
function buildFieldLockChangeDetails(
    previousSchemaConfig: any,
    nextSchemaConfig: any,
    templateFieldId: string
): ISchemaTemplateUpdateChange['details'] {
    return buildDetails(
        { locked: isFieldLockedByConfig(previousSchemaConfig, templateFieldId) },
        { locked: isFieldLockedByConfig(nextSchemaConfig, templateFieldId) },
        [{ key: 'locked', label: 'Locked' }]
    );
}

/**
 * Opt-in default, unlike isFieldLockedByConfig: a condition/link with no config entry is
 * locked only when explicitly `true`, not merely "not explicitly false".
 */
function isConditionLockedByConfig(schemaConfig: any, signatureKey: string): boolean {
    return schemaConfig?.conditions?.[signatureKey]?.locked === true;
}

function isLinkLockedByConfig(schemaConfig: any, templateFieldId: string): boolean {
    return schemaConfig?.repeatableLinks?.[templateFieldId]?.locked === true;
}

/**
 * A condition's lock is keyed by its trigger signature, which includes the compared value, so a
 * value-changed condition has a different key in each version - each config is read under its own.
 */
function buildConditionLockChangeDetails(
    previousSchemaConfig: any,
    nextSchemaConfig: any,
    previousSignatureKey: string,
    nextSignatureKey: string = previousSignatureKey
): ISchemaTemplateUpdateChange['details'] {
    return buildDetails(
        { locked: isConditionLockedByConfig(previousSchemaConfig, previousSignatureKey) },
        { locked: isConditionLockedByConfig(nextSchemaConfig, nextSignatureKey) },
        [{ key: 'locked', label: 'Locked' }]
    );
}

function buildLinkLockChangeDetails(
    previousSchemaConfig: any,
    nextSchemaConfig: any,
    templateFieldId: string
): ISchemaTemplateUpdateChange['details'] {
    return buildDetails(
        { locked: isLinkLockedByConfig(previousSchemaConfig, templateFieldId) },
        { locked: isLinkLockedByConfig(nextSchemaConfig, templateFieldId) },
        [{ key: 'locked', label: 'Locked' }]
    );
}

/** IF/IF ALL/IF ANY + each predicate's field, comparator and value, in one readable row. */
function formatConditionPredicateSummary(ifCondition: any): string {
    if (!ifCondition) {
        return '-';
    }
    const combinator = Array.isArray(ifCondition.AND) ? 'IF ALL' : Array.isArray(ifCondition.OR) ? 'IF ANY' : 'IF';
    const parts = SchemaHelper.getConditionTriggerPredicates(ifCondition).map((predicate: any) =>
        `${getFieldDisplayName(predicate.field)} ${predicate.comparator || 'equals'} ${formatDiffJson(predicate.fieldValue)}`
    );
    return parts.length ? `${combinator}: ${parts.join(', ')}` : '-';
}

function formatConditionTargetList(targets: any[]): string {
    const names = (targets || []).map((target: any) => getFieldDisplayName(target?.field));
    return names.length ? names.join(', ') : '-';
}

/**
 * Trigger-signature matching only covers field/value/combinator - a predicate's comparator,
 * or a then/else cross-schema target, can change on an otherwise-matched condition without
 * ever showing up anywhere else in the diff.
 */
function buildConditionContentChangeDetails(
    previousCondition: any,
    sourceCondition: any
): ISchemaTemplateUpdateChange['details'] {
    const rows: ISchemaTemplateUpdateChange['details'] = [];
    const push = (label: string, before: string, after: string) => {
        if (before !== after) {
            rows.push({ label, before, after });
        }
    };
    push(
        'Condition',
        formatConditionPredicateSummary(previousCondition?.ifCondition),
        formatConditionPredicateSummary(sourceCondition?.ifCondition)
    );
    push(
        'Then targets',
        formatConditionTargetList(previousCondition?.thenTargets),
        formatConditionTargetList(sourceCondition?.thenTargets)
    );
    push(
        'Else targets',
        formatConditionTargetList(previousCondition?.elseTargets),
        formatConditionTargetList(sourceCondition?.elseTargets)
    );
    return rows;
}

function formatArrayDependencyFieldName(fields: any[], path: string[], fallbackFields: any[] = []): string {
    const resolved = SchemaHelper.resolveFieldByPath(fields, path || [])
        || SchemaHelper.resolveFieldByPath(fallbackFields, path || []);
    return resolved ? getFieldDisplayName(resolved) : (path || []).join('.') || '-';
}

/**
 * The entry fields of the array a link path points at. Template snapshots drop the nested
 * `fields` of sub-schema arrays while policy snapshots keep them, so the same path can resolve on
 * one side only - `fallbackFields` (the other side) fills that gap for display purposes.
 */
function resolveArrayDependencyEntryFields(fields: any[], fallbackFields: any[], arrayPath: string[]): any[] {
    return SchemaHelper.resolveFieldByPath(fields, arrayPath || [])?.fields
        || SchemaHelper.resolveFieldByPath(fallbackFields, arrayPath || [])?.fields
        || [];
}

/** A path inside a link's source/dependent entry, as the entry field's display name when it resolves. */
function formatArrayDependencyEntryPath(entryFields: any[], path: string[]): string {
    if (!path?.length) {
        return '-';
    }
    const resolved = SchemaHelper.resolveFieldByPath(entryFields, path);
    return resolved ? getFieldDisplayName(resolved) : path.join('.');
}

/**
 * Copied value pairs as `source -> target` display names, sorted so a pure reorder is not
 * reported as a change. Source paths are relative to a source array entry, target paths to a
 * dependent array entry.
 */
function formatArrayDependencyMappings(fields: any[], link: any, fallbackFields: any[] = []): string {
    const sourceEntryFields = resolveArrayDependencyEntryFields(fields, fallbackFields, link?.on);
    const dependentEntryFields = resolveArrayDependencyEntryFields(fields, fallbackFields, link?.field);
    const pairs = (link?.valueMappings || []).map((mapping: any) =>
        `${formatArrayDependencyEntryPath(sourceEntryFields, mapping?.source)} -> ${formatArrayDependencyEntryPath(dependentEntryFields, mapping?.target)}`
    );
    return pairs.length ? pairs.sort().join('; ') : '-';
}

/** Raw-path form of the copied pairs, order-insensitive. Identity for change detection - unlike display names it does not depend on which side could resolve nested fields. */
function arrayDependencyMappingsKey(link: any): string {
    return (link?.valueMappings || [])
        .map((mapping: any) => `${(mapping?.source || []).join('.')}->${(mapping?.target || []).join('.')}`)
        .sort()
        .join(';');
}

/** Display name (block title) of a link: a field of the source entry. */
function formatArrayDependencyTitle(fields: any[], link: any, fallbackFields: any[] = []): string {
    return formatArrayDependencyEntryPath(resolveArrayDependencyEntryFields(fields, fallbackFields, link?.on), link?.title);
}

/** One-line description of a whole link, for the added/removed entries that have no before/after rows. */
function formatArrayDependencySummary(fields: any[], link: any): string {
    return [
        `Dependent array: ${formatArrayDependencyFieldName(fields, link?.field)}`,
        `Source array: ${formatArrayDependencyFieldName(fields, link?.on)}`,
        `Display name: ${formatArrayDependencyTitle(fields, link)}`,
        `Copied values: ${formatArrayDependencyMappings(fields, link)}`
    ].join(' | ');
}

/**
 * A matched link's own identity is its dependent field - everything else about it can still change.
 * A row is reported only when the raw paths differ; display names are presentation only, so a path
 * that resolves to a name on one side but not the other can never look like a change by itself.
 */
export function buildLinkContentChangeDetails(
    previousFields: any[],
    previousLink: any,
    nextFields: any[],
    sourceLink: any
): ISchemaTemplateUpdateChange['details'] {
    const rows: ISchemaTemplateUpdateChange['details'] = [];
    const pathKey = (path: string[] | undefined) => (path || []).join('.');
    const push = (label: string, changed: boolean, before: string, after: string) => {
        if (changed) {
            rows.push({ label, before, after });
        }
    };
    push(
        'Source array',
        pathKey(previousLink?.on) !== pathKey(sourceLink?.on),
        formatArrayDependencyFieldName(previousFields, previousLink?.on, nextFields),
        formatArrayDependencyFieldName(nextFields, sourceLink?.on, previousFields)
    );
    push(
        'Dependent array',
        pathKey(previousLink?.field) !== pathKey(sourceLink?.field),
        formatArrayDependencyFieldName(previousFields, previousLink?.field, nextFields),
        formatArrayDependencyFieldName(nextFields, sourceLink?.field, previousFields)
    );
    push(
        'Display name',
        pathKey(previousLink?.title) !== pathKey(sourceLink?.title),
        formatArrayDependencyTitle(previousFields, previousLink, nextFields),
        formatArrayDependencyTitle(nextFields, sourceLink, previousFields)
    );
    push(
        'Copied value pairs',
        arrayDependencyMappingsKey(previousLink) !== arrayDependencyMappingsKey(sourceLink),
        formatArrayDependencyMappings(previousFields, previousLink, nextFields),
        formatArrayDependencyMappings(nextFields, sourceLink, previousFields)
    );
    push('Kind', (previousLink?.kind || '-') !== (sourceLink?.kind || '-'), previousLink?.kind || '-', sourceLink?.kind || '-');
    return rows;
}

/**
 * A condition's trigger field(s), ignoring both the value(s) compared against and the
 * combinator (IF / IF ALL / IF ANY) - looser than `SchemaHelper.getConditionTriggerSignature`, used only to
 * recognize "the same condition, its value or combinator changed" as an update instead of an
 * unrelated remove+add. Returns null under the same circumstances as the signature (no
 * templateFieldId on some predicate's field).
 */
function conditionTriggerFieldKey(condition: any): string | null {
    const ifCondition = condition?.ifCondition;
    if (!ifCondition) {
        return null;
    }
    const ids: string[] = [];
    for (const predicate of SchemaHelper.getConditionTriggerPredicates(ifCondition)) {
        const id = (predicate as any)?.field?.templateFieldId;
        if (!id) {
            return null;
        }
        ids.push(id);
    }
    return ids.sort().join(',');
}

/**
 * Pairs up orphaned previous conditions with unmatched source conditions that share the same
 * trigger field(s) - only when the pairing is unambiguous (exactly one candidate on each side).
 * Two conditions can legitimately share one trigger field with different values (e.g. one per
 * enum option), so a field-only match is only trustworthy when there's no competing candidate;
 * ambiguous cases are left as separate orphan/add, same as before.
 */
function findValueChangedConditionPairs(
    previousConditions: any[],
    sourceConditions: any[],
    orphanedIndices: Set<number>,
    matchedSourceIndices: Set<number>
): Map<number, number> {
    const orphanedByFieldKey = new Map<string, number[]>();
    for (const oldIndex of orphanedIndices) {
        const key = conditionTriggerFieldKey(previousConditions[oldIndex]);
        if (!key) {
            continue;
        }
        const list = orphanedByFieldKey.get(key) || [];
        list.push(oldIndex);
        orphanedByFieldKey.set(key, list);
    }
    const unmatchedByFieldKey = new Map<string, number[]>();
    for (let sourceIndex = 0; sourceIndex < sourceConditions.length; sourceIndex++) {
        if (matchedSourceIndices.has(sourceIndex)) {
            continue;
        }
        const key = conditionTriggerFieldKey(sourceConditions[sourceIndex]);
        if (!key) {
            continue;
        }
        const list = unmatchedByFieldKey.get(key) || [];
        list.push(sourceIndex);
        unmatchedByFieldKey.set(key, list);
    }
    const pairs = new Map<number, number>();
    for (const [key, oldIndices] of orphanedByFieldKey) {
        const sourceIndices = unmatchedByFieldKey.get(key);
        if (oldIndices.length === 1 && sourceIndices?.length === 1) {
            pairs.set(oldIndices[0], sourceIndices[0]);
        }
    }
    return pairs;
}

/**
 * Best-effort display name for a condition, since unlike a field it has no name of its own -
 * "A = 23" (or "A = 1 AND B contains x" for compound triggers), so conditions on the same
 * field with different values stay distinguishable in the change list.
 */
function conditionDisplayName(condition: any): string {
    const ifCondition = condition?.ifCondition;
    const predicates = SchemaHelper.getConditionTriggerPredicates(ifCondition).filter((predicate: any) => predicate?.field);
    if (!predicates.length) {
        return 'Condition';
    }
    const parts = predicates.map((predicate: any) =>
        `${getFieldDisplayName(predicate.field)} ${predicate.comparator === 'contains' ? 'contains' : '='} ${formatDiffJson(predicate.fieldValue)}`
    );
    return parts.join(Array.isArray(ifCondition?.OR) ? ' OR ' : ' AND ');
}

function hasDetails(details: ISchemaTemplateUpdateChange['details']): boolean {
    return !!details?.length;
}

export function buildFieldChangeDetails(previous: any, next: any): ISchemaTemplateUpdateChange['details'] {
    return buildDetails(fieldDetailsSource(previous), fieldDetailsSource(next), [
        { key: 'fieldName', label: 'Field Name' },
        { key: 'typeLabel', label: 'Type' },
        { key: 'advisoryText', label: 'Advisory text' },
        { key: 'refTemplateSchemaId', label: 'Sub-schema' },
        { key: 'semanticId', label: 'Semantic ID' },
        { key: 'term', label: 'Term' },
        { key: 'customType', label: 'Custom type' },
        { key: 'availableOptions', label: 'Options' },
        { key: 'orderPosition', label: 'Order' },
        { key: 'required', label: 'Required' },
        { key: 'isArray', label: 'Array' },
        { key: 'readOnly', label: 'Read only' },
        { key: 'defaultReadOnly', label: 'Read-only default' },
        { key: 'format', label: 'Format' },
        { key: 'pattern', label: 'Pattern' },
        { key: 'unit', label: 'Unit' },
        { key: 'unitSystem', label: 'Unit system' },
        { key: 'property', label: 'Property' },
        { key: 'hidden', label: 'Hidden' },
        { key: 'autocalculate', label: 'Autocalculate' }
    ]);
}

/**
 * `templateSchemaId` is stable across template versions and forks, so two
 * lineage-sharing templates applied to the same policy can share one. Scoped to
 * this binding's own schemas so they don't reach into each other's schemaMap.
 */
export function getPolicySchemaByTemplateId(
    policySchemas: Schema[],
    schemaMap: Record<string, string> | undefined,
    templateId: string
): Map<string, Schema> {
    const result = new Map<string, Schema>();
    const policySchemaById = new Map<string, Schema>();
    const ownSchemas = (policySchemas || []).filter(
        (schema) => String(schema?.templateId || '') === String(templateId)
    );
    for (const schema of ownSchemas) {
        policySchemaById.set(String(schema.id || (schema as any)?._id || ''), schema);
        if (schema.templateSchemaId) {
            result.set(schema.templateSchemaId, schema);
        }
    }
    for (const [templateSchemaId, policySchemaId] of Object.entries(schemaMap || {})) {
        const schema = policySchemaById.get(String(policySchemaId));
        if (schema) {
            result.set(templateSchemaId, schema);
        }
    }
    return result;
}

function toPolicySnapshotSchema(schema: Schema): ISchemaTemplateSnapshotSchema {
    return toSnapshotSchema(schema, new Map<string, string>());
}

function findSchemaProperty(document: any, path: string[]): any {
    let current = document;
    for (const key of path) {
        const target = current?.type === 'array' ? current.items : current;
        current = target?.properties?.[key];
        if (!current) {
            return null;
        }
    }
    return current;
}

/**
 * Walk to the object that owns `path`'s last segment. `create` fills in missing
 * `properties` containers for a target being built; a source is only read, never mutated.
 */
function schemaPropertyParent(document: any, path: string[], create: boolean): any {
    let current = document;
    for (const key of path.slice(0, -1)) {
        const parent = current?.type === 'array' ? current.items : current;
        if (create) {
            parent.properties = parent.properties || {};
        }
        current = parent?.properties?.[key];
        if (!current) {
            return null;
        }
    }
    const target = current?.type === 'array' ? current.items : current;
    if (create && target) {
        target.properties = target.properties || {};
    }
    return target;
}

function ensureSchemaPropertyParent(document: any, path: string[]): any {
    return schemaPropertyParent(document, path, true);
}

/** Copies the `$defs` entries a restored property references, and the entries those reference, into the target. */
function carryReferencedDefs(targetDocument: any, sourceDocument: any, property: any): void {
    const sourceDefs = sourceDocument?.$defs;
    if (!sourceDefs) {
        return;
    }
    const pending: string[] = [];
    const collect = (node: any): void => {
        const ref = node?.$ref || node?.items?.$ref;
        if (ref) {
            pending.push(ref);
        }
        for (const child of Object.values(node?.properties || {})) {
            collect(child);
        }
    };
    collect(property);
    while (pending.length) {
        const ref = pending.pop() as string;
        if (!sourceDefs[ref] || targetDocument.$defs?.[ref]) {
            continue;
        }
        targetDocument.$defs = targetDocument.$defs || {};
        targetDocument.$defs[ref] = cloneJson(sourceDefs[ref]);
        collect(sourceDefs[ref]);
    }
}

export function mergeCustomFieldsIntoDocument(
    targetDocument: any,
    sourceDocument: any,
    fields: any[]
): void {
    for (const field of fields || []) {
        const path = String(field.path || field.name || '').split('.').filter(Boolean);
        if (!path.length) {
            continue;
        }
        const property = findSchemaProperty(sourceDocument, path);
        const parent = ensureSchemaPropertyParent(targetDocument, path);
        const fieldName = path[path.length - 1];
        if (!property || !parent || parent.properties?.[fieldName]) {
            continue;
        }
        parent.properties[fieldName] = cloneJson(property);
        carryReferencedDefs(targetDocument, sourceDocument, property);

        // `required` lives on the parent; read from the source document rather than field.required,
        // which folds in conditionRequired and would wrongly promote a branch-scoped requirement.
        const sourceParent = schemaPropertyParent(sourceDocument, path, false);
        if (Array.isArray(sourceParent?.required) && sourceParent.required.includes(fieldName)) {
            parent.required = Array.isArray(parent.required) ? parent.required : [];
            if (!parent.required.includes(fieldName)) {
                parent.required.push(fieldName);
            }
        }
    }
}

async function loadSchemaTemplateUpdateContext(
    templateId: string,
    policyId: string,
    owner: IOwner,
    // false when the caller is previewing rather than updating
    persist: boolean = false,
    // absent: refresh the binding against its own template's current state.
    // present: swap the binding to a different template - `templateId` still names
    // which binding to replace, `targetTemplateId` names what it becomes.
    targetTemplateId?: string
) {
    const resolvedTemplateId = targetTemplateId || templateId;
    const template = await DatabaseServer.getSchemaTemplateById(resolvedTemplateId);
    if (!template || (template.status !== ModuleStatus.PUBLISHED && template.owner !== owner.owner)) {
        throw new Error('Invalid schema template');
    }
    if (!template.topicId) {
        throw new Error('Schema template has no topic');
    }

    const policy = await DatabaseServer.getPolicyById(policyId);
    if (!policy || policy.owner !== owner.owner) {
        throw new Error('Invalid policy');
    }
    if (policy.status !== PolicyStatus.DRAFT) {
        throw new Error('Policy is not in draft status');
    }
    if (!policy.topicId) {
        throw new Error('Policy has no topic');
    }
    const binding = findSchemaTemplateBinding(policy, templateId);
    if (!binding?.templateId) {
        throw new Error('Schema template is not applied to policy');
    }
    if (!binding.snapshotId) {
        throw new Error('Policy has no applied schema template snapshot');
    }
    if (resolvedTemplateId !== templateId && policyUsesTemplate(policy, template.id)) {
        throw new Error('Schema template is already applied to policy');
    }

    const snapshot = await DatabaseServer.getSchemaTemplateSnapshotById(binding.snapshotId);
    if (!snapshot?.schemas || !snapshot?.config) {
        throw new Error('Applied schema template snapshot is not available');
    }

    const templateSchemas = await DatabaseServer.getSchemas({
        topicId: template.topicId,
        category: SchemaCategory.TEMPLATE,
        templateId: template.id
    });
    if (!templateSchemas.length) {
        throw new Error('Schema template has no schemas');
    }
    for (const schema of templateSchemas as Schema[]) {
        await ensureTemplateSchemaReferences(schema, persist);
    }
    resetStaleSchemaComparators(templateSchemas as Schema[]);
    await normalizeSchemaTemplateConfig(template, persist);

    const nextSchemas = buildTemplateSchemasSnapshot(templateSchemas as Schema[]);
    const policySchemas = await DatabaseServer.getSchemas({
        topicId: policy.topicId,
        category: SchemaCategory.POLICY
    });
    return {
        template,
        policy,
        binding,
        snapshot,
        templateSchemas: templateSchemas as Schema[],
        nextSchemas,
        policySchemas: policySchemas as Schema[],
        // Keyed by what the policy's schemas are currently marked with (the binding
        // being replaced), not by the target - those diverge once update switches to
        // a different template, and this map is how the diff finds what already
        // exists in the policy to compare against or remove.
        policySchemaByTemplateId: getPolicySchemaByTemplateId(policySchemas as Schema[], binding.schemaMap, binding.templateId)
    };
}

/**
 * Every object that can own a field's property: the document root and each condition's
 * then/else branch. A field inside a condition is declared in a branch, not at the root.
 */
function fieldContainers(document: any): any[] {
    const result: any[] = [];
    if (!document || typeof document !== 'object') {
        return result;
    }
    result.push(document);
    for (const entry of Array.isArray(document.allOf) ? document.allOf : []) {
        for (const key of ['then', 'else']) {
            if (entry?.[key] && typeof entry[key] === 'object') {
                result.push(entry[key]);
            }
        }
    }
    return result;
}

/** A real field declaration: not a `false` forbid marker and not a cross-schema target wrapper. */
function isFieldProperty(property: any): boolean {
    return !!property && typeof property === 'object' && !isCrossTargetWrapper(property);
}

function hasFieldProperty(document: any, name: string): boolean {
    return fieldContainers(document).some((container) => isFieldProperty(container.properties?.[name]));
}

/**
 * True when something else in the next template version is built on this field, so a policy
 * that deleted it cannot be allowed to stay without it: a condition triggers off it, or a
 * repeatable link names it.
 */
function isFieldStructurallyReferenced(nextSchema: ISchemaTemplateSnapshotSchema, templateFieldId: string, fieldName: string): boolean {
    for (const condition of nextSchema.conditions || []) {
        const predicates = SchemaHelper.getConditionTriggerPredicates((condition as any)?.ifCondition);
        if (predicates.some((predicate: any) => String(predicate?.field?.templateFieldId || '') === templateFieldId)) {
            return true;
        }
    }
    return (nextSchema.arrayDependencies || []).some((dependency) => arrayDependencyRootFieldNames(dependency).includes(fieldName));
}

/**
 * Conflicts on unlocked template fields the policy has diverged on. Applying clones the
 * template's document over the policy's, so such an edit is reverted and such a deletion is
 * undone unless the user chooses otherwise. A locked field is never a conflict - the template
 * is meant to win there, and the ordinary field diff already reports it.
 *
 * Fields inside a condition's then/else are covered like any other. Reference fields are
 * skipped for edits only: their iris differ between template and policy copy, so a comparison
 * would always report a change.
 */
export function buildFieldPolicyConflicts(input: {
    templateSchemaId: string;
    previousSchema: ISchemaTemplateSnapshotSchema;
    nextSchema: ISchemaTemplateSnapshotSchema;
    policySnapshot: ISchemaTemplateSnapshotSchema;
    nextSchemaConfig: any;
    policyDocument: any;
    templateDocument: any;
}): ISchemaTemplateUpdateConflict[] {
    const { templateSchemaId, previousSchema, nextSchema, policySnapshot, nextSchemaConfig } = input;
    const conflicts: ISchemaTemplateUpdateConflict[] = [];
    const previousFields = fieldsByTemplateId(previousSchema.fields);
    const policyFields = fieldsByTemplateId(policySnapshot.fields);
    const both = [
        SchemaTemplateUpdateResolutionAction.KEEP_CUSTOM_CHANGES,
        SchemaTemplateUpdateResolutionAction.RESET_TO_TEMPLATE
    ];

    for (const [templateFieldId, nextField] of fieldsByTemplateId(nextSchema.fields).entries()) {
        const previousField = previousFields.get(templateFieldId);
        if (!previousField || isFieldLockedByConfig(nextSchemaConfig, templateFieldId)) {
            continue;
        }
        if (!hasFieldProperty(input.templateDocument, nextField.name)) {
            continue;
        }
        const label = getFieldDisplayName(nextField);
        const policyField = policyFields.get(templateFieldId);

        if (!policyField) {
            if (previousField.name && !hasFieldProperty(input.policyDocument, previousField.name)) {
                const removedReferenced = isFieldStructurallyReferenced(nextSchema, templateFieldId, nextField.name);
                conflicts.push(createConflict(
                    SchemaTemplateUpdateConflictType.FIELD_REMOVED_IN_POLICY,
                    `Field "${label}" was deleted from the policy.` +
                    (removedReferenced ? ' The template depends on it, so it must be reset.' : ''),
                    {
                        templateSchemaId,
                        templateFieldId,
                        schemaName: nextSchema.name,
                        fieldName: label,
                        details: [{ label: 'Field', before: 'Deleted in policy', after: formatFieldSummary(nextField) }],
                        templateField: fieldBrief(nextField),
                        allowedActions: removedReferenced ? [SchemaTemplateUpdateResolutionAction.RESET_TO_TEMPLATE] : both
                    }
                ));
            }
            continue;
        }

        if (
            policyField.isRef || previousField.isRef || nextField.isRef ||
            policyField.refTemplateSchemaId || previousField.refTemplateSchemaId || nextField.refTemplateSchemaId ||
            !hasFieldProperty(input.policyDocument, policyField.name)
        ) {
            continue;
        }
        const notOrder = (detail: { label: string }) => detail.label !== 'Order';
        const editedByPolicy = buildFieldChangeDetails(previousField, policyField).filter(notOrder);
        if (!editedByPolicy.length) {
            continue;
        }
        const effect = buildFieldChangeDetails(policyField, nextField).filter(notOrder);
        if (!effect.length) {
            continue;
        }
        // Keeping the policy's version of a renamed key would leave a template condition or
        // repeatable link pointing at a key that no longer exists, so only a reset is safe.
        const referenced = policyField.name !== nextField.name
            && isFieldStructurallyReferenced(nextSchema, templateFieldId, nextField.name);
        conflicts.push(createConflict(
            SchemaTemplateUpdateConflictType.FIELD_MODIFIED_IN_POLICY,
            `Field "${label}" was changed in the policy.` +
            (referenced ? ' Its key was renamed and the template depends on it, so it must be reset.' : ''),
            {
                templateSchemaId,
                templateFieldId,
                schemaName: nextSchema.name,
                fieldName: label,
                details: effect,
                templateField: fieldBrief(nextField),
                allowedActions: referenced ? [SchemaTemplateUpdateResolutionAction.RESET_TO_TEMPLATE] : both
            }
        ));
    }
    return conflicts;
}

export function buildSchemaTemplateUpdatePreviewFromContext(context: Awaited<ReturnType<typeof loadSchemaTemplateUpdateContext>>): ISchemaTemplateUpdatePreview {
    const changes: ISchemaTemplateUpdateChange[] = [];
    const conflicts: ISchemaTemplateUpdateConflict[] = [];
    const previousSchemas = normalizeSnapshotSchemas(context.snapshot.schemas?.schemas || {});
    const nextSchemas = context.nextSchemas.schemas || {};
    const previousConfig = context.snapshot.config || { schemas: {} };
    const nextConfig = normalizeTemplateConfigKeys(context.template.config, context.templateSchemas);
    const crossTargetLookups = buildCrossTargetSurvivalLookups(context, nextConfig);

    for (const [templateSchemaId, nextSchema] of Object.entries(nextSchemas)) {
        const previousSchema = previousSchemas[templateSchemaId];
        const policySchema = context.policySchemaByTemplateId.get(templateSchemaId);
        if (!previousSchema || !policySchema) {
            changes.push(createChange(
                SchemaTemplateUpdateChangeType.SCHEMA_ADD,
                `Schema "${nextSchema.name}" will be added from the template.`,
                {
                    templateSchemaId,
                    schemaName: nextSchema.name,
                    before: 'Not present',
                    after: formatSchemaSummary(nextSchema)
                }
            ));
            continue;
        }
        const nextSchemaConfig = getSnapshotSchemaConfig(nextConfig, templateSchemaId);
        const previousSchemaConfig = getSnapshotSchemaConfig(previousConfig, templateSchemaId);
        const policySnapshot = toPolicySnapshotSchema(policySchema);
        const schemaSettingsBefore = nextSchemaConfig.schemaSettingsLocked
            ? policySnapshot
            : previousSchema;
        const settingsDetails = buildSchemaChangeDetails(schemaSettingsBefore, nextSchema);
        const configDetails = buildSchemaConfigChangeDetails(previousSchemaConfig, nextSchemaConfig);
        const schemaDetails = [...settingsDetails, ...configDetails];
        const schemaChanged = snapshotSchemaHash(previousSchema) !== snapshotSchemaHash(nextSchema);
        const schemaSettingsWillBeOverwritten = nextSchemaConfig.schemaSettingsLocked && hasDetails(settingsDetails);
        if (schemaChanged || schemaSettingsWillBeOverwritten || hasDetails(configDetails)) {
            changes.push(createChange(
                SchemaTemplateUpdateChangeType.SCHEMA_UPDATE,
                `Schema "${nextSchema.name}" will be updated from the template.`,
                {
                    templateSchemaId,
                    schemaName: nextSchema.name,
                    before: formatSchemaSummary(schemaSettingsBefore),
                    after: formatSchemaSummary(nextSchema),
                    details: schemaDetails
                }
            ));
        }

        const previousFields = fieldsByTemplateId(previousSchema.fields);
        const nextFields = fieldsByTemplateId(nextSchema.fields);
        const policyCustomFields = customFields(policySnapshot.fields);
        const policyFieldsByTemplateId = fieldsByTemplateId(policySnapshot.fields);
        const previousConditions = policySnapshot.conditions || [];
        const sourceConditions = nextSchema.conditions || [];

        // Per-condition lock-change visibility, independent of conditionsLocked/customFieldsLocked
        // - same blind spot buildFieldLockChangeDetails already fixed for fields, extended here.
        // Only matched conditions (present, unremoved, in both versions) are meaningful: an
        // orphaned one's lock state doesn't matter once it's gone.
        const conditionClassification = classifyConditionsAgainstSource(previousConditions, sourceConditions);
        const matchedSourceConditionIndices = new Set(conditionClassification.matchedIndexByOldIndex.values());
        // A condition whose value changed (same trigger field, different value) strictly
        // orphans by signature - recover it here as an update instead of a remove+add, as long
        // as there's exactly one candidate on each side (no competing same-field condition).
        const valueChangedConditionPairs = findValueChangedConditionPairs(
            previousConditions, sourceConditions, conditionClassification.orphanedIndices, matchedSourceConditionIndices
        );
        const allMatchedConditionPairs = new Map([
            ...conditionClassification.matchedIndexByOldIndex,
            ...valueChangedConditionPairs
        ]);
        for (const [oldIndex, newIndex] of allMatchedConditionPairs) {
            const signature = SchemaHelper.getConditionTriggerSignature(previousConditions[oldIndex]);
            const nextSignature = SchemaHelper.getConditionTriggerSignature(sourceConditions[newIndex]);
            const conditionDetails = [
                ...(signature
                    ? buildConditionLockChangeDetails(
                        previousSchemaConfig, nextSchemaConfig, signature.join(','), (nextSignature || signature).join(',')
                    )
                    : []),
                ...buildConditionContentChangeDetails(previousConditions[oldIndex], sourceConditions[newIndex])
            ];
            if (hasDetails(conditionDetails)) {
                changes.push(createChange(
                    SchemaTemplateUpdateChangeType.CONDITION_UPDATE,
                    `A condition changed in schema "${nextSchema.name}".`,
                    {
                        templateSchemaId,
                        schemaName: nextSchema.name,
                        fieldName: conditionDisplayName(sourceConditions[newIndex]),
                        details: conditionDetails
                    }
                ));
            }
        }

        // Unconditional, same as CONDITION_UPDATE above - a template version always applies its
        // own new conditions regardless of customFieldsLocked/conditionsLocked, those flags only
        // govern whether the policy's own additions survive.
        const matchedOrRecoveredSourceConditionIndices = new Set([
            ...matchedSourceConditionIndices,
            ...valueChangedConditionPairs.values()
        ]);
        for (let sourceIndex = 0; sourceIndex < sourceConditions.length; sourceIndex++) {
            if (matchedOrRecoveredSourceConditionIndices.has(sourceIndex)) {
                continue;
            }
            changes.push(createChange(
                SchemaTemplateUpdateChangeType.CONDITION_ADD,
                `A new condition will be added to schema "${nextSchema.name}".`,
                {
                    templateSchemaId,
                    schemaName: nextSchema.name,
                    fieldName: conditionDisplayName(sourceConditions[sourceIndex]),
                    before: 'Not present',
                    after: 'Added by schema template'
                }
            ));
        }

        for (const [templateFieldId, field] of nextFields.entries()) {
            const previousField = previousFields.get(templateFieldId);
            if (!previousField) {
                changes.push(createChange(
                    SchemaTemplateUpdateChangeType.FIELD_ADD,
                    `Field "${field.title || field.name}" will be added to schema "${nextSchema.name}".`,
                    {
                        templateSchemaId,
                        templateFieldId,
                        schemaName: nextSchema.name,
                        fieldName: getFieldDisplayName(field),
                        before: 'Not present',
                        after: formatFieldSummary(field),
                        afterField: fieldBrief(field)
                    }
                ));
            } else {
                // Applying clones the template's field over the policy's, so an edit made only in the
                // policy is reverted without any template change. When the policy copy exists and
                // is comparable, diff it against the incoming field - the real effect on the policy -
                // instead of the old template against the new one.
                const policyField = policyFieldsByTemplateId.get(templateFieldId);
                const comparablePolicyField = policyField && !policyField.isRef && !field.refTemplateSchemaId && !field.isRef
                    ? policyField
                    : null;
                const templateDetails = buildFieldChangeDetails(previousField, field);
                const policyDetails = comparablePolicyField
                    ? [
                        ...buildFieldChangeDetails(comparablePolicyField, field).filter((detail) => detail.label !== 'Order'),
                        ...templateDetails.filter((detail) => detail.label === 'Order')
                    ]
                    : templateDetails;
                const contentDetails = policyDetails.length ? policyDetails : templateDetails;
                const fieldDetails = [
                    ...contentDetails,
                    ...buildFieldLockChangeDetails(previousSchemaConfig, nextSchemaConfig, templateFieldId)
                ];
                if (fieldHash(previousField) !== fieldHash(field) || hasDetails(fieldDetails)) {
                    changes.push(createChange(
                        SchemaTemplateUpdateChangeType.FIELD_UPDATE,
                        `Field "${field.title || field.name}" will be updated in schema "${nextSchema.name}".`,
                        {
                            templateSchemaId,
                            templateFieldId,
                            schemaName: nextSchema.name,
                            fieldName: getFieldDisplayName(field),
                            before: formatFieldSummary(previousField),
                            after: formatFieldSummary(field),
                            beforeField: fieldBrief(previousField),
                            afterField: fieldBrief(field),
                            details: fieldDetails
                        }
                    ));
                }
            }
        }
        for (const [templateFieldId, field] of previousFields.entries()) {
            if (!nextFields.has(templateFieldId)) {
                changes.push(createChange(
                    SchemaTemplateUpdateChangeType.FIELD_REMOVE,
                    `Field "${field.title || field.name}" will be removed from schema "${nextSchema.name}".`,
                    {
                        templateSchemaId,
                        templateFieldId,
                        schemaName: nextSchema.name,
                        fieldName: getFieldDisplayName(field),
                        before: formatFieldSummary(field),
                        beforeField: fieldBrief(field),
                        after: 'Removed'
                    }
                ));
            }
        }

        const templateSchema = (context.templateSchemas || []).find((item) => item.templateSchemaId === templateSchemaId);
        conflicts.push(...buildFieldPolicyConflicts({
            templateSchemaId,
            previousSchema,
            nextSchema,
            policySnapshot,
            nextSchemaConfig,
            policyDocument: policySchema.document,
            templateDocument: templateSchema?.document
        }));

        // Only customFieldsLocked removes custom fields. conditionsLocked removes the policy's own
        // conditions, but a custom field that sat in one stays: back in the matching template
        // condition when there is one, otherwise as a regular field.
        const fieldsWithoutSurvivingCondition = new Set<string>(
            analyzeConditionFieldPlacements(previousConditions, sourceConditions, policyCustomFields)
                .filter((placement) => placement.matchedIndex === -1)
                .map((placement) => placement.field.name)
        );
        for (const field of policyCustomFields) {
            if (nextSchemaConfig.customFieldsLocked) {
                changes.push(createChange(
                    SchemaTemplateUpdateChangeType.CUSTOM_FIELD_REMOVE,
                    `Custom field "${field.title || field.name}" will be removed from schema "${nextSchema.name}" because the template locks custom fields.`,
                    {
                        templateSchemaId,
                        schemaName: nextSchema.name,
                        fieldName: getFieldDisplayName(field),
                        before: formatFieldSummary(field),
                        beforeField: fieldBrief(field),
                        after: 'Removed'
                    }
                ));
            } else {
                const losesCondition = nextSchemaConfig.conditionsLocked && fieldsWithoutSurvivingCondition.has(field.name);
                changes.push(createChange(
                    SchemaTemplateUpdateChangeType.CUSTOM_FIELD_PRESERVE,
                    losesCondition
                        ? `Custom field "${field.title || field.name}" will be kept in schema "${nextSchema.name}" as a regular field, because the template locks conditions and removes the condition it was in.`
                        : `Custom field "${field.title || field.name}" will be preserved in schema "${nextSchema.name}".`,
                    {
                        templateSchemaId,
                        schemaName: nextSchema.name,
                        fieldName: getFieldDisplayName(field),
                        before: formatFieldSummary(field),
                        after: formatFieldSummary(field),
                        beforeField: fieldBrief(field),
                        afterField: fieldBrief(field)
                    }
                ));
            }
        }
        if (nextSchemaConfig.conditionsLocked) {
            const previousSnapshotDocument = buildSnapshotSchemaDocument(previousSchema);
            for (let conditionIndex = 0; conditionIndex < previousConditions.length; conditionIndex++) {
                const signature = SchemaHelper.getConditionTriggerSignature(previousConditions[conditionIndex]);
                const previousSnapshotConditionIndex = signature
                    ? SchemaHelper.findConditionIndexBySignature(previousSchema.conditions || [], signature)
                    : -1;
                if (!conditionHasPolicyAddedCrossTargets(
                    policySchema.document,
                    conditionIndex,
                    previousSnapshotDocument,
                    previousSnapshotConditionIndex
                )) {
                    continue;
                }
                // An orphaned condition is already listed as removed below, with these targets in it.
                if (conditionClassification.orphanedIndices.has(conditionIndex) && !valueChangedConditionPairs.has(conditionIndex)) {
                    continue;
                }
                const condition = previousConditions[conditionIndex];
                const targetNames = conditionTargetPaths(condition)
                    .map((path) => conditionTargetTitle(condition, path)).join(', ');
                changes.push(createChange(
                    SchemaTemplateUpdateChangeType.CONDITION_REMOVE,
                    `Conditions are locked by the template, so the target(s) you added in schema "${nextSchema.name}" will be removed.`,
                    {
                        templateSchemaId,
                        schemaName: nextSchema.name,
                        fieldName: targetNames || conditionDisplayName(condition),
                        before: 'Added in the policy',
                        after: 'Removed'
                    }
                ));
            }
        }

        // conditionsLocked removes every policy-authored condition (its custom fields stay as
        // regular fields), so nothing is left to resolve. customFieldsLocked only removes the
        // fields: a condition just points at existing fields, so one holding cross-schema
        // targets is still the policy's to keep or drop.
        const hasNothingToResolve = !!nextSchemaConfig.conditionsLocked;
        const placements = analyzeConditionFieldPlacements(previousConditions, sourceConditions, policyCustomFields);
        const orphanedFieldsByConditionIndex = new Map<number, any[]>();
        for (const placement of placements) {
            if (placement.triggerIds !== null && placement.matchedIndex === -1) {
                const list = orphanedFieldsByConditionIndex.get(placement.conditionIndex) || [];
                list.push(placement.field);
                orphanedFieldsByConditionIndex.set(placement.conditionIndex, list);
            }
        }
        const { orphanedIndices } = conditionClassification;
        for (const conditionIndex of orphanedIndices) {
            // Recovered above as an update (same trigger field, value changed), so no separate
            // remove entry. Apply still treats it as orphaned by signature, though: policy-authored
            // custom fields / cross-schema targets under it are dropped unless the user keeps
            // them, so the conflict below must be raised for it exactly as for a removed one.
            const isValueChanged = valueChangedConditionPairs.has(conditionIndex);
            const orphanedFields = nextSchemaConfig.customFieldsLocked
                ? []
                : (orphanedFieldsByConditionIndex.get(conditionIndex) || []);
            const hasCrossTargets = conditionHasCrossTargets(policySchema.document, conditionIndex);
            const condition = previousConditions[conditionIndex];
            // Targets whose field no longer exists after the update (for example a custom field
            // in a schema that locks custom fields) are lost whatever the user chooses.
            const targetSurvives = createCrossTargetSurvival(policySnapshot.fields, crossTargetLookups, templateSchemaId);
            const targetPaths = conditionTargetPaths(condition);
            const lostTargets = targetPaths.filter((path) => !targetSurvives(path));
            const hasLiveCrossTargets = hasCrossTargets && (!targetPaths.length || lostTargets.length < targetPaths.length);
            const triggerIds = SchemaHelper.getConditionTriggerSignature(condition) || [];
            const fieldNames = orphanedFields.length
                ? orphanedFields.map((f) => getFieldDisplayName(f)).join(', ')
                : (hasCrossTargets ? (targetPaths.map((path) => conditionTargetTitle(condition, path)).join(', ') || 'Fields in another schema') : conditionDisplayName(condition));
            const lostLabel = lostTargets.map((path) => conditionTargetTitle(condition, path)).join(', ');
            if (!isValueChanged) {
                changes.push(createChange(
                    SchemaTemplateUpdateChangeType.CONDITION_REMOVE,
                    `A condition in schema "${nextSchema.name}" was removed from the template.` +
                    (hasCrossTargets && !hasLiveCrossTargets
                        ? ` Its target no longer exists after the update: ${lostLabel}.`
                        : ''),
                    {
                        templateSchemaId,
                        schemaName: nextSchema.name,
                        fieldName: fieldNames,
                        before: 'Condition present',
                        after: 'Removed from template'
                    }
                ));
            }
            if (hasNothingToResolve) {
                continue;
            }
            // A cross-schema target has no independent "is this custom" marker of its own,
            // unlike a field - any target on an orphaned condition is at risk. Without either,
            // there's nothing policy-authored to lose, so it reverts silently - no conflict needed.
            if (!orphanedFields.length && !hasLiveCrossTargets) {
                continue;
            }
            const lostNote = lostTargets.length
                ? ` If kept, it will lose: ${lostLabel} (no longer exists).`
                : '';
            conflicts.push(createConflict(
                SchemaTemplateUpdateConflictType.CONDITION_REMOVED_WITH_POLICY_USAGE,
                (isValueChanged
                    ? `A condition in schema "${nextSchema.name}" was changed in the template. Your version still applies to: ${fieldNames}. Keep it or remove it?`
                    : `A condition in schema "${nextSchema.name}" was removed from the template. Your version still applies to: ${fieldNames}. Keep it or remove it?`) + lostNote,
                {
                    templateSchemaId,
                    templateFieldId: triggerIds.join(','),
                    schemaName: nextSchema.name,
                    fieldName: fieldNames,
                    ...(lostTargets.length ? {
                        details: lostTargets.map((path) => ({ label: 'Target lost', before: conditionTargetTitle(condition, path), after: 'Removed' }))
                    } : {}),
                    allowedActions: [
                        SchemaTemplateUpdateResolutionAction.KEEP_AS_CUSTOM_CONDITION,
                        SchemaTemplateUpdateResolutionAction.REMOVE_FROM_POLICY
                    ]
                }
            ));
        }

        // Per-link lock-change visibility, independent of repeatableLinksLocked/customFieldsLocked
        // - same blind spot buildFieldLockChangeDetails already fixed for fields, extended here.
        // Only matched links (present, unremoved, in both versions) are meaningful.
        const previousLinks = policySnapshot.arrayDependencies || [];
        const sourceLinks = nextSchema.arrayDependencies || [];
        const linkClassification = classifyArrayDependenciesAgainstSource(
            previousLinks, policySnapshot.fields, sourceLinks, nextSchema.fields,
            { links: previousSchema.arrayDependencies || [], fields: previousSchema.fields || [] }
        );
        for (const [oldIndex, newIndex] of linkClassification.matchedIndexByOldIndex) {
            const templateFieldId = arrayDependencyDependentTemplateFieldId(policySnapshot.fields, previousLinks[oldIndex]);
            if (!templateFieldId) {
                continue;
            }
            const linkDetails = [
                ...buildLinkLockChangeDetails(previousSchemaConfig, nextSchemaConfig, templateFieldId),
                ...buildLinkContentChangeDetails(policySnapshot.fields, previousLinks[oldIndex], nextSchema.fields, sourceLinks[newIndex])
            ];
            if (hasDetails(linkDetails)) {
                const dependentField = SchemaHelper.resolveFieldByPath(policySnapshot.fields, previousLinks[oldIndex]?.field || []);
                changes.push(createChange(
                    SchemaTemplateUpdateChangeType.REPEATABLE_LINK_UPDATE,
                    `A repeatable link changed in schema "${nextSchema.name}".`,
                    {
                        templateSchemaId,
                        templateFieldId,
                        schemaName: nextSchema.name,
                        fieldName: getFieldDisplayName(dependentField),
                        details: linkDetails
                    }
                ));
            }
        }

        // Unconditional, same as REPEATABLE_LINK_UPDATE above - a template version always applies
        // its own new links regardless of repeatableLinksLocked/customFieldsLocked.
        const matchedSourceLinkIndices = new Set(linkClassification.matchedIndexByOldIndex.values());
        for (let sourceIndex = 0; sourceIndex < sourceLinks.length; sourceIndex++) {
            if (matchedSourceLinkIndices.has(sourceIndex)) {
                continue;
            }
            const sourceDependentField = SchemaHelper.resolveFieldByPath(nextSchema.fields, sourceLinks[sourceIndex]?.field || []);
            changes.push(createChange(
                SchemaTemplateUpdateChangeType.REPEATABLE_LINK_ADD,
                `A new repeatable link will be added to schema "${nextSchema.name}".`,
                {
                    templateSchemaId,
                    schemaName: nextSchema.name,
                    fieldName: getFieldDisplayName(sourceDependentField),
                    before: 'Not present',
                    after: formatArrayDependencySummary(nextSchema.fields, sourceLinks[sourceIndex])
                }
            ));
        }

        // The removal of a link the template dropped is always reported, even under
        // repeatableLinksLocked: that flag only decides whether the policy has a choice to make
        // (the conflict below), not whether the link disappears.
        // repeatableLinksLocked removes every policy-authored link addition unconditionally,
        // so nothing is left to resolve.
        const { orphanedIndices: orphanedLinkIndices } = linkClassification;
        for (const linkIndex of orphanedLinkIndices) {
            const dependency = previousLinks[linkIndex];
            const templateFieldId = arrayDependencyDependentTemplateFieldId(policySnapshot.fields, dependency);
            const dependentField = SchemaHelper.resolveFieldByPath(policySnapshot.fields, dependency?.field || []);
            const fieldName = getFieldDisplayName(dependentField);
            changes.push(createChange(
                SchemaTemplateUpdateChangeType.REPEATABLE_LINK_REMOVE,
                `A repeatable link in schema "${nextSchema.name}" was removed from the template.`,
                {
                    templateSchemaId,
                    schemaName: nextSchema.name,
                    fieldName,
                    before: formatArrayDependencySummary(policySnapshot.fields, dependency),
                    after: 'Removed from template'
                }
            ));
            if (nextSchemaConfig.repeatableLinksLocked) {
                continue;
            }
            conflicts.push(createConflict(
                SchemaTemplateUpdateConflictType.REPEATABLE_LINK_REMOVED_WITH_POLICY_USAGE,
                `A repeatable link in schema "${nextSchema.name}" (dependent field: ${fieldName}) was removed from the template. Choose whether to keep it as a custom link or remove it from the policy.`,
                {
                    templateSchemaId,
                    templateFieldId,
                    schemaName: nextSchema.name,
                    fieldName,
                    allowedActions: [
                        SchemaTemplateUpdateResolutionAction.KEEP_AS_CUSTOM_LINK,
                        SchemaTemplateUpdateResolutionAction.REMOVE_FROM_POLICY
                    ]
                }
            ));
        }

        // Policy-authored links are carried over by the update, unless something removes them: the
        // template locking repeatable links, or the fields they point at not surviving. Report
        // those losses the same way custom fields are (CUSTOM_FIELD_REMOVE), instead of dropping
        // them silently.
        const linkRootSurvives = (name: string): boolean => {
            const root = (policySnapshot.fields || []).find((candidate: any) => candidate?.name === name);
            if (!root) {
                return false;
            }
            if (root.templateFieldId) {
                return nextFields.has(String(root.templateFieldId));
            }
            return !nextSchemaConfig.customFieldsLocked;
        };
        for (const linkIndex of linkClassification.whollyCustomIndices) {
            const dependency = previousLinks[linkIndex];
            const reason = nextSchemaConfig.repeatableLinksLocked
                ? 'repeatable links are locked by the template'
                : (arrayDependencyRootFieldNames(dependency).every(linkRootSurvives)
                    ? null
                    : 'one of the fields it links will be removed');
            if (!reason) {
                continue;
            }
            const dependentField = SchemaHelper.resolveFieldByPath(policySnapshot.fields, dependency?.field || []);
            changes.push(createChange(
                SchemaTemplateUpdateChangeType.REPEATABLE_LINK_REMOVE,
                `A policy-added repeatable link in schema "${nextSchema.name}" will be removed because ${reason}.`,
                {
                    templateSchemaId,
                    schemaName: nextSchema.name,
                    fieldName: dependentField ? getFieldDisplayName(dependentField) : (dependency?.field || []).join('.'),
                    before: formatArrayDependencySummary(policySnapshot.fields, dependency),
                    after: 'Removed'
                }
            ));
        }
    }

    // Computed first so the reference check below can tell a real holder from a sibling also being removed.
    // This is only optimistic; the update path recomputes it against the set the user actually chooses.
    const removalCandidates: Schema[] = [];
    for (const templateSchemaId of Object.keys(previousSchemas)) {
        if (nextSchemas[templateSchemaId]) {
            continue;
        }
        const policySchema = context.policySchemaByTemplateId.get(templateSchemaId);
        if (policySchema) {
            removalCandidates.push(policySchema);
        }
    }
    const candidateIds = new Set(removalCandidates.map((item) => String(item.id || (item as any)?._id || '')));
    const removalHolders = findSchemasBlockingDelete(
        removalCandidates,
        (context.policySchemas || []).filter(
            (item) => !candidateIds.has(String(item.id || (item as any)?._id || ''))
        ),
        buildPostUpdateRefsResolver(context)
    );

    for (const [templateSchemaId, previousSchema] of Object.entries(previousSchemas)) {
        if (nextSchemas[templateSchemaId]) {
            continue;
        }
        const policySchema = context.policySchemaByTemplateId.get(templateSchemaId);
        if (!policySchema) {
            continue;
        }
        const customFieldsCount = getRuntimeCustomFields(policySchema).length;
        const blockedBy = (policySchema.iri ? removalHolders.get(policySchema.iri) : undefined) || [];
        const customFieldsReason = customFieldsCount
            ? ` It contains ${customFieldsCount} custom policy field${customFieldsCount === 1 ? '' : 's'}.`
            : '';
        // Removing a schema another one still points at would leave that one with a
        // $ref to nothing, so keeping it is the only offer worth making.
        const conflictReason = blockedBy.length
            ? `${customFieldsReason} It is still used by ${blockedBy.join(', ')}, so it can only be kept as a custom schema.`
            : `${customFieldsReason} Choose whether to keep it as a custom schema or remove it from the policy.`;
        changes.push(createChange(
            SchemaTemplateUpdateChangeType.SCHEMA_REMOVE,
            `Schema "${previousSchema.name}" was removed from the template.`,
            {
                templateSchemaId,
                schemaName: previousSchema.name,
                before: formatSchemaSummary(previousSchema),
                after: 'Removed from template'
            }
        ));
        conflicts.push(createConflict(
            SchemaTemplateUpdateConflictType.SCHEMA_REMOVED_WITH_POLICY_USAGE,
            `Schema "${previousSchema.name}" was removed from the template.${conflictReason}`,
            {
                templateSchemaId,
                schemaName: previousSchema.name,
                blockedBy,
                allowedActions: blockedBy.length
                    ? [SchemaTemplateUpdateResolutionAction.KEEP_AS_CUSTOM_SCHEMA]
                    : [
                        SchemaTemplateUpdateResolutionAction.KEEP_AS_CUSTOM_SCHEMA,
                        SchemaTemplateUpdateResolutionAction.REMOVE_FROM_POLICY
                    ]
            }
        ));
    }

    return {
        policyId: context.policy.id,
        templateId: context.template.id,
        templateName: context.template.name,
        templateVersion: context.template.version,
        previousTemplateId: context.binding.templateId,
        previousTemplateName: context.binding.templateName,
        previousTemplateVersion: context.binding.templateVersion,
        canApply: conflicts.length === 0,
        changes,
        conflicts
    };
}

async function previewSchemaTemplateUpdate(
    templateId: string,
    policyId: string,
    owner: IOwner,
    targetTemplateId?: string
): Promise<ISchemaTemplateUpdatePreview> {
    return buildSchemaTemplateUpdatePreviewFromContext(
        // preview is a read: it must not persist normalization ids
        await loadSchemaTemplateUpdateContext(templateId, policyId, owner, false, targetTemplateId)
    );
}

function getResolutionMap(options?: ISchemaTemplateUpdateOptions): Map<string, SchemaTemplateUpdateResolutionAction> {
    const result = new Map<string, SchemaTemplateUpdateResolutionAction>();
    for (const resolution of options?.resolutions || []) {
        if (resolution?.conflictId && resolution.action) {
            result.set(resolution.conflictId, resolution.action);
        }
    }
    return result;
}

function validateSchemaTemplateUpdateResolutions(
    preview: ISchemaTemplateUpdatePreview,
    options?: ISchemaTemplateUpdateOptions
): Map<string, SchemaTemplateUpdateResolutionAction> {
    const resolutions = getResolutionMap(options);
    for (const conflict of preview.conflicts) {
        const action = resolutions.get(conflict.id);
        // A conflict with one allowed action needs no answer, but an answer naming a
        // different action is still wrong - a client holding a stale preview must not
        // be able to ask for a removal this conflict has since stopped offering.
        if (action && !conflict.allowedActions.includes(action)) {
            throw new Error(`Schema template update conflict does not allow this resolution: ${conflict.message}`);
        }
        if (conflict.allowedActions.length > 1 && !action) {
            throw new Error(`Schema template update conflict requires resolution: ${conflict.message}`);
        }
    }
    return resolutions;
}

/**
 * "Remove from policy" is a hard delete that runs after the binding is committed, so
 * anything that could make it fail must be caught here, before the update is committed.
 * Re-checks references against the set of removals actually chosen, since the preview
 * only guessed by excluding sibling candidates optimistically.
 */
function validateSchemaTemplateRemovals(
    context: Awaited<ReturnType<typeof loadSchemaTemplateUpdateContext>>,
    preview: ISchemaTemplateUpdatePreview,
    resolutions: Map<string, SchemaTemplateUpdateResolutionAction>
): void {
    const removals: Schema[] = [];
    const removalIds = new Set<string>();
    for (const conflict of preview.conflicts) {
        if (conflict.type !== SchemaTemplateUpdateConflictType.SCHEMA_REMOVED_WITH_POLICY_USAGE) {
            continue;
        }
        if (resolutions.get(conflict.id) !== SchemaTemplateUpdateResolutionAction.REMOVE_FROM_POLICY) {
            continue;
        }
        const schema = conflict.templateSchemaId
            ? context.policySchemaByTemplateId.get(conflict.templateSchemaId)
            : undefined;
        if (!schema) {
            continue;
        }
        removals.push(schema);
        removalIds.add(String(schema.id || (schema as any)?._id || ''));
    }
    if (!removals.length) {
        return;
    }

    for (const schema of removals) {
        if (schema.status !== SchemaStatus.DRAFT && schema.status !== SchemaStatus.ERROR) {
            throw new Error(
                `Schema "${schema.name}" cannot be removed from the policy because it is ${schema.status}. ` +
                'Keep it as a custom schema instead.'
            );
        }
    }

    const survivors = (context.policySchemas || []).filter(
        (item) => !removalIds.has(String(item.id || (item as any)?._id || ''))
    );
    const blocked = findSchemasBlockingDelete(removals, survivors, buildPostUpdateRefsResolver(context));
    const messages: string[] = [];
    for (const schema of removals) {
        const holders = schema.iri ? blocked.get(schema.iri) : undefined;
        if (holders?.length) {
            messages.push(`"${schema.name}" is still used by ${holders.join(', ')}`);
        }
    }
    if (messages.length) {
        throw new Error(
            'These schemas cannot be removed from the policy, keep them as custom schemas instead: ' +
            `${messages.join('; ')}.`
        );
    }
}

function applySchemaDocumentSettings(document: any, name: string, description: string): void {
    if (!document || typeof document !== 'object') {
        return;
    }
    document.title = name;
    document.description = description;
}

function removeFieldEverywhere(document: any, name: string): void {
    for (const container of fieldContainers(document)) {
        if (container.properties) {
            delete container.properties[name];
        }
        if (Array.isArray(container.required)) {
            container.required = container.required.filter((item: string) => item !== name);
        }
    }
}

/**
 * Re-imposes the policy's own state on fields where the user chose "keep my changes". Runs
 * after the document has been replaced by the template's, so it only has to undo the part of
 * the replacement the user declined: put the edited property back, or leave the deleted one out.
 * A field is replaced wherever the fresh document declares it (root or a condition branch), so
 * no condition matching is needed: the template already placed it correctly.
 */
export function applyFieldPolicyResolutions(
    targetDocument: any,
    previousDocument: any,
    previousFields: any[],
    sourceFields: any[],
    templateSchemaId: string,
    conflicts: ISchemaTemplateUpdateConflict[],
    resolutions: Map<string, SchemaTemplateUpdateResolutionAction>
): void {
    for (const conflict of conflicts) {
        const isModified = conflict.type === SchemaTemplateUpdateConflictType.FIELD_MODIFIED_IN_POLICY;
        const isRemoved = conflict.type === SchemaTemplateUpdateConflictType.FIELD_REMOVED_IN_POLICY;
        if (
            (!isModified && !isRemoved) ||
            conflict.templateSchemaId !== templateSchemaId ||
            resolutions.get(conflict.id) !== SchemaTemplateUpdateResolutionAction.KEEP_CUSTOM_CHANGES
        ) {
            continue;
        }
        const nextField = (sourceFields || []).find((field) => String(field?.templateFieldId || '') === conflict.templateFieldId);
        if (!nextField?.name) {
            continue;
        }
        if (isRemoved) {
            removeFieldEverywhere(targetDocument, nextField.name);
            continue;
        }
        const policyField = (previousFields || []).find((field) => String(field?.templateFieldId || '') === conflict.templateFieldId);
        const policyName: string | undefined = policyField?.name;
        const source = policyName
            ? fieldContainers(previousDocument).find((container) => isFieldProperty(container.properties?.[policyName]))
            : undefined;
        if (!source || !policyName) {
            continue;
        }
        const property = source.properties[policyName];
        const wasRequired = Array.isArray(source.required) && source.required.includes(policyName);
        const owners = fieldContainers(targetDocument).filter((container) => isFieldProperty(container.properties?.[nextField.name]));
        for (const owner of owners) {
            if (policyName !== nextField.name) {
                delete owner.properties[nextField.name];
                if (Array.isArray(owner.required)) {
                    owner.required = owner.required.filter((item: string) => item !== nextField.name);
                }
            }
            owner.properties[policyName] = cloneJson(property);
            const required: string[] = (Array.isArray(owner.required) ? owner.required : [])
                .filter((item: string) => item !== policyName);
            if (wasRequired) {
                required.push(policyName);
            }
            if (required.length || Array.isArray(owner.required)) {
                owner.required = required;
            }
        }
    }
}

export function preparePolicySchemaUpdate(
    target: Schema,
    source: Schema,
    templateId: string,
    schemaConfig: any,
    conditionConflicts: ISchemaTemplateUpdateConflict[] = [],
    conditionResolutions: Map<string, SchemaTemplateUpdateResolutionAction> = new Map(),
    previousSnapshotSchema?: ISchemaTemplateSnapshotSchema,
    crossTargetLookups?: ICrossTargetSurvivalLookups
): void {
    const previousDocument = cloneJson(target.document);
    const previousParsed = new InterfaceSchema(target as ISchema, true);
    const sourceParsed = new InterfaceSchema(source as ISchema, true);
    const previousSnapshotConditions = previousSnapshotSchema?.conditions || [];
    const previousSnapshotDocument = buildSnapshotSchemaDocument(previousSnapshotSchema);
    const custom = schemaConfig.customFieldsLocked ? [] : customFieldsFromParsedFields(previousParsed.fields || []);

    const previousConditions = previousParsed.conditions || [];
    const sourceConditions = sourceParsed.conditions || [];
    const placements = analyzeConditionFieldPlacements(previousConditions, sourceConditions, custom);

    // dropFieldNames also excludes the field from the root-properties merge below, so an
    // orphaned condition the user didn't choose to keep is dropped entirely, not left
    // behind as a detached root field.
    const dropFieldNames = new Set<string>();
    const carryOverConditionIndices = new Set<number>();
    const matchedIndexByOldIndex = new Map<number, number>();
    // customFieldsLocked alone does not lock conditions: they only point at fields, so the
    // ones holding cross-schema targets still follow the user's choice. Its custom fields are
    // removed, so a condition keyed on one (no template trigger) cannot be carried over.
    const crossTargetSurvives = createCrossTargetSurvival(previousParsed.fields || [], crossTargetLookups, source.templateSchemaId);
    const removedCustomFieldNames = new Set<string>(
        schemaConfig.customFieldsLocked
            ? customFieldsFromParsedFields(previousParsed.fields || []).map((field) => field.name)
            : []
    );
    if (!schemaConfig.conditionsLocked) {
        const classification = classifyConditionsAgainstSource(previousConditions, sourceConditions);
        for (const index of classification.whollyCustomIndices) {
            if (!schemaConfig.customFieldsLocked) {
                carryOverConditionIndices.add(index);
            }
        }
        // Policy-added targets on a condition the template still has are dropped by customFieldsLocked.
        if (!schemaConfig.customFieldsLocked) {
            for (const [oldIndex, newIndex] of classification.matchedIndexByOldIndex) {
                matchedIndexByOldIndex.set(oldIndex, newIndex);
            }
        }
        const fieldsByConditionIndex = new Map<number, any[]>();
        for (const placement of placements) {
            const list = fieldsByConditionIndex.get(placement.conditionIndex) || [];
            list.push(placement.field);
            fieldsByConditionIndex.set(placement.conditionIndex, list);
        }
        for (const conditionIndex of classification.orphanedIndices) {
            const orphanedFields = fieldsByConditionIndex.get(conditionIndex) || [];
            // A condition orphaned by the update matters here only if it held something
            // policy-authored - custom fields, or a cross-schema target (which has no
            // independent "is this custom" marker of its own, unlike a field).
            const targetPaths = conditionTargetPaths(previousConditions[conditionIndex]);
            const hasLiveCrossTargets = conditionHasCrossTargets(previousDocument, conditionIndex)
                && (!targetPaths.length || targetPaths.some(crossTargetSurvives));
            if (!orphanedFields.length && !hasLiveCrossTargets) {
                continue;
            }
            const signature = SchemaHelper.getConditionTriggerSignature(previousConditions[conditionIndex]) || [];
            const conflict = conditionConflicts.find((item) =>
                item.type === SchemaTemplateUpdateConflictType.CONDITION_REMOVED_WITH_POLICY_USAGE &&
                item.templateFieldId === signature.join(',')
            );
            const action = conflict ? conditionResolutions.get(conflict.id) : undefined;
            if (action === SchemaTemplateUpdateResolutionAction.KEEP_AS_CUSTOM_CONDITION) {
                carryOverConditionIndices.add(conditionIndex);
            } else {
                for (const field of orphanedFields) {
                    dropFieldNames.add(field.name);
                }
            }
        }
    }

    // repeatableLinksLocked: when true, drop everything policy-added unconditionally, mirroring
    // customFieldsLocked for fields - matched/template-provided links already come through via
    // the wholesale document clone below regardless.
    const previousLinks = previousParsed.arrayDependencies || [];
    const sourceLinks = sourceParsed.arrayDependencies || [];
    const carryOverLinkIndices = new Set<number>();
    if (!schemaConfig.repeatableLinksLocked) {
        const linkClassification = classifyArrayDependenciesAgainstSource(
            previousLinks, previousParsed.fields || [], sourceLinks, sourceParsed.fields || [],
            previousSnapshotSchema
                ? { links: previousSnapshotSchema.arrayDependencies || [], fields: previousSnapshotSchema.fields || [] }
                : undefined
        );
        for (const index of linkClassification.whollyCustomIndices) {
            carryOverLinkIndices.add(index);
        }
        for (const index of linkClassification.orphanedIndices) {
            const templateFieldId = arrayDependencyDependentTemplateFieldId(previousParsed.fields || [], previousLinks[index]);
            const conflict = conditionConflicts.find((item) =>
                item.type === SchemaTemplateUpdateConflictType.REPEATABLE_LINK_REMOVED_WITH_POLICY_USAGE &&
                item.templateFieldId === templateFieldId
            );
            const action = conflict ? conditionResolutions.get(conflict.id) : undefined;
            if (action === SchemaTemplateUpdateResolutionAction.KEEP_AS_CUSTOM_LINK) {
                carryOverLinkIndices.add(index);
            }
        }
    }

    const settingsLocked = !!schemaConfig.schemaSettingsLocked;
    const name = settingsLocked ? source.name : target.name;
    const description = settingsLocked ? source.description : target.description;
    const entity = settingsLocked ? source.entity : target.entity;

    target.name = name;
    target.description = description;
    target.entity = entity;
    target.document = cloneJson(source.document);
    applySchemaDocumentSettings(target.document, name, description);
    target.templateId = templateId;
    target.templateSchemaId = source.templateSchemaId;
    target.templateFeatured = !!schemaConfig.featured;
    target.category = SchemaCategory.POLICY;
    target.readonly = false;
    target.system = false;
    target.status = SchemaStatus.DRAFT;
    target.errors = [];

    const survivingCustom = custom.filter((field) => !dropFieldNames.has(field.name));
    mergeCustomFieldsIntoDocument(target.document, previousDocument, survivingCustom);
    applyFieldPolicyResolutions(
        target.document,
        previousDocument,
        previousParsed.fields || [],
        sourceParsed.fields || [],
        source.templateSchemaId,
        conditionConflicts,
        conditionResolutions
    );

    for (const placement of placements) {
        if (dropFieldNames.has(placement.field.name) || carryOverConditionIndices.has(placement.conditionIndex)) {
            continue;
        }
        if (placement.matchedIndex !== -1) {
            restoreConditionBranchMembership(
                target.document,
                previousDocument,
                placement.conditionIndex,
                placement.matchedIndex,
                placement.branch,
                placement.field.name
            );
        }
    }
    // Per matched pair, not per field placement - a policy-added cross-schema target
    // can exist without any custom field alongside it. Snapshot targets are filtered
    // inside restoreConditionCrossTargets so template-removed targets stay removed.
    for (const [oldIndex, newIndex] of matchedIndexByOldIndex) {
        const signature = SchemaHelper.getConditionTriggerSignature(previousConditions[oldIndex]);
        const previousSnapshotConditionIndex = signature
            ? SchemaHelper.findConditionIndexBySignature(previousSnapshotConditions, signature)
            : -1;
        restoreConditionCrossTargets(
            target.document,
            previousDocument,
            oldIndex,
            newIndex,
            previousSnapshotDocument,
            previousSnapshotConditionIndex
        );
    }
    for (const conditionIndex of carryOverConditionIndices) {
        const deadTargetPaths = conditionTargetPaths(previousConditions[conditionIndex])
            .filter((path) => !crossTargetSurvives(path));
        carryOverCustomCondition(target.document, previousDocument, conditionIndex, removedCustomFieldNames, deadTargetPaths);
    }

    if (carryOverLinkIndices.size) {
        const parsedComment = SchemaHelper.parseSchemaComment(target.document.$comment);
        const existingLinks: ISchemaArrayDependency[] = parsedComment.arrayDependencies || [];
        // A carried-over link must still point at fields that exist after the rebuild: custom
        // fields removed by customFieldsLocked / conditionsLocked / a declined condition would
        // otherwise leave a link whose paths resolve to nothing.
        const additionalLinks = Array.from(carryOverLinkIndices)
            .map((index) => previousLinks[index])
            .filter((link) => arrayDependencyFieldsSurviveInDocument(target.document, link));
        target.document.$comment = SchemaHelper.buildSchemaComment(
            parsedComment.term,
            parsedComment['@id'],
            parsedComment.previousVersion,
            [...existingLinks, ...additionalLinks]
        );
    }

    SchemaHelper.setVersion(target, target.version, target.version);
    SchemaHelper.updateIRI(target);
}

async function removePolicySchema(schema: Schema, owner: IOwner): Promise<void> {
    await deleteSchema(schema.id, owner, NewNotifier.empty());
}

async function updateAppliedSchemaTemplate(
    templateId: string,
    policyId: string,
    owner: IOwner,
    logger: PinoLogger,
    options?: ISchemaTemplateUpdateOptions
): Promise<any> {
    const context = await loadSchemaTemplateUpdateContext(templateId, policyId, owner, true, options?.targetTemplateId);
    const preview = buildSchemaTemplateUpdatePreviewFromContext(context);
    const resolutions = validateSchemaTemplateUpdateResolutions(preview, options);
    validateSchemaTemplateRemovals(context, preview, resolutions);
    const nextConfig = normalizeTemplateConfigKeys(context.template.config, context.templateSchemas);
    const previousSnapshot = context.snapshot;
    const schemaMap: Record<string, string> = {};
    const iriMap = new Map<string, string>();
    const changedSchemas: Schema[] = [];

    const templateSchemaById = new Map<string, Schema>();
    for (const schema of context.templateSchemas) {
        templateSchemaById.set(schema.templateSchemaId, schema);
    }

    // In-place edits are persisted before the binding swaps, so originals must be captured up front to
    // support rollback (restore for edits, delete for copies); both best-effort, original error surfaces.
    const originalSchemas = new Map<string, Schema>();
    const createdSchemas: Schema[] = [];
    const pendingRemovals: Schema[] = [];
    let nextSnapshot: Awaited<ReturnType<typeof saveApplySnapshot>> | null = null;
    let result: Policy;
    const rollback = async (): Promise<void> => {
        if (nextSnapshot) {
            try {
                await DatabaseServer.removeSchemaTemplateSnapshot(nextSnapshot);
            } catch (error) {
                await logger?.error?.(error, ['GUARDIAN_SERVICE'], owner?.id);
            }
        }
        for (const created of createdSchemas.reverse()) {
            try {
                await removePolicySchema(created, owner);
            } catch (error) {
                await logger?.error?.(error, ['GUARDIAN_SERVICE'], owner?.id);
            }
        }
        for (const original of originalSchemas.values()) {
            try {
                await DatabaseServer.updateSchema(original.id, original);
            } catch (error) {
                await logger?.error?.(error, ['GUARDIAN_SERVICE'], owner?.id);
            }
        }
    };

    const schemaConfigByTemplateSchemaId = new Map<string, any>();
    for (const [templateSchemaId] of templateSchemaById.entries()) {
        const schemaConfig = getSnapshotSchemaConfig(nextConfig, templateSchemaId);
        schemaConfigByTemplateSchemaId.set(templateSchemaId, schemaConfig);
    }

    const crossTargetLookups = buildCrossTargetSurvivalLookups(context, nextConfig);

    try {
    for (const [templateSchemaId, source] of templateSchemaById.entries()) {
        const target = context.policySchemaByTemplateId.get(templateSchemaId);
        if (target) {
            const targetSourceIri = source.iri;
            // snapshot the row before it is edited, so the edit is undoable
            if (!originalSchemas.has(target.id)) {
                originalSchemas.set(target.id, cloneJson(target));
            }
            preparePolicySchemaUpdate(
                target,
                source,
                context.template.id,
                schemaConfigByTemplateSchemaId.get(templateSchemaId),
                preview.conflicts,
                resolutions,
                previousSnapshot.schemas?.schemas?.[templateSchemaId],
                crossTargetLookups
            );
            SchemaHelper.validateReadOnlyDefaults(target);
            await DatabaseServer.updateSchema(target.id, target);
            schemaMap[templateSchemaId] = target.id;
            if (targetSourceIri && target.iri) {
                iriMap.set(targetSourceIri, target.iri);
            }
            changedSchemas.push(target);
            continue;
        }

        const sourceIri = source.iri;
        const copy = preparePolicySchemaCopy(source, context.policy.topicId, context.template.id);
        const copied = await createSchemaAndArtifacts(
            SchemaCategory.POLICY,
            copy,
            owner,
            NewNotifier.empty()
        );
        schemaMap[templateSchemaId] = copied.id;
        if (sourceIri && copied.iri) {
            iriMap.set(sourceIri, copied.iri);
        }
        createdSchemas.push(copied);
        changedSchemas.push(copied);
    }

    for (const [templateSchemaId, snapshotSchema] of Object.entries(previousSnapshot.schemas?.schemas || {})) {
        if (templateSchemaById.has(templateSchemaId)) {
            continue;
        }
        const policySchema = context.policySchemaByTemplateId.get(templateSchemaId);
        if (!policySchema) {
            continue;
        }
        const conflict = preview.conflicts.find((item) =>
            item.type === SchemaTemplateUpdateConflictType.SCHEMA_REMOVED_WITH_POLICY_USAGE &&
            item.templateSchemaId === templateSchemaId
        );
        const action = conflict ? resolutions.get(conflict.id) : null;
        if (action === SchemaTemplateUpdateResolutionAction.REMOVE_FROM_POLICY) {
            // deleted only past the commit: rollback() restores originalSchemas and
            // drops createdSchemas, and a hard-deleted row is in neither
            pendingRemovals.push(policySchema);
        } else {
            // another in-place edit; capture before detaching the markers
            if (!originalSchemas.has(policySchema.id)) {
                originalSchemas.set(policySchema.id, cloneJson(policySchema));
            }
            policySchema.templateId = '';
            policySchema.templateSchemaId = '';
            SchemaHelper.removeTemplateFieldIds(policySchema.document);
            await DatabaseServer.updateSchema(policySchema.id, policySchema);
            changedSchemas.push(policySchema);
        }
    }

    await updateCopiedSchemaRefs(
        changedSchemas,
        iriMap
    );

    const appliedAt = new Date().toISOString();
    nextSnapshot = await saveApplySnapshot(
        context.template,
        context.policy,
        context.templateSchemas,
        schemaMap,
        appliedAt
    );
    const snapshot = nextSnapshot;

    const updatedBinding = {
        templateId: context.template.id,
        templateName: context.template.name,
        templateVersion: context.template.version,
        templateStatus: context.template.status,
        templateMessageId: context.template.messageId,
        templateStateHash: snapshot.templateStateHash,
        snapshotId: snapshot.id,
        appliedAt: context.binding.appliedAt || appliedAt,
        updatedAt: appliedAt,
        schemaMap
    };
    // Replace in place, at the slot of the binding being updated, not the target template's position -
    // moving it to the end would silently re-point anything reading a fixed position.
    const bindings = context.policy.schemaTemplates || [];
    const index = bindings.findIndex((b) => b.templateId === context.binding.templateId);
    context.policy.schemaTemplates = index < 0
        ? [...bindings, updatedBinding]
        : [...bindings.slice(0, index), updatedBinding, ...bindings.slice(index + 1)];
    result = await DatabaseServer.updatePolicy(context.policy);
    // Old snapshot is only dropped once the new binding is committed, so a failure above still
    // leaves the policy describable by its old snapshot.
    nextSnapshot = null;
    } catch (error) {
        await rollback();
        throw error;
    }

    // Pre-validated above, so a failure here is a race, not the normal case - still surfaced to the caller.
    const deleteErrors: string[] = [];
    for (const policySchema of pendingRemovals) {
        try {
            await removePolicySchema(policySchema, owner);
        } catch (error) {
            deleteErrors.push(`${policySchema?.name || policySchema?.id}: ${error?.message}`);
            await logger.error(
                `Schema template update committed, but removing policy schema ${policySchema?.id} failed: ${error?.message}`,
                ['GUARDIAN_SERVICE']
            );
        }
    }
    try {
        await DatabaseServer.removeSchemaTemplateSnapshot(previousSnapshot);
    } catch (error) {
        await logger.error(
            `Schema template update committed, but removing the superseded snapshot failed: ${error?.message}`,
            ['GUARDIAN_SERVICE']
        );
    }
    if (deleteErrors.length) {
        (result as any).deleteErrors = deleteErrors;
    }
    return result;
}

/**
 * `persist` is false for read paths: normalization backfills missing templateSchemaId /
 * templateFieldId, but a GET must not write those into someone else's schema. The ids
 * are still filled in memory either way, so the response is identical.
 */
async function ensureTemplateSchemaReferences(
    schema: Schema,
    persist: boolean = false
): Promise<void> {
    let changed = false;
    if (!schema.templateSchemaId) {
        schema.templateSchemaId = GenerateUUIDv4();
        changed = true;
    }
    changed = SchemaHelper.ensureTemplateFieldIds(schema.document) || changed;
    if (changed && persist) {
        await DatabaseServer.updateSchema(schema.id, schema);
    }
}

function preparePolicySchemaCopy(
    source: Schema,
    policyTopicId: string,
    templateId: string
): ISchema {
    const copy: any = JSON.parse(JSON.stringify(source));
    delete copy._id;
    delete copy.id;
    delete copy.uuid;
    delete copy.hash;
    delete copy.status;
    delete copy.messageId;
    delete copy.documentURL;
    delete copy.documentFileId;
    delete copy.contextURL;
    delete copy.contextFileId;
    delete copy.contentDocumentFileId;
    delete copy.contentContextFileId;
    delete copy.createDate;
    delete copy.updateDate;
    delete copy.topicCount;
    delete copy.defs;
    delete copy.errors;

    copy.uuid = GenerateUUIDv4();
    copy.contextURL = `schema:${copy.uuid}`;
    copy.topicId = policyTopicId;
    copy.category = SchemaCategory.POLICY;
    copy.templateId = templateId;
    copy.templateSchemaId = source.templateSchemaId;
    copy.readonly = false;
    copy.system = false;
    return copy;
}

/** Paths of the `if` rows that read a repeatable sub-schema without a comparator, entry by entry. */
function entryByEntryPaths(node: any, fields: SchemaField[], path: string[] = []): string[][] {
    const parts = [node?.allOf, node?.anyOf].flatMap((list) => Array.isArray(list) ? list : []);
    return [node, ...parts].flatMap((part) =>
        Object.entries<any>(part?.properties || {}).flatMap(([name, rule]) => {
            const field = fields.find((item) => item.name === name && item.isRef);
            if (!field || !rule?.properties) {
                return [];
            }
            const names = Object.keys(rule.properties);
            return field.isArray
                ? names.map((child) => [...path, name, child])
                : entryByEntryPaths(rule, field.fields || [], [...path, name]);
        })
    );
}

/** Moves the constraints a cross-schema target holds under `items` onto the wrapper itself. */
function unwrapCrossTargetItems(wrapper: any): any {
    if (!isCrossTargetWrapper(wrapper)) {
        return wrapper;
    }
    const { items, ...result } = wrapper;
    if (result.properties) {
        result.properties = unwrapCrossTargets(result.properties);
    }
    mergeCrossTargetWrapper(result, unwrapCrossTargetItems(items));
    return result;
}

function unwrapCrossTargets(properties: Record<string, any>): Record<string, any> {
    return Object.fromEntries(Object.entries(properties).map(([name, value]) => [name, unwrapCrossTargetItems(value)]));
}

/**
 * Drops, in memory, the stale comparators of the schemas that hold repeatable links. A condition
 * that loses a comparator is rebuilt, the way a save in the editor does. Any other condition stays
 * as it is stored, because a rebuild drops the rows and targets whose field is missing. Only the
 * shape of its targets is aligned: an update can merge targets the policy added in the shape of
 * the old comparator into a condition that is already clean.
 * Conditions are read against the group's current sub-schemas, because the `$defs` copies inside
 * the documents can be older.
 */
function resetStaleSchemaComparators(schemas: Schema[]): void {
    const withoutDefs = ({ $defs, ...document }: any): any => document;
    const readComparators = ({ ifCondition }: SchemaCondition) =>
        SchemaHelper.getConditionTriggerPredicates(ifCondition).map((predicate) => predicate.comparator);
    const group = schemas.filter((schema) => schema.document);
    const documents = Object.fromEntries(group.map((schema) => [schema.iri, withoutDefs(schema.document)]));
    const linked = group.filter(({ document }) =>
        Array.isArray(document.allOf) && document.allOf.length && SchemaHelper.parseSchemaComment(document.$comment).arrayDependencies?.length
    );
    for (const schema of linked) {
        const parsed = new InterfaceSchema(schema as ISchema);
        parsed.setDocument({ ...schema.document, $defs: { ...schema.document.$defs, ...documents } }, true);
        const stored = parsed.conditions.map(readComparators);
        SchemaHelper.resetStaleComparators(parsed);
        let index = 0;
        const nodes = schema.document.allOf.flatMap((node: any) => {
            if (!node?.if) {
                return [node];
            }
            const comparators = stored[index];
            const condition = parsed.conditions[index++];
            if (readComparators(condition).some((comparator, row) => comparator !== comparators[row])) {
                return SchemaHelper.buildDocument(parsed, parsed.fields, [condition], true).allOf || [];
            }
            const isLinked = entryByEntryPaths(node.if, parsed.fields).some((fieldPath) =>
                SchemaHelper.getPredicateArrayContext(parsed, condition, { field: null, fieldValue: null, fieldPath }).linked
            );
            if (!isLinked) {
                return [node];
            }
            const aligned = { ...node };
            for (const branch of ['then', 'else']) {
                if (node[branch]?.properties) {
                    aligned[branch] = { ...node[branch], properties: unwrapCrossTargets(node[branch].properties) };
                }
            }
            return [aligned];
        });
        schema.document.allOf = nodes.length ? nodes : undefined;
    }
    for (const { iri, document } of linked) {
        for (const schema of group) {
            if (schema.document.$defs?.[iri]) {
                schema.document.$defs[iri] = cloneJson(withoutDefs(document));
            }
        }
    }
}

async function updateCopiedSchemaRefs(
    copiedSchemas: Schema[],
    iriMap: Map<string, string>
): Promise<void> {
    const schemas = copiedSchemas.filter((schema) => schema.document);
    for (const schema of schemas) {
        let document = JSON.stringify(schema.document);
        for (const [oldIri, newIri] of iriMap.entries()) {
            document = document.replaceAll(oldIri.substring(1), newIri.substring(1));
        }
        schema.document = JSON.parse(document);
    }
    resetStaleSchemaComparators(schemas);
    for (const schema of schemas) {
        await DatabaseServer.updateSchema(schema.id, schema);
        await updateSchemaDefs(schema.iri);
    }
}

async function applySchemaTemplate(
    templateId: string,
    policyId: string,
    owner: IOwner,
    logger: PinoLogger
): Promise<any> {
    const template = await DatabaseServer.getSchemaTemplateById(templateId);
    if (!template || (template.status !== ModuleStatus.PUBLISHED && template.owner !== owner.owner)) {
        throw new Error('Invalid schema template');
    }
    if (!template.topicId) {
        throw new Error('Schema template has no topic');
    }

    const policy = await DatabaseServer.getPolicyById(policyId);
    if (!policy || policy.owner !== owner.owner) {
        throw new Error('Invalid policy');
    }
    if (policy.status !== PolicyStatus.DRAFT) {
        throw new Error('Policy is not in draft status');
    }
    if (!policy.topicId) {
        throw new Error('Policy has no topic');
    }
    if (policyUsesTemplate(policy, template.id)) {
        throw new Error('Schema template already applied to policy');
    }

    const templateSchemas = await DatabaseServer.getSchemas({
        topicId: template.topicId,
        category: SchemaCategory.TEMPLATE,
        templateId: template.id
    });
    if (!templateSchemas.length) {
        throw new Error('Schema template has no schemas');
    }

    for (const schema of templateSchemas as Schema[]) {
        await ensureTemplateSchemaReferences(schema, true);
    }
    resetStaleSchemaComparators(templateSchemas as Schema[]);

    const schemaMap: Record<string, string> = {};
    const iriMap = new Map<string, string>();
    const copiedSchemas: Schema[] = [];

    // Copies persist one at a time and the binding is written last, so a mid-way throw is rolled back
    // rather than left with schemas carrying template markers but no binding. Best-effort; original error surfaces.
    let snapshot: Awaited<ReturnType<typeof saveApplySnapshot>> | null = null;
    const rollback = async (): Promise<void> => {
        if (snapshot) {
            try {
                await DatabaseServer.removeSchemaTemplateSnapshot(snapshot);
            } catch (error) {
                await logger?.error?.(error, ['GUARDIAN_SERVICE'], owner?.id);
            }
        }
        for (const copied of copiedSchemas.reverse()) {
            try {
                await removePolicySchema(copied, owner);
            } catch (error) {
                await logger?.error?.(error, ['GUARDIAN_SERVICE'], owner?.id);
            }
        }
    };

    try {
        for (const schema of templateSchemas as Schema[]) {
            const sourceIri = schema.iri;
            const copy = preparePolicySchemaCopy(schema, policy.topicId, template.id);
            const copied = await createSchemaAndArtifacts(
                SchemaCategory.POLICY,
                copy,
                owner,
                NewNotifier.empty()
            );
            schemaMap[schema.templateSchemaId] = copied.id;
            if (sourceIri && copied.iri) {
                iriMap.set(sourceIri, copied.iri);
            }
            copiedSchemas.push(copied);
        }

        await updateCopiedSchemaRefs(copiedSchemas, iriMap);

        const appliedAt = new Date().toISOString();
        snapshot = await saveApplySnapshot(
            template,
            policy,
            templateSchemas as Schema[],
            schemaMap,
            appliedAt
        );

        const newBinding = {
            templateId: template.id,
            templateName: template.name,
            templateVersion: template.version,
            templateStatus: template.status,
            templateMessageId: template.messageId,
            templateStateHash: snapshot.templateStateHash,
            snapshotId: snapshot.id,
            appliedAt,
            schemaMap
        };
        policy.schemaTemplates = [...(policy.schemaTemplates || []), newBinding];
        return await DatabaseServer.updatePolicy(policy);
    } catch (error) {
        await rollback();
        throw error;
    }
}

/**
 * Drop a policy's template snapshot (and its GridFS payloads, via @AfterDelete)
 * when the policy goes away. Best-effort: the caller is already deleting the
 * policy, so a failed cleanup must not fail the delete.
 */
export async function removePolicySchemaTemplateSnapshot(
    policy: Policy | null | undefined,
    logger?: PinoLogger
): Promise<void> {
    const snapshotIds = ((policy as any)?.schemaTemplates || [])
        .map((binding: any) => binding?.snapshotId)
        .filter((snapshotId: any) => !!snapshotId);
    await Promise.all(snapshotIds.map(async (snapshotId: any) => {
        try {
            const snapshot = await DatabaseServer.getSchemaTemplateSnapshotById(snapshotId);
            if (snapshot) {
                await DatabaseServer.removeSchemaTemplateSnapshot(snapshot);
            }
        } catch (error) {
            await logger?.error(error, ['GUARDIAN_SERVICE']);
        }
    }));
}

/**
 * Which of the schemas about to be deleted are still pointed at from outside the set.
 * Deleting one of those would leave the referencing schema with a $ref to nothing,
 * so the reference wins and the copy is kept.
 *
 * @returns iri -> names of the schemas still referencing it
 */
function findSchemasBlockingDelete(
    schemasToDelete: Schema[],
    otherSchemas: Schema[],
    refsOf: (schema: Schema) => Set<string> = getSchemaReferenceIris
): Map<string, string[]> {
    const blocked = new Map<string, string[]>();
    const byIri = new Map<string, Schema>();
    for (const schema of schemasToDelete) {
        if (schema.iri) {
            byIri.set(schema.iri, schema);
        }
    }
    if (!byIri.size) {
        return blocked;
    }

    // Keeping a copy keeps everything it points at too, otherwise the dangling $ref
    // just moves one level down, so this walks outwards until nothing new is kept.
    let holders: Schema[] = otherSchemas;
    while (holders.length) {
        const keptThisRound: Schema[] = [];
        for (const holder of holders) {
            const holderName = holder.name || holder.iri;
            for (const iri of refsOf(holder)) {
                const target = byIri.get(iri);
                if (!target) {
                    continue;
                }
                const names = blocked.get(iri);
                if (names) {
                    if (!names.includes(holderName)) {
                        names.push(holderName);
                    }
                } else {
                    blocked.set(iri, [holderName]);
                    keptThisRound.push(target);
                }
            }
        }
        holders = keptThisRound;
    }
    return blocked;
}

/**
 * References a schema will still hold *after* the update, not its current ones, so a
 * removal that only looks stranded pre-update isn't blocked forever. Combines the
 * incoming template document with the merged-back custom fields, since
 * `preparePolicySchemaUpdate` doesn't replace the document wholesale; a schema with no
 * incoming counterpart keeps its current document.
 */
function buildPostUpdateRefsResolver(
    context: Awaited<ReturnType<typeof loadSchemaTemplateUpdateContext>>
): (schema: Schema) => Set<string> {
    const policyIriByTemplateIri = new Map<string, string>();
    const incomingByPolicySchemaId = new Map<string, Schema>();
    for (const templateSchema of (context.templateSchemas || []) as Schema[]) {
        const policyCopy = context.policySchemaByTemplateId.get(templateSchema.templateSchemaId);
        if (!policyCopy) {
            continue;
        }
        if (templateSchema.iri && policyCopy.iri) {
            policyIriByTemplateIri.set(templateSchema.iri, policyCopy.iri);
        }
        incomingByPolicySchemaId.set(String(policyCopy.id || (policyCopy as any)?._id || ''), templateSchema);
    }
    const customFieldRefs = (schema: Schema): string[] => {
        try {
            return getRuntimeCustomFields(schema)
                .filter((field: any) => field?.isRef && field?.type)
                .map((field: any) => String(field.type));
        } catch {
            return [];
        }
    };
    return (schema: Schema): Set<string> => {
        const incoming = incomingByPolicySchemaId.get(String(schema.id || (schema as any)?._id || ''));
        if (!incoming) {
            return getSchemaReferenceIris(schema);
        }
        const refs = new Set<string>();
        for (const iri of getSchemaReferenceIris(incoming)) {
            refs.add(policyIriByTemplateIri.get(iri) ?? iri);
        }
        for (const iri of customFieldRefs(schema)) {
            refs.add(iri);
        }
        return refs;
    };
}

interface ISchemaTemplateDetachPlan {
    policy: Policy;
    binding: IPolicySchemaTemplateBinding;
    boundSchemas: Schema[];
    undeletable: Map<string, SchemaStatus>;
    blockedByIri: Map<string, string[]>;
}

/**
 * Everything detach needs to know before it changes anything: which schemas the binding
 * owns and which of them another schema still points at. The preview endpoint runs the
 * same function, so what the user is warned about is what actually happens.
 */
async function buildSchemaTemplateDetachPlan(
    policyId: string,
    owner: IOwner,
    templateId: string
): Promise<ISchemaTemplateDetachPlan> {
    // A policy can hold several bindings, so an unnamed detach is ambiguous.
    // Guessing here would silently detach somebody else's template.
    if (!templateId) {
        throw new Error('Schema template id is required');
    }
    const policy = await DatabaseServer.getPolicyById(policyId);
    if (!policy || policy.owner !== owner.owner) {
        throw new Error('Invalid policy');
    }
    if (policy.status !== PolicyStatus.DRAFT) {
        throw new Error('Policy is not in draft status');
    }
    if (!policy.topicId) {
        throw new Error('Policy has no topic');
    }
    const binding = findSchemaTemplateBinding(policy, templateId);
    if (!binding?.templateId) {
        throw new Error('Schema template is not applied to policy');
    }

    const schemaIds = new Set(Object.values(binding.schemaMap || {}).filter(id => !!id).map(id => String(id)));
    const schemas = await DatabaseServer.getSchemas({
        topicId: policy.topicId,
        category: SchemaCategory.POLICY
    });

    const boundSchemas: Schema[] = [];
    const otherSchemas: Schema[] = [];
    for (const schema of schemas as Schema[]) {
        const schemaId = String(schema.id || (schema as any)?._id || '');
        const isBoundSchema = schemaIds.has(schemaId) || schema.templateId === binding.templateId;
        if (isBoundSchema) {
            boundSchemas.push(schema);
        } else {
            otherSchemas.push(schema);
        }
    }

    // Status is resolved before the reference closure: a copy `deleteSchema` will refuse (e.g. published)
    // must count as a survivor, or its dependents get deleted first and leave it pointing at nothing.
    const undeletable = new Map<string, SchemaStatus>();
    const deletable: Schema[] = [];
    for (const schema of boundSchemas) {
        if (schema.status === SchemaStatus.DRAFT || schema.status === SchemaStatus.ERROR) {
            deletable.push(schema);
        } else {
            undeletable.set(String(schema.id || (schema as any)?._id || ''), schema.status);
            otherSchemas.push(schema);
        }
    }

    // A policy schema outside the binding may hold a sub-schema field pointing at one of
    // the copies. Deleting that copy would leave the pointer dangling, so the blocked
    // copies are detached like the rest and simply not deleted.
    return {
        policy,
        binding,
        boundSchemas,
        undeletable,
        blockedByIri: findSchemasBlockingDelete(deletable, otherSchemas)
    };
}

/**
 * What a detach would do, without doing it.
 */
async function previewSchemaTemplateDetach(
    policyId: string,
    owner: IOwner,
    templateId: string
): Promise<ISchemaTemplateDetachPreview> {
    const { boundSchemas, undeletable, blockedByIri } =
        await buildSchemaTemplateDetachPlan(policyId, owner, templateId);
    const deletable: string[] = [];
    const blocked: ISchemaTemplateDetachBlockedSchema[] = [];
    for (const schema of boundSchemas) {
        const schemaName = schema.name || schema.iri || String(schema.id);
        const status = undeletable.get(String(schema.id || (schema as any)?._id || ''));
        if (status) {
            blocked.push({ name: schemaName, usedBy: [], status });
            continue;
        }
        const usedBy = schema.iri ? blockedByIri.get(schema.iri) : undefined;
        if (usedBy?.length) {
            blocked.push({ name: schemaName, usedBy: [...usedBy] });
        } else {
            deletable.push(schemaName);
        }
    }
    return { deletable, blocked };
}

async function detachSchemaTemplate(
    policyId: string,
    owner: IOwner,
    templateId: string,
    deleteSchemas: boolean = false
): Promise<any> {
    const { policy, binding, boundSchemas, undeletable, blockedByIri } =
        await buildSchemaTemplateDetachPlan(policyId, owner, templateId);

    let detachedSchemas = 0;
    let deletedSchemas = 0;
    const deleteErrors: string[] = [];

    for (const schema of boundSchemas) {
        const schemaId = String(schema.id || (schema as any)?._id || '');
        const schemaName = schema.name || schemaId;
        schema.templateId = '';
        schema.templateSchemaId = '';
        SchemaHelper.removeTemplateFieldIds(schema.document);
        await DatabaseServer.updateSchema(schema.id, schema);
        detachedSchemas++;

        if (!deleteSchemas) {
            continue;
        }

        const blockedStatus = undeletable.get(schemaId);
        if (blockedStatus) {
            deleteErrors.push(`${schemaName}: kept, cannot be deleted while it is ${blockedStatus}`);
            continue;
        }

        const blockingNames = schema.iri ? blockedByIri.get(schema.iri) : undefined;
        if (blockingNames?.length) {
            deleteErrors.push(`${schemaName}: kept, still used by ${blockingNames.join(', ')}`);
            continue;
        }

        // Detach must always succeed even if some schemas cannot be deleted (e.g. already
        // published), so a delete failure here is reported back, not thrown.
        try {
            await deleteSchema(schema.id, owner, NewNotifier.empty());
            deletedSchemas++;
        } catch (error) {
            deleteErrors.push(`${schemaName}: ${error.message}`);
        }
    }

    if (binding.snapshotId) {
        const snapshot = await DatabaseServer.getSchemaTemplateSnapshotById(binding.snapshotId);
        if (snapshot) {
            await DatabaseServer.removeSchemaTemplateSnapshot(snapshot);
        }
    }

    policy.schemaTemplates = (policy.schemaTemplates || []).filter((b) => b.templateId !== binding.templateId);
    await DatabaseServer.updatePolicy(policy);
    return {
        policyId: policy.id,
        templateId: binding.templateId,
        detachedSchemas,
        deletedSchemas,
        deleteErrors
    };
}

/**
 * The applied template as the schema editor needs it: binding facts first, since
 * they are the state the policy was applied against, with the live template only
 * filling in what the binding does not carry.
 */
async function describeAppliedSchemaTemplate(
    binding: IPolicySchemaTemplateBinding,
    owner: IOwner
): Promise<any> {
    const template = await DatabaseServer.getSchemaTemplateById(binding.templateId);
    let config: ISchemaTemplateConfig | null | undefined;
    if (binding.snapshotId) {
        const snapshot = await DatabaseServer.getSchemaTemplateSnapshotById(binding.snapshotId);
        config = snapshot?.config;
    }
    if (!config) {
        config = template?.config;
    }

    return {
        id: binding.templateId,
        _id: binding.templateId,
        uuid: template?.uuid,
        name: binding.templateName || template?.name,
        description: template?.description,
        owner: template?.owner || owner.owner,
        creator: template?.creator,
        status: binding.templateStatus || template?.status,
        version: binding.templateVersion || template?.version,
        topicId: template?.topicId,
        messageId: binding.templateMessageId || template?.messageId,
        config: config || { schemas: {} },
        snapshotId: binding.snapshotId,
        templateStateHash: binding.templateStateHash,
        appliedAt: binding.appliedAt
    };
}

/**
 * One entry per applied template. The editor resolves a schema's locks by matching
 * its own templateId against this list, so it needs all of them, not just the first.
 */
async function getAppliedSchemaTemplateByPolicyTopic(
    topicId: string,
    owner: IOwner
): Promise<any[]> {
    const policy = await DatabaseServer.getPolicy({ topicId });
    if (!policy || policy.owner !== owner.owner) {
        throw new Error('Invalid policy');
    }

    const bindings = (policy.schemaTemplates || []).filter((binding) => !!binding?.templateId);
    return Promise.all(bindings.map((binding) => describeAppliedSchemaTemplate(binding, owner)));
}

/**
 * Connect to the message broker methods of working with schema templates.
 */
export async function schemaTemplatesAPI(logger: PinoLogger): Promise<void> {
    ApiResponse(MessageAPI.CREATE_SCHEMA_TEMPLATE,
        async (msg: {
            template: ISchemaTemplate,
            owner: IOwner
        }) => {
            try {
                const { template, owner } = msg;
                const item = await createSchemaTemplate(template, owner, logger);
                return new MessageResponse(item);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.CREATE_SCHEMA_TEMPLATE_VERSION,
        async (msg: {
            id: string,
            owner: IOwner,
            task: any
        }) => {
            const { id, owner, task } = msg;
            try {
                const notifier = await NewNotifier.create(task);
                RunFunctionAsync(async () => {
                    const result = await createSchemaTemplateVersion(id, owner, logger, notifier);
                    notifier.result(result);
                }, async (error) => {
                    await logger.error(error, ['GUARDIAN_SERVICE'], owner?.id);
                    notifier.fail(error);
                });
                return new MessageResponse(task);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.GET_SCHEMA_TEMPLATES,
        async (msg: {
            filters: any,
            owner: IOwner
        }) => {
            try {
                const { filters, owner } = msg;
                const pageSize = parseInt(filters?.pageSize, 10);
                const pageIndex = parseInt(filters?.pageIndex, 10);
                const options: any = {
                    orderBy: { createDate: 'DESC' },
                    fields: [
                        'id',
                        'uuid',
                        'name',
                        'description',
                        'owner',
                        'creator',
                        'status',
                        'version',
                        'previousVersion',
                        'topicId',
                        'messageId'
                    ]
                };
                if (Number.isInteger(pageSize) && Number.isInteger(pageIndex)) {
                    options.limit = pageSize;
                    options.offset = pageIndex * pageSize;
                } else {
                    options.limit = 100;
                }

                const search = String(filters?.search || '').trim();
                const clauses: any[] = [{
                    $or: [
                        { owner: owner.owner },
                        { status: ModuleStatus.PUBLISHED }
                    ]
                }];
                if (search) {
                    clauses.push({ name: { $re: new RegExp(escapeRegExp(search), 'i') } });
                }
                // Excluded here, not by the caller, so pagination counts still match what's rendered.
                const excludeIds = (Array.isArray(filters?.excludeIds)
                    ? filters.excludeIds
                    : String(filters?.excludeIds || '').split(','))
                    .map((id: any) => String(id || '').trim())
                    .filter((id: string) => !!id);
                if (excludeIds.length) {
                    clauses.push({ id: { $nin: excludeIds } });
                }
                const templateFilter: any = clauses.length > 1 ? { $and: clauses } : clauses[0];

                const [items, count] = await DatabaseServer.getSchemaTemplatesAndCount({
                    ...templateFilter
                }, options);

                return new MessageResponse({
                    items: await addSchemaCounts(items, owner),
                    count
                });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.GET_SCHEMA_TEMPLATE,
        async (msg: {
            id: string,
            owner: IOwner
        }) => {
            try {
                const { id, owner } = msg;
                const template = await DatabaseServer.getSchemaTemplateById(id);
                if (!template) {
                    throw new Error('Invalid schema template');
                }
                if (template.status !== ModuleStatus.PUBLISHED && template.owner !== owner.owner) {
                    throw new Error('Invalid schema template');
                }
                // a read must not write: see ensureTemplateSchemaReferences
                await normalizeSchemaTemplateConfig(template, false);
                return new MessageResponse(template);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.GET_APPLIED_SCHEMA_TEMPLATE,
        async (msg: {
            topicId: string,
            owner: IOwner
        }) => {
            try {
                const { topicId, owner } = msg;
                const result = await getAppliedSchemaTemplateByPolicyTopic(topicId, owner);
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.CHECK_SCHEMA_TEMPLATE,
        async (msg: {
            messageId: string,
            owner: IOwner
        }) => {
            try {
                const { messageId, owner } = msg;
                if (!messageId) {
                    return new MessageResponse({ status: 'not-found' });
                }
                const template = await DatabaseServer.getSchemaTemplate({
                    messageId,
                    status: ModuleStatus.PUBLISHED
                });
                if (template) {
                    return new MessageResponse({
                        status: 'local',
                        template: {
                            id: template.id,
                            name: template.name,
                            version: template.version,
                            messageId: template.messageId,
                            status: template.status
                        }
                    });
                }
                const preview = await prepareTemplatePreviewMessage(messageId, owner);
                return new MessageResponse({
                    status: 'network',
                    template: {
                        name: preview?.template?.name,
                        version: preview?.template?.version,
                        messageId,
                        topicId: preview?.templateTopicId
                    }
                });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageResponse({ status: 'not-found' });
            }
        });

    ApiResponse(MessageAPI.SCHEMA_TEMPLATE_EXPORT_FILE,
        async (msg: {
            id: string,
            owner: IOwner
        }) => {
            try {
                const { id, owner } = msg;
                if (!id || !owner) {
                    return new MessageError('Invalid schema template parameter');
                }
                const template = await DatabaseServer.getSchemaTemplateById(id);
                if (!template) {
                    throw new Error('Invalid schema template');
                }
                if (template.status !== ModuleStatus.PUBLISHED && template.owner !== owner.owner) {
                    throw new Error('Invalid schema template');
                }
                if (template.status === ModuleStatus.PUBLISHED && template.contentFileId) {
                    const buffer = await DatabaseServer.loadFile(template.contentFileId);
                    return new BinaryMessageResponse(Uint8Array.from(buffer).buffer);
                }

                // export is a read too
                await normalizeSchemaTemplateConfig(template, false);
                const zip = await SchemaTemplateImportExport.generate(template);
                const file = await zip.generateAsync({
                    type: 'arraybuffer',
                    compression: 'DEFLATE',
                    compressionOptions: {
                        level: 3
                    },
                    platform: 'UNIX'
                });
                return new BinaryMessageResponse(file);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.SCHEMA_TEMPLATE_EXPORT_MESSAGE,
        async (msg: {
            id: string,
            owner: IOwner
        }) => {
            try {
                const { id, owner } = msg;
                const template = await DatabaseServer.getSchemaTemplateById(id);
                if (!template) {
                    throw new Error('Invalid schema template');
                }
                if (template.status !== ModuleStatus.PUBLISHED && template.owner !== owner.owner) {
                    throw new Error('Invalid schema template');
                }
                return new MessageResponse({
                    id: template.id,
                    uuid: template.uuid,
                    name: template.name,
                    description: template.description,
                    messageId: template.messageId,
                    owner: template.owner,
                    version: template.version
                });
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.SCHEMA_TEMPLATE_IMPORT_FILE_PREVIEW,
        async (msg: {
            zip: any,
            owner: IOwner
        }) => {
            try {
                const { zip } = msg;
                if (!zip) {
                    throw new Error('file in body is empty');
                }
                const preview = await SchemaTemplateImportExport.parseZipFile(Buffer.from(zip.data));
                return new MessageResponse(preview);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.SCHEMA_TEMPLATE_IMPORT_MESSAGE_PREVIEW,
        async (msg: {
            messageId: string,
            owner: IOwner
        }) => {
            try {
                const { messageId, owner } = msg;
                const preview = await prepareTemplatePreviewMessage(messageId, owner);
                return new MessageResponse(preview);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.SCHEMA_TEMPLATE_IMPORT_FILE_ASYNC,
        async (msg: {
            zip: any,
            owner: IOwner,
            task: any
        }) => {
            const { zip, owner, task } = msg;
            const notifier = await NewNotifier.create(task);
            RunFunctionAsync(async () => {
                if (!zip) {
                    throw new Error('file in body is empty');
                }
                const preview = await SchemaTemplateImportExport.parseZipFile(Buffer.from(zip.data));
                const template = await importSchemaTemplateByComponents(preview, owner, logger, notifier);
                notifier.result({
                    templateId: template.id,
                    errors: []
                });
            }, async (error) => {
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    ApiResponse(MessageAPI.SCHEMA_TEMPLATE_IMPORT_MESSAGE_ASYNC,
        async (msg: {
            messageId: string,
            owner: IOwner,
            task: any
        }) => {
            const { messageId, owner, task } = msg;
            const notifier = await NewNotifier.create(task);
            RunFunctionAsync(async () => {
                const preview = await prepareTemplatePreviewMessage(messageId, owner);
                const template = await importSchemaTemplateByComponents(preview, owner, logger, notifier);
                notifier.result({
                    templateId: template.id,
                    errors: []
                });
            }, async (error) => {
                notifier.fail(error);
            });
            return new MessageResponse(task);
        });

    ApiResponse(MessageAPI.UPDATE_SCHEMA_TEMPLATE,
        async (msg: {
            id: string,
            template: ISchemaTemplate,
            owner: IOwner
        }) => {
            try {
                const { id, template, owner } = msg;
                const item = await DatabaseServer.getSchemaTemplateById(id);
                ensureEditable(item, owner);

                item.name = template.name;
                item.description = template.description;
                item.config = template.config || {};

                const result = await DatabaseServer.updateSchemaTemplate(item);
                await syncTemplateSchemasFeatured(result);
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.DELETE_SCHEMA_TEMPLATE,
        async (msg: {
            id: string,
            owner: IOwner
        }) => {
            try {
                const { id, owner } = msg;
                const template = await DatabaseServer.getSchemaTemplateById(id);
                ensureEditable(template, owner);
                const usedByPolicies = await getPoliciesUsingSchemaTemplate(template, owner.owner);
                if (usedByPolicies.length) {
                    const policyNames = usedByPolicies
                        .map((policy) => policy.name || policy.id)
                        .filter((name) => !!name);
                    const shownPolicies = policyNames.slice(0, 5).join(', ');
                    const hiddenCount = policyNames.length > 5 ? ` and ${policyNames.length - 5} more` : '';
                    throw new Error(
                        `Schema template is used by policies and cannot be deleted. ` +
                        `Detach it from policies first${shownPolicies ? `: ${shownPolicies}${hiddenCount}` : ''}.`
                    );
                }

                if (template.topicId) {
                    const schemas = await DatabaseServer.getSchemas({
                        topicId: template.topicId,
                        category: SchemaCategory.TEMPLATE,
                        templateId: template.id,
                        readonly: false
                    });
                    /*
                     * ensureEditable only blocks a PUBLISHED template, so a PUBLISH_ERROR one is
                     * deletable while its schemas may already be published - and those would be left
                     * with no template to resolve against.
                     */
                    const publishedSchemas = (schemas as Schema[])
                        .filter((schema) => schema.status === SchemaStatus.PUBLISHED);
                    if (publishedSchemas.length) {
                        const names = publishedSchemas
                            .map((schema) => schema.name || schema.iri || schema.id)
                            .filter((name) => !!name);
                        const shown = names.slice(0, 5).join(', ');
                        const hidden = names.length > 5 ? ` and ${names.length - 5} more` : '';
                        throw new Error(
                            `Schema template has published schemas and cannot be deleted` +
                            `${shown ? `: ${shown}${hidden}` : ''}. ` +
                            `They were published by an earlier attempt; retry the publish to finish it.`
                        );
                    }

                    for (const schema of schemas as Schema[]) {
                        if (schema.status === SchemaStatus.DRAFT || schema.status === SchemaStatus.ERROR) {
                            await deleteSchema(schema.id, owner, NewNotifier.empty());
                        }
                    }
                }

                await DatabaseServer.removeSchemaTemplate(template);
                return new MessageResponse(true);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.PUBLISH_SCHEMA_TEMPLATE,
        async (msg: {
            id: string,
            owner: IOwner,
            body: { templateVersion: string }
        }) => {
            try {
                const { id, owner, body } = msg;
                if (!body || !body.templateVersion) {
                    throw new Error('Schema template version in body is empty');
                }
                const result = await publishSchemaTemplate(
                    id,
                    body.templateVersion,
                    owner,
                    NewNotifier.empty(),
                    logger
                );
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.PUBLISH_SCHEMA_TEMPLATE_ASYNC,
        async (msg: {
            id: string,
            owner: IOwner,
            body: { templateVersion: string },
            task: any
        }) => {
            const { id, owner, body, task } = msg;
            try {
                const notifier = await NewNotifier.create(task);
                RunFunctionAsync(async () => {
                    if (!body || !body.templateVersion) {
                        throw new Error('Schema template version in body is empty');
                    }
                    const result = await publishSchemaTemplate(
                        id,
                        body.templateVersion,
                        owner,
                        notifier,
                        logger
                    );
                    notifier.result(result);
                }, async (error) => {
                    await logger.error(error, ['GUARDIAN_SERVICE'], owner?.id);
                    notifier.fail(error);
                });
                return new MessageResponse(task);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.APPLY_SCHEMA_TEMPLATE,
        async (msg: {
            templateId: string,
            policyId: string,
            owner: IOwner
        }) => {
            try {
                const { templateId, policyId, owner } = msg;
                const result = await withPolicyTemplateLock(policyId, () =>
                    applySchemaTemplate(templateId, policyId, owner, logger));
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.PREVIEW_SCHEMA_TEMPLATE_DETACH,
        async (msg: {
            templateId: string,
            policyId: string,
            owner: IOwner
        }) => {
            try {
                const { templateId, policyId, owner } = msg;
                const result = await previewSchemaTemplateDetach(policyId, owner, templateId);
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.PREVIEW_SCHEMA_TEMPLATE_UPDATE,
        async (msg: {
            templateId: string,
            policyId: string,
            owner: IOwner,
            targetTemplateId?: string
        }) => {
            try {
                const { templateId, policyId, owner, targetTemplateId } = msg;
                const result = await previewSchemaTemplateUpdate(templateId, policyId, owner, targetTemplateId);
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.UPDATE_APPLIED_SCHEMA_TEMPLATE,
        async (msg: {
            templateId: string,
            policyId: string,
            owner: IOwner,
            options?: ISchemaTemplateUpdateOptions
        }) => {
            try {
                const { templateId, policyId, owner, options } = msg;
                const result = await withPolicyTemplateLock(policyId, () =>
                    updateAppliedSchemaTemplate(templateId, policyId, owner, logger, options));
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });

    ApiResponse(MessageAPI.DETACH_SCHEMA_TEMPLATE,
        async (msg: {
            policyId: string,
            templateId: string,
            owner: IOwner,
            deleteSchemas?: boolean
        }) => {
            try {
                const { policyId, templateId, owner, deleteSchemas } = msg;
                const result = await withPolicyTemplateLock(policyId, () =>
                    detachSchemaTemplate(policyId, owner, templateId, deleteSchemas));
                return new MessageResponse(result);
            } catch (error) {
                await logger.error(error, ['GUARDIAN_SERVICE'], msg?.owner?.id);
                return new MessageError(error);
            }
        });
}
