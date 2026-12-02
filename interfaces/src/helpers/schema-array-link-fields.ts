import type { SchemaField } from '../interface/schema-field.interface.js';

type ResolveFields = (iri: string) => SchemaField[] | undefined;

export interface ArrayDependencyFieldOption {
    pathStr: string;
    label: string;
}

export interface ArrayDependencyFieldGroup {
    label: string;
    items: ArrayDependencyFieldOption[];
}

function childFields(field: SchemaField, resolve: ResolveFields): SchemaField[] {
    return resolve(field.type) ?? field.fields ?? [];
}

export function collectArrayDependencyFieldGroups(
    fields: SchemaField[],
    resolve: ResolveFields,
    label: (field: SchemaField) => string,
    prefix: string[],
    labelPrefix: string,
    maxDepth = 12
): ArrayDependencyFieldGroup[] {
    if (prefix.length > maxDepth) { return []; }
    const groups: ArrayDependencyFieldGroup[] = [];
    const directItems: ArrayDependencyFieldOption[] = [];
    for (const field of fields) {
        if (field.readOnly || !field.isRef) { continue; }
        const nested = childFields(field, resolve);
        if (!nested.length) { continue; }
        const path = [...prefix, field.name];
        if (field.isArray) {
            directItems.push({ pathStr: path.join('.'), label: label(field) });
            continue;
        }
        groups.push(...collectArrayDependencyFieldGroups(
            nested, resolve, label, path, `${labelPrefix} > ${label(field)}`, maxDepth
        ));
    }
    if (directItems.length) {
        groups.unshift({ label: labelPrefix, items: directItems });
    }
    return groups;
}

export function resolveArrayDependencyItemFields(
    fields: SchemaField[],
    path: string[],
    resolve: ResolveFields
): { fields: SchemaField[]; state: 'missing' | 'terminal-single' | 'through-list' | 'unresolved' | 'ok' } {
    let throughList = false;
    let unresolved = false;
    for (const [index, name] of path.entries()) {
        const field = fields.find(item => item.name === name);
        if (!field) {
            return { fields: [], state: throughList ? 'through-list' : unresolved ? 'unresolved' : 'missing' };
        }
        if (!field.isRef) {
            if (index < path.length - 1 && !throughList) {
                return { fields: [], state: 'missing' };
            }
            return {
                fields: [],
                state: throughList ? 'through-list' : field.isArray ? 'unresolved' : 'terminal-single'
            };
        }
        const resolved = resolve(field.type);
        fields = resolved ?? field.fields ?? [];
        unresolved ||= (resolved === undefined && !fields.length) || !!field.readOnly;
        if (index === path.length - 1) {
            return {
                fields,
                state: throughList ? 'through-list' : !field.isArray ? 'terminal-single' : unresolved ? 'unresolved' : 'ok'
            };
        }
        throughList ||= !!field.isArray;
    }
    return { fields, state: 'ok' };
}

export function isArrayDependencyValueField(field: SchemaField): boolean {
    return !field.isRef && !field.isArray && !field.readOnly;
}

export function getArrayDependencyValueField(fields: SchemaField[], path: string[]): {
    field?: SchemaField;
    state: 'missing' | 'changed' | 'unresolved' | 'ok';
} {
    if (path.length !== 1) { return { state: 'unresolved' }; }
    const field = fields.find(item => item.name === path[0]);
    if (!field) { return { state: 'missing' }; }
    if (isArrayDependencyValueField(field)) { return { field, state: 'ok' }; }
    return { field, state: field.isRef || field.isArray ? 'changed' : 'unresolved' };
}
