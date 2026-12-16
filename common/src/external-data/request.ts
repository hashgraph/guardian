import {
    ExternalDataErrorCode,
    ExternalKeyScope,
    ICredentialReference,
    IExternalBindings,
    IExternalDataSource,
    IExternalParameter,
    IRequestDescriptor
} from '@guardian/interfaces';
import { ExternalDataError } from './errors.js';
import { dataSourceIssues } from './data-source.js';

/**
 * User input of a request
 */
export interface IRequestInput {
    /**
     * Filter values by parameter name
     */
    filters?: { [name: string]: any };
    /**
     * Page number
     */
    page?: number;
    /**
     * Page size
     */
    pageSize?: number;
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_TEXT_LENGTH = 200;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function invalid(message: string): never {
    throw new ExternalDataError(ExternalDataErrorCode.InvalidRequest, message);
}

function checkFilter(parameter: IExternalParameter, value: any): string {
    if (typeof value !== 'string' && typeof value !== 'number') {
        invalid(`Filter ${parameter.name} must be a string`);
    }
    const text = String(value);
    if (parameter.type === 'select') {
        if (!(parameter.options || []).some((o) => o.value === text)) {
            invalid(`Filter ${parameter.name}: value is not in the list of options`);
        }
    } else if (parameter.type === 'date') {
        if (!DATE.test(text) || Number.isNaN(Date.parse(text))) {
            invalid(`Filter ${parameter.name} must be a date (YYYY-MM-DD)`);
        }
    } else {
        if (text.length > MAX_TEXT_LENGTH) {
            invalid(`Filter ${parameter.name} is too long`);
        }
        if (text.length < (parameter.minLength || 0)) {
            invalid(`Filter ${parameter.name} needs at least ${parameter.minLength} characters`);
        }
    }
    return text;
}

/**
 * Builds the canonical request descriptor (E8) from a data source, block bindings and user input.
 * Nothing is concatenated into the URL here: values are only set as query parameters of declared parameters,
 * the host and the path are never influenced by user input. The descriptor contains no key material.
 * @param ds Data source
 * @param bindings Block bindings (E6)
 * @param input User input
 */
export function buildRequest(
    ds: IExternalDataSource,
    bindings: IExternalBindings | null | undefined,
    input: IRequestInput
): IRequestDescriptor {
    const issue = dataSourceIssues(ds)[0];
    if (issue) {
        throw new ExternalDataError(issue.code, issue.message);
    }
    bindings = bindings || {};
    const filters = input?.filters || {};
    const query: { [name: string]: string } = {};
    const declared = new Map<string, IExternalParameter>();

    for (const parameter of ds.parameters || []) {
        declared.set(parameter.name, parameter);
        const binding = bindings[parameter.name];
        let source: string;
        let value: string | undefined;
        if (binding) {
            source = binding.source;
            value = binding.source === 'fixed' ? binding.value : undefined;
            if (source === 'fixed' && value === undefined) {
                value = parameter.mode === 'fixed' ? parameter.value : undefined;
            }
        } else {
            source = parameter.mode;
            value = parameter.value;
        }
        if (source === 'document') {
            invalid(`Parameter ${parameter.name}: document bindings are not supported`);
        }
        if (source === 'fixed') {
            if (value !== undefined && value !== null && value !== '') {
                query[parameter.name] = String(value);
            }
            continue;
        }
        if (source !== 'filter') {
            invalid(`Parameter ${parameter.name}: unknown binding "${source}"`);
        }
        const given = filters[parameter.name];
        if (given !== undefined && given !== null && given !== '') {
            query[parameter.name] = checkFilter(parameter, given);
        }
    }

    for (const name of Object.keys(filters)) {
        const parameter = declared.get(name);
        const binding = bindings[name];
        const isFilter = parameter && (binding ? binding.source === 'filter' : parameter.mode === 'filter');
        if (!isFilter) {
            invalid(`Unknown or fixed parameter: ${name}`);
        }
    }

    if (ds.paging) {
        const { pageParam, sizeParam, firstPage, maxPageSize } = ds.paging;
        const first = Number.isInteger(firstPage) ? firstPage : 1;
        const max = Number.isInteger(maxPageSize) && maxPageSize > 0 ? maxPageSize : DEFAULT_PAGE_SIZE;
        const page = Number.isInteger(input?.page) ? Math.max(input.page, first) : first;
        const size = Number.isInteger(input?.pageSize) && input.pageSize > 0
            ? Math.min(input.pageSize, max)
            : Math.min(DEFAULT_PAGE_SIZE, max);
        query[pageParam] = String(page);
        query[sizeParam] = String(size);
    }

    const sorted: { [name: string]: string } = {};
    for (const name of Object.keys(query).sort()) {
        sorted[name] = query[name];
    }
    return {
        connection: ds.connection,
        method: ds.method,
        path: ds.path,
        query: sorted,
        body: null,
        format: ds.response.format
    };
}

/**
 * Serialized descriptor, used as the cache key. Keys are sorted at every level.
 * @param descriptor Descriptor
 */
export function descriptorKey(descriptor: IRequestDescriptor): string {
    const sort = (value: any): any => {
        if (Array.isArray(value)) {
            return value.map(sort);
        }
        if (value && typeof value === 'object') {
            const result: any = {};
            for (const key of Object.keys(value).sort()) {
                result[key] = sort(value[key]);
            }
            return result;
        }
        return value;
    };
    return JSON.stringify(sort(descriptor));
}

/**
 * Chooses the credential for a connection (E2). The only place that does so.
 * For the `instance` scope the worker reads the key itself, so the reference carries no ticket.
 * @param connection Connection (name and key scope)
 * @param context Request context (reserved for user-scoped keys)
 */
export function resolveCredential(
    connection: { name: string; keyScope?: ExternalKeyScope },
    context?: any
): ICredentialReference {
    const scope = connection.keyScope || 'instance';
    if (scope !== 'instance') {
        throw new ExternalDataError(
            ExternalDataErrorCode.CredentialMissing,
            `Key scope "${scope}" is not supported`
        );
    }
    return { connection: connection.name, ticket: null };
}
