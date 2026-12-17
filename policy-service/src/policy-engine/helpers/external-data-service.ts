import { WorkerTaskType, IExternalBindings, IExternalDataSource } from '@guardian/interfaces';
import { Workers } from '@guardian/common/helpers/workers';
import { executeExternalRequest, assertSuccessful, ExternalSender, IExternalResult } from '@guardian/common/external-data/execute';
import { buildRequest, descriptorKey, IRequestInput } from '@guardian/common/external-data/request';
import { project } from '@guardian/common/external-data/response';

/**
 * How long an answer is kept, ms
 */
export const CACHE_TTL_MS = 60 * 1000;
/**
 * How many answers are kept
 */
export const CACHE_MAX_ENTRIES = 200;

/**
 * Context of a request
 */
export interface IExternalContext {
    /**
     * Skip the cache (the refresh button)
     */
    refresh?: boolean;
}

/**
 * Sends the task to a worker. The task carries the request and a credential reference only.
 */
const sendToWorker: ExternalSender = async (task) => {
    return await new Workers().addNonRetryableTask({
        type: WorkerTaskType.HTTP_REQUEST,
        data: { payload: task }
    }, { priority: 10 });
};

/**
 * Finds a data source for a block: the nearest block up the tree (the block itself, its parents, the root of the
 * policy, tool or module) that lists it in `externalDataSources`.
 * @param block Block reference
 * @param id Data source id
 */
export function resolveDataSource(block: any, id: string): IExternalDataSource | null {
    for (let current = block; current; current = current.parent) {
        const list = current.options?.externalDataSources;
        const found = Array.isArray(list) ? list.find((item: any) => item?.id === id) : null;
        if (found) {
            return found;
        }
    }
    return null;
}

/**
 * Runs the requests of data sources for blocks (E7). Answers are kept for a short time per request;
 * the key of the cache is the canonical request, which holds no key material.
 */
export class ExternalDataService {
    private readonly cache = new Map<string, { expires: number, result: IExternalResult }>();

    constructor(
        private readonly send: ExternalSender = sendToWorker,
        private readonly now: () => number = () => Date.now()
    ) { }

    /**
     * Executes a request of a data source. Error answers are thrown as typed errors.
     * @param ds Data source
     * @param bindings Block bindings
     * @param input User input
     * @param context Context
     */
    public async execute(
        ds: IExternalDataSource,
        bindings: IExternalBindings | null | undefined,
        input: IRequestInput,
        context: IExternalContext = {}
    ): Promise<IExternalResult> {
        const key = descriptorKey(buildRequest(ds, bindings, input));
        const cached = this.cache.get(key);
        if (!context.refresh && cached && cached.expires > this.now()) {
            return cached.result;
        }
        const result = await executeExternalRequest(ds, bindings, input, this.send);
        assertSuccessful(result);
        this.remember(key, result);
        return result;
    }

    /**
     * Extracts items and the total (E7)
     * @param ds Data source
     * @param parsed Parsed body
     */
    public project(ds: IExternalDataSource, parsed: any) {
        return project(ds, parsed);
    }

    private remember(key: string, result: IExternalResult): void {
        this.cache.delete(key);
        this.cache.set(key, { expires: this.now() + CACHE_TTL_MS, result });
        while (this.cache.size > CACHE_MAX_ENTRIES) {
            this.cache.delete(this.cache.keys().next().value);
        }
    }
}
