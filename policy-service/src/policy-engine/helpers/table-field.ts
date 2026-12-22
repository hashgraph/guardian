import { BlockActionError } from '../errors/index.js';
import { AnyBlockType } from '../policy-engine.interface.js';
import { PolicyUtils } from '../helpers/utils.js';

import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { decodeGridFileText, hasDeclaredTableColumns, isPlainObject, isTableValue, isTableWithFileId, parseCsvToTable, parseIfJson } from '@guardian/common/helpers/table-csv';
import { ITableField } from '@guardian/interfaces';
import { PreviewScope } from './preview.js';

export {
    decodeGridFileText,
    hasDeclaredTableColumns,
    isPlainObject,
    isTableValue,
    isTableWithFileId,
    parseCsvToTable,
    parseIfJson
};

export type TableFileLoader = (fileId: string) => Promise<string>;

interface SubmittedTableValue {
    read: () => unknown;
    write: (value: unknown) => void;
    submitted: string;
    hydrated: object;
}

const submittedTableValues = new WeakMap<object, SubmittedTableValue[]>();

export function withSubmittedTableValues<T>(document: unknown, evaluate: () => T): T {
    const values = document && typeof document === 'object' ? submittedTableValues.get(document) : undefined;
    const active = values?.filter(({ read, hydrated }) => read() === hydrated);
    if (!active?.length) {
        return evaluate();
    }

    try {
        for (const { write, submitted } of active) {
            write(submitted);
        }
        return evaluate();
    } finally {
        for (const { read, write, submitted, hydrated } of active) {
            if (read() === submitted) {
                write(hydrated);
            }
        }
    }
}

/**
 * Loads a text file by its identifier.
 */
export async function loadFileTextById(ref: AnyBlockType, fileId: string, encoding: BufferEncoding = 'utf8'): Promise<string> {
    if (!fileId || typeof fileId !== 'string') {
        throw new BlockActionError('Invalid fileId', ref.blockType, ref.uuid);
    }

    try {
        const { buffer } = await DatabaseServer.getGridFile(fileId);

        return  await decodeGridFileText(buffer, encoding);

    } catch (e: any) {
        const message = PolicyUtils?.getErrorMessage ? PolicyUtils.getErrorMessage(e) : String(e?.message ?? e);
        throw new BlockActionError(message, ref.blockType, ref.uuid);
    }
}

function defineHidden<T extends object, K extends string>(
    obj: T,
    key: K,
    value: any
) {
    Object.defineProperty(obj, key, {
        value,
        configurable: true,
        writable: true,
        enumerable: false,
    });
}

/**
 * Recursively traverses any object/array and hydrates all table occurrences.
 */
export async function hydrateTablesInObject(
    root: unknown,
    loadFileText: TableFileLoader,
    delimiter: string = ',',
    skipField?: (parent: object, name: string) => boolean
): Promise<() => void> {
    if (root === null || root === undefined) {
        return () => {
            //
        };
    }

    const disposers: (() => void)[] = [];
    const replacements: SubmittedTableValue[] | undefined = skipField ? [] : undefined;
    const fileTexts = new Map<string, Promise<string>>();
    const parsedFiles = new Map<string, Promise<ReturnType<typeof parseCsvToTable>>>();
    const loadOnce = (fileId: string): Promise<string> => {
        const text = fileTexts.get(fileId) || loadFileText(fileId);
        fileTexts.set(fileId, text);
        return text;
    };
    const parseOnce = (fileId: string, declaredColumnKeys?: string[]): Promise<ReturnType<typeof parseCsvToTable>> => {
        const key = JSON.stringify([fileId, declaredColumnKeys ?? null]);
        const cached = parsedFiles.get(key);
        if (cached) {
            return cached.then((shared) => ({
                columnKeys: [...shared.columnKeys],
                rows: shared.rows.map((row) => ({ ...row })),
                rowsTotal: shared.rowsTotal
            }));
        }
        const parsed = loadOnce(fileId).then((csvText) => parseCsvToTable(csvText, delimiter, declaredColumnKeys));
        parsedFiles.set(key, parsed);
        return parsed;
    };

    const ensureTableHydrated = async (table: ITableField & { fileId: string }) => {
        const hasColumns = !!(table as any).columnKeys;
        const hasRows = !!(table as any).rows;
        if (hasColumns && hasRows) {
            return;
        }

        const hasDeclaredColumns = hasDeclaredTableColumns(table);
        const declaredColumnKeys = hasDeclaredColumns ? table.columnKeys : undefined;

        const previewCsv = PreviewScope.current() ? Reflect.get(table, 'csv') : undefined;
        const parsed = typeof previewCsv === 'string'
            ? parseCsvToTable(previewCsv, delimiter, declaredColumnKeys)
            : await parseOnce(table.fileId, declaredColumnKeys);

        if (!hasDeclaredColumns) {
            defineHidden(table, 'columnKeys', parsed.columnKeys);
            disposers.push(() => {
                delete (table as any).columnKeys;
            });
        }
        defineHidden(table, 'rows', parsed.rows);

        disposers.push(() => {
            delete (table as any).rows;
        });
    };

    const processCandidate = async (
        currentValue: unknown,
        setValue: (value: unknown) => void,
        readValue?: () => unknown
    ): Promise<void> => {
        const parsed = parseIfJson(currentValue);

        if (isTableWithFileId(parsed)) {
            const tableObject = parsed as ITableField & { fileId: string };

            const replaced = currentValue !== tableObject;

            if (replaced) {
                setValue(tableObject);
                if (replacements && readValue && typeof currentValue === 'string') {
                    replacements.push({ read: readValue, write: setValue, submitted: currentValue, hydrated: tableObject });
                }
                disposers.push(() => setValue(currentValue));
            }

            await ensureTableHydrated(tableObject);
            await visit(tableObject);
            return;
        }

        await visit(parsed);
    };

    const visit = async (node: unknown): Promise<void> => {
        if (node === null || node === undefined) {
            return;
        }

        if (Array.isArray(node)) {
            const arrayNode = node as unknown[];
            for (let index = 0; index < arrayNode.length; index++) {
                if (!Object.hasOwn(arrayNode, index)) {
                    continue;
                }
                const original = arrayNode[index];
                await processCandidate(original, (v) => { arrayNode[index] = v; },
                    replacements ? () => arrayNode[index] : undefined);
            }
            return;
        }

        if (!isPlainObject(node)) {
            return;
        }

        const objectNode = node as Record<string, unknown>;
        const keys = Object.keys(objectNode);

        for (const key of keys) {
            if (skipField?.(objectNode, key)) {
                continue;
            }
            const original = objectNode[key];
            await processCandidate(original, (v) => { objectNode[key] = v; },
                replacements ? () => objectNode[key] : undefined);
        }
    };

    await visit(root);
    fileTexts.clear();
    parsedFiles.clear();
    if (replacements?.length && typeof root === 'object') {
        submittedTableValues.set(root, replacements);
    }

    return () => {
        if (replacements?.length && typeof root === 'object' && submittedTableValues.get(root) === replacements) {
            submittedTableValues.delete(root);
        }
        for (const dispose of disposers) {
            try {
                dispose();
            } catch {
                //
            }
        }
    };
}

/**
 * Recursively collects hydrated table data into the provided map:
 * fileId -> { rows, columnKeys }.
 */
export function collectTablesPack(
    root: unknown,
    tablesPack: Record<string, { rows: any[]; columnKeys: string[] }> = {}
): Record<string, { rows: any[]; columnKeys: string[] }> {
    const visit = (node: unknown): void => {
        if (!node || typeof node !== 'object') {
            return;
        }

        if (Array.isArray(node)) {
            for (const el of node) {
                visit(el)
            }
            return;
        }

        const obj = node as Record<string, unknown>;
        const maybeType = (obj as any)?.type;
        const maybeFileId = (obj as any)?.fileId;

        if (
            maybeType === 'table' &&
            typeof maybeFileId === 'string' &&
            (obj as any)?.rows &&
            (obj as any)?.columnKeys
        ) {
            tablesPack[maybeFileId] = {
                rows: (obj as any).rows,
                columnKeys: (obj as any).columnKeys
            };
        }

        for (const key of Object.keys(obj)) {
            visit((obj as any)[key]);
        }
    };

    visit(root);
    return tablesPack;
}
