import { ObjectId } from '@mikro-orm/mongodb';

/**
 * Replace every id with an object that holds its bytes, a copy made by structuredClone or a worker keeps this form
 * @param value Value
 * @param copies Values that are already processed
 * @returns Same value if it has no ids, otherwise its copy
 */
export function toPlainIds<T>(value: T, copies?: Map<unknown, unknown>): T;
export function toPlainIds(value: unknown, copies: Map<unknown, unknown> = new Map()): unknown {
    if (value instanceof ObjectId) {
        return { buffer: new Uint8Array(value.id) };
    }
    if (!value || typeof value !== 'object' || ArrayBuffer.isView(value)) {
        return value;
    }
    if (!copies.has(value)) {
        copies.set(value, value);
        const changes = Object.entries(value)
            .map(([key, item]) => [key, item, toPlainIds(item, copies)])
            .filter(([, item, plain]) => item !== plain)
            .map(([key, , plain]) => [key, plain]);
        if (changes.length) {
            copies.set(value, Object.assign(Array.isArray(value) ? [...value] : { ...value }, Object.fromEntries(changes)));
        }
    }
    return copies.get(value);
}

/**
 * Copy a value with everything inside
 * @param value Value
 * @returns Copy, ids are objects that hold their bytes
 */
export function cloneWithPlainIds<T>(value: T): T {
    return structuredClone(toPlainIds(value));
}
