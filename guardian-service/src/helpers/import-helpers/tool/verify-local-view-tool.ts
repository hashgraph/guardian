import { isDeepStrictEqual } from 'node:util';
import { importer, type Blockstore } from 'ipfs-unixfs-importer';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import type { PolicyTool } from '@guardian/common/entity/tool';
import type { Schema } from '@guardian/common/entity/schema';
import { Hashing } from '@guardian/common/helpers/hashing';
import { type IToolComponents, ToolImportExport } from '@guardian/common/import-export/tool';
import { BlockType, ModuleStatus, SchemaCategory, SchemaStatus } from '@guardian/interfaces';
import { MessageAction } from '@guardian/hedera/message/message-action';
import { MessageType } from '@guardian/hedera/message/message-type';
import type { MessageServer } from '@guardian/hedera/message/message-server';
import type { SchemaMessage } from '@guardian/hedera/message/schema-message';
import type { ToolMessage } from '@guardian/hedera/message/tool-message';

async function matchesCid(input: string | Buffer, expected: string): Promise<boolean> {
    if (!input || !expected) {
        return false;
    }
    // Only compute identifiers. No blocks are stored or published. CIDv1
    // publishers can use either raw leaves or the older UnixFS layout.
    const content = typeof input === 'string' ? Buffer.from(input) : input;
    for (const rawLeaves of expected.startsWith('b') ? [true, false] : [false]) {
        for await (const file of importer([{ content }], {} as Blockstore, {
            cidVersion: rawLeaves ? 1 : 0, rawLeaves, onlyHash: true
        })) {
            if (file.cid.toString() === expected || file.cid.toV1().toString() === expected) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Older Guardian releases called updateSchemaDocument after publishing.
 * They rebuilt comment @ids with the new IPFS context URL. Recover only the
 * references attested by the already verified context, preserving JSON layout.
 * The reconstructed bytes must still match the published document CID.
 */
function legacyDocument(document: any, context: any, iri: string, uuid: string, contextCid: string): string | null {
    const term = iri.slice(1);
    const entry = context['@context']?.[term];
    const prefix = 'ipfs://' + contextCid;
    const original = 'schema:' + uuid;
    if (document.$id !== iri || entry?.['@id'] !== original + iri) {
        return null;
    }
    return JSON.stringify(document, (key, value) => {
        if (key !== '$comment' || typeof value !== 'string' || !value.includes(prefix + '#')) {
            return value;
        }
        const comment = JSON.parse(value);
        const id = comment?.['@id'];
        if (typeof id !== 'string' || !id.startsWith(prefix + '#')) {
            return value;
        }
        const target = comment.term === term ? entry : entry['@context']?.[comment.term];
        if (target?.['@id'] !== original + id.slice(prefix.length)) {
            return value;
        }
        return value.replace(/("@id"\s*:\s*")(ipfs:\/\/[^"]+)"/, (match, start, url) =>
            url === id ? start + target['@id'] + '"' : match);
    });
}

type VerifiedTool = {
    tool: PolicyTool;
    publication: ToolMessage;
    children: Partial<PolicyTool>[];
    missingSchemas: Schema[];
};

function matchesPublication(tool: PolicyTool, message: ToolMessage): boolean {
    return message?.type === MessageType.Tool && message.action === MessageAction.PublishTool &&
        message.id === tool.messageId && message.topicId?.toString() === tool.topicId &&
        message.toolTopicId === tool.topicId && message.owner === tool.owner &&
        message.uuid === tool.uuid && message.hash === tool.hash && !!message.getUrl()?.cid;
}

// Older imported configurations have empty arrays added by updateToolConfig.
// Compare the same defaults without modifying either persisted or published data.
function sameConfig(left: any, right: any): boolean {
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object' ||
        Array.isArray(left) || Array.isArray(right)) {
        return false;
    }
    const defaults = {
        permissions: [], children: [], events: [], artifacts: [], variables: [],
        inputEvents: [], outputEvents: [], innerEvents: []
    };
    return isDeepStrictEqual({ ...defaults, ...left }, { ...defaults, ...right });
}

// A policy can contain the full tool. Tool ZIPs normally carry just the
// child's message ID, owner and hash. Never use a file ID from either input.
export function matchesToolReference(
    ref: Partial<PolicyTool>, tool: Partial<PolicyTool>, archiveCreator?: string
): boolean {
    return ref.messageId === tool.messageId &&
        (ref.hash === undefined || ref.hash === null || ref.hash === tool.hash) &&
        // Historical policy and nested tool exports put the creator DID in owner.
        // Only the authenticated tool ZIP can attest a different creator.
        (ref.owner === undefined || ref.owner === null || ref.owner === tool.owner || ref.owner === archiveCreator) &&
        (ref.topicId === undefined || ref.topicId === null || ref.topicId === tool.topicId) &&
        (ref.uuid === undefined || ref.uuid === null || ref.uuid === tool.uuid) &&
        (ref.config === undefined || ref.config === null || sameConfig(ref.config, tool.config));
}

/**
 * The database's tools list is flattened and can be stale. Walk the direct
 * edges of the verified configuration, binding each to its published hash.
 */
function childrenOf(local: PolicyTool, references: Partial<PolicyTool>[], archive = false): Partial<PolicyTool>[] | null {
    const children = new Map<string, Partial<PolicyTool>>();
    const byId = new Map(references.map(ref => [ref.messageId, ref]));
    const stack = [...(local.config.children ?? [])];
    while (stack.length) {
        const block = stack.pop();
        if (block.blockType !== BlockType.Tool) {
            stack.push(...(block.children ?? []));
            continue;
        }
        const id = block.messageId;
        const ref = byId.get(id);
        const hash = block.hash ?? ref?.hash;
        if (!id || typeof id !== 'string' || !hash || (archive && !ref) || (ref?.hash && ref.hash !== hash) ||
            (children.has(id) && children.get(id).hash !== hash)) {
            return null;
        }
        children.set(id, { ...ref, name: ref?.name ?? block.tag, messageId: id, hash });
    }
    if ((archive && children.size !== references.length) ||
        (!children.size && (local.tools?.length || references.length))) {
        return null;
    }
    return [...children.values()];
}

function validRow(schema: Schema, tool: PolicyTool): boolean {
    return schema.status === SchemaStatus.PUBLISHED &&
        schema.topicId === tool.topicId && schema.category === SchemaCategory.TOOL &&
        !!schema.document && typeof schema.document === 'object' &&
        !!schema.context && typeof schema.context === 'object';
}

async function localSchemas(tool: PolicyTool): Promise<Schema[]> {
    return DatabaseServer.getSchemas({ topicId: tool.topicId, category: SchemaCategory.TOOL });
}

/** A full embedded config and separately published schema CIDs suffice without a ZIP. */
async function verifyDefinition(
    tool: PolicyTool, server: MessageServer, ref: Partial<PolicyTool>, userId: string | null
): Promise<VerifiedTool | null> {
    const messages = await server.getMessages<ToolMessage | SchemaMessage>({
        topicId: tool.topicId, type: [MessageType.Tool, MessageType.Schema], userId
    });
    const publications = messages.filter((m): m is ToolMessage => m.type === MessageType.Tool);
    const publication = publications[0];
    if (publications.length !== 1 || !matchesPublication(tool, publication)) {
        return null;
    }

    const expected = new Map<string, SchemaMessage>();
    for (const m of messages) {
        if (m.type !== MessageType.Schema) {
            continue;
        }
        const schema = m as SchemaMessage;
        const iri = '#' + schema.uuid + '&' + schema.version;
        if (schema.topicId?.toString() !== tool.topicId ||
            schema.action !== MessageAction.PublishSchema || schema.owner !== tool.owner ||
            !schema.uuid || !schema.version || expected.has(iri) ||
            !(Number(schema.index) < Number(publication.index))) {
            return null;
        }
        expected.set(iri, schema);
    }
    if (!expected.size) {
        return null;
    }
    const local = await localSchemas(tool);
    if (local.length !== expected.size) {
        return null;
    }
    for (const schema of local) {
        const published = expected.get(schema.iri);
        if (!published || !validRow(schema, tool)) {
            return null;
        }
        const [document, context] = published.getUrls();
        if (!document?.cid || !context?.cid || !await matchesCid(JSON.stringify(schema.context), context.cid)) {
            return null;
        }
        if (!await matchesCid(JSON.stringify(schema.document), document.cid)) {
            const legacy = legacyDocument(schema.document, schema.context, schema.iri, published.uuid, context.cid);
            if (!legacy || !await matchesCid(legacy, document.cid)) {
                return null;
            }
        }
        expected.delete(schema.iri);
    }
    const children = childrenOf(tool, ref.tools ?? []);
    return children && { tool, publication, children, missingSchemas: [] };
}

/** Only accept the exact bytes published on Hedera. Use the standard tool ZIP reader. */
export async function verifyViewToolArchive(
    ref: Partial<PolicyTool>, publication: ToolMessage, bytes: Buffer, local?: PolicyTool
): Promise<(VerifiedTool & { archive: IToolComponents }) | null> {
    const topicId = publication.topicId?.toString();
    if (!topicId || !publication.owner || !publication.uuid || !Buffer.isBuffer(bytes) || !bytes.length ||
        Hashing.base58.encode(Hashing.sha256.digest(bytes)) !== publication.hash ||
        !await matchesCid(bytes, publication.getUrl()?.cid)) {
        return null;
    }
    const archive = await ToolImportExport.parseZipFile(bytes);
    if (archive.tool.owner && archive.tool.owner !== publication.owner) {
        return null;
    }
    const tool = local ?? Object.assign(archive.tool, {
        topicId, messageId: publication.id, hash: publication.hash,
        uuid: publication.uuid, owner: publication.owner
    });
    if (!matchesPublication(tool, publication) ||
        !matchesToolReference(ref, tool, archive.tool.creator) ||
        !sameConfig(archive.tool.config, tool.config)) {
        return null;
    }
    const children = childrenOf(tool, archive.tools, true);
    if (!children) {
        return null;
    }

    // A prior failed import may have saved the tool before its schemas.
    // Only restore missing rows. Never overwrite conflicts or reuse duplicate IRIs.
    const missing = new Map<string, Schema>();
    for (const schema of archive.schemas) {
        if (!schema.iri || missing.has(schema.iri) || !schema.document || typeof schema.document !== 'object' ||
            !schema.context || typeof schema.context !== 'object' ||
            (schema.topicId && schema.topicId !== tool.topicId)) {
            return null;
        }
        missing.set(schema.iri, schema);
    }
    for (const row of await localSchemas(tool)) {
        const schema = missing.get(row.iri);
        if (!schema || !validRow(row, tool) || row.name !== schema.name ||
            !isDeepStrictEqual(schema.document, row.document) || !isDeepStrictEqual(schema.context, row.context)) {
            return null;
        }
        missing.delete(row.iri);
    }
    return { tool, publication, children, missingSchemas: [...missing.values()], archive };
}

export async function verifyLocalViewTool(
    server: MessageServer,
    ref: Partial<PolicyTool>,
    userId: string | null,
    downloaded?: ToolMessage
): Promise<VerifiedTool | null> {
    if (!ref.messageId) {
        return null;
    }
    try {
        const tools = await DatabaseServer.getTools({ messageId: ref.messageId }, { limit: 2 });
        const tool = tools[0];
        if (tools.length !== 1 || tool.status !== ModuleStatus.PUBLISHED ||
            !tool.owner || !tool.hash || !tool.uuid || !tool.topicId || !tool.config ||
            typeof tool.config !== 'object') {
            return null;
        }
        if (!downloaded && ref.config && ref.hash && matchesToolReference(ref, tool)) {
            // A missing or corrupt GridFS link does not invalidate an independently verified definition.
            const verified = await verifyDefinition(tool, server, ref, userId).catch(() => null);
            if (verified) {
                return verified;
            }
        }
        if (!downloaded && !tool.contentFileId) {
            return null;
        }
        const publication = downloaded ?? await server.getMessage<ToolMessage>({
            messageId: tool.messageId, loadIPFS: false, userId, interception: null
        });
        if (!matchesPublication(tool, publication)) {
            return null;
        }
        const bytes = downloaded ? downloaded.document : await DatabaseServer.loadFile(tool.contentFileId);
        return await verifyViewToolArchive(ref, publication, bytes, tool);
    } catch {
        // Local read failures are not evidence of a match. Let the caller try IPFS.
        return null;
    }
}
