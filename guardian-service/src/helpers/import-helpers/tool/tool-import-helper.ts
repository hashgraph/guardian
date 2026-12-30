import { BlockType, GenerateUUIDv4, IOwner, IRootConfig, ModuleStatus, PolicyToolMetadata, SchemaCategory, SchemaStatus, TagType, TopicType } from '@guardian/interfaces';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { INotificationStep } from '@guardian/common/notification/notification-step.interface';
import { IToolComponents, ToolImportExport } from '@guardian/common/import-export/tool';
import { PolicyTool } from '@guardian/common/entity/tool';
import { replaceAllEntities, replaceAllVariables, SchemaFields } from '@guardian/common/helpers/utils';
import { Users } from '@guardian/common/helpers/users';
import { MessageAction } from '@guardian/hedera/message/message-action';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { MessageType } from '@guardian/hedera/message/message-type';
import { TagMessage } from '@guardian/hedera/message/tag-message';
import { ToolMessage } from '@guardian/hedera/message/tool-message';
import { TopicConfig } from '@guardian/hedera/topic';
import { TopicHelper } from '@guardian/hedera/topic-helper';
import { importTag } from '../tag/tag-import-helper.js';
import { SchemaImportExportHelper } from '../schema/schema-import-helper.js';
import { ImportToolMap, ImportToolResult, ImportToolResults } from './tool-import.interface.js';
import { resolveToolOverrides } from './tool-override-resolver.js';
import { matchesToolReference, verifyLocalViewTool, verifyViewToolArchive } from './verify-local-view-tool.js';

// backstop only - `visited` is what catches cycles
const MAX_TOOL_IMPORT_DEPTH = 32;

// Scoped to one approval. A child ZIP often contains only a message ID and
// hash, even when the policy also includes the child's full configuration.
interface ViewTools {
    definitions: Map<string, Partial<PolicyTool>>;
    resolved: Map<string, PolicyTool>;
}

export async function getToolSchemas(tools: PolicyTool[]): Promise<{ name: string; iri: string }[]> {
    const toolsSchemas = await DatabaseServer.getSchemas(
        {
            category: SchemaCategory.TOOL,
            topicId: { $in: tools.map((tool) => tool.topicId) },
        },
        {
            fields: ['name', 'iri'],
        }
    );
    const directTopicIds = new Set(tools.map((subTool) => subTool.topicId));
    const nestedTopicIds = new Set<string>();
    for (const subTool of tools) {
        for (const nestedTool of subTool.tools || []) {
            if (nestedTool?.topicId && !directTopicIds.has(nestedTool.topicId)) {
                nestedTopicIds.add(nestedTool.topicId);
            }
        }
    }
    if (nestedTopicIds.size) {
        const nestedSchemas = await DatabaseServer.getSchemas(
            {
                category: SchemaCategory.TOOL,
                topicId: { $in: Array.from(nestedTopicIds) },
            },
            {
                fields: ['name', 'iri'],
            }
        );
        const directNames = new Set(toolsSchemas.map((schema) => schema.name));
        const nestedIrisByName = new Map<string, Set<string>>();
        for (const schema of nestedSchemas) {
            if (directNames.has(schema.name)) {
                continue;
            }
            const iris = nestedIrisByName.get(schema.name) || new Set<string>();
            iris.add(schema.iri);
            nestedIrisByName.set(schema.name, iris);
        }
        for (const schema of nestedSchemas) {
            if (nestedIrisByName.get(schema.name)?.size === 1) {
                toolsSchemas.push(schema);
                nestedIrisByName.delete(schema.name);
            }
        }
    }
    return toolsSchemas.map(({ name, iri }) => ({ name, iri }));
}

/**
 * Import tools by messages
 * @param owner
 * @param messages
 * @param notifier
 * @param visited message ids on the current import path
 */
export async function importSubTools(
    hederaAccount: IRootConfig,
    messages: Partial<PolicyTool>[],
    user: IOwner,
    notifier: INotificationStep,
    userId: string | null,
    visited: Set<string> = new Set<string>(),
    viewPolicy: boolean | ViewTools = false
): Promise<ImportToolResults> {
    notifier.start();

    if (!messages?.length) {
        notifier.complete();
        return { tools: [], errors: [] };
    }

    const errors: any[] = [];
    const tools: any[] = [];
    notifier.setEstimate(messages.length);
    const view: ViewTools | undefined = viewPolicy === true ? {
        definitions: new Map(messages.filter(m => m?.config && m.messageId).map(m => [m.messageId, m])),
        resolved: new Map()
    } : viewPolicy || undefined;
    for (const message of messages) {
        try {
            const step = notifier.addStep(`${message.name || '-'}`);
            const definition = view?.definitions.get(message.messageId);
            const ref = definition && !message.config && matchesToolReference(message, definition)
                ? definition : message;
            const cached = view?.resolved.get(message.messageId);
            if (cached && !visited.has(message.messageId) && matchesToolReference(ref, cached) &&
                visited.size + (cached.tools?.length ?? 0) < MAX_TOOL_IMPORT_DEPTH) {
                step.start();
                step.complete();
                tools.push(cached);
                continue;
            }
            const importResult = await importToolByMessage(
                hederaAccount,
                message.messageId,
                user,
                step,
                userId,
                visited,
                view ? { ref, view } : undefined
            );
            if (importResult.tool) {
                tools.push(importResult.tool);
                if (!importResult.errors?.length) {
                    view?.resolved.set(message.messageId, importResult.tool);
                }
            }
            if (importResult.errors) {
                for (const error of importResult.errors) {
                    errors.push(error);
                }
            }
        } catch (error) {
            // Keep the underlying cause. Flattening every failure to 'Invalid
            // tool' makes a transient IPFS/Hedera error undiagnosable - the real
            // status only survives as an unattributed worker log line.
            errors.push({
                type: 'tool',
                name: message.name,
                messageId: message.messageId,
                error: error?.message || String(error) || 'Invalid tool'
            });
        }
    }

    notifier.complete();
    return {
        tools,
        errors
    };
}

/**
 * Import tool by message
 * @param owner
 * @param messages
 * @param notifier
 */
export async function importToolByMessage(
    hederaAccount: IRootConfig,
    messageId: string,
    user: IOwner,
    notifier: INotificationStep,
    userId: string | null,
    visited: Set<string> = new Set<string>(),
    resolution?: { ref: Partial<PolicyTool>, view: ViewTools }
): Promise<ImportToolResult> {
    // <-- Steps
    const STEP_LOAD_FILE = 'Load tool file';
    const STEP_SAVE_FILE_IN_DB = 'Save file in database';
    const STEP_PARSE_FILE = 'Parse tool file';
    const STEP_IMPORT_SCHEMAS = 'Import tool schemas';
    const STEP_IMPORT_TAGS = 'Import tool tags';
    // Steps -->

    notifier.addStep(STEP_LOAD_FILE);
    notifier.addStep(STEP_SAVE_FILE_IN_DB);
    notifier.addStep(STEP_PARSE_FILE);
    notifier.addStep(STEP_IMPORT_SCHEMAS);
    notifier.addStep(STEP_IMPORT_TAGS);
    notifier.start();

    notifier.startStep(STEP_LOAD_FILE);

    const messageServer = new MessageServer({
        operatorId: hederaAccount.hederaAccountId,
        operatorKey: hederaAccount.hederaAccountKey,
        signOptions: hederaAccount.signOptions
    });
    if (!messageId || typeof messageId !== 'string') {
        throw new Error('Invalid Message Id');
    }
    messageId = messageId.trim();

    /*
     * The getTool dedup below cannot catch this: createTool writes that row only
     * after the recursion returns, so a tool on the current path is invisible to
     * its own check and a self-referencing archive recursed without end.
     * `visited` is the path, not everything seen - the id is popped on the way
     * out, so a diamond still resolves twice instead of reading as a cycle.
     */
    if (visited.has(messageId)) {
        throw new Error(
            `Circular tool reference: "${messageId}" is already being imported further up the chain.`
        );
    }
    if (visited.size >= MAX_TOOL_IMPORT_DEPTH) {
        throw new Error(
            `Tool import nested deeper than ${MAX_TOOL_IMPORT_DEPTH} levels; refusing to continue.`
        );
    }
    visited.add(messageId);

    try {
    const viewReference = resolution?.ref;
    let verified = viewReference
        ? await verifyLocalViewTool(messageServer, viewReference, userId)
        : null;
    const message = verified?.publication ?? await messageServer
        .getMessage<ToolMessage>({
            messageId,
            loadIPFS: true,
            userId,
            interception: null
        });
    if (message.type !== MessageType.Tool) {
        throw new Error('Invalid Message Type');
    }
    if (message.action !== MessageAction.PublishTool) {
        throw new Error('Invalid Message Action');
    }
    if (!verified && !message.document) {
        throw new Error('File in body is empty');
    }

    let oldTool = verified?.tool ?? await DatabaseServer.getTool({ messageId });
    if (oldTool) {
        // A successful download must not revive a local row that failed verification.
        if (viewReference && !verified) {
            verified = await verifyLocalViewTool(messageServer, viewReference, userId, message);
            if (!verified) {
                throw new Error(`Existing tool ${messageId} does not match the published archive.`);
            }
            oldTool = verified.tool;
        }
        if (verified) {
            const nested = await importSubTools(
                hederaAccount, verified.children, user, notifier, userId, visited, resolution.view
            );
            if (nested.errors.length) {
                notifier.complete();
                return { tool: null, errors: nested.errors };
            }
            if (nested.tools.length) {
                oldTool = { ...oldTool, tools: flattenToolReferences(nested.tools) } as PolicyTool;
            }
            if (verified.missingSchemas.length) {
                await saveToolSchemas(verified.missingSchemas, message);
            }
        }
        if (
            oldTool.hash === message.hash &&
            oldTool.owner === message.owner
        ) {
            if (message.tagsTopicId) {
                const topic = await DatabaseServer.getTopicById(message.tagsTopicId);
                if (!topic) {
                    const tagsTopic = {
                        type: TopicType.TagsTopic,
                        topicId: message.tagsTopicId,
                        name: message.name || TopicType.TagsTopic,
                        description: message.description || TopicType.TagsTopic,
                        owner: user.owner,
                        policyId: message.id.toString(),
                        policyUUID: message.uuid
                    };
                    await DatabaseServer.saveTopic(tagsTopic);
                }
            }

            notifier.completeStep(STEP_LOAD_FILE);
            notifier.complete();
            return {
                tool: oldTool,
                errors: []
            };
        } else {
            throw new Error('Incorrect file hash');
        }
    }
    notifier.completeStep(STEP_LOAD_FILE);

    notifier.startStep(STEP_PARSE_FILE);
    let components: Omit<IToolComponents, 'tools'> & { tools: Partial<PolicyTool>[] };
    if (viewReference) {
        const checked = await verifyViewToolArchive(viewReference, message, message.document);
        if (!checked) {
            throw new Error(`Tool ${messageId} does not match its publication, policy or parent reference.`);
        }
        components = { ...checked.archive, tools: checked.children, schemas: checked.missingSchemas };
    } else {
        components = await ToolImportExport.parseZipFile(message.document);
    }

    // Import Tools
    const toolsResults = await importSubTools(
        hederaAccount, components.tools, user, notifier, userId, visited, resolution?.view
    );
    // A cached parent would take the oldTool shortcut on retry, hiding the
    // failed child. Stop before saving any ancestor in the VIEW import path.
    if (viewReference && toolsResults.errors.length) {
        notifier.complete();
        return { tool: null, errors: toolsResults.errors };
    }

    // saved after the recursion: a blob written before it is orphaned by anything
    // that throws in between, with no reference and no cleanup path
    notifier.startStep(STEP_SAVE_FILE_IN_DB);
    const buffer = Buffer.from(message.document);
    const contentFileId = await DatabaseServer.saveFile(GenerateUUIDv4(), buffer);
    notifier.completeStep(STEP_SAVE_FILE_IN_DB);

    delete components.tool._id;
    delete components.tool.id;

    components.tool.hash = message.hash;
    components.tool.uuid = message.uuid;
    components.tool.creator = message.owner;
    components.tool.owner = message.owner;
    components.tool.topicId = message.topicId.toString();
    components.tool.messageId = message.id;
    components.tool.status = ModuleStatus.PUBLISHED;

    await updateToolConfig(components.tool, viewReference ? toolsResults.tools : undefined);
    components.tool.contentFileId = contentFileId;
    const result = await DatabaseServer.createTool(components.tool);
    notifier.completeStep(STEP_PARSE_FILE);

    notifier.startStep(STEP_IMPORT_SCHEMAS);
    if (components.schemas?.length) {
        await saveToolSchemas(components.schemas, viewReference ? message : undefined);
    }

    const toolTags = components.tags?.filter((t: any) => t.entity === TagType.Tool) || [];
    if (message.tagsTopicId) {
        const tagsTopic = {
            type: TopicType.TagsTopic,
            topicId: message.tagsTopicId,
            name: message.name || TopicType.TagsTopic,
            description: message.description || TopicType.TagsTopic,
            owner: user.owner,
            policyId: message.id.toString(),
            policyUUID: message.uuid
        };
        await DatabaseServer.saveTopic(tagsTopic);

        const tagMessages = await messageServer.getMessages<TagMessage>({
            topicId: message.tagsTopicId,
            type: MessageType.Tag,
            action: MessageAction.PublishTag,
            userId
        });
        for (const tag of tagMessages) {
            if (tag.entity === TagType.Tool && tag.target === messageId) {
                toolTags.push({
                    uuid: tag.uuid,
                    name: tag.name,
                    description: tag.description,
                    owner: tag.owner,
                    entity: tag.entity,
                    target: tag.target,
                    status: 'History',
                    topicId: tag.topicId,
                    messageId: tag.id,
                    date: tag.date,
                    document: null,
                    uri: null,
                    id: null
                } as any);
            }
        }
    }
    notifier.completeStep(STEP_IMPORT_SCHEMAS);

    notifier.startStep(STEP_IMPORT_TAGS);
    await importTag(toolTags, result.id.toString());

    const errors: any[] = [];
    if (toolsResults.errors) {
        for (const error of toolsResults.errors) {
            errors.push(error);
        }
    }
    notifier.completeStep(STEP_IMPORT_TAGS);

    notifier.complete();
    return {
        tool: result,
        errors
    };
    } finally {
        visited.delete(messageId);
    }
}

/** File pointers and database identities in a published ZIP belong to its publisher. */
async function saveToolSchemas(schemas: IToolComponents['schemas'], viewMessage?: ToolMessage) {
    const rows = schemas.map(schema => {
        const data = { ...schema };
        if (viewMessage) {
            delete data._id;
            delete data.id;
            delete data.documentFileId;
            delete data.contextFileId;
            delete data._documentFileId;
            delete data._contextFileId;
            delete data.contentDocumentFileId;
            delete data.contentContextFileId;
            data.topicId = viewMessage.topicId.toString();
        }
        const row = DatabaseServer.createSchema(data);
        row.status = SchemaStatus.PUBLISHED;
        row.category = SchemaCategory.TOOL;
        return row;
    });
    await DatabaseServer.saveSchemas(rows);
}

/** Build the persisted list from the verified graph, including transitive dependencies. */
export function flattenToolReferences(tools: PolicyTool[]) {
    const result = new Map<string, Pick<PolicyTool, 'name' | 'version' | 'messageId' | 'topicId'>>();
    for (const tool of tools) {
        for (const { name, version, messageId, topicId } of [tool, ...(tool.tools ?? [])]) {
            result.set(messageId, {
                messageId, topicId,
                ...(name !== undefined && name !== null && { name }),
                ...(version !== undefined && version !== null && { version })
            });
        }
    }
    return [...result.values()];
}

/**
 * Check and update config file
 * @param tool
 *
 * @returns tool
 */
export async function updateToolConfig(tool: PolicyTool, verifiedChildren?: PolicyTool[]): Promise<PolicyTool> {
    tool.config = tool.config || {};
    tool.config.permissions = tool.config.permissions || [];
    tool.config.children = tool.config.children || [];
    tool.config.events = tool.config.events || [];
    tool.config.artifacts = tool.config.artifacts || [];
    tool.config.variables = tool.config.variables || [];
    tool.config.inputEvents = tool.config.inputEvents || [];
    tool.config.outputEvents = tool.config.outputEvents || [];
    tool.config.innerEvents = tool.config.innerEvents || [];

    if (verifiedChildren) {
        tool.tools = flattenToolReferences(verifiedChildren);
        return tool;
    }
    const toolIds = new Set<string>()
    findSubTools(tool.config, toolIds, true);
    const tools = await DatabaseServer.getTools({
        status: ModuleStatus.PUBLISHED,
        messageId: { $in: Array.from(toolIds.values()) }
    }, { fields: ['name', 'version', 'topicId', 'messageId', 'tools'] });
    const list = [];
    for (const row of tools) {
        list.push({
            name: row.name,
            version: row.version,
            topicId: row.topicId,
            messageId: row.messageId
        })
        if (row.tools) {
            for (const subTool of row.tools) {
                list.push(subTool);
            }
        }
    }
    tool.tools = list;

    return tool;
}

export function findSubTools(block: any, result: Set<string>, isRoot: boolean = false) {
    if (!block) {
        return;
    }
    if (block.blockType === BlockType.Tool && !isRoot) {
        if (block.messageId && typeof block.messageId === 'string') {
            result.add(block.messageId);
        }
    } else {
        if (Array.isArray(block.children)) {
            for (const child of block.children) {
                findSubTools(child, result);
            }
        }
    }
}

/**
 * Import tool by file
 * @param components
 */
export async function importToolByFile(
    user: IOwner,
    components: IToolComponents,
    metadata: PolicyToolMetadata,
    notifier: INotificationStep,
    userId: string | null
): Promise<ImportToolResult> {
    // <-- Steps
    const STEP_RESOLVE_ACCOUNT = 'Resolve Hedera account';
    const STEP_CREATE_TOPIC = 'Create topic';
    const STEP_CREATE_TOOL = 'Create tool in Hedera';
    const STEP_LINK_TOPIC = 'Link topic and tool';
    const STEP_IMPORT_SUB_SCHEMAS = 'Import sub-tools';
    const STEP_IMPORT_SCHEMAS = 'Import schemas';
    const STEP_SAVE = 'Save';
    const STEP_IMPORT_TAGS = 'Import tags';
    // Steps -->

    notifier.addStep(STEP_RESOLVE_ACCOUNT);
    notifier.addStep(STEP_CREATE_TOPIC);
    notifier.addStep(STEP_CREATE_TOOL);
    notifier.addStep(STEP_LINK_TOPIC);
    notifier.addStep(STEP_IMPORT_SUB_SCHEMAS);
    notifier.addStep(STEP_IMPORT_SCHEMAS);
    notifier.addStep(STEP_SAVE);
    notifier.addStep(STEP_IMPORT_TAGS);
    notifier.start();

    const {
        tool,
        tags,
        tools,
        schemas
    } = components;

    notifier.startStep(STEP_RESOLVE_ACCOUNT);
    const users = new Users();
    const root = await users.getHederaAccount(user.owner, userId);

    const { toolsMapping, preResolvedTools, toolsToImport } = await resolveToolOverrides(tools, metadata);

    delete tool._id;
    delete tool.id;
    delete tool.messageId;
    delete tool.version;
    delete tool.createDate;
    delete tool.tagsTopicId;

    tool.uuid = GenerateUUIDv4();
    tool.creator = user.creator;
    tool.owner = user.owner;
    tool.status = ModuleStatus.DRAFT;

    await updateToolConfig(tool);
    notifier.completeStep(STEP_RESOLVE_ACCOUNT);

    notifier.startStep(STEP_CREATE_TOPIC);
    const parent = await TopicConfig.fromObject(
        await DatabaseServer.getTopicByType(user.owner, TopicType.UserTopic), true, userId
    );
    const topicHelper = new TopicHelper(root.hederaAccountId, root.hederaAccountKey, root.signOptions);
    const topic = await topicHelper.create({
        type: TopicType.ToolTopic,
        name: tool.name || TopicType.ToolTopic,
        description: tool.description || TopicType.ToolTopic,
        owner: user.owner,
        targetId: null,
        targetUUID: null
    }, {
        admin: true,
        submit: true
    }, {
        userId
    });
    await topic.saveKeys(userId);
    notifier.completeStep(STEP_CREATE_TOPIC);

    notifier.startStep(STEP_CREATE_TOOL);
    const messageServer = new MessageServer({
        operatorId: root.hederaAccountId,
        operatorKey: root.hederaAccountKey,
        signOptions: root.signOptions
    });
    const message = new ToolMessage(MessageType.Tool, MessageAction.CreateTool);
    message.setDocument(tool);
    const messageStatus = await messageServer
        .setTopicObject(parent)
        .sendMessage(message, {
            sendToIPFS: true,
            memo: null,
            userId,
            interception: null
        });

    notifier.completeStep(STEP_CREATE_TOOL);

    notifier.startStep(STEP_LINK_TOPIC);
    await topicHelper.twoWayLink({
        topic,
        parent,
        rationale: messageStatus.getId(),
        userId
    });

    await DatabaseServer.saveTopic(topic.toObject());
    tool.topicId = topic.topicId;
    await DatabaseServer.updateTool(tool);
    notifier.completeStep(STEP_LINK_TOPIC);

    // Import Tools
    notifier.startStep(STEP_IMPORT_SUB_SCHEMAS);
    const toolsResult = await importSubTools(
        root,
        toolsToImport,
        user,
        notifier.getStep(STEP_IMPORT_SUB_SCHEMAS),
        userId
    );
    toolsResult.tools = [...preResolvedTools, ...toolsResult.tools];

    for (const toolMapping of toolsMapping) {
        const toolByMessageId = toolsResult.tools.find(
            (t) => t.messageId === toolMapping.messageId
        );
        toolMapping.newHash = toolByMessageId?.hash;
    }

    const toolsSchemas = await getToolSchemas(toolsResult.tools);
    notifier.completeStep(STEP_IMPORT_SUB_SCHEMAS);

    // Import Schemas
    notifier.startStep(STEP_IMPORT_SCHEMAS);
    const schemasResult = await SchemaImportExportHelper.importSchemaByFiles(
        schemas,
        user,
        {
            category: SchemaCategory.TOOL,
            topicId: tool.topicId,
            skipGenerateId: false,
            outerSchemas: toolsSchemas
        },
        notifier.getStep(STEP_IMPORT_SCHEMAS),
        userId
    );
    const schemasMap = schemasResult.schemasMap;
    notifier.completeStep(STEP_IMPORT_SCHEMAS);

    notifier.startStep(STEP_SAVE);

    // Replace id
    await replaceConfig(tool, schemasMap, toolsMapping);
    await updateToolConfig(tool);

    const item = await DatabaseServer.createTool(tool);
    const _topicRow = await DatabaseServer.getTopicById(topic.topicId);
    _topicRow.targetId = item.id.toString();
    _topicRow.targetUUID = item.uuid;
    await DatabaseServer.updateTopic(_topicRow);

    notifier.completeStep(STEP_SAVE);

    notifier.startStep(STEP_IMPORT_TAGS);
    if (Array.isArray(tags)) {
        const toolTags = tags.filter((t: any) => t.entity === TagType.Tool);
        await importTag(toolTags, item.id.toString());
    }

    const errors: any[] = [];
    if (schemasResult.errors) {
        for (const error of schemasResult.errors) {
            errors.push(error);
        }
    }
    if (toolsResult.errors) {
        for (const error of toolsResult.errors) {
            errors.push(error);
        }
    }
    notifier.completeStep(STEP_IMPORT_TAGS);
    notifier.complete();

    return {
        tool: item,
        errors,
        warnings: schemasResult.warnings || []
    };
}

/**
 * Convert errors to string
 * @param errors
 */
export function importToolErrors(errors: any[]): string {
    const schemas: string[] = [];
    const tools: string[] = [];
    const others: string[] = []
    for (const e of errors) {
        if (e.type === 'schema') {
            schemas.push(e.name);
        } else if (e.type === 'tool') {
            tools.push(e.name);
        } else {
            others.push(e.name);
        }
    }
    let message: string = 'Failed to import components:';
    if (schemas.length) {
        message += ` schemas: ${JSON.stringify(schemas)};`
    }
    if (tools.length) {
        message += ` tools: ${JSON.stringify(tools)};`
    }
    if (others.length) {
        message += ` others: ${JSON.stringify(others)};`
    }
    return message;
}

/**
 * Replace config
 * @param tool
 * @param schemasMap
 */
export async function replaceConfig(
    tool: PolicyTool,
    schemasMap: any[],
    tools: ImportToolMap[]
) {
    if (await DatabaseServer.getTool({ name: tool.name })) {
        tool.name = tool.name + '_' + Date.now();
    }

    for (const item of schemasMap) {
        replaceAllEntities(tool.config, SchemaFields, item.oldIRI, item.newIRI);
        replaceAllVariables(tool.config, 'Schema', item.oldIRI, item.newIRI);
    }

    for (const item of tools) {
        if (!item.newHash || !item.messageId) {
            continue;
        }
        replaceAllEntities(tool.config, ['messageId'], item.oldMessageId, item.messageId);
        replaceAllEntities(tool.config, ['hash'], item.oldHash, item.newHash);
    }
}

/**
 * Import tool by message
 * @param owner
 * @param messages
 * @param notifier
 */
export async function previewToolByMessage(messageId: string, userId: string | null): Promise<IToolComponents> {
    const oldTool = await DatabaseServer.getTool({ messageId });
    if (oldTool) {
        const subSchemas = await DatabaseServer.getSchemas({ topicId: oldTool.topicId });
        return {
            tool: oldTool,
            schemas: subSchemas,
            tags: [],
            tools: []
        }
    }

    messageId = messageId.trim();
    const message = await MessageServer
        .getMessage<ToolMessage>({
            messageId,
            loadIPFS: true,
            userId,
            interception: null
        });

    if (message.type !== MessageType.Tool) {
        throw new Error('Invalid Message Type');
    }
    if (message.action !== MessageAction.PublishTool) {
        throw new Error('Invalid Message Action');
    }
    if (!message.document) {
        throw new Error('File in body is empty');
    }

    return await ToolImportExport.parseZipFile(message.document);
}
