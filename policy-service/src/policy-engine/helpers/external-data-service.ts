import { WorkerTaskType, IExternalBindings, IExternalDataSource, ExternalDataErrorCode } from '@guardian/interfaces';
import { ExternalDataError } from '@guardian/common/external-data/errors';
import { Workers } from '@guardian/common/helpers/workers';
import { executeExternalRequest, assertSuccessful, ExternalSender, IExternalResult } from '@guardian/common/external-data/execute';
import { buildRequest, descriptorKey, IRequestInput } from '@guardian/common/external-data/request';
import { project } from '@guardian/common/external-data/response';

/**
 * How long an answer is kept, ms
 */
export const CACHE_TTL_MS = 60 * 1000;
/**
 * How old an answer must be before a refresh asks the registry again, ms. A refresh of a younger answer is served from
 * the cache, so that nobody can use up the rate limit of the shared key by refreshing in a loop.
 */
export const REFRESH_MIN_AGE_MS = 10 * 1000;
/**
 * How many answers are kept
 */
export const CACHE_MAX_ENTRIES = 200;

/**
 * Context of a request
 */
export interface IExternalContext {
    /**
     * Skip the cache (the refresh button), unless the answer is younger than REFRESH_MIN_AGE_MS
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
        const now = this.now();
        if (cached && cached.expires > now && !(context.refresh && now - (cached.expires - CACHE_TTL_MS) >= REFRESH_MIN_AGE_MS)) {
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

let shared: ExternalDataService | null = null;

/**
 * The service of this policy process. Blocks share it, so that the cache is shared and refresh has something to skip.
 */
export function sharedExternalDataService(): ExternalDataService {
    return shared || (shared = new ExternalDataService());
}

/**
 * A filter a block shows to users
 */
export interface IExternalFilter {
    name: string;
    label: string;
    type: string;
    minLength?: number;
    options?: { value: string; label: string }[];
}

/**
 * The parameters of a data source that a block shows as filters: the ones the block binds as `filter`, and the ones
 * it does not bind that the data source itself marks as filters (E6)
 * @param ds Data source
 * @param bindings Block bindings
 */
export function viewFilters(ds: IExternalDataSource, bindings: IExternalBindings | null | undefined): IExternalFilter[] {
    const filters: IExternalFilter[] = [];
    for (const parameter of ds.parameters || []) {
        const source = bindings?.[parameter.name]?.source ?? parameter.mode;
        if (source === 'filter') {
            filters.push({
                name: parameter.name,
                label: parameter.label || parameter.name,
                type: parameter.type || 'text',
                minLength: parameter.minLength,
                options: parameter.options
            });
        }
    }
    return filters;
}

/**
 * Reads the filter values of a request: `filter.<name>=value`, or `filter[name]=value` parsed to an object
 * @param query Query of the request
 */
export function filtersFromQuery(query: any): { [name: string]: string } {
    const filters: { [name: string]: string } = {};
    for (const key of Object.keys(query || {})) {
        if (key.startsWith('filter.')) {
            filters[key.slice('filter.'.length)] = query[key];
        }
    }
    if (query?.filter && typeof query.filter === 'object') {
        for (const key of Object.keys(query.filter)) {
            filters[key] = query.filter[key];
        }
    }
    return filters;
}

/**
 * The typed state of an error for the browser (E11). Anything that is not a typed error is `unavailable`,
 * and its text is not passed on.
 * @param error Error
 */
export function errorState(error: any): { code: string; message: string } {
    if (error instanceof ExternalDataError) {
        return { code: error.code, message: error.message };
    }
    return { code: ExternalDataErrorCode.Unavailable, message: 'The request failed' };
}

const DEFAULT_PAGE_SIZE = 10;

/**
 * Page size of a request: the one asked for, else the one of the block
 * @param options Options of the block
 * @param query Query of the request
 */
export function pageSizeOf(options: any, query: any): number {
    const wanted = Number.parseInt(query?.pageSize, 10);
    const configured = Number.parseInt(options?.pageSize, 10);
    if (Number.isInteger(wanted) && wanted > 0) {
        return wanted;
    }
    return Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_PAGE_SIZE;
}

/**
 * Reads a page of a data source for a block and fills the common part of the answer of `getData`: the columns, the
 * filters, the page, the items and the total, or the typed error (E11). Shared by the blocks that show records.
 * @param service Service of requests
 * @param ref Block reference
 * @param options Options of the block: `dataSource`, `parameters`, `columns`, `pageSize`
 * @param query Query of the request
 * @param result Answer, changed in place
 */
export async function readExternalPage(service: ExternalDataService, ref: any, options: any, query: any, result: any): Promise<void> {
    const ds = resolveDataSource(ref, options?.dataSource);
    if (!ds) {
        result.error = errorState(new ExternalDataError('invalid-request', 'The data source of the block does not exist'));
        return;
    }
    const paths = Array.isArray(options.columns) && options.columns.length
        ? options.columns
        : (ds.fields || []).map((field) => field.path);
    result.columns = paths.map((path: string) => ({
        path,
        label: (ds.fields || []).find((field) => field.path === path)?.label || path
    }));
    result.filters = viewFilters(ds, options.parameters);
    const page = Number.parseInt(query?.page, 10);
    result.page = Number.isInteger(page) && page > 0 ? page : 1;
    try {
        const answer = await service.execute(ds, options.parameters, {
            filters: filtersFromQuery(query),
            page: result.page,
            pageSize: result.pageSize
        }, { refresh: query?.refresh === 'true' || query?.refresh === true });
        const { items, total } = service.project(ds, answer.parsed);
        result.items = items;
        result.total = total;
        result.fetchedAt = answer.fetchedAt;
    } catch (error) {
        result.error = errorState(error);
    }
}

/**
 * The lookup addon among the children of a request block, if it has one
 * @param ref Block reference of the request block
 */
export function lookupAddonOf(ref: any): any | null {
    return (ref?.children || []).find((child: any) => child?.blockType === 'externalLookupAddon') || null;
}

/**
 * What a request block tells its form about the lookup addon: only its id, the form asks the addon for the rest
 * @param ref Block reference of the request block
 */
export function lookupInfo(ref: any): { lookup?: { id: string } } {
    const addon = lookupAddonOf(ref);
    return addon ? { lookup: { id: addon.uuid } } : {};
}

/**
 * What a draft keeps of the lookup step: the data source, the copied form fields and the banner texts.
 * Anything else the browser sent is dropped, and a value that is not in this shape yields nothing.
 * @param value Value sent with the draft
 */
export function sanitizeLookupDraft(value: any): { dataSource: string; fields: string[]; banner: string; summary: string } | null {
    if (!value || typeof value !== 'object' || typeof value.dataSource !== 'string' || !Array.isArray(value.fields)) {
        return null;
    }
    return {
        dataSource: value.dataSource.slice(0, 200),
        fields: value.fields.filter((name: any) => typeof name === 'string').slice(0, 200).map((name: string) => name.slice(0, 200)),
        banner: typeof value.banner === 'string' ? value.banner.slice(0, 500) : '',
        summary: typeof value.summary === 'string' ? value.summary.slice(0, 500) : ''
    };
}
