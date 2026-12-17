import { IExternalBindings, IExternalDataSource } from '@guardian/interfaces';

/**
 * How a block uses a parameter of the data source (E6)
 */
export type BindingMode = 'default' | 'fixed' | 'filter';

/**
 * A parameter row of the block inspector
 */
export interface IParameterRow {
    name: string;
    label: string;
    mode: BindingMode;
    value: string;
}

/**
 * The parameters of a data source with what the block does with each: nothing listed means the data source decides
 * @param ds Data source
 * @param bindings Bindings of the block
 */
export function parameterRows(ds: IExternalDataSource | null | undefined, bindings: IExternalBindings | null | undefined): IParameterRow[] {
    return (ds?.parameters || []).map((parameter) => {
        const binding = bindings?.[parameter.name];
        return {
            name: parameter.name,
            label: parameter.label || parameter.name,
            mode: binding?.source === 'fixed' || binding?.source === 'filter' ? binding.source : 'default',
            value: binding?.source === 'fixed' ? (binding.value ?? '') : ''
        };
    });
}

/**
 * Sets how the block uses a parameter. `default` removes the binding, so the data source's own mode and value apply.
 * @param bindings Bindings of the block, changed in place
 * @param name Parameter name
 * @param mode How the block uses it
 * @param value Fixed value
 * @returns the bindings
 */
export function setBinding(bindings: IExternalBindings, name: string, mode: BindingMode, value: string = ''): IExternalBindings {
    if (mode === 'default') {
        delete bindings[name];
    } else if (mode === 'filter') {
        bindings[name] = { source: 'filter' };
    } else {
        bindings[name] = { source: 'fixed', value };
    }
    return bindings;
}

/**
 * Drops the bindings of parameters the data source does not have (after another data source was chosen)
 * @param ds Data source
 * @param bindings Bindings of the block, changed in place
 */
export function pruneBindings(ds: IExternalDataSource | null | undefined, bindings: IExternalBindings): IExternalBindings {
    const names = new Set((ds?.parameters || []).map((parameter) => parameter.name));
    for (const name of Object.keys(bindings)) {
        if (!names.has(name)) {
            delete bindings[name];
        }
    }
    return bindings;
}

/**
 * Moves a column. An empty list means all fields, so it is left as it is.
 * @param columns Chosen columns
 * @param index Position
 * @param delta -1 up, 1 down
 */
export function moveColumn(columns: string[], index: number, delta: number): string[] {
    const target = index + delta;
    if (target < 0 || target >= columns.length || index < 0 || index >= columns.length) {
        return columns;
    }
    const result = columns.slice();
    [result[index], result[target]] = [result[target], result[index]];
    return result;
}

/**
 * Fields of the data source that are not columns yet
 * @param ds Data source
 * @param columns Chosen columns
 */
export function freeFields(ds: IExternalDataSource | null | undefined, columns: string[] | undefined): { path: string; label: string }[] {
    const chosen = new Set(columns || []);
    return (ds?.fields || []).filter((field) => !chosen.has(field.path));
}

/**
 * Text for "Updated N min ago"
 * @param iso Time of the answer
 * @param now Now
 */
export function updatedAgo(iso: string | null | undefined, now: number = Date.now()): string {
    if (!iso) {
        return '';
    }
    const minutes = Math.floor(Math.max(0, now - new Date(iso).getTime()) / 60000);
    if (minutes < 1) {
        return 'Updated just now';
    }
    return `Updated ${minutes} min ago`;
}

/**
 * Message for a typed error state (E11). Unknown codes get a generic message.
 * @param code Error code
 */
export function errorTitle(code: string | null | undefined): string {
    switch (code) {
        case 'connection-missing':
            return 'The registry is not connected on this Guardian instance';
        case 'rate-limited':
            return 'The registry is busy';
        case 'bad-response':
            return 'The registry answered in an unexpected way';
        case 'unauthorized':
        case 'unavailable':
        default:
            return 'The registry is unavailable';
    }
}

/**
 * A row of the field mapping of the lookup addon: a form field filled from a field of the record
 */
export interface IMappingRow {
    field: string;
    source: string;
}

/**
 * Fields of the form that are not mapped yet
 * @param fields Fields of the form
 * @param mapping Rows of the mapping
 */
export function unmappedFields<T extends { name: string }>(fields: T[], mapping: IMappingRow[] | undefined): T[] {
    const mapped = new Set((mapping || []).map((row) => row.field));
    return fields.filter((field) => !mapped.has(field.name));
}

/**
 * Adds a row to the mapping. A form field is mapped once.
 * @param mapping Rows of the mapping
 * @param field Form field
 * @param source Field of the record
 */
export function addMappingRow(mapping: IMappingRow[] | undefined, field: string, source: string): IMappingRow[] {
    const rows = (mapping || []).slice();
    if (field && !rows.some((row) => row.field === field)) {
        rows.push({ field, source });
    }
    return rows;
}
