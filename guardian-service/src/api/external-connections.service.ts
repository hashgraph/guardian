import { ApiResponse } from '../api/helpers/api-response.js';
import { DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { ExternalConnection } from '@guardian/common/entity/external-connection';
import { Policy } from '@guardian/common/entity/policy';
import { PolicyTool } from '@guardian/common/entity/tool';
import { PolicyModule } from '@guardian/common/entity/module';
import { MessageError, MessageResponse } from '@guardian/common/models/message-response';
import { NotificationHelper } from '@guardian/common/notification/notification-helper';
import { PinoLogger } from '@guardian/common/helpers/pino-logger';
import { SecretManager } from '@guardian/common/secret-manager/secret-manager';
import { Workers } from '@guardian/common/helpers/workers';
import { assertConnectionHost, connectionIssues, connectionSecretPath } from '@guardian/common/external-data/connection';
import { findExternalReferences } from '@guardian/common/external-data/references';
import { resolveCredential } from '@guardian/common/external-data/request';
import { IAuthUser } from '@guardian/common/interfaces/auth.interface';
import { IExternalConnection, IExternalConnectionUsage, MessageAPI, WorkerTaskType } from '@guardian/interfaces';

const TEST_MAX_BYTES = 64 * 1024;

/**
 * Connection as returned by the API. Never contains the key.
 */
function toDTO(row: ExternalConnection, usedBy?: IExternalConnectionUsage[]): IExternalConnection {
    return {
        id: row.id,
        name: row.name,
        title: row.title,
        baseUrl: row.baseUrl,
        auth: row.auth,
        keyScope: (row.keyScope as any) || 'instance',
        timeoutMs: row.timeoutMs,
        schemaVersion: row.schemaVersion || 1,
        preset: row.preset || null,
        createdBy: row.createdBy,
        updatedAt: row.updateDate,
        keySet: !!row.keySet,
        ...(usedBy ? { usedBy } : {})
    };
}

/**
 * Policies, tools and modules that use each connection
 */
async function findUsages(): Promise<Map<string, (IExternalConnectionUsage & { ownerId?: string })[]>> {
    const usages = new Map<string, (IExternalConnectionUsage & { ownerId?: string })[]>();
    const add = (type: 'policy' | 'tool' | 'module', items: any[]) => {
        for (const item of items) {
            let connections: string[];
            try {
                connections = findExternalReferences(item.config).connections;
            } catch {
                continue;
            }
            for (const name of connections) {
                if (!usages.has(name)) {
                    usages.set(name, []);
                }
                usages.get(name).push({
                    id: item.id,
                    name: item.name,
                    status: item.status,
                    owner: item.owner,
                    ownerId: item.ownerId,
                    type
                });
            }
        }
    };
    // Only the fields that are read. The scan has no filter on the config: data sources are found
    // by walking it (`findExternalReferences`), wherever they are. Only policies have `ownerId`.
    const fields = ['id', 'name', 'status', 'owner', 'config'];
    const [policies, tools, modules] = await Promise.all([
        new DataBaseHelper(Policy).find({}, { fields: [...fields, 'ownerId'] as any }),
        new DataBaseHelper(PolicyTool).find({}, { fields: fields as any }),
        new DataBaseHelper(PolicyModule).find({}, { fields: fields as any })
    ]);
    add('policy', policies);
    add('tool', tools);
    add('module', modules);
    // published first
    const order = (u: IExternalConnectionUsage) => (u.status === 'PUBLISH' ? 0 : 1);
    for (const list of usages.values()) {
        list.sort((a, b) => order(a) - order(b) || String(a.name).localeCompare(String(b.name)));
    }
    return usages;
}

function strip(usages: (IExternalConnectionUsage & { ownerId?: string })[] = []): IExternalConnectionUsage[] {
    return usages.map(({ ownerId, ...rest }) => rest);
}

function actor(user: IAuthUser): string {
    return user?.did || user?.username || user?.id;
}

/**
 * Connect to the message broker methods of working with external connections.
 */
export async function externalConnectionsAPI(logger: PinoLogger): Promise<void> {
    const connections = () => new DataBaseHelper(ExternalConnection);

    const fail = async (error: any, user?: IAuthUser) => {
        await logger.error(error, ['GUARDIAN_SERVICE'], user?.id);
        return new MessageError(error);
    };

    ApiResponse(MessageAPI.GET_CONNECTIONS, async (msg: { user: IAuthUser, name?: string }) => {
        try {
            const rows = await connections().find(msg?.name ? { name: msg.name } : {});
            const usages = await findUsages();
            rows.sort((a, b) => String(a.name).localeCompare(String(b.name)));
            return new MessageResponse(rows.map((row) => toDTO(row, strip(usages.get(row.name)))));
        } catch (error) {
            return await fail(error, msg?.user);
        }
    });

    ApiResponse(MessageAPI.CREATE_CONNECTION, async (msg: { user: IAuthUser, connection: any, key?: string }) => {
        try {
            const input = msg?.connection;
            const issues = connectionIssues(input);
            if (issues.length) {
                throw new Error(issues.join('; '));
            }
            if (await connections().findOne({ name: input.name })) {
                throw new Error(`A connection named "${input.name}" already exists`);
            }
            const needsKey = input.auth.type !== 'none';
            if (needsKey && !msg.key) {
                throw new Error('The key is required');
            }
            await assertConnectionHost(input.baseUrl);
            const timeoutMs = input.timeoutMs ?? 10000;
            const key = needsKey ? msg.key : '';
            await SecretManager.New().setSecrets(connectionSecretPath(input.name), {
                key, baseUrl: input.baseUrl, auth: input.auth, timeoutMs
            });
            const row = connections().create({
                name: input.name,
                title: input.title,
                baseUrl: input.baseUrl,
                auth: input.auth,
                keyScope: 'instance',
                timeoutMs,
                schemaVersion: 1,
                keySet: !!key,
                createdBy: actor(msg.user),
                updatedBy: actor(msg.user)
            });
            return new MessageResponse(toDTO(await connections().save(row)));
        } catch (error) {
            return await fail(error, msg?.user);
        }
    });

    ApiResponse(MessageAPI.UPDATE_CONNECTION, async (msg: { user: IAuthUser, name: string, connection: any, key?: string }) => {
        try {
            const row = await connections().findOne({ name: msg?.name });
            if (!row) {
                throw new Error('Connection is not found');
            }
            const input = { ...msg.connection, name: row.name };
            const issues = connectionIssues(input);
            if (issues.length) {
                throw new Error(issues.join('; '));
            }
            await assertConnectionHost(input.baseUrl);
            const secretManager = SecretManager.New();
            const path = connectionSecretPath(row.name);
            const existing = await secretManager.getSecrets(path);
            const needsKey = input.auth.type !== 'none';
            // The stored key is only kept while it goes to the same place: with another base URL or
            // authentication it would be sent to a host the key was never entered for.
            const sameTarget = input.baseUrl === row.baseUrl
                && JSON.stringify(input.auth) === JSON.stringify(row.auth);
            const key = needsKey ? (msg.key || (sameTarget ? existing?.key : '') || '') : '';
            if (needsKey && !key) {
                throw new Error(msg.key === undefined && !sameTarget
                    ? 'The key must be entered again when the base URL or the authentication changes'
                    : 'The key is required');
            }
            const timeoutMs = input.timeoutMs ?? row.timeoutMs ?? 10000;
            await secretManager.setSecrets(path, { key, baseUrl: input.baseUrl, auth: input.auth, timeoutMs });
            row.title = input.title;
            row.baseUrl = input.baseUrl;
            row.auth = input.auth;
            row.timeoutMs = timeoutMs;
            row.keySet = !!key;
            row.updatedBy = actor(msg.user);
            await connections().update(row);
            return new MessageResponse(toDTO(row));
        } catch (error) {
            return await fail(error, msg?.user);
        }
    });

    ApiResponse(MessageAPI.DELETE_CONNECTION, async (msg: { user: IAuthUser, name: string }) => {
        try {
            const row = await connections().findOne({ name: msg?.name });
            if (!row) {
                throw new Error('Connection is not found');
            }
            const used = (await findUsages()).get(row.name) || [];
            // The Secret Manager has no delete operation: the current version is overwritten with blanks.
            // Earlier versions stay in stores that keep history (Vault KV v2, AWS, Azure, GCP).
            await SecretManager.New().setSecrets(connectionSecretPath(row.name), {
                key: '', baseUrl: '', auth: { type: 'none' }, timeoutMs: 0
            });
            await connections().remove(row);

            const owners = new Map<string, string[]>();
            for (const item of used) {
                if (item.type === 'policy' && item.ownerId) {
                    if (!owners.has(item.ownerId)) {
                        owners.set(item.ownerId, []);
                    }
                    owners.get(item.ownerId).push(item.name);
                }
            }
            for (const [userId, names] of owners) {
                try {
                    await NotificationHelper.info(
                        `External connection "${row.name}" was deleted`,
                        `Policies that use it: ${names.join(', ')}. Users of these policies can no longer load records from it.`,
                        userId
                    );
                } catch (error) {
                    await logger.error(error, ['GUARDIAN_SERVICE'], msg.user?.id);
                }
            }
            return new MessageResponse({ usedBy: strip(used) });
        } catch (error) {
            return await fail(error, msg?.user);
        }
    });

    ApiResponse(MessageAPI.TEST_CONNECTION, async (msg: { user: IAuthUser, name: string, path: string }) => {
        try {
            const row = await connections().findOne({ name: msg?.name });
            if (!row) {
                throw new Error('Connection is not found');
            }
            let target: URL;
            try {
                if (typeof msg.path !== 'string' || !msg.path.startsWith('/') || msg.path.startsWith('//')) {
                    throw new Error();
                }
                target = new URL('http://placeholder' + msg.path);
            } catch {
                throw new Error('Path must start with / and be a valid path');
            }
            const query: { [name: string]: string } = {};
            target.searchParams.forEach((value, name) => { query[name] = value; });
            const started = Date.now();
            try {
                const response = await new Workers().addNonRetryableTask({
                    type: WorkerTaskType.HTTP_REQUEST,
                    data: {
                        payload: {
                            descriptor: {
                                connection: row.name, method: 'GET', path: target.pathname, query, body: null, format: 'json'
                            },
                            credential: resolveCredential({ name: row.name, keyScope: 'instance' }),
                            maxBytes: TEST_MAX_BYTES
                        }
                    }
                }, { priority: 10 });
                return new MessageResponse({
                    ok: response.status < 400,
                    status: response.status,
                    contentType: response.contentType,
                    latencyMs: Date.now() - started
                });
            } catch (error) {
                return new MessageResponse({
                    ok: false,
                    status: null,
                    error: String(error?.message || error),
                    latencyMs: Date.now() - started
                });
            }
        } catch (error) {
            return await fail(error, msg?.user);
        }
    });
}
