import { PolicyStatus, IOwner, IExternalBindings, IExternalDataSource } from '@guardian/interfaces';
import { ExternalSender, executeExternalRequest } from '@guardian/common/external-data/execute';
import { ExternalDataError } from '@guardian/common/external-data/errors';

/**
 * Longest part of the body that is returned, bytes
 */
export const PREVIEW_BYTES = 64 * 1024;

/**
 * What Try it needs from the outside
 */
export interface ITryDataSourceDeps {
    /**
     * Loads the policy
     */
    getPolicy: (policyId: string) => Promise<{ id?: string, status?: string } | null>;
    /**
     * Checks that the user can edit the policy; throws if not
     */
    access: (policy: any, owner: IOwner) => Promise<any>;
    /**
     * Sends the task to a worker
     */
    send: ExternalSender;
}

/**
 * Sends the request of an unsaved data source of a draft or dry-run policy and returns what the designer needs to
 * see. Never cached. The key stays with the worker: the task holds the request and a credential reference.
 * Problems of the request itself (the connection is missing, the registry refused) come back as `error`,
 * so that the designer sees them next to the request.
 * @param msg Message
 * @param deps Dependencies
 */
export async function tryDataSource(
    msg: {
        owner: IOwner,
        policyId: string,
        dataSource: IExternalDataSource,
        bindings?: IExternalBindings,
        filters?: { [name: string]: any },
        page?: number,
        pageSize?: number
    },
    deps: ITryDataSourceDeps
): Promise<any> {
    const policy = await deps.getPolicy(msg.policyId);
    await deps.access(policy, msg.owner);
    if (policy.status !== PolicyStatus.DRAFT && policy.status !== PolicyStatus.DRY_RUN) {
        throw new Error('Data sources can only be tried in a draft or a dry-run policy');
    }
    try {
        const result = await executeExternalRequest(
            msg.dataSource,
            msg.bindings,
            { filters: msg.filters, page: msg.page, pageSize: msg.pageSize },
            deps.send,
            { parse: false }
        );
        const raw = result.raw || '';
        return {
            descriptor: result.descriptor,
            status: result.status,
            contentType: result.contentType,
            raw: raw.length > PREVIEW_BYTES ? raw.slice(0, PREVIEW_BYTES) : raw,
            truncated: raw.length > PREVIEW_BYTES,
            fetchedAt: result.fetchedAt
        };
    } catch (error) {
        if (error instanceof ExternalDataError) {
            return { error: { code: error.code, message: error.message } };
        }
        throw error;
    }
}
