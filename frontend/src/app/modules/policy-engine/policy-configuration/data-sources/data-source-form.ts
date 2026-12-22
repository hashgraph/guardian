import { IExternalDataSource, IExternalParameter } from '@guardian/interfaces';

/**
 * What a filter asks the user for
 */
export type ParameterInput = 'text' | 'options' | 'date';

/**
 * Node of the tree of a response, for picking paths by clicking
 */
export interface IResponseNode {
    /**
     * Key, or the index of the sample item of a list
     */
    key: string;
    /**
     * Path from the root of the body
     */
    path: string;
    /**
     * Kind of the value
     */
    kind: 'object' | 'array' | 'value';
    /**
     * Short text of a plain value
     */
    preview: string;
    /**
     * Content of an object or the sample item of a list
     */
    children?: IResponseNode[];
}

/**
 * A new data source with the defaults of the first version: GET, JSON, paged by page and size
 * @param id Id
 * @param connection Connection name
 */
export function emptyDataSource(id: string, connection: string = ''): IExternalDataSource {
    return {
        id,
        name: '',
        schemaVersion: 1,
        basedOn: null,
        connection,
        method: 'GET',
        path: '/',
        parameters: [],
        paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
        response: { format: 'json', itemsPath: '', totalPath: '', maxBytes: 5 * 1024 * 1024 },
        fields: []
    };
}

/**
 * A new parameter: a filter that takes text
 */
export function newParameter(): IExternalParameter {
    return { name: '', label: '', in: 'query', mode: 'filter', type: 'text' };
}

/**
 * Input of a parameter. A fixed value is typed as text.
 * @param parameter Parameter
 */
export function parameterInput(parameter: IExternalParameter): ParameterInput {
    if (parameter.mode !== 'filter') {
        return 'text';
    }
    return parameter.type === 'select' ? 'options' : parameter.type === 'date' ? 'date' : 'text';
}

/**
 * Makes a parameter a fixed value or a filter for users, dropping what no longer applies
 * @param parameter Parameter
 * @param use Use
 */
export function setParameterUse(parameter: IExternalParameter, use: 'fixed' | 'filter'): void {
    if (use === 'fixed') {
        parameter.mode = 'fixed';
        delete parameter.type;
        delete parameter.options;
        delete parameter.minLength;
        parameter.value = parameter.value ?? '';
    } else {
        parameter.mode = 'filter';
        delete parameter.value;
        parameter.type = parameter.type || 'text';
    }
}

/**
 * Sets the input of a filter. The options are kept only for a list.
 * @param parameter Parameter
 * @param input Input
 */
export function setParameterInput(parameter: IExternalParameter, input: ParameterInput): void {
    if (input === 'options') {
        parameter.type = 'select';
        parameter.options = parameter.options || [];
    } else {
        parameter.type = input;
        delete parameter.options;
    }
}

/**
 * The request line of the Try it panel: the fixed values, the sample filters and the first page
 * @param ds Data source
 * @param samples Sample filter values by parameter name
 */
export function requestLine(ds: IExternalDataSource, samples: { [name: string]: any }): string {
    const query: { [name: string]: string } = {};
    for (const parameter of ds.parameters || []) {
        if (!parameter.name) {
            continue;
        }
        const value = parameter.mode === 'fixed' ? parameter.value : samples?.[parameter.name];
        if (value !== undefined && value !== null && value !== '') {
            query[parameter.name] = String(value);
        }
    }
    if (ds.paging) {
        query[ds.paging.pageParam] = String(ds.paging.firstPage ?? 1);
        query[ds.paging.sizeParam] = '1';
    }
    const text = Object.keys(query).sort().map((name) => `${encodeURIComponent(name)}=${encodeURIComponent(query[name])}`).join('&');
    return `${ds.method} ${ds.path}${text ? '?' + text : ''}`;
}

/**
 * Reads a value by a path with dot notation and array indexes (`a.b[0].c`)
 * @param value Value
 * @param path Path
 */
export function readPath(value: any, path: string): any {
    if (!path) {
        return value;
    }
    let current = value;
    for (const token of path.replace(/\[(\d+)\]/g, '.$1').split('.').filter((t) => t.length)) {
        if (current === null || current === undefined || typeof current !== 'object') {
            return undefined;
        }
        current = current[token];
    }
    return current;
}

/**
 * Distinct values of a field of the items of a response, as options (the designer does not type them)
 * @param ds Data source
 * @param parsed Parsed response
 * @param name Name of the parameter, which is the name of the field
 */
export function optionsFromResponse(ds: IExternalDataSource, parsed: any, name: string): { value: string; label: string }[] {
    const list = readPath(parsed, ds.response.itemsPath);
    if (!Array.isArray(list)) {
        return [];
    }
    const seen = new Set<string>();
    for (const item of list) {
        const value = item?.[name];
        if (typeof value === 'string' || typeof value === 'number') {
            seen.add(String(value));
        }
    }
    return Array.from(seen).map((value) => ({ value, label: value }));
}

/**
 * Tree of a response: the first item stands for each list
 * @param value Parsed response
 * @param path Path of the value
 */
export function responseTree(value: any, path: string = ''): IResponseNode[] {
    const join = (key: string) => (path ? `${path}.${key}` : key);
    if (Array.isArray(value)) {
        return value.length ? [describe('0', `${path}[0]`, value[0])] : [];
    }
    if (value && typeof value === 'object') {
        return Object.keys(value).map((key) => describe(key, join(key), value[key]));
    }
    return [];
}

function describe(key: string, path: string, value: any): IResponseNode {
    if (Array.isArray(value)) {
        return { key, path, kind: 'array', preview: `[${value.length}]`, children: responseTree(value, path) };
    }
    if (value && typeof value === 'object') {
        return { key, path, kind: 'object', preview: '', children: responseTree(value, path) };
    }
    return { key, path, kind: 'value', preview: JSON.stringify(value) };
}

/**
 * Adds a field, or removes it when it is there
 * @param ds Data source
 * @param path Path of the field in an item
 * @param label Label, the last name of the path by default
 */
export function toggleField(ds: IExternalDataSource, path: string, label?: string): void {
    const index = ds.fields.findIndex((f) => f.path === path);
    if (index >= 0) {
        ds.fields.splice(index, 1);
        return;
    }
    const last = path.split('.').pop() || path;
    ds.fields.push({ path, label: label || last.replace(/\[\d+\]/g, '') });
}

/**
 * Click on a key of the response: a list sets the path of the items, a value of an item toggles a field,
 * a number outside the items sets the path of the total
 * @param ds Data source
 * @param parsed Parsed response
 * @param path Path of the clicked key
 */
export function pickFromResponse(ds: IExternalDataSource, parsed: any, path: string): void {
    const value = readPath(parsed, path);
    if (Array.isArray(value)) {
        ds.response.itemsPath = ds.response.itemsPath === path ? '' : path;
        return;
    }
    const prefix = ds.response.itemsPath ? `${ds.response.itemsPath}[0].` : '';
    if (prefix && path.startsWith(prefix)) {
        toggleField(ds, path.slice(prefix.length));
        return;
    }
    if (typeof value === 'number' || (typeof value === 'string' && value !== '' && !Number.isNaN(Number(value)))) {
        ds.response.totalPath = ds.response.totalPath === path ? '' : path;
    }
}

/**
 * Short text of the fields of a data source
 * @param ds Data source
 */
export function fieldsSummary(ds: IExternalDataSource): string {
    const fields = ds.fields || [];
    if (!fields.length) {
        return 'No fields yet';
    }
    return `${fields.length} ${fields.length === 1 ? 'field' : 'fields'}: ${fields.map((f) => f.label || f.path).join(', ')}`;
}

/**
 * Tags of the blocks that use a data source
 * @param blocks Blocks of the policy
 * @param id Data source id
 */
export function usedBy(blocks: { tag: string, properties: any }[], id: string): string[] {
    return blocks.filter((block) => block.properties?.dataSource === id).map((block) => block.tag);
}

/**
 * What stops a data source from being saved. The server checks the rest when the policy is validated.
 * @param ds Data source
 */
export function dataSourceProblems(ds: IExternalDataSource): string[] {
    const problems: string[] = [];
    if (!ds.name?.trim()) {
        problems.push('Name is required');
    }
    if (!ds.connection) {
        problems.push('Choose a connection');
    }
    if (typeof ds.path !== 'string' || !/^\/[^?#\s]*$/.test(ds.path)) {
        problems.push('Path must start with / and have no query');
    }
    const names = new Set<string>();
    for (const parameter of ds.parameters || []) {
        const name = parameter.name?.trim();
        if (!name) {
            problems.push('A parameter has no name');
        } else if (names.has(name)) {
            problems.push(`Parameter ${name} is listed twice`);
        }
        names.add(name);
    }
    return problems;
}

/**
 * JSON of the data sources for a file. The connection is by name; nothing secret is in a data source.
 * @param list Data sources
 */
export function serializeExport(list: IExternalDataSource[]): string {
    return JSON.stringify({ externalDataSources: list }, null, 2);
}

/**
 * Reads an exported file: a list `{ externalDataSources }`, an array, or one data source
 * @param text File content
 */
export function parseImport(text: string): { dataSources: IExternalDataSource[], error?: string } {
    let json: any;
    try {
        json = JSON.parse(text);
    } catch {
        return { dataSources: [], error: 'The file is not valid JSON' };
    }
    const list = Array.isArray(json) ? json : Array.isArray(json?.externalDataSources) ? json.externalDataSources : json ? [json] : [];
    const valid = list.filter((item: any) => item && typeof item === 'object' && typeof item.name === 'string' && typeof item.path === 'string' && item.response);
    if (!valid.length || valid.length !== list.length) {
        return { dataSources: [], error: 'The file has no data source' };
    }
    return { dataSources: valid };
}

/**
 * Adds imported data sources. One with the name of an existing one replaces it (keeping its id) or, when
 * replacing is not chosen, is added with a numbered name and a new id.
 * @param existing Data sources of the policy
 * @param incoming Imported data sources
 * @param replace Replace the ones that have the same name
 * @param newId Makes an id
 */
export function importDataSources(
    existing: IExternalDataSource[],
    incoming: IExternalDataSource[],
    replace: boolean,
    newId: () => string
): IExternalDataSource[] {
    const result = existing.slice();
    for (const item of incoming) {
        const index = result.findIndex((d) => d.name === item.name);
        if (index >= 0 && replace) {
            result[index] = { ...item, id: result[index].id };
            continue;
        }
        let name = item.name;
        for (let n = 2; result.some((d) => d.name === name); n++) {
            name = `${item.name} (${n})`;
        }
        const taken = result.some((d) => d.id === item.id);
        result.push({ ...item, name, id: item.id && !taken && index < 0 ? item.id : newId() });
    }
    return result;
}

/**
 * Saves text as a file in the browser
 * @param fileName File name
 * @param text Content
 */
export function downloadJson(fileName: string, text: string): void {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
}

/**
 * File name of an exported data source
 * @param name Name of the data source
 */
export function exportFileName(name: string): string {
    const slug = (name || 'data-source').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return `${slug || 'data-source'}.data-source.json`;
}

/**
 * A connection that an imported policy uses, as the import preview lists it
 */
export interface IImportConnection {
    name: string;
    dataSources: number;
    blocks: number;
    exists: boolean;
}

/**
 * The connections the user chose in the import preview, for the import metadata: a connection that is missing here
 * and left unbound is not listed; one that exists here is bound to itself unless another was chosen
 * @param rows Connections used by the policy
 * @param choices Chosen connection by name in the policy; an empty value leaves it unbound
 */
export function connectionMapping(rows: IImportConnection[], choices: { [name: string]: string }): { [name: string]: string } {
    const mapping: { [name: string]: string } = {};
    for (const row of rows) {
        const chosen = choices[row.name] ?? (row.exists ? row.name : '');
        if (chosen) {
            mapping[row.name] = chosen;
        }
    }
    return mapping;
}

/**
 * An option of the connection select of an import row
 */
export interface IConnectionOption {
    value: string;
    label: string;
}

/**
 * The options of the connection select of a row: the connections of this instance, each with its base URL because
 * names are chosen per instance. "Leave unbound" is only for a name that is missing here; a name that exists would
 * resolve anyway. The connection of the same name stays an option when the list is not available.
 * @param row Connection used by the policy
 * @param available Connections of this instance
 */
export function connectionOptions(row: IImportConnection, available: { name: string; baseUrl?: string }[]): IConnectionOption[] {
    const options: IConnectionOption[] = row.exists ? [] : [{ value: '', label: 'Leave unbound' }];
    for (const item of available) {
        options.push({ value: item.name, label: item.baseUrl ? `${item.name} – ${item.baseUrl}` : item.name });
    }
    if (row.exists && !available.some((item) => item.name === row.name)) {
        options.push({ value: row.name, label: row.name });
    }
    return options;
}

/**
 * Default choice of each connection: the one of the same name if it exists here, otherwise unbound
 * @param rows Connections used by the policy
 */
export function defaultConnectionChoices(rows: IImportConnection[]): { [name: string]: string } {
    const choices: { [name: string]: string } = {};
    for (const row of rows) {
        choices[row.name] = row.exists ? row.name : '';
    }
    return choices;
}
