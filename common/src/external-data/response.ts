import { ExternalDataErrorCode, IExternalDataSource } from '@guardian/interfaces';
import { ExternalDataError } from './errors.js';

type Parser = (raw: string) => any;

/**
 * Parser registry keyed by `response.format` (E5). Only `json` is registered.
 */
const PARSERS: { [format: string]: Parser } = {
    json: (raw: string) => {
        try {
            return JSON.parse(raw);
        } catch {
            throw new ExternalDataError(ExternalDataErrorCode.BadResponse, 'The response is not valid JSON');
        }
    }
};

/**
 * Parses a response body
 * @param format Response format
 * @param raw Body
 */
export function parseResponse(format: string, raw: string): any {
    const parser = PARSERS[format];
    if (!parser) {
        throw new ExternalDataError(ExternalDataErrorCode.UnsupportedFormat, `Unsupported response format: ${format}`);
    }
    return parser(raw);
}

/**
 * Reads a value by a path with dot notation and array indexes (`a.b[0].c`). An empty path is the value itself.
 * @param value Value
 * @param path Path
 * @returns value, `undefined` if the path does not exist
 */
export function getByPath(value: any, path: string): any {
    if (!path) {
        return value;
    }
    const tokens = path.replaceAll(/\[(\d+)\]/g, '.$1').split('.').filter((t) => t.length);
    let current = value;
    for (const token of tokens) {
        if (current === null || current === undefined || typeof current !== 'object') {
            return undefined;
        }
        if (token === '__proto__' || token === 'constructor' || token === 'prototype') {
            return undefined;
        }
        current = current[token];
    }
    return current;
}

/**
 * Extracts items and the total by the configured paths (E7)
 * @param ds Data source
 * @param parsed Parsed body
 * @returns items with their fields keyed by the data source field path, and the total
 */
export function project(
    ds: IExternalDataSource,
    parsed: any
): { items: { fields: { [path: string]: any } }[]; total: number } {
    const list = getByPath(parsed, ds.response.itemsPath);
    if (!Array.isArray(list)) {
        throw new ExternalDataError(
            ExternalDataErrorCode.BadResponse,
            `Items were not found at "${ds.response.itemsPath}"`
        );
    }
    const items = list.map((item) => {
        const fields: { [path: string]: any } = {};
        for (const field of ds.fields || []) {
            const value = getByPath(item, field.path);
            fields[field.path] = value === undefined ? null : value;
        }
        return { fields };
    });
    let total = items.length;
    if (ds.response.totalPath) {
        const value = Number(getByPath(parsed, ds.response.totalPath));
        if (Number.isFinite(value) && value >= 0) {
            total = value;
        }
    }
    return { items, total };
}
