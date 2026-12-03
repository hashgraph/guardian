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
): { fields: SchemaField[]; state: 'missing' | 'terminal-single' | 'primitive-list' | 'through-list' | 'unresolved' | 'ok'; listStep?: number } {
    let throughList = false;
    let listStep: number | undefined;
    let unresolved = false;
    for (const [index, name] of path.entries()) {
        const field = fields.find(item => item.name === name);
        if (!field) {
            return throughList ? { fields: [], state: 'through-list', listStep } : { fields: [], state: unresolved ? 'unresolved' : 'missing' };
        }
        if (!field.isRef) {
            if (throughList) { return { fields: [], state: 'through-list', listStep }; }
            if (unresolved || field.readOnly) { return { fields: [], state: 'unresolved' }; }
            if (index < path.length - 1) { return { fields: [], state: 'missing' }; }
            return { fields: [], state: field.isArray ? 'primitive-list' : 'terminal-single' };
        }
        const resolved = resolve(field.type);
        fields = resolved ?? field.fields ?? [];
        unresolved ||= (resolved === undefined && !fields.length) || !!field.readOnly;
        if (index === path.length - 1) {
            return throughList ? { fields, state: 'through-list', listStep } : {
                fields,
                state: !field.isArray ? 'terminal-single' : unresolved ? 'unresolved' : 'ok'
            };
        }
        if (field.isArray && !throughList) {
            throughList = true;
            listStep = index;
        }
    }
    return { fields, state: 'ok' };
}

export function isArrayDependencyValueField(field: SchemaField): boolean {
    return !field.isRef && !field.isArray && !field.readOnly;
}

export interface ConditionFieldOption {
    path: string[];
    field: SchemaField;
}

export function collectConditionFields(
    fields: SchemaField[],
    resolve: ResolveFields,
    prefix: string[] = [],
    seen: Set<string> = new Set()
): ConditionFieldOption[] {
    const options: ConditionFieldOption[] = [];
    for (const field of fields) {
        if (field.readOnly) { continue; }
        const path = [...prefix, field.name];
        if (field.isRef && field.type) {
            if (seen.has(field.type)) { continue; }
            const nested = childFields(field, resolve);
            if (nested.length) {
                options.push(...collectConditionFields(nested, resolve, path, new Set(seen).add(field.type)));
            }
        } else {
            options.push({ path, field });
        }
    }
    return options;
}

export interface ConditionTargetGroup {
    hops: SchemaField[];
    items: (ConditionFieldOption & { isBlock: boolean })[];
}

export function collectConditionTargetGroups(fields: SchemaField[], resolve: ResolveFields): ConditionTargetGroup[] {
    const groups: ConditionTargetGroup[] = [];
    const traverse = (level: SchemaField[], prefix: string[], hops: SchemaField[]) => {
        const items: ConditionTargetGroup['items'] = [];
        for (const field of level) {
            if (field.readOnly) { continue; }
            if (field.isRef && field.type) {
                if (childFields(field, resolve).length) {
                    items.push({ path: [...prefix, field.name], field, isBlock: true });
                }
                continue;
            }
            items.push({ path: [...prefix, field.name], field, isBlock: false });
        }
        if (items.length) {
            groups.push({ hops, items });
        }
        for (const field of level) {
            if (field.readOnly || !field.isRef || !field.type) { continue; }
            const nested = childFields(field, resolve);
            if (nested.length) {
                traverse(nested, [...prefix, field.name], [...hops, field]);
            }
        }
    };
    for (const field of fields) {
        if (field.readOnly || !field.isRef || !field.type) { continue; }
        const nested = childFields(field, resolve);
        if (nested.length) {
            traverse(nested, [field.name], [field]);
        }
    }
    return groups;
}
