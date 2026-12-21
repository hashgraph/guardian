import { ExternalDataErrorCode, IExternalDataSource } from '@guardian/interfaces';

/**
 * Problem found in a data source
 */
export interface IDataSourceIssue {
    /**
     * Error code
     */
    code: ExternalDataErrorCode;
    /**
     * Message
     */
    message: string;
}

const CONNECTION_NAME = /^[a-z0-9-]+$/;

/**
 * Collects the problems of a data source. Values reserved for later versions (E1–E11) are reported as problems.
 * @param ds Data source
 */
export function dataSourceIssues(ds: IExternalDataSource): IDataSourceIssue[] {
    const issues: IDataSourceIssue[] = [];
    const add = (message: string, code = ExternalDataErrorCode.InvalidRequest) => issues.push({ code, message });
    if (!ds || typeof ds !== 'object') {
        add('Data source is not an object');
        return issues;
    }
    if (ds.schemaVersion !== 1) {
        add(`Unsupported data source schema version: ${ds.schemaVersion}`);
    }
    if (typeof ds.connection !== 'string' || !CONNECTION_NAME.test(ds.connection)) {
        add('Data source connection is not set or has an invalid name');
    }
    if (ds.method !== 'GET') {
        add(`Unsupported method: ${ds.method}`);
    }
    const path = ds.path;
    if (
        typeof path !== 'string' ||
        !path.startsWith('/') ||
        path.startsWith('//') ||
        /[?#{}\\]/.test(path) ||
        path.split('/').some((s) => s === '.' || s === '..') ||
        /[\u0000-\u001F\s]/.test(path)
    ) {
        add('Data source path must be a plain absolute path such as /projects');
    }
    const names = new Set<string>();
    for (const p of ds.parameters || []) {
        if (!p || typeof p.name !== 'string' || !p.name) {
            add('Parameter without a name');
            continue;
        }
        if (names.has(p.name)) {
            add(`Duplicate parameter: ${p.name}`);
        }
        names.add(p.name);
        if (p.in !== 'query') {
            add(`Parameter ${p.name}: location "${p.in}" is not supported`);
        }
        if (p.mode !== 'fixed' && p.mode !== 'filter') {
            add(`Parameter ${p.name}: unknown use "${p.mode}"`);
        }
        if (p.mode === 'filter') {
            if (!['text', 'date', 'select'].includes(p.type)) {
                add(`Parameter ${p.name}: unknown input type "${p.type}"`);
            }
            if (p.type === 'select' && !(Array.isArray(p.options) && p.options.every((o) => o && typeof o.value === 'string'))) {
                add(`Parameter ${p.name}: options must be value / label pairs`);
            }
        }
    }
    if (ds.paging) {
        if (ds.paging.type !== 'page' || !ds.paging.pageParam || !ds.paging.sizeParam) {
            add('Paging must define page and size parameters');
        } else if (names.has(ds.paging.pageParam) || names.has(ds.paging.sizeParam)) {
            add('Paging parameters must not repeat the data source parameters');
        }
    }
    if (!ds.response || typeof ds.response !== 'object') {
        add('Response is not described');
    } else {
        if (ds.response.format !== 'json') {
            add(`Unsupported response format: ${ds.response.format}`, ExternalDataErrorCode.UnsupportedFormat);
        }
        if (typeof ds.response.itemsPath !== 'string') {
            add('Response items path is not set');
        }
    }
    for (const f of ds.fields || []) {
        if (!f || typeof f.path !== 'string' || !f.path) {
            add('Field without a path');
        }
    }
    return issues;
}

/**
 * Validates a data source
 * @param ds Data source
 * @returns messages, empty if the data source is valid
 */
export function validateDataSource(ds: IExternalDataSource): string[] {
    return dataSourceIssues(ds).map((i) => i.message);
}
