import {
    ConfigType,
    EntityStatus,
    GenerateUUIDv4,
    IFormula,
    IOwner,
    IRootConfig,
    PolicyTestStatus,
    PolicyToolMetadata,
    PolicyStatus,
    SchemaCategory,
    TagType,
    TopicType,
    LocationType,
    PolicyAvailability,
    RecordMethod,
    ModuleStatus,
    SchemaHelper,
    SchemaStatus,
} from '@guardian/interfaces';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { PinoLogger } from '@guardian/common/helpers/pino-logger';
import { Policy } from '@guardian/common/entity/policy';
import { PolicyTool } from '@guardian/common/entity/tool';
import { RecordImportExport } from '@guardian/common/import-export/record';
import { Schema } from '@guardian/common/entity/schema';
import { Tag } from '@guardian/common/entity/tag';
import { Token } from '@guardian/common/entity/token';
import { Topic } from '@guardian/common/entity/topic';
import { Users } from '@guardian/common/helpers/users';
import { Formula } from '@guardian/common/entity/formula';
import { FormulaImportExport } from '@guardian/common/import-export/formula';
import { INotificationStep } from '@guardian/common/notification/notification-step.interface';
import { Record } from '@guardian/common/entity/record';
import { SchemaTemplate } from '@guardian/common/entity/schema-template';
import { SchemaTemplateImportExport } from '@guardian/common/import-export/schema-template';
import { SchemaTemplateSnapshot } from '@guardian/common/entity/schema-template-snapshot';
import { MessageAction } from '@guardian/hedera/message/message-action';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { MessageType } from '@guardian/hedera/message/message-type';
import { PolicyMessage } from '@guardian/hedera/message/policy-message';
import { TopicConfig } from '@guardian/hedera/topic';
import { TopicHelper } from '@guardian/hedera/topic-helper';
import { PolicyRecordMessage } from '@guardian/hedera/message/policy-record-message';
import { SchemaTemplateMessage } from '@guardian/hedera/message/schema-template-message';
import { MessageLoadError } from '@guardian/hedera/message/message-load.error';
import { ImportMode } from '../common/import.interface.js';
import { ImportFormulaResult, ImportPolicyError, ImportPolicyOptions, ImportPolicyResult, ImportTestResult } from './policy-import.interface.js';
import { ImportSchemaMap, ImportSchemaResult } from '../schema/schema-import.interface.js';
import { PolicyImportExportHelper } from './policy-import-helper.js';
import { SchemaImportExportHelper } from '../schema/schema-import-helper.js';
import { importTag } from '../tag/tag-import-helper.js';
import { ImportToolMap, ImportToolResults } from '../tool/tool-import.interface.js';
import { getToolSchemas, importSubTools } from '../tool/tool-import-helper.js';
import { resolveToolOverrides } from '../tool/tool-override-resolver.js';
import { ImportTokenMap, ImportTokenResult } from '../token/token-import.interface.js';
import { ImportArtifactResult } from '../artifact/artifact-import.interface.js';
import { importTokensByFiles } from '../token/token-import-helper.js';
import { importArtifactsByFiles } from '../artifact/artifact-import-helper.js';
// import { publishSystemSchemas } from '../schema/schema-publish-helper.js';
import { FilterObject, ObjectId } from '@mikro-orm/mongodb';
import { publishSystemSchemasPackage } from '../schema/schema-publish-helper.js';
import { bindImportedConnections } from './policy-import-connections.js';

class ToolDependencyError extends MessageLoadError {
    constructor(messageId: string, errors: ImportPolicyError[]) {
        super('ToolDependencyError', 422,
            `Failed to import policy: ${PolicyImportExportHelper.errorsMessage(errors)}`, messageId);
    }
}

export class PolicyImport {
    private readonly mode: ImportMode;
    private readonly notifier: INotificationStep;

    private root: IRootConfig;
    private owner: IOwner;
    private topicHelper: TopicHelper;
    private messageServer: MessageServer;
    private parentTopic: TopicConfig;
    private topicRow: TopicConfig;
    private toolsResult: ImportToolResults;
    private toolsMapping: ImportToolMap[]
    private tokensResult: ImportTokenResult;
    private tokenMapping: ImportTokenMap[];
    private artifactsResult: ImportArtifactResult;
    private artifactsMapping: Map<string, string>;
    private schemasResult: ImportSchemaResult;
    private schemasMapping: ImportSchemaMap[];
    private testsResult: ImportTestResult;
    // tslint:disable-next-line:no-unused-variable
    private testsMapping: Map<string, string>;
    // tslint:disable-next-line:no-unused-variable
    private topicId: string;
    private formulasResult: ImportFormulaResult;
    private formulasMapping: Map<string, string>;
    private importRecords = false;
    /** Source template id -> the template that binding resolved to on this instance. */
    public schemaTemplates: Map<string, SchemaTemplate> = new Map();
    private artifactErrors: ImportPolicyError[] = [];
    private connectionWarnings: ImportPolicyError[] = [];

    constructor(mode: ImportMode, notifier: INotificationStep) {
        this.mode = mode;
        this.notifier = notifier;
    }

    private async resolveAccount(
        user: IOwner,
        step: INotificationStep,
        userId: string | null
    ): Promise<IRootConfig> {
        step.start();
        const users = new Users();
        this.root = await users.getHederaAccount(user.creator, userId);
        this.topicHelper = new TopicHelper(
            this.root.hederaAccountId,
            this.root.hederaAccountKey,
            this.root.signOptions
        );
        this.messageServer = new MessageServer({
            operatorId: this.root.hederaAccountId,
            operatorKey: this.root.hederaAccountKey,
            signOptions: this.root.signOptions
        });
        this.owner = user;
        step.complete();
        return this.root;
    }

    private async dataPreparation(
        policy: Policy,
        user: IOwner,
        additionalPolicyConfig: Partial<Policy> | null
    ): Promise<Policy> {
        if (this.mode === ImportMode.DEMO) {
            delete policy._id;
            delete policy.id;
            delete policy.messageId;
            delete policy.version;
            delete policy.previousVersion;
            delete policy.createDate;
            delete policy.discontinuedDate;
            policy.uuid = GenerateUUIDv4();
            policy.creator = user.creator;
            policy.owner = user.owner;
            policy.instanceTopicId = null;
            policy.synchronizationTopicId = null;
            policy.name = additionalPolicyConfig?.name || policy.name;
            policy.topicDescription = additionalPolicyConfig?.topicDescription || policy.topicDescription;
            policy.description = additionalPolicyConfig?.description || policy.description;
            policy.policyTag = additionalPolicyConfig?.policyTag || 'Tag_' + Date.now();
            policy.status = PolicyStatus.DEMO;
            policy.locationType = LocationType.LOCAL;
            policy.availability = PolicyAvailability.PRIVATE;
        } else if (this.mode === ImportMode.VIEW) {
            delete policy.createDate;
            policy._id = new ObjectId(policy.id);
            policy.id = policy.id;
            policy.creator = null;
            policy.owner = null;
            policy.name = additionalPolicyConfig?.name || policy.name;
            policy.topicDescription = additionalPolicyConfig?.topicDescription || policy.topicDescription;
            policy.description = additionalPolicyConfig?.description || policy.description;
            policy.policyTag = additionalPolicyConfig?.policyTag || policy.policyTag;
            policy.status = PolicyStatus.VIEW;
            policy.messageId = (additionalPolicyConfig?.messageId || policy.messageId || '').trim();
            policy.locationType = LocationType.REMOTE;
            policy.availability = PolicyAvailability.PUBLIC;
        } else {
            delete policy._id;
            delete policy.id;
            delete policy.messageId;
            delete policy.version;
            delete policy.previousVersion;
            delete policy.createDate;
            delete policy.discontinuedDate;
            policy.uuid = GenerateUUIDv4();
            policy.creator = user.creator;
            policy.owner = user.owner;
            policy.instanceTopicId = null;
            policy.synchronizationTopicId = null;
            policy.name = additionalPolicyConfig?.name || policy.name;
            policy.topicDescription = additionalPolicyConfig?.topicDescription || policy.topicDescription;
            policy.description = additionalPolicyConfig?.description || policy.description;
            policy.policyTag = additionalPolicyConfig?.policyTag || 'Tag_' + Date.now();
            policy.status = PolicyStatus.DRAFT;
            policy.locationType = LocationType.LOCAL;
            policy.availability = PolicyAvailability.PRIVATE;
        }
        return policy;
    }

    private async createPolicyTopic(
        policy: Policy,
        user: IOwner,
        versionOfTopicId: string,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();
        this.parentTopic = await TopicConfig.fromObject(
            await DatabaseServer.getTopicByType(user.owner, TopicType.UserTopic), true, userId
        );

        if (this.mode === ImportMode.DEMO) {
            this.topicRow = new TopicConfig({
                type: TopicType.PolicyTopic,
                name: policy.name || TopicType.PolicyTopic,
                description: policy.topicDescription || TopicType.PolicyTopic,
                owner: user.owner,
                policyId: null,
                policyUUID: null,
                topicId: `0.0.${Date.now()}${(Math.random() * 1000).toFixed(0)}`
            }, null, null);
            await DatabaseServer.saveTopic(this.topicRow.toObject());
        } else if (this.mode === ImportMode.VIEW) {
            // An interrupted approval can leave any prefix of these four topics.
            const topics = [
                [TopicType.PolicyTopic, policy.topicId],
                [TopicType.RestoreTopic, policy.restoreTopicId],
                [TopicType.ActionsTopic, policy.actionsTopicId],
                [TopicType.RecordsTopic, policy.recordsTopicId]
            ] as const;
            for (const [type, topicId] of topics) {
                if (!topicId) {
                    continue;
                }
                const primary = type === TopicType.PolicyTopic;
                const topic = new TopicConfig({
                    type,
                    topicId,
                    name: primary ? policy.name || type : type,
                    description: primary ? policy.topicDescription || type : type,
                    owner: user.owner,
                    policyId: policy.id,
                    policyUUID: policy.uuid
                });
                const existing = await DatabaseServer.getTopicById(topicId);
                if (!existing) {
                    await DatabaseServer.saveTopic(topic.toObject());
                } else if (existing.type !== type || existing.owner !== user.owner ||
                    existing.policyId !== policy.id || existing.policyUUID !== policy.uuid) {
                    throw new Error(`Topic ${topicId} is already in use by another policy or owner.`);
                }
                if (primary) {
                    this.topicRow = topic;
                }
            }
        } else {
            if (versionOfTopicId) {
                this.topicRow = await TopicConfig.fromObject(
                    await DatabaseServer.getTopicById(versionOfTopicId), true, userId
                );
                step.skip();
            } else {
                // <-- Steps
                const STEP_CREATE_POLICY_TOPIC = 'Create policy topic';
                const STEP_PUBLISH_POLICY = 'Publish Policy in Hedera';
                const STEP_LINK_TOPIC = 'Link topic and policy';
                // Steps -->
                step.addStep(STEP_CREATE_POLICY_TOPIC);
                step.addStep(STEP_PUBLISH_POLICY);
                step.addStep(STEP_LINK_TOPIC);

                step.startStep(STEP_CREATE_POLICY_TOPIC);
                this.topicRow = await this.topicHelper.create(
                    {
                        type: TopicType.PolicyTopic,
                        name: policy.name || TopicType.PolicyTopic,
                        description: policy.topicDescription || TopicType.PolicyTopic,
                        owner: user.owner,
                        policyId: null,
                        policyUUID: null
                    },
                    {
                        admin: true,
                        submit: true
                    },
                    {
                        userId
                    }
                );
                await this.topicRow.saveKeys(userId);
                await DatabaseServer.saveTopic(this.topicRow.toObject());

                policy.topicId = this.topicRow.topicId;
                step.completeStep(STEP_CREATE_POLICY_TOPIC);

                step.startStep(STEP_PUBLISH_POLICY);
                const message = new PolicyMessage(MessageType.Policy, MessageAction.CreatePolicy);
                message.setDocument(policy);
                const createPolicyMessage = await this.messageServer
                    .setTopicObject(this.parentTopic)
                    .sendMessage(message, {
                        sendToIPFS: true,
                        memo: null,
                        interception: null,
                        userId
                    });
                step.completeStep(STEP_PUBLISH_POLICY);

                step.startStep(STEP_LINK_TOPIC);
                await this.topicHelper.twoWayLink({
                    topic: this.topicRow,
                    parent: this.parentTopic,
                    rationale: createPolicyMessage.getId(),
                    userId: this.owner.id
                });
                step.completeStep(STEP_LINK_TOPIC);
            }
        }
        policy.topicId = this.topicRow.topicId;
        this.topicId = policy.topicId;
        step.complete();
    }

    private async publishSystemSchemas(
        policy: Policy,
        systemSchemas: Schema[],
        user: IOwner,
        versionOfTopicId: string,
        step: INotificationStep,
        userId: string | null
    ) {
        if (this.mode === ImportMode.DEMO) {
            step.start();
            systemSchemas = await PolicyImportExportHelper.getSystemSchemas();
            this.schemasResult = await SchemaImportExportHelper.importSystemSchema(
                systemSchemas,
                user,
                {
                    category: SchemaCategory.POLICY,
                    topicId: this.topicRow.topicId,
                    skipGenerateId: false,
                    mode: this.mode
                },
                step,
                userId
            );
            step.complete();
        } else if (this.mode === ImportMode.VIEW) {
            step.start();
            // Older attempts saved the read-only system schemas before inserting tokens.
            const existing = await DatabaseServer.getSchemas({
                topicId: this.topicRow.topicId,
                category: SchemaCategory.POLICY,
                readonly: true,
                owner: user.owner,
                status: SchemaStatus.VIEW
            }, { fields: ['iri', 'messageId'] });
            const publications = new Map(existing.map(row => [row.iri, row.messageId]));
            systemSchemas = systemSchemas.filter(schema => {
                if (!publications.has(schema.iri)) {
                    return true;
                }
                if (publications.get(schema.iri) !== schema.messageId) {
                    throw new Error(`System schema ${schema.iri} is already in use by a different publication.`);
                }
                return false;
            });
            this.schemasResult = await SchemaImportExportHelper.importSystemSchema(
                systemSchemas,
                user,
                {
                    category: SchemaCategory.POLICY,
                    topicId: this.topicRow.topicId,
                    skipGenerateId: false,
                    mode: this.mode
                },
                step,
                userId
            );
            step.complete();
        } else {
            if (versionOfTopicId) {
                step.skip();
            } else {
                step.start();
                systemSchemas = await PolicyImportExportHelper.getSystemSchemas();
                // step.setEstimate(systemSchemas.length);
                this.messageServer.setTopicObject(this.topicRow);
                // await publishSystemSchemas(systemSchemas, this.messageServer, user, step);
                await publishSystemSchemasPackage({
                    name: policy.name,
                    version: policy.version,
                    schemas: systemSchemas,
                    owner: user,
                    server: this.messageServer,
                    notifier: step
                })
                step.complete();
            }
        }
    }

    private async importTools(
        tools: PolicyTool[],
        user: IOwner,
        metadata: PolicyToolMetadata | null,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();

        const { toolsMapping, preResolvedTools, toolsToImport } = await resolveToolOverrides(tools, metadata);
        this.toolsMapping = toolsMapping;

        this.toolsResult = await importSubTools(
            this.root, toolsToImport, user, step, userId, new Set(),
            this.mode === ImportMode.VIEW && !toolsMapping.length
        );
        this.toolsResult.tools = [...preResolvedTools, ...this.toolsResult.tools];

        for (const toolMapping of this.toolsMapping) {
            const toolByMessageId = this.toolsResult.tools.find((tool) => tool.messageId === toolMapping.messageId);
            toolMapping.newHash = toolByMessageId?.hash;
        }

        step.complete();
    }

    private async importTokens(
        tokens: Token[],
        user: IOwner,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();
        this.tokensResult = await importTokensByFiles(user, tokens, this.mode, step, userId);
        this.tokenMapping = this.tokensResult.tokenMap;
        step.complete();
    }

    private async importSchemas(
        schemas: Schema[],
        user: IOwner,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();
        const toolsSchemas = await getToolSchemas(this.toolsResult.tools);
        this.schemasResult = await SchemaImportExportHelper.importSchemaByFiles(
            schemas,
            user,
            {
                category: SchemaCategory.POLICY,
                topicId: this.topicRow.topicId,
                skipGenerateId: false,
                outerSchemas: toolsSchemas,
                mode: this.mode
            },
            step,
            userId
        );
        this.schemasMapping = this.schemasResult.schemasMap;
        step.complete();
    }

    private async importArtifacts(
        artifacts: any[],
        user: IOwner,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();
        this.artifactsResult = await importArtifactsByFiles(user, artifacts, this.mode, step, userId);
        this.artifactsMapping = this.artifactsResult.artifactsMap;
        step.complete();
    }

    private async importTests(
        tests: any[],
        user: IOwner,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();
        const testsMap = new Map<string, string>();
        const errors: any[] = [];
        const files: [any, Buffer][] = [];
        for (const test of tests) {
            const oldUUID = test.uuid;
            const newUUID = GenerateUUIDv4();
            try {
                const recordToImport = await RecordImportExport.parseZipFile(test.data);
                files.push([{
                    uuid: newUUID,
                    owner: user.creator,
                    description: recordToImport.policyTest?.description,
                    status: PolicyTestStatus.New,
                    duration: recordToImport.duration,
                    progress: 0,
                    date: null,
                    result: null,
                    error: null,
                    resultId: null,
                }, test.data])
                testsMap.set(oldUUID, newUUID);
            } catch (error) {
                errors.push({
                    type: 'test',
                    uuid: oldUUID,
                    name: oldUUID,
                    error: error.toString(),
                })
            }
        }

        this.testsResult = { testsMap, errors, files };
        this.testsMapping = testsMap;
        step.complete();
    }

    private async importFormulas(
        formulas: Formula[],
        user: IOwner,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();
        const formulasMap = new Map<string, string>();
        const errors: any[] = [];
        const files: IFormula[] = [];
        for (const formula of formulas) {
            if (this.mode === ImportMode.VIEW) {
                files.push({
                    uuid: formula.uuid,
                    name: formula.name,
                    description: formula.description,
                    owner: user.creator,
                    creator: user.creator,
                    status: EntityStatus.PUBLISHED,
                    config: formula.config
                })
            } else {
                const oldUUID = formula.uuid;
                const newUUID = GenerateUUIDv4();
                files.push({
                    uuid: newUUID,
                    name: formula.name,
                    description: formula.description,
                    owner: user.creator,
                    creator: user.creator,
                    status: EntityStatus.DRAFT,
                    config: formula.config
                })
                formulasMap.set(oldUUID, newUUID);
            }
        }

        this.formulasResult = { formulasMap, errors, files };
        this.formulasMapping = formulasMap;
        step.complete();
    }

    private async resolveSchemaTemplateByMessage(
        messageId: string,
        user: IOwner,
        userId: string | null
    ): Promise<SchemaTemplate | null> {
        if (!messageId) {
            return null;
        }

        const localTemplate = await DatabaseServer.getSchemaTemplate({
            messageId,
            status: ModuleStatus.PUBLISHED
        });
        if (localTemplate) {
            return localTemplate;
        }

        const message = await this.messageServer.tryGetMessage<SchemaTemplateMessage>({
            messageId,
            loadIPFS: true,
            userId,
            interception: null
        });
        if (!message || message.type !== MessageType.SchemaTemplate || !message.document) {
            return null;
        }

        const components = await SchemaTemplateImportExport.parseZipFile(message.document);
        const templatePayload: any = components.template || {};
        // same list as createSchemaTemplate's sanitizer - this zip is equally forgeable
        delete templatePayload._id;
        delete templatePayload.id;
        delete templatePayload.configFileId;
        delete templatePayload.contentFileId;
        delete templatePayload._configFileId;
        delete templatePayload.uuid;

        templatePayload.owner = message.owner;
        templatePayload.creator = message.owner;
        templatePayload.topicId = message.schemaTemplateTopicId?.toString();
        templatePayload.messageId = message.id;
        templatePayload.status = ModuleStatus.PUBLISHED;
        templatePayload.config = templatePayload.config || {};
        templatePayload.contentFileId = await DatabaseServer.saveFile(GenerateUUIDv4(), Buffer.from(message.document));

        const template = await DatabaseServer.saveSchemaTemplate(templatePayload);
        const schemas = components.schemas || [];
        const schemaObjects = [];
        for (const schema of schemas) {
            delete schema._id;
            delete schema.id;
            schema.topicId = template.topicId;
            schema.category = SchemaCategory.TEMPLATE;
            schema.templateId = template.id;
            schema.templateSchemaId = schema.templateSchemaId || GenerateUUIDv4();
            SchemaHelper.ensureTemplateFieldIds(schema.document);
            schema.status = SchemaStatus.PUBLISHED;
            schema.owner = message.owner;
            schema.creator = message.owner;
            schemaObjects.push(DatabaseServer.createSchema(schema));
        }
        if (schemaObjects.length) {
            await DatabaseServer.saveSchemas(schemaObjects);
        }
        return template;
    }

    /**
     * Resolves each binding independently; an unresolved template is dropped rather
     * than failing the whole import. Throws if two bindings resolve to the same
     * local template, since only one templateId per binding is supported downstream.
     */
    public async resolveSchemaTemplates(
        metadata: PolicyToolMetadata | null,
        policy: Policy,
        user: IOwner,
        step: INotificationStep,
        userId: string | null,
        logger?: PinoLogger
    ): Promise<void> {
        step.start();
        this.schemaTemplates = new Map<string, SchemaTemplate>();

        const bindings = policy.schemaTemplates || [];
        const sourceIdByLocalTemplateId = new Map<string, string>();
        for (const binding of bindings) {
            if (!binding?.templateId) {
                continue;
            }
            const sourceTemplateId = String(binding.templateId);
            const override = metadata?.schemaTemplates?.[sourceTemplateId];
            if (override?.detach) {
                continue;
            }
            const template = await this.resolveSchemaTemplateBinding(binding, override, user, userId);
            if (!template) {
                // Unresolved templates are dropped, not fatal; logged since the UI won't surface the lost locks.
                await logger?.error?.(
                    `Policy import: schema template "${binding.templateName || sourceTemplateId}" ` +
                    `(${sourceTemplateId}) could not be resolved on this instance. ` +
                    'The binding was dropped and its schemas lost their template restrictions.',
                    ['GUARDIAN_SERVICE'],
                    userId
                );
                continue;
            }
            const localTemplateId = String(template.id);
            const conflictingSourceId = sourceIdByLocalTemplateId.get(localTemplateId);
            if (conflictingSourceId && conflictingSourceId !== sourceTemplateId) {
                throw new Error(
                    `Schema templates "${conflictingSourceId}" and "${sourceTemplateId}" both resolve to ` +
                    `the same local template "${localTemplateId}". Resolve the collision in the import ` +
                    'preview before importing.'
                );
            }
            sourceIdByLocalTemplateId.set(localTemplateId, sourceTemplateId);
            this.schemaTemplates.set(sourceTemplateId, template);
        }

        step.complete();
    }

    private async resolveSchemaTemplateBinding(
        binding: any,
        override: any,
        user: IOwner,
        userId: string | null
    ): Promise<SchemaTemplate | null> {
        const isAccessible = (template: SchemaTemplate | null) => !!template &&
            (template.status === ModuleStatus.PUBLISHED || template.owner === user.owner);

        if (override?.templateId) {
            const template = await DatabaseServer.getSchemaTemplateById(override.templateId);
            if (isAccessible(template)) {
                return template;
            }
            throw new Error('Selected schema template is inaccessible');
        }

        // Falls back to the binding's own templateId when no override is given.
        const local = await DatabaseServer.getSchemaTemplateById(binding.templateId);
        if (isAccessible(local)) {
            return local;
        }

        const messageId = override?.templateMessageId || binding.templateMessageId;
        if (messageId) {
            return await this.resolveSchemaTemplateByMessage(messageId, user, userId);
        }
        return null;
    }

    /** Normalizes the legacy singular `schemaTemplate` key into `schemaTemplates[]`. */
    public normalizeSchemaTemplateBindings(policy: any): void {
        if (!policy) {
            return;
        }
        const legacy = policy.schemaTemplate;
        if (legacy && !policy.schemaTemplates?.length) {
            policy.schemaTemplates = [legacy];
        }
        delete policy.schemaTemplate;
    }

    /** The snapshot half of the same legacy shape. */
    public normalizeSchemaTemplateSnapshots(components: any): void {
        if (!components) {
            return;
        }
        const legacy = components.schemaTemplateSnapshot;
        if (legacy && !components.schemaTemplateSnapshots?.length) {
            components.schemaTemplateSnapshots = [legacy];
        }
        delete components.schemaTemplateSnapshot;
    }

    /** Bindings that cannot survive the import: caller-detached, or missing a snapshot (a clone). */
    public schemaTemplateBindingsToDrop(
        policy: Policy,
        snapshots: any[] | null | undefined,
        metadata: PolicyToolMetadata | null | undefined
    ): string[] {
        const bindings = policy?.schemaTemplates || [];
        const snapshotTemplateIds = new Set(
            (snapshots || [])
                .map((snapshot) => snapshot?.templateId)
                .filter((templateId) => !!templateId)
                .map((templateId) => String(templateId))
        );

        const dropped: string[] = [];
        for (const binding of bindings) {
            if (!binding?.templateId) {
                continue;
            }
            const templateId = String(binding.templateId);
            const override = metadata?.schemaTemplates?.[templateId];
            if (override?.detach || !snapshotTemplateIds.has(templateId)) {
                dropped.push(templateId);
            }
        }
        return dropped;
    }

    /** Detaches unresolved bindings and clears the template markers on their schemas. */
    public dropUnresolvedSchemaTemplates(policy: Policy, schemas: Schema[]): void {
        const bindings = policy?.schemaTemplates || [];
        const unresolved = new Set(
            bindings
                .map((binding) => binding?.templateId ? String(binding.templateId) : '')
                .filter((templateId) => !!templateId && !this.schemaTemplates.has(templateId))
        );
        if (!unresolved.size) {
            return;
        }
        policy.schemaTemplates = bindings
            .filter((binding) => !unresolved.has(String(binding?.templateId)));
        this.clearTemplateMetadataFromSchemas(
            (schemas || []).filter((schema) => unresolved.has(String(schema?.templateId)))
        );
    }

    public clearTemplateMetadataFromSchemas(schemas: Schema[]): void {
        for (const schema of schemas) {
            schema.templateId = '';
            schema.templateSchemaId = '';
            SchemaHelper.removeTemplateFieldIds(schema.document);
        }
    }

    /**
     * Re-points each schema's templateId from the source instance's id to the locally
     * resolved template, so lock resolution matches. templateSchemaId and per-field
     * templateFieldId markers are instance-agnostic and left alone.
     */
    public remapSchemaTemplateIds(
        schemas: Schema[],
        templatesBySourceId: Map<string, SchemaTemplate>
    ): void {
        if (!templatesBySourceId?.size) {
            return;
        }
        for (const schema of schemas || []) {
            if (!schema?.templateId) {
                continue;
            }
            const localTemplateId = templatesBySourceId
                .get(String(schema.templateId))
                ?.id
                ?.toString();
            if (localTemplateId) {
                schema.templateId = localTemplateId;
            }
        }
    }

    private remapSchemaTemplateSnapshot(
        snapshot: SchemaTemplateSnapshot,
        policy: Policy,
        template: SchemaTemplate
    ): SchemaTemplateSnapshot {
        const next: any = { ...snapshot };
        delete next._id;
        delete next.id;
        delete next.configFileId;
        delete next.schemasFileId;
        delete next._configFileId;
        delete next._schemasFileId;

        const schemaIds = new Map<string, string>();
        for (const item of this.schemasMapping || []) {
            schemaIds.set(item.oldID, item.newID);
        }

        const schemaMap: { [key: string]: string } = {};
        const sourceSchemaMap = next.schemaMap || {};
        for (const [templateSchemaId, schemaId] of Object.entries(sourceSchemaMap)) {
            schemaMap[templateSchemaId] = schemaIds.get(String(schemaId)) || String(schemaId);
        }

        next.policyId = policy.id?.toString();
        next.policyUUID = policy.uuid;
        next.schemaMap = schemaMap;
        next.templateId = template.id?.toString();
        next.templateUUID = template.uuid;
        next.templateName = template.name;
        next.templateVersion = template.version;
        next.templateStatus = template.status;
        next.templateMessageId = template.messageId || next.templateMessageId;

        return next;
    }

    /**
     * Save one snapshot per surviving binding, each re-pointed at the template it
     * resolved to. A binding whose template did not resolve, or whose snapshot did
     * not travel with the file, is dropped here rather than kept half-bound.
     */
    private async saveSchemaTemplateSnapshots(
        policy: Policy,
        snapshots: SchemaTemplateSnapshot[] | null | undefined,
        step: INotificationStep
    ): Promise<void> {
        step.start();

        const snapshotByTemplateId = new Map<string, SchemaTemplateSnapshot>();
        for (const snapshot of snapshots || []) {
            if (snapshot?.templateId) {
                snapshotByTemplateId.set(String(snapshot.templateId), snapshot);
            }
        }

        const bindings: any[] = [];
        for (const binding of policy.schemaTemplates || []) {
            const sourceTemplateId = binding?.templateId ? String(binding.templateId) : '';
            const template = sourceTemplateId
                ? this.schemaTemplates.get(sourceTemplateId)
                : undefined;
            const snapshot = sourceTemplateId
                ? snapshotByTemplateId.get(sourceTemplateId)
                : undefined;
            if (!template || !snapshot) {
                continue;
            }

            const nextSnapshot = this.remapSchemaTemplateSnapshot(snapshot, policy, template);
            const savedSnapshot = await DatabaseServer.saveSchemaTemplateSnapshot(nextSnapshot);
            bindings.push({
                ...binding,
                templateId: template.id?.toString(),
                templateName: template.name,
                templateVersion: template.version,
                templateStatus: template.status,
                templateMessageId: template.messageId || binding.templateMessageId,
                templateStateHash: savedSnapshot.templateStateHash,
                snapshotId: savedSnapshot.id,
                schemaMap: savedSnapshot.schemaMap || {},
                appliedAt: savedSnapshot.appliedAt || new Date().toISOString()
            });
        }

        policy.schemaTemplates = bindings;
        await DatabaseServer.updatePolicy(policy);
        step.complete();
    }

    private async updateUUIDs(policy: Policy): Promise<Policy> {
        await PolicyImportExportHelper.replaceConfig(
            policy,
            this.schemasMapping,
            this.artifactsMapping,
            this.tokenMapping,
            this.toolsMapping,
        );
        for (const formula of this.formulasResult.files) {
            PolicyImportExportHelper.replaceFormulaConfig(
                formula,
                this.schemasMapping,
                this.formulasMapping,
            );
        }
        return policy;
    }

    private async savePolicy(policy: Policy, step: INotificationStep): Promise<Policy> {
        step.start();
        const dataBaseServer = new DatabaseServer();
        const model = dataBaseServer.create(Policy, policy as Policy);
        const result = await dataBaseServer.save(Policy, model);
        step.complete();
        return result;
    }

    private async saveTopic(policy: Policy, step: INotificationStep) {
        step.start();
        const dataBaseServer = new DatabaseServer();
        const row = await dataBaseServer.findOne(Topic, { topicId: this.topicRow.topicId })
        row.policyId = policy.id.toString();
        row.policyUUID = policy.uuid;
        await dataBaseServer.update(Topic, null, row);
        step.complete();
    }

    private async saveArtifacts(policy: Policy, step: INotificationStep) {
        step.start();
        const artifactObjects = []
        for (const addedArtifact of this.artifactsResult.artifacts) {
            addedArtifact.policyId = policy.id;

            artifactObjects.push(addedArtifact);
        }
        await DatabaseServer.saveArtifacts(artifactObjects);
        step.complete();
    }

    private async saveTests(policy: Policy, step: INotificationStep) {
        step.start();
        for (const [test, data] of this.testsResult.files) {
            test.policyId = policy.id;
            await DatabaseServer.createPolicyTest(test, data);
        }
        step.complete();
    }

    private async saveFormulas(policy: Policy, step: INotificationStep) {
        step.start();
        for (const formula of this.formulasResult.files) {
            formula.policyId = policy.id;
            formula.policyTopicId = policy.topicId;
            formula.policyInstanceTopicId = policy.instanceTopicId;
            formula.config = FormulaImportExport.validateConfig(formula.config);
            await DatabaseServer.createFormula(formula);
        }
        step.complete();
    }

    private async saveHash(
        policy: Policy,
        logger: PinoLogger,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();
        await PolicyImportExportHelper.updatePolicyComponents(
            policy, logger, userId,
            this.mode === ImportMode.VIEW && !this.toolsMapping.length ? this.toolsResult.tools : undefined
        );
        step.complete();
    }

    private async setSuggestionsConfig(
        policy: Policy,
        user: IOwner,
        step: INotificationStep
    ) {
        step.start();
        const suggestionsConfig = await DatabaseServer.getSuggestionsConfig(user.creator);
        if (!suggestionsConfig) {
            await DatabaseServer.setSuggestionsConfig({
                user: user.creator,
                items: [
                    {
                        id: policy.id,
                        type: ConfigType.POLICY,
                        index: 0,
                    },
                ],
            });
        }
        step.complete();
    }

    private async importTags(
        policy: Policy,
        tags: Tag[],
        step: INotificationStep
    ) {
        step.start();
        if (!tags || !tags.length) {
            step.complete();
            return;
        }

        const policyTags = tags.filter((t: any) => t.entity === TagType.Policy);
        const tokenTags = tags.filter((t: any) => t.entity === TagType.Token);
        const schemaTags = tags.filter((t: any) => t.entity === TagType.Schema);
        await importTag(policyTags, policy.id.toString());
        const tokenIdMap: Map<string, string> = new Map();
        for (const item of this.tokenMapping) {
            tokenIdMap.set(item.oldID, item.newID);
            tokenIdMap.set(item.oldTokenID, item.newID);
        }
        await importTag(tokenTags, tokenIdMap);
        const schemaIdMap: Map<string, string> = new Map();
        for (const item of this.schemasMapping) {
            schemaIdMap.set(item.oldID, item.newID);
            schemaIdMap.set(item.oldMessageID, item.newID);
        }
        await importTag(schemaTags, schemaIdMap);
        step.complete();
    }

    private async getErrors(): Promise<ImportPolicyError[]> {
        const errors: ImportPolicyError[] = [];
        if (this.schemasResult.errors) {
            for (const error of this.schemasResult.errors) {
                errors.push(error);
            }
        }
        if (this.toolsResult.errors) {
            for (const error of this.toolsResult.errors) {
                errors.push(error);
            }
        }
        if (this.testsResult.errors) {
            for (const error of this.testsResult.errors) {
                errors.push(error);
            }
        }
        if (this.formulasResult.errors) {
            for (const error of this.formulasResult.errors) {
                errors.push(error);
            }
        }
        return errors;
    }

    public async import(
        options: ImportPolicyOptions,
        userId: string | null
    ): Promise<ImportPolicyResult> {
        options.validate();
        const {
            policy,
            tokens,
            schemas,
            systemSchemas,
            artifacts,
            tags,
            tools,
            tests,
            formulas,
            artifactErrors,
        } = options.policyComponents;

        //parse-time diagnostics, returned beside `errors` rather than in it
        this.artifactErrors = artifactErrors || [];

        /*
         * A file written before the plural shape carries one binding under
         * `policy.schemaTemplate` and one snapshot under `schemaTemplateSnapshot`.
         * Normalise both before anything else reads them, so the rest of the pipeline
         * only ever sees the new shape.
         */
        this.normalizeSchemaTemplateBindings(policy);
        this.normalizeSchemaTemplateSnapshots(options.policyComponents);
        const schemaTemplateSnapshots = options.policyComponents.schemaTemplateSnapshots || [];

        const copySchemas = schemas.map((schema) => structuredClone(schema));

        const user = options.user;
        const versionOfTopicId = options.versionOfTopicId;
        const additionalPolicyConfig = options.additionalPolicyConfig;
        const metadata = options.metadata;
        const logger = options.logger;
        this.importRecords = !!options.importRecords;

        // Drop the binding and its schemas' template markers together, before the schemas are written.
        const droppedTemplateIds = this.schemaTemplateBindingsToDrop(
            policy,
            schemaTemplateSnapshots,
            metadata
        );
        if (droppedTemplateIds.length) {
            const dropped = new Set(droppedTemplateIds);
            policy.schemaTemplates = (policy.schemaTemplates || [])
                .filter((binding) => !dropped.has(String(binding?.templateId)));
            this.clearTemplateMetadataFromSchemas(
                schemas.filter((schema) => dropped.has(String(schema?.templateId)))
            );
        }

        // <-- Steps
        const STEP_RESOLVE_ACCOUNT = 'Resolve Hedera account';
        const STEP_RESOLVE_TOPIC = 'Resolve topic';
        const STEP_PUBLISH_SYSTEM_SCHEMAS = 'Publish system schemas';
        const STEP_IMPORT_TOOLS = 'Import tools';
        const STEP_RESOLVE_SCHEMA_TEMPLATE = 'Resolve schema template';
        const STEP_IMPORT_TOKENS = 'Import tokens';
        const STEP_IMPORT_SCHEMAS = 'Import schemas';
        const STEP_IMPORT_ARTIFACTS = 'Import artifacts';
        const STEP_IMPORT_TESTS = 'Import tests';
        const STEP_IMPORT_FORMULAS = 'Import formulas';
        const STEP_SAVE = 'Save';
        const STEP_IMPORT_TAGS = 'Import tags';
        // Steps -->

        this.notifier.addStep(STEP_RESOLVE_ACCOUNT, 1);
        if (this.mode === ImportMode.VIEW) {
            this.notifier.addStep(STEP_IMPORT_TOOLS, 10);
        }
        this.notifier.addStep(STEP_RESOLVE_TOPIC, 1);
        this.notifier.addStep(STEP_PUBLISH_SYSTEM_SCHEMAS, 30, true);
        if (this.mode !== ImportMode.VIEW) {
            this.notifier.addStep(STEP_IMPORT_TOOLS, 10);
        }
        this.notifier.addStep(STEP_RESOLVE_SCHEMA_TEMPLATE, 1);
        this.notifier.addStep(STEP_IMPORT_TOKENS, 2);
        this.notifier.addStep(STEP_IMPORT_SCHEMAS, 50);
        this.notifier.addStep(STEP_IMPORT_ARTIFACTS, 5);
        this.notifier.addStep(STEP_IMPORT_TESTS, 2);
        this.notifier.addStep(STEP_IMPORT_FORMULAS, 2);
        this.notifier.addStep(STEP_SAVE, 3);
        this.notifier.addStep(STEP_IMPORT_TAGS, 5);
        this.notifier.start();

        await this.resolveAccount(
            user,
            this.notifier.getStep(STEP_RESOLVE_ACCOUNT),
            userId
        );
        await this.dataPreparation(policy, user, additionalPolicyConfig);
        const importTools = () => this.importTools(
            tools, user, metadata, this.notifier.getStep(STEP_IMPORT_TOOLS), userId
        );
        if (this.mode === ImportMode.VIEW) {
            if (!policy.id || !policy.topicId) {
                throw new Error('A remote policy requires a policy ID and topic ID.');
            }
            // Resolve the entire dependency tree before writing any policy-owned records.
            await importTools();
            if (this.toolsResult.errors.length) {
                throw new ToolDependencyError(policy.messageId, this.toolsResult.errors);
            }
        }
        await this.createPolicyTopic(
            policy,
            user,
            versionOfTopicId,
            this.notifier.getStep(STEP_RESOLVE_TOPIC),
            userId
        );
        await this.publishSystemSchemas(
            policy,
            systemSchemas,
            user,
            versionOfTopicId,
            this.notifier.getStep(STEP_PUBLISH_SYSTEM_SCHEMAS),
            userId
        );
        if (this.mode !== ImportMode.VIEW) {
            await importTools();
        }
        await this.resolveSchemaTemplates(
            metadata,
            policy,
            user,
            this.notifier.getStep(STEP_RESOLVE_SCHEMA_TEMPLATE),
            userId,
            logger
        );
        // A binding can still fail to resolve after the snapshot check; drop it and its schemas' markers here.
        this.dropUnresolvedSchemaTemplates(policy, schemas);
        this.remapSchemaTemplateIds(schemas, this.schemaTemplates);
        await this.importTokens(
            tokens,
            user,
            this.notifier.getStep(STEP_IMPORT_TOKENS),
            userId
        );
        await this.importSchemas(
            schemas,
            user,
            this.notifier.getStep(STEP_IMPORT_SCHEMAS),
            userId
        );
        await this.importArtifacts(
            artifacts,
            user,
            this.notifier.getStep(STEP_IMPORT_ARTIFACTS),
            userId
        );
        await this.importTests(
            tests,
            user,
            this.notifier.getStep(STEP_IMPORT_TESTS),
            userId
        );
        await this.importFormulas(
            formulas,
            user,
            this.notifier.getStep(STEP_IMPORT_FORMULAS),
            userId
        );

        const step = this.notifier.getStep(STEP_SAVE);
        // <-- Steps
        const STEP_SAVE_POLICY = 'Save policy';
        const STEP_SAVE_TOPIC = 'Save topic';
        const STEP_SAVE_ARTIFACTS = 'Save artifacts';
        const STEP_SAVE_TESTS = 'Save tests';
        const STEP_SAVE_FORMULAS = 'Save formulas';
        const STEP_SAVE_SCHEMA_TEMPLATE = 'Save schema template snapshot';
        const STEP_SAVE_HASH = 'Save hash';
        const STEP_SAVE_SUGGEST = 'Save suggestions';
        // Steps -->
        step.addStep(STEP_SAVE_POLICY);
        step.addStep(STEP_SAVE_TOPIC);
        step.addStep(STEP_SAVE_ARTIFACTS);
        step.addStep(STEP_SAVE_TESTS);
        step.addStep(STEP_SAVE_FORMULAS);
        step.addStep(STEP_SAVE_SCHEMA_TEMPLATE);
        step.addStep(STEP_SAVE_HASH);
        step.addStep(STEP_SAVE_SUGGEST);
        step.start();

        // connections are chosen in the import preview and bound by name; missing ones only warn
        this.connectionWarnings = await bindImportedConnections(policy.config, metadata);

        await this.updateUUIDs(policy);

        policy.autoRecordSteps = this.importRecords;

        const row = await this.savePolicy(policy, step.getStep(STEP_SAVE_POLICY));
        await this.saveTopic(row, step.getStep(STEP_SAVE_TOPIC));
        await this.saveArtifacts(row, step.getStep(STEP_SAVE_ARTIFACTS));
        await this.saveTests(row, step.getStep(STEP_SAVE_TESTS));
        await this.saveFormulas(row, step.getStep(STEP_SAVE_FORMULAS));
        await this.saveSchemaTemplateSnapshots(row, schemaTemplateSnapshots, step.getStep(STEP_SAVE_SCHEMA_TEMPLATE));
        await this.saveHash(row, logger, step.getStep(STEP_SAVE_HASH), userId);
        await this.setSuggestionsConfig(row, user, step.getStep(STEP_SAVE_SUGGEST));
        step.complete();

        await this.importTags(row, tags, this.notifier.getStep(STEP_IMPORT_TAGS));
        await this.copyPolicyRecords(row, logger, copySchemas);

        this.notifier.complete();

        const errors = await this.getErrors();
        if (this.artifactErrors.length) {
            //not folded into `errors`: the policy imported, and a dropped attachment
            //must not make the API report a failure the user cannot act on
            await logger.warn(
                `Policy ${row.id} imported with unresolved artifacts: ${this.artifactErrors.map(e => `${e.name}: ${e.error}`).join('; ')}`,
                ['GUARDIAN_SERVICE'], userId
            );
        }
        return {
            policy: row,
            errors,
            artifactErrors: this.artifactErrors,
            warnings: [...(this.schemasResult?.warnings || []), ...this.connectionWarnings]
        };
    }

    private async copyPolicyRecords(policy: Policy, logger: PinoLogger, copySchemas: Schema[]): Promise<void> {
        if (!this.importRecords) {
            return;
        }

        try {
            const targetPolicyId = policy?.id?.toString?.();
            if (!targetPolicyId) {
                return;
            }

            const sourceRecordsTopicId = policy.recordsTopicId;
            if (!sourceRecordsTopicId) {
                await logger.warn(
                    `copyPolicyRecords: recordsTopicId is not set for policy ${targetPolicyId}`,
                    ['POLICY_IMPORT'],
                    null
                );
                return;
            }

            const messages = await MessageServer.getMessages<PolicyRecordMessage>({
                topicId: sourceRecordsTopicId,
                userId: null,
                type: MessageType.PolicyRecordStep,
                action: MessageAction.PolicyRecordStep
            });

            if (!messages || !messages.length) {
                await logger.info(
                    `copyPolicyRecords: no PolicyRecordStep messages found in topic ${sourceRecordsTopicId}`,
                    ['POLICY_IMPORT'],
                    null
                );
                return;
            }

            let startRecotdTime = 0;

            for (const msg of messages) {
                try {
                    await MessageServer.loadDocument(msg, null, {});
                } catch (e: any) {
                    await logger.error(
                        `copyPolicyRecords: failed to load record zip from IPFS for recordId=${msg.recordId}: ${e?.message || e}`,
                        ['POLICY_IMPORT'],
                        null
                    );
                    continue;
                }

                const zipBuffer = msg.getDocument?.() as Buffer | undefined;
                if (!zipBuffer) {
                    await logger.warn(
                        `copyPolicyRecords: empty document for recordId=${msg.recordId}`,
                        ['POLICY_IMPORT'],
                        null
                    );
                    continue;
                }

                let parsed: any;
                try {
                    parsed = await RecordImportExport.parseZipFile(zipBuffer);
                } catch (e: any) {
                    await logger.error(
                        `copyPolicyRecords: failed to parse record zip for recordId=${msg.recordId}: ${e?.message || e}`,
                        ['POLICY_IMPORT'],
                        null
                    );
                    continue;
                }

                const parsedRecords: any[] = Array.isArray(parsed?.records)
                    ? parsed.records
                    : parsed?.record
                        ? [parsed.record]
                        : [];
                const parsedResults: any[] = Array.isArray(parsed?.results) ? parsed.results : [];

                if (!parsedRecords.length) {
                    await logger.warn(
                        `copyPolicyRecords: no records found inside zip for recordId=${msg.recordId}`,
                        ['POLICY_IMPORT'],
                        null
                    );
                    continue;
                }

                for (const recordFromZip of parsedRecords) {
                    if (!startRecotdTime) {
                        startRecotdTime = (Number(msg.time) || Date.now()) - 3000;
                    }
                    const clonedRecord = {
                        uuid: GenerateUUIDv4(),
                        policyId: targetPolicyId,
                        method: recordFromZip.method || msg.method,
                        action: recordFromZip.action || msg.actionName,
                        time: msg.time,
                        user: recordFromZip.user || msg.user,
                        target: recordFromZip.target || msg.target,
                        document: recordFromZip.document ?? null,
                        results: parsedResults.length ? parsedResults : null,
                        userRole: recordFromZip.userRole || null,
                        importedFrom: 'ipfs',
                        copiedRecordId: msg.recordId,
                        recordActionId: msg.recordActionId
                    } as FilterObject<Record>;

                    await DatabaseServer.createRecord(clonedRecord);
                }
            }

            const startRecord = {
                uuid: GenerateUUIDv4(),
                policyId: targetPolicyId,
                method: RecordMethod.Start,
                action: null,
                time: startRecotdTime || Date.now(),
                user: policy.owner,
                target: null,
                document: null,
                importedFrom: 'ipfs',
                results: copySchemas.map((schema) => {
                    let id: string;

                    if (schema.contextURL) {
                        id = schema.contextURL + schema.iri;
                    } else if (schema.iri) {
                        id = schema.iri;
                    } else {
                        id = schema.uuid;
                    }

                    return {
                        id,
                        type: 'schema',
                        document: schema.document
                    }
                }),
            } as FilterObject<Record>;
            await DatabaseServer.createRecord(startRecord);
        } catch (error: any) {
            await logger.error(
                `Failed to copy policy records from Hedera/IPFS: ${error?.message || error}`,
                ['POLICY_IMPORT'],
                null
            );
            throw error;
        }
    }
}
