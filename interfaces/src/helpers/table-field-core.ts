import { ITableField } from '../interface/table-field.interface.js';
import { SchemaField } from '../interface/schema-field.interface.js';

export const TABLE_FORMULA_MAX_ROWS = 10000;

export const TABLE_MAX_BYTES = 10 * 1024 * 1024;

export interface ITableFormulaColumn {
    key: string;
    name: string;
    values: unknown[];
}

export interface ITableFormulaEntry {
    values: unknown[];
}

export type TableFormulaEntries = ITableFormulaEntry | TableFormulaEntries[];

export interface ITableFormulaEntryColumn extends ITableFormulaColumn {
    entries: TableFormulaEntries;
}

export interface ITableFormulaNumbers {
    values: number[];
    replacements: number;
}

type TableFormulaPack = Record<string, {
    rows: any[];
    columnKeys: string[];
}>;

/**
 * Returns the message shown when tables are larger than TABLE_MAX_BYTES.
 */
export function getTableTooLargeMessage(bytes: number): string {
    return `Tables are too large (${(bytes / (1024 * 1024)).toFixed(1)} MB). The limit is ${TABLE_MAX_BYTES / (1024 * 1024)} MB.`;
}

/**
 * Returns true if the value is a plain object (i.e., created via object literal or Object).
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
    const isDefined = value !== null && value !== undefined;
    if (!isDefined) {
        return false;
    }

    const isObjectType = typeof value === 'object';
    if (!isObjectType) {
        return false;
    }

    return (value as object).constructor === Object;
}

/**
 * Returns true if the value is a TableValue-like object (has type === "table").
 */
export function isTableValue(value: unknown): value is ITableField {
    const isPlain = isPlainObject(value);
    if (!isPlain) {
        return false;
    }

    return (value as any).type === 'table';
}

function parseTableFormulaValue(value: unknown): ITableField | null {
    if (typeof value === 'string') {
        try {
            const parsed = JSON.parse(value);
            return isTableValue(parsed) ? parsed : null;
        } catch {
            return null;
        }
    }

    return isTableValue(value) ? value : null;
}

function resolveOneTableFormulaColumn(
    value: unknown,
    columnKey: string,
    tablesPack?: TableFormulaPack
): ITableFormulaColumn | null {
    const table = parseTableFormulaValue(value);
    if (!table || !Array.isArray(table.columnKeys) || !Array.isArray(table.columnNames)) {
        return null;
    }

    const columnIndex = table.columnKeys.indexOf(columnKey);
    if (columnIndex === -1 || typeof table.columnNames[columnIndex] !== 'string') {
        return null;
    }

    return {
        key: columnKey,
        name: table.columnNames[columnIndex],
        values: buildTableHelper(tablesPack).col(table, columnKey)
    };
}

function collectTableFormulaEntries(
    value: unknown,
    columnKey: string,
    tablesPack: TableFormulaPack | undefined,
    found: ITableFormulaColumn[]
): TableFormulaEntries {
    if (Array.isArray(value)) {
        return value.map((item) => collectTableFormulaEntries(item, columnKey, tablesPack, found));
    }

    const column = resolveOneTableFormulaColumn(value, columnKey, tablesPack);
    if (column) {
        found.push(column);
    }

    return { values: column ? column.values : [] };
}

export function getTableFormulaEntryLeaves(entries: TableFormulaEntries): ITableFormulaEntry[] {
    if (Array.isArray(entries)) {
        return entries.flatMap((entry) => getTableFormulaEntryLeaves(entry));
    }

    return [entries];
}

function readTableFormulaPath(value: unknown, keys: string[], index: number): unknown {
    if (index >= keys.length) {
        return value;
    }

    if (value === null || typeof value !== 'object') {
        return undefined;
    }

    const result: unknown = Reflect.get(value, keys[index]);
    if (Array.isArray(result)) {
        return result.map((item) => readTableFormulaPath(item, keys, index + 1));
    }

    return readTableFormulaPath(result, keys, index + 1);
}

export function getTableFormulaValueByPath(document: unknown, path: string): unknown {
    return readTableFormulaPath(document, path.split('.'), 0);
}

export function getTableFormulaSources(value: unknown): unknown[] {
    if (Array.isArray(value)) {
        return value.flatMap((item) => getTableFormulaSources(item));
    }

    return [value];
}

export function resolveTableFormulaEntries(
    value: unknown,
    columnKey: string,
    tablesPack?: TableFormulaPack,
    maxRows: number = TABLE_FORMULA_MAX_ROWS
): ITableFormulaEntryColumn | null {
    const columns: ITableFormulaColumn[] = [];
    const entries = collectTableFormulaEntries(value, columnKey, tablesPack, columns);

    if (columns.length === 0) {
        return null;
    }

    const result: ITableFormulaEntryColumn = {
        key: columnKey,
        name: columns[0].name,
        values: columns.flatMap((column) => column.values),
        entries
    };

    if (result.values.length > maxRows) {
        throw new Error(
            `Table column "${result.name}" has ${result.values.length} rows; `
            + `General formulas are limited to ${maxRows}`
        );
    }

    return result;
}

export function resolveTableFormulaColumn(
    value: unknown,
    columnKey: string,
    tablesPack?: TableFormulaPack,
    maxRows: number = TABLE_FORMULA_MAX_ROWS
): ITableFormulaColumn | null {
    const column = resolveTableFormulaEntries(value, columnKey, tablesPack, maxRows);
    if (!column) {
        return null;
    }

    return {
        key: column.key,
        name: column.name,
        values: column.values
    };
}

export function pickTableFormulaEntries(
    entries: TableFormulaEntries,
    indices: number[]
): unknown[] | null {
    const leaves = pickTableFormulaEntryLeaves(entries, indices);
    return leaves ? leaves.flatMap((leaf) => leaf.values) : null;
}

export function pickTableFormulaEntryLeaves(
    entries: TableFormulaEntries,
    indices: number[]
): ITableFormulaEntry[] | null {
    let node: TableFormulaEntries = Array.isArray(entries) ? entries : [entries];

    for (const index of indices) {
        if (!Array.isArray(node) || !Number.isInteger(index) || index === 0) {
            return null;
        }

        const position = index > 0 ? index - 1 : node.length + index;
        if (position < 0 || position >= node.length) {
            return null;
        }

        node = node[position];
    }

    return getTableFormulaEntryLeaves(node);
}

export function getTableFormulaScalar(value: unknown): number | string {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : String(value);
    }

    if (typeof value !== 'string') {
        return String(value ?? '');
    }

    const trimmed = value.trim();
    const unsigned = trimmed.replace(/^[+-]/, '');
    if (/^0\d/.test(unsigned)) {
        return value;
    }

    if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
        return value;
    }

    const parsed = Number(trimmed.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : value;
}

export function getTableFormulaNumbers(values: unknown[]): ITableFormulaNumbers {
    let replacements = 0;
    const numbers = values.map((value) => {
        const scalar = getTableFormulaScalar(value);
        if (typeof scalar === 'number') {
            return scalar;
        }
        replacements += 1;
        return 0;
    });

    return { values: numbers, replacements };
}

/**
 * Runtime helper injected into the Expression worker.
 */
export function buildTableHelper(
    tablesPack?: Record<string, { rows: any[]; columnKeys: string[] }>
) {
    type NormalizedTable = {
        type: 'table';
        columnKeys: string[];
        rows: Record<string, string>[];
        fileId?: string;
    };

    const emptyTable = (): NormalizedTable => {
        return {
            type: 'table',
            columnKeys: [],
            rows: []
        };
    };

    const toObject = (value: unknown): unknown => {
        if (value === null) {
            return emptyTable();
        }

        if (typeof value === 'string') {
            try {
                return JSON.parse(value);
            } catch {
                return emptyTable();
            }
        }

        return value;
    };

    const normalize = (value: unknown): NormalizedTable => {
        const maybeTable = toObject(value);

        if (!isTableValue(maybeTable)) {
            return emptyTable();
        }

        if (tablesPack && typeof maybeTable.fileId === 'string') {
            const packed = tablesPack[maybeTable.fileId];
            if (packed) {
                return {
                    type: 'table',
                    columnKeys: Array.isArray(packed.columnKeys) ? packed.columnKeys : [],
                    rows: Array.isArray(packed.rows) ? packed.rows as any[] : [],
                    fileId: maybeTable.fileId
                };
            }
        }

        const normalized: NormalizedTable = {
            type: 'table',
            columnKeys: Array.isArray(maybeTable.columnKeys) ? maybeTable.columnKeys : [],
            rows: Array.isArray(maybeTable.rows) ? maybeTable.rows : [],
            fileId: typeof maybeTable.fileId === 'string' ? maybeTable.fileId : undefined
        };

        return normalized;
    };

    const getColumnKeys = (value: unknown): string[] => {
        const table = normalize(value);

        if (table.columnKeys.length > 0) {
            return table.columnKeys;
        }

        const firstRow = table.rows[0];

        if (firstRow) {
            return Object.keys(firstRow);
        }

        return [];
    };

    const getRows = (value: unknown): Record<string, string>[] => {
        const table = normalize(value);
        return table.rows;
    };

    const getColumnKeyByIndex = (value: unknown, index: number): string => {
        const keys = getColumnKeys(value);
        const key = keys[index];
        return typeof key === 'string' ? key : '';
    };

    const getCell = (
        value: unknown,
        rowIndex: number,
        keyOrIndex: string | number
    ): unknown => {
        const tableRows = getRows(value);
        const row = tableRows[rowIndex];

        if (!row) {
            return undefined;
        }

        const columnKey = typeof keyOrIndex === 'number'
            ? getColumnKeyByIndex(value, keyOrIndex)
            : keyOrIndex;

        return row?.[columnKey as keyof typeof row];
    };

    /**
     * Convert a value to a number in a tolerant way:
     */
    const toNumber = (value: unknown): number => {
        if (typeof value === 'number') {
            return Number.isFinite(value) ? value : 0;
        }

        if (typeof value === 'string') {
            const normalized = value.replace(',', '.');
            const parsed = Number.parseFloat(normalized);
            return Number.isFinite(parsed) ? parsed : 0;
        }

        return 0;
    };

    const getColumnValues = (
        value: unknown,
        keyOrIndex: string | number
    ): unknown[] => {
        const columnKey = typeof keyOrIndex === 'number'
            ? getColumnKeyByIndex(value, keyOrIndex)
            : keyOrIndex;

        return getRows(value).map((row) => row?.[columnKey as keyof typeof row]);
    };

    return {
        normalize,
        keys: getColumnKeys,
        rows: getRows,
        cell: getCell,
        col: getColumnValues,
        num: toNumber
    };
}

export function withoutSchemaTableValues(field: SchemaField, value: unknown): unknown {
    if (field.customType === 'table') {
        return undefined;
    }
    const fields = field.isRef ? [
        ...(field.fields || []),
        ...(field.conditions || []).flatMap((condition) => [...(condition.thenFields || []), ...(condition.elseFields || [])])
    ] : [];
    if (!fields.length) {
        return value;
    }
    const clean = (item: unknown): unknown => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            return item;
        }
        const result: Record<string, unknown> = { ...item };
        let changed = false;
        for (const child of fields) {
            if (Object.prototype.hasOwnProperty.call(result, child.name)) {
                const cleaned = withoutSchemaTableValues(child, result[child.name]);
                if (cleaned === result[child.name]) {
                    continue;
                }
                changed = true;
                if (cleaned === undefined) {
                    delete result[child.name];
                } else {
                    result[child.name] = cleaned;
                }
            }
        }
        return changed ? result : item;
    };
    if (!Array.isArray(value)) {
        return clean(value);
    }
    const items = value.map(clean);
    return items.some((item, index) => item !== value[index]) ? items : value;
}
