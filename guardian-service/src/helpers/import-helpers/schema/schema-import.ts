import {
    GenerateUUIDv4,
    IOwner,
    IRootConfig,
    ISchema,
    ModelHelper,
    ModuleStatus,
    Schema,
    SchemaCategory,
    SchemaHelper,
    SchemaStatus,
    TopicType,
    resolveIwaVersion,
} from '@guardian/interfaces';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { FormulaImportExport } from '@guardian/common/import-export/formula';
import { PinoLogger } from '@guardian/common/helpers/pino-logger';
import { replaceValueRecursive } from '@guardian/common/helpers/utils';
import { SchemaConverterUtils } from '@guardian/common/helpers/schema-converter-utils';
import { Users } from '@guardian/common/helpers/users';
import { INotificationStep } from '@guardian/common/notification/notification-step.interface';
import { MessageAction } from '@guardian/hedera/message/message-action';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { MessageType } from '@guardian/hedera/message/message-type';
import { TagMessage } from '@guardian/hedera/message/tag-message';
import { TopicConfig } from '@guardian/hedera/topic';
import { TopicHelper } from '@guardian/hedera/topic-helper';
import { ImportSchemaError, ImportSchemaMap, ImportSchemaOptions, ImportSchemaResult } from './schema-import.interface.js';
import geoJson from '@guardian/interfaces/dist/helpers/geojson-schema/geo-json.js';
import sentinelHub from '@guardian/interfaces/dist/helpers/sentinel-hub/sentinel-hub-schema.js';
import { checkForCircularDependency, loadSchema } from '../common/load-helper.js';
import { SchemaImportExportHelper } from './schema-import-helper.js';
import { ImportMode } from '../common/import.interface.js';
import { importTag } from '../tag/tag-import-helper.js';
import { updateSchemaDefs } from './schema-helper.js';
import { validateSchemaDependencies } from './schema-dependency-validator.js';
import { validateSchemaFieldKeys } from './schema-field-key-validator.js';

export class SchemaImport {
    private readonly mode: ImportMode;
    private readonly notifier: INotificationStep;
    private readonly schemasMapping: ImportSchemaMap[];
    private readonly schemaIdsMapping: Map<string, string>;
    private readonly externalSchemas: Map<string, string>;
    private readonly validatedSchemas: Map<string, Schema>;
    private readonly errors: ImportSchemaError[];
    private readonly warnings: ImportSchemaError[];

    private root: IRootConfig;
    private topicHelper: TopicHelper;
    // private messageServer: MessageServer;
    private owner: IOwner;
    private topicRow: TopicConfig;
    private topicId: string;

    constructor(mode: ImportMode, notifier: INotificationStep) {
        this.mode = mode;
        this.notifier = notifier;
        this.schemasMapping = [];
        this.schemaIdsMapping = new Map<string, string>();
        this.externalSchemas = new Map<string, string>();
        this.validatedSchemas = new Map<string, Schema>();
        this.validatedSchemas.set('#GeoJSON', geoJson as any as Schema);
        this.validatedSchemas.set('#SentinelHUB', sentinelHub as any as Schema);
        this.errors = [];
        this.warnings = [];
    }

    public addExternalSchemas(externalSchemas: { name: string, iri: string }[]): void {
        if (externalSchemas) {
            for (const schema of externalSchemas) {
                this.externalSchemas.set(schema.name, schema.iri);
            }
        }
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
        // this.messageServer = new MessageServer({
        //     operatorId: this.root.hederaAccountId,
        //     operatorKey: this.root.hederaAccountKey,
        //     signOptions: this.root.signOptions
        // });
        this.owner = user;
        step.complete();
        return this.root;
    }

    private async resolveTopic(
        user: IOwner,
        topicId: string,
        step: INotificationStep,
        userId: string | null
    ) {
        step.start();
        if (this.mode === ImportMode.DEMO) {
            this.topicRow = new TopicConfig({
                type: TopicType.SchemaTopic,
                name: TopicType.SchemaTopic,
                description: TopicType.SchemaTopic,
                owner: user.creator,
                policyId: null,
                policyUUID: null,
                topicId
            }, null, null)
        } else if (this.mode === ImportMode.VIEW) {
            this.topicRow = await TopicConfig.fromObject(await DatabaseServer.getTopicById(topicId), false, userId);
        } else {
            if (topicId === 'draft') {
                this.topicRow = null;
            } else if (topicId) {
                this.topicRow = await TopicConfig.fromObject(await DatabaseServer.getTopicById(topicId), true, userId);
            } else {
                this.topicRow = await this.topicHelper.create(
                    {
                        type: TopicType.SchemaTopic,
                        name: TopicType.SchemaTopic,
                        description: TopicType.SchemaTopic,
                        owner: user.creator,
                        policyId: null,
                        policyUUID: null
                    },
                    {
                        admin: true,
                        submit: true
                    },
                    {
                        userId
                    });
                await this.topicRow.saveKeys(userId);
                await DatabaseServer.saveTopic(this.topicRow.toObject());
                await this.topicHelper.twoWayLink({
                    topic: this.topicRow,
                    parent: null,
                    rationale: null,
                    userId: this.owner.id
                });
            }
        }
        this.topicId = this.topicRow?.topicId || 'draft';
        step.complete();
    }

    private async resolveMessages(
        messageIds: string[],
        logger: PinoLogger,
        step: INotificationStep,
        userId: string | null
    ): Promise<ISchema[]> {
        step.start();
        const schemas: ISchema[] = [];
        const relationships = new Set<string>();
        for (const messageId of messageIds) {
            const newSchema = await loadSchema(messageId, logger, userId);
            if (Array.isArray(newSchema)) {
                for (const s of newSchema) {
                    schemas.push(s);
                }
            } else if (newSchema) {
                schemas.push(newSchema);
            }
        }
        for (const newSchema of schemas) {
            for (const id of newSchema.relationships) {
                relationships.add(id);
            }
        }
        for (const messageId of messageIds) {
            relationships.delete(messageId);
        }
        for (const messageId of relationships) {
            const newSchema = await loadSchema(messageId, logger, userId);
            if (Array.isArray(newSchema)) {
                for (const s of newSchema) {
                    schemas.push(s);
                }
            } else if (newSchema) {
                schemas.push(newSchema);
            }
        }

        step.complete();
        return schemas;
    }

    private updateId(schema: ISchema): ISchema {
        let ids: {
            oldID: string | null,
            newID: string | null,
            oldUUID: string | null,
            newUUID: string | null,
            oldMessageID: string | null,
            newMessageID: string | null,
            oldIRI: string | null,
            newIRI: string | null
        }
        if (this.mode === ImportMode.VIEW) {
            const oldUUID = schema.iri ? schema.iri.substring(1) : null;
            const newUUID = oldUUID;
            ids = {
                oldID: schema.id,
                newID: null,
                oldUUID,
                newUUID,
                oldMessageID: schema.messageId,
                newMessageID: schema.messageId,
                oldIRI: `#${oldUUID}`,
                newIRI: `#${newUUID}`,
            }
            schema.uuid = ids.newUUID;
            schema.messageId = ids.newMessageID;
            schema.iri = `#${ids.newUUID}`;
            schema.documentURL = schema.documentURL;
            schema.contextURL = schema.contextURL;
            delete schema.id;
            delete schema._id;
        } else {
            const oldUUID = schema.iri ? schema.iri.substring(1) : null;
            const newUUID = GenerateUUIDv4();
            ids = {
                oldID: schema.id,
                newID: null,
                oldUUID,
                newUUID,
                oldMessageID: schema.messageId,
                newMessageID: null,
                oldIRI: `#${oldUUID}`,
                newIRI: `#${newUUID}`,
            }
            schema.uuid = ids.newUUID;
            schema.messageId = ids.newMessageID;
            schema.iri = `#${ids.newUUID}`;
            schema.documentURL = null;
            schema.contextURL = `schema:${schema.uuid}`;
            delete schema.id;
            delete schema._id;
        }
        this.schemasMapping.push(ids);
        if (ids.oldUUID) {
            this.schemaIdsMapping.set(ids.oldUUID, ids.newUUID);
        }
        return schema;
    }

    private async dataPreparation(
        category: SchemaCategory,
        schemas: ISchema[],
        user: IOwner,
        system: boolean,
        step: INotificationStep,
        userId: string | null
    ) {
        step.addEstimate(schemas.length);

        // Collect all policy schema UUIDs upfront so the guard inside the loop
        // is order-independent (schemas are sorted by name, not by dependency order).
        const policySchemaUUIDs = new Set<string>();
        for (const file of schemas) {
            const uuid = file.iri?.startsWith('#') ? file.iri.substring(1) : file.iri;
            if (uuid) {
                policySchemaUUIDs.add(uuid);
            }
        }

        for (const file of schemas) {
            this.updateId(file);
            file.category = category;
            SchemaHelper.validateReadOnlyDefaults(file, category, !SchemaHelper.allowsDefaultReadOnly(category));
            file.readonly = system;
            file.creator = user.creator;
            file.owner = user.owner;
            file.topicId = this.topicId;
            file.system = false;
            SchemaConverterUtils.SchemaConverter(file);
            file.codeVersion = SchemaConverterUtils.VERSION;
            file.iwaVersion = resolveIwaVersion(file);
            if (this.mode === ImportMode.DEMO) {
                file.status = SchemaStatus.DEMO;
            } else if (this.mode === ImportMode.VIEW) {
                file.status = SchemaStatus.VIEW;
            } else {
                file.status = SchemaStatus.DRAFT;
            }

            //Find external (tool) schemas by title.
            //Skip policy-owned defs to prevent rebinding when titles collide with a tool schema name.
            const defs = SchemaImportExportHelper.getDefDocuments(file);
            for (const def of defs) {
                if (def && !this.schemaIdsMapping.has(def.$id)) {
                    const defUUID = def.$id?.startsWith('#') ? def.$id.substring(1) : def.$id;
                    if (policySchemaUUIDs.has(defUUID)) {
                        continue;
                    }
                    const externalSchemaIRI = this.externalSchemas.get(def.title);
                    if (externalSchemaIRI) {
                        this.schemaIdsMapping.set(def.$id, externalSchemaIRI);
                    }
                }
            }
        }
    }

    private async updateUUIDs(schemas: ISchema[]): Promise<void> {
        for (const file of schemas) {
            if (file.document) {
                file.document = replaceValueRecursive(file.document, this.schemaIdsMapping);
            }
            if (file.context) {
                file.context = replaceValueRecursive(file.context, this.schemaIdsMapping);
            }
            file.sourceVersion = file.version;
            SchemaHelper.setVersion(file, '', '');
        }
    }

    private async validateDefs(schemas: ISchema[]): Promise<void> {
        const tools = await DatabaseServer.getTools({ status: ModuleStatus.PUBLISHED }, { fields: ['topicId'] });
        const toolSchemas = await DatabaseServer.getSchemas({ topicId: { $in: tools.map(t => t.topicId) } });

        const allSchemas: Schema[] = [];
        for (const item of schemas) {
            const schema = new Schema(item, true);
            if (this.mode !== ImportMode.VIEW) {
                SchemaHelper.resetStaleComparators(schema);
            }
            allSchemas.push(schema);
        }
        for (const item of toolSchemas) {
            allSchemas.push(new Schema(item, true));
        }

        for (const file of schemas) {
            const error = SchemaImportExportHelper.validateDefs(file.iri, allSchemas, this.validatedSchemas);
            if (error) {
                this.errors.push({
                    type: 'schema',
                    uuid: file.uuid,
                    name: file.name,
                    error
                });
            }
        }
    }

    private async updateDefs(schemas: ISchema[]): Promise<void> {
        for (const file of schemas) {
            const schema = new Schema(file, true);
            this.validatedSchemas.set(file.iri, schema);
        }
    }

    /**
     * A replaced schema gets a new IRI, point the formulas of the policy to it
     * @param iris previous IRI to new IRI
     */
    private async relinkFormulas(iris: Map<string, string>): Promise<void> {
        const policy = await DatabaseServer.getPolicy({ topicId: this.topicId });
        if (!policy) {
            return;
        }
        const formulas = await DatabaseServer.getFormulas({ policyId: policy.id });
        for (const formula of formulas) {
            const before = FormulaImportExport.getSchemaIds(formula.config);
            const links = Array.from(iris.keys()).filter((iri) => before.has(iri));
            if (!links.length) {
                continue;
            }
            for (const iri of links) {
                FormulaImportExport.replaceIds(formula.config, iri, iris.get(iri));
            }
            await DatabaseServer.updateFormula(formula);
        }
    }

    private async saveSchemas(
        schemas: ISchema[],
        step: INotificationStep,
        userId: string | null,
        schemasIds?: string[],
        user?: IOwner,
    ): Promise<void> {
        step.start();
        for (const file of schemas) {
            const schema = this.validatedSchemas.get(file.iri);
            if (schema) {
                SchemaHelper.validateReadOnlyDefaults(schema, file.category);
            }
        }
        const schemasByIds = schemasIds?.length ? await DatabaseServer.getSchemasByIds(schemasIds) : [];
        const updatedSchemasIriMap = new Map<string, string>();

        let index = 0;
        for (const file of schemas) {
            const _step = step.addStep(`${file.name || '-'}`);
            _step.start();

            const schema = this.validatedSchemas.get(file.iri);
            file.document = schema.document;

            if (checkForCircularDependency(file)) {
                throw new Error(`There is circular dependency in schema: ${file.iri}`);
            }
            let validationMessage: string | null = null;
            try {
                validateSchemaFieldKeys(file);
            } catch (keyError) {
                validationMessage = keyError instanceof Error ? keyError.message : String(keyError);
                this.warnings.push({
                    type: 'schema',
                    uuid: file.uuid,
                    name: file.name,
                    error: validationMessage
                });
            }
            if (!validationMessage) {
                try {
                    validateSchemaDependencies(file);
                } catch (validationError) {
                    validationMessage = validationError instanceof Error
                        ? validationError.message
                        : String(validationError);
                }
            }

            const schemaObject = DatabaseServer.createSchema(file);
            const errors = SchemaHelper.checkErrors(file as Schema);
            if (validationMessage) {
                errors.push({
                    target: {
                        type: 'schema'
                    },
                    message: validationMessage
                });
            }
            SchemaHelper.updateIRI(schemaObject);

            schemaObject.errors = errors;
            if (errors?.length) {
                schemaObject.status = SchemaStatus.ERROR;
            }

            const schemaForUpdate = schemasByIds.find(({ name }) => name === schemaObject.name);
            if (schemaForUpdate && schemaForUpdate.status !== SchemaStatus.PUBLISHED && schemaForUpdate.status !== SchemaStatus.UNPUBLISHED) {
                SchemaHelper.checkSchemaKey(schemaObject);

                SchemaHelper.updateOwner(schemaObject, user);
                const row = schemaForUpdate;
                const previousIri = row.iri;
                const previousUuid = row.uuid;
                const previousVersion = row.version || SchemaHelper.getVersion(row)?.version || row.sourceVersion || SchemaHelper.getVersion(row)?.previousVersion || '';
                let newVersion = (file.sourceVersion || schemaObject.sourceVersion || row.version || '').trim();
                if (newVersion && !ModelHelper.checkVersionFormat(newVersion)) {
                    this.errors.push({
                        type: 'schema',
                        uuid: row.uuid,
                        name: row.name,
                        error: `Invalid version "${newVersion}" ignored on import, previous version "${previousVersion}" kept.`
                    });
                    newVersion = previousVersion;
                }
                if (!row || row.owner !== user.owner) {
                    throw new Error('Invalid schema');
                }
                if (checkForCircularDependency(row)) {
                    throw new Error(`There is circular dependency in schema: ${row.iri}`);
                }
                row.name = schemaObject.name;
                row.description = schemaObject.description;
                row.entity = schemaObject.entity;
                row.document = schemaObject.document;
                row.status = validationMessage
                    ? SchemaStatus.ERROR
                    : SchemaStatus.DRAFT;
                row.errors = validationMessage ? errors : [];
                SchemaHelper.setVersion(row, newVersion, previousVersion);
                SchemaHelper.updateIRI(row);
                await DatabaseServer.updateSchema(row.id, row);
                await updateSchemaDefs(row.iri);
                this.schemasMapping[index].newID = row.id;
                this.schemasMapping[index].oldIRI = previousIri || this.schemasMapping[index].oldIRI;
                this.schemasMapping[index].oldUUID = previousUuid || this.schemasMapping[index].oldUUID;
                this.schemasMapping[index].newIRI = row.iri;
                this.schemasMapping[index].newUUID = row.uuid;

                if (file.iri !== row.iri) {
                    updatedSchemasIriMap.set(file.iri, row.iri);
                }
                if (previousIri && previousIri !== row.iri) {
                    updatedSchemasIriMap.set(previousIri, row.iri);
                }

            } else {
                const row = await DatabaseServer.saveSchema(schemaObject);
                this.schemasMapping[index].newID = row.id.toString();
            }

            _step.complete();
            index++;
        }

        if (updatedSchemasIriMap.size > 0) {
            await this.relinkFormulas(updatedSchemasIriMap);
            const schemasForRewrite = await DatabaseServer.getSchemas({ topicId: this.topicId });
            for (const savedSchema of schemasForRewrite) {
                let needsUpdate = false;
                let documentStr = JSON.stringify(savedSchema.document);

                for (const [tempIri, actualIri] of updatedSchemasIriMap) {
                    const tempUuid = tempIri.substring(1);
                    const actualUuid = actualIri.substring(1);

                    if (documentStr.includes(tempUuid)) {
                        documentStr = documentStr.replaceAll(tempUuid, actualUuid);
                        needsUpdate = true;
                    }
                }

                if (needsUpdate) {
                    const updatedDocument = JSON.parse(documentStr);

                    if (updatedDocument.$defs) {
                        const newDefs: any = {};
                        for (const [defKey, defValue] of Object.entries(updatedDocument.$defs)) {
                            const actualIri = updatedSchemasIriMap.get(defKey) || defKey;
                            newDefs[actualIri] = defValue;
                        }
                        updatedDocument.$defs = newDefs;
                    }

                    const schemaFromDb = await DatabaseServer.getSchemaById(savedSchema.id);
                    if (schemaFromDb) {
                        schemaFromDb.document = updatedDocument;
                        await DatabaseServer.updateSchema(schemaFromDb.id, schemaFromDb);
                    }
                }
            }
        }

        step.complete();
    }

    /**
     * Import tags by files
     * @param files
     */
    private async importTags(
        topics: Set<string>,
        step: INotificationStep,
        userId: string | null
    ): Promise<void> {
        step.start();
        const tags: any[] = [];
        const messageServer = new MessageServer(null);
        for (const id of topics) {
            const tagMessages = await messageServer.getMessages<TagMessage>({
                topicId: id,
                type: MessageType.Tag,
                action: MessageAction.PublishTag,
                userId
            });
            for (const tag of tagMessages) {
                tags.push({
                    uuid: tag.uuid,
                    name: tag.name,
                    description: tag.description,
                    owner: tag.owner,
                    entity: tag.entity,
                    target: tag.target,
                    status: 'History',
                    topicId: tag.topicId,
                    messageId: tag.id,
                    document: null,
                    uri: null,
                    date: tag.date,
                    id: null
                });
            }
        }

        const idMap: Map<string, string> = new Map();
        for (const item of this.schemasMapping) {
            idMap.set(item.oldID, item.newID);
            idMap.set(item.oldMessageID, item.newID);
        }
        await importTag(tags, idMap);
        step.complete();
    }

    public async import(
        components: ISchema[],
        user: IOwner,
        options: ImportSchemaOptions,
        userId: string | null,
        schemasIds?: string[],
    ): Promise<ImportSchemaResult> {
        const { topicId, category } = options;

        // <-- Steps
        const STEP_RESOLVE_ACCOUNT = 'Resolve Hedera account';
        const STEP_RESOLVE_TOPIC = 'Resolve topic';
        const STEP_UPDATE_UUID = 'Update UUID';
        const STEP_SAVE = 'Save';
        // Steps -->

        this.notifier.addStep(STEP_RESOLVE_ACCOUNT, 1);
        this.notifier.addStep(STEP_RESOLVE_TOPIC, 1);
        this.notifier.addStep(STEP_UPDATE_UUID, 1);
        this.notifier.addStep(STEP_SAVE, 1, true);
        this.notifier.start();

        await this.resolveAccount(
            user,
            this.notifier.getStep(STEP_RESOLVE_ACCOUNT),
            userId
        );
        await this.resolveTopic(
            user,
            topicId,
            this.notifier.getStep(STEP_RESOLVE_TOPIC),
            userId
        );

        await this.dataPreparation(
            category,
            components,
            user,
            false,
            this.notifier.getStep(STEP_SAVE),
            userId
        );

        this.notifier.startStep(STEP_UPDATE_UUID);
        await this.updateUUIDs(components);
        await this.validateDefs(components);
        this.notifier.completeStep(STEP_UPDATE_UUID);

        await this.saveSchemas(
            components,
            this.notifier.getStep(STEP_SAVE),
            userId,
            schemasIds,
            user,
        );

        this.notifier.complete();

        return {
            schemasMap: this.schemasMapping,
            errors: this.errors,
            warnings: this.warnings
        };
    }

    public async importSystem(
        components: ISchema[],
        user: IOwner,
        options: ImportSchemaOptions,
        userId: string | null
    ): Promise<ImportSchemaResult> {
        const { topicId, category } = options;

        // <-- Steps
        const STEP_RESOLVE_ACCOUNT = 'Resolve Hedera account';
        const STEP_RESOLVE_TOPIC = 'Resolve topic';
        const STEP_UPDATE_UUID = 'Update UUID';
        const STEP_IMPORT_SCHEMAS = 'Import schemas';
        // Steps -->

        this.notifier.addStep(STEP_RESOLVE_ACCOUNT, 1);
        this.notifier.addStep(STEP_RESOLVE_TOPIC, 1);
        this.notifier.addStep(STEP_UPDATE_UUID, 1);
        this.notifier.addStep(STEP_IMPORT_SCHEMAS, 20);
        this.notifier.start();

        await this.resolveAccount(
            user,
            this.notifier.getStep(STEP_RESOLVE_ACCOUNT),
            userId
        );
        await this.resolveTopic(
            user,
            topicId,
            this.notifier.getStep(STEP_RESOLVE_TOPIC),
            userId
        );

        await this.dataPreparation(
            category,
            components,
            user,
            true,
            this.notifier.getStep(STEP_IMPORT_SCHEMAS), // Estimate only
            userId
        );

        this.notifier.startStep(STEP_UPDATE_UUID);
        await this.updateUUIDs(components);
        await this.updateDefs(components);
        this.notifier.completeStep(STEP_UPDATE_UUID);

        await this.saveSchemas(
            components,
            this.notifier.getStep(STEP_IMPORT_SCHEMAS),
            userId
        );

        this.notifier.complete();

        return {
            schemasMap: this.schemasMapping,
            errors: this.errors,
            warnings: this.warnings
        };
    }

    public async importByMessage(
        messageIds: string[],
        user: IOwner,
        options: ImportSchemaOptions,
        logger: PinoLogger,
        userId: string | null,
        schemasIds?: string[],
    ): Promise<ImportSchemaResult> {
        const { topicId, category } = options;

        // <-- Steps
        const STEP_RESOLVE_ACCOUNT = 'Resolve Hedera account';
        const STEP_RESOLVE_TOPIC = 'Resolve topic';
        const STEP_RESOLVE_MESSAGE = 'Resolve messages';
        const STEP_UPDATE_UUID = 'Update UUID';
        const STEP_IMPORT_SCHEMAS = 'Import schemas';
        const STEP_SAVE = 'Save in DB';
        const STEP_IMPORT_TAGS = 'Import tags';
        // Steps -->

        this.notifier.addStep(STEP_RESOLVE_ACCOUNT, 1);
        this.notifier.addStep(STEP_RESOLVE_TOPIC, 1);
        this.notifier.addStep(STEP_RESOLVE_MESSAGE, 1);
        this.notifier.addStep(STEP_UPDATE_UUID, 1);
        this.notifier.addStep(STEP_IMPORT_SCHEMAS, 20);
        this.notifier.addStep(STEP_SAVE, 1);
        this.notifier.addStep(STEP_IMPORT_TAGS, 1);
        this.notifier.start();

        await this.resolveAccount(
            user,
            this.notifier.getStep(STEP_RESOLVE_ACCOUNT),
            userId
        );
        await this.resolveTopic(
            user,
            topicId,
            this.notifier.getStep(STEP_RESOLVE_TOPIC),
            userId
        );
        const components = await this.resolveMessages(
            messageIds,
            logger,
            this.notifier.getStep(STEP_RESOLVE_MESSAGE),
            userId
        );
        const topics = new Set(components.map((s) => s.topicId));

        await this.dataPreparation(
            category,
            components,
            user,
            false,
            this.notifier.getStep(STEP_IMPORT_SCHEMAS),  // Estimate only
            userId
        );

        this.notifier.startStep(STEP_UPDATE_UUID);
        await this.updateUUIDs(components);
        await this.validateDefs(components);
        this.notifier.completeStep(STEP_UPDATE_UUID);

        this.notifier.startStep(STEP_SAVE);
        await this.saveSchemas(
            components,
            this.notifier.getStep(STEP_IMPORT_SCHEMAS),
            userId,
            schemasIds,
            user,
        );
        this.notifier.completeStep(STEP_SAVE);

        await this.importTags(
            topics,
            this.notifier.getStep(STEP_IMPORT_TAGS),
            userId
        );

        this.notifier.complete();

        return {
            schemasMap: this.schemasMapping,
            errors: this.errors,
            warnings: this.warnings
        };
    }
}
