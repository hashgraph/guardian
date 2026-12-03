import type { ISchemaArrayDependency } from '../interface/schema-array-dependency.interface.js';
import type { IOwner } from '../interface/owner.interface.js';
import type { ISchema } from '../interface/schema.interface.js';
import { SchemaStatus } from '../type/schema-status.type.js';
import type { ISchemaDocument } from '../interface/schema-document.interface.js';
import type { SchemaField } from '../interface/schema-field.interface.js';
import type { SchemaCondition } from '../interface/schema-condition.interface.js';
import { Schema } from '../models/schema.js';
import { collectArrayDependencyFieldGroups, collectConditionFields, collectConditionTargetGroups, isArrayDependencyValueField, resolveArrayDependencyItemFields } from './schema-array-link-fields.js';
import { coerceConditionValue, createReadOnlyDefaultValidator } from './schema-field-value.js';
import { SchemaHelper } from './schema-helper.js';
import type { SchemaConditionEvidence, SchemaConditionReference } from './schema-helper.js';

export interface SchemaReferenceFinding {
    level: 'warning';
    parentIri?: string;
    parentName: string;
    rule: 'condition' | 'link';
    ruleText: string;
    path: string[];
    reason: string;
    message: string;
    identity: string;
    relatedIris: string[];
}

export interface SchemaReferenceDocument {
    iri?: string;
    name?: string;
    document: ISchemaDocument;
}

export type SchemaReferenceValidationRequest =
    | { schemas: (SchemaReferenceDocument & { id?: string })[] }
    | { schemaId: string; action?: 'publish' }
    | { policyId: string }
    | { toolId: string };

export function canReadSchema(schema: Pick<ISchema, 'system' | 'active' | 'owner' | 'status'>, owner: IOwner): boolean {
    if (schema.system) {
        return schema.active || schema.owner === owner.username || schema.owner === owner.creator;
    }
    return schema.status === SchemaStatus.PUBLISHED || schema.owner === owner.owner;
}

type ResolveChild = (iri: string) => ISchemaDocument | undefined;
type FindingMessage = (schemaName: string, parentName: string, field?: SchemaField) => string;
type ReportFinding = (reason: string, path: string[], detail: FindingMessage,
    relatedPaths?: string[][]) => void;

function indexFields(schema: Schema) {
    return new Map(schema.searchFields(() => true).map(field => [field.path, field]));
}

function useChildDefinitions(document: ISchemaDocument, resolveChild?: ResolveChild): ISchemaDocument {
    const definitions = new Map(Object.entries(document.$defs ?? {}));
    for (const [iri, stored] of definitions) {
        const { $defs, ...child } = resolveChild?.(iri) ?? stored;
        definitions.set(iri, child);
        for (const [key, nested] of Object.entries($defs ?? {})) {
            if (!definitions.has(key)) { definitions.set(key, nested); }
        }
    }
    return { ...document, $defs: Object.fromEntries(definitions) };
}

export function schemaFieldDefinitionsChanged(before: ISchemaDocument, after: ISchemaDocument): boolean {
    function fields(document: ISchemaDocument) {
        const definitions: [string[], object][] = [];
        SchemaHelper.walkDocumentProperties(document, (property, path) => {
            const { title, description, properties, $comment, ...definition } = property;
            definitions.push([path, { ...definition, $comment: SchemaHelper.cleanCommentForHash($comment) }]);
        });
        definitions.sort(([a], [b]) => a.join('.').localeCompare(b.join('.')));
        return SchemaHelper.stableStringify([[...(document.required ?? [])].sort(), definitions]);
    }
    return fields(before) !== fields(after);
}

function text(path: string[]): string {
    return path.join(' → ');
}

function describe(field?: SchemaField): string {
    return field ? ` It is ${field.required ? 'a required' : 'an optional'} ${field.isRef ? 'sub-schema' : 'field'} that holds ${field.isArray ? 'a list' : 'one value'}.` : '';
}

function* hops(path: string[]) {
    for (let length = 1; length <= path.length; length++) {
        yield path.slice(0, length);
    }
}

function conditionReferenceKey(reference: SchemaConditionReference): string {
    return SchemaHelper.stableStringify([reference.branch, reference.path, !!reference.required,
        reference.items, reference.predicate?.comparator ?? null]);
}

function conditionLiteralFits(reference: SchemaConditionReference, document: ISchemaDocument,
    validate: ReturnType<typeof createReadOnlyDefaultValidator>): boolean {
    const { field, predicate, property } = reference;
    if (!field || !predicate || !property || reference.unresolved) { return true; }

    const currentProperty = field.isArray ? Reflect.get(property, 'items') : property;
    if (field.isRef) {
        const definition = document.$defs?.[field.type];
        return !definition || (validate({ type: definition.type }, predicate.value) && validate(definition, predicate.value));
    }
    if (!currentProperty || typeof currentProperty !== 'object') { return true; }
    const type = Reflect.get(currentProperty, 'type');
    const value = typeof type === 'string' ? coerceConditionValue(predicate.value, type) : predicate.value;
    return validate(currentProperty, value);
}

function ruleMismatch(reference: SchemaConditionReference, rebuilt: SchemaConditionEvidence | undefined,
    fieldAt: (path: string[]) => SchemaField | undefined): { path: string[]; part: 'list' | 'required' | 'comparison' | 'other' } {
    const same = rebuilt?.references.find(item => item.branch === reference.branch
        && SchemaHelper.stableStringify(item.path) === SchemaHelper.stableStringify(reference.path));
    if (!same) {
        return { path: reference.path, part: reference.required && !reference.field?.required ? 'required' : 'other' };
    }
    const steps = [...reference.items, ...same.items]
        .filter(step => !reference.items.includes(step) || !same.items.includes(step));
    if (steps.length) {
        const step = Math.min(...steps);
        const path = reference.path.slice(0, step + 1);
        if (reference.items.includes(step) !== !!fieldAt(path)?.isArray) {
            return { path, part: 'list' };
        }
        return { path: reference.path, part: 'other' };
    }
    if (reference.required && !same.required && !reference.field?.required) {
        return { path: reference.path, part: 'required' };
    }
    if ((reference.predicate?.comparator ?? null) !== (same.predicate?.comparator ?? null)
        && (reference.predicate?.comparator === 'contains') !== !!reference.field?.isArray) {
        return { path: reference.path, part: 'comparison' };
    }
    return { path: reference.path, part: 'other' };
}

function ruleMismatchText(reference: SchemaConditionReference, use: string, path: string[],
    part: 'list' | 'required' | 'comparison' | 'other'): FindingMessage {
    const repair = (parentName: string) => ` Check the condition in schema "${parentName}" and save it again.`;
    const holds = (field?: SchemaField) => field?.isArray ? 'a list' : 'one value';
    const other = (field?: SchemaField) => field?.isArray ? 'one value' : 'a list';
    switch (part) {
        case 'list':
            return (schemaName, parentName, field) => `the condition ${use} "${text(reference.path)}", but "${text(path)}" in schema "${schemaName}" holds ${holds(field)} and the condition is written for ${other(field)} there.${repair(parentName)}`;
        case 'required':
            return (schemaName, parentName) => `the condition requires "${text(path)}", but this field is optional in schema "${schemaName}".${repair(parentName)}`;
        case 'comparison':
            return (schemaName, parentName, field) => `the condition compares "${text(path)}" as ${other(field)}, but in schema "${schemaName}" this field holds ${holds(field)}.${repair(parentName)}`;
        default:
            return (schemaName, parentName, field) => `the stored condition differs from how Guardian writes it for "${text(path)}" in schema "${schemaName}".${describe(field)} Update the condition in schema "${parentName}".`;
    }
}

function inspectCondition(evidence: SchemaConditionEvidence, rebuilt: SchemaConditionEvidence | undefined,
    document: ISchemaDocument, options: { triggers: Set<string>; targets: Set<string> },
    validate: ReturnType<typeof createReadOnlyDefaultValidator>, report: ReportFinding,
    fieldAt: (path: string[]) => SchemaField | undefined): void {
    const written = rebuilt && new Set(rebuilt.references.map(conditionReferenceKey));
    for (const ref of evidence.references) {
        if (ref.path.length < 2 || ref.unresolved) { continue; }
        const trigger = ref.branch === 'if';
        const use = trigger ? 'checks' : ref.required ? 'requires' : 'shows or hides';
        if (!ref.field) {
            if (trigger) {
                report('missing-condition-predicate', ref.path,
                    schemaName => `the condition checks "${text(ref.path)}", but this path does not resolve to a field in schema "${schemaName}". Update the condition or add the field.`);
            } else if (ref.required || !evidence.references.some(target => target.branch !== 'if' && target.required
                && SchemaHelper.stableStringify(target.path) === SchemaHelper.stableStringify(ref.path))) {
                report('missing-condition-target', ref.path,
                    schemaName => `the condition ${use} "${text(ref.path)}", but this field does not exist in schema "${schemaName}". Update the condition or add the field.`);
            }
        } else if (!(trigger ? options.triggers : options.targets).has(ref.path.join('.'))) {
            report('unusable-condition-field', ref.path,
                (schemaName, _, field) => `the condition ${use} "${text(ref.path)}", but the condition editor does not offer this field in schema "${schemaName}" ${trigger ? 'as a condition field' : 'as a condition target'}.${describe(field)} Update the condition or the field.`);
        } else if (trigger && !conditionLiteralFits(ref, document, validate)) {
            report('invalid-condition-value', ref.path,
                schemaName => `Guardian's field validation does not accept the value "${String(ref.predicate?.value)}" for "${text(ref.path)}" in schema "${schemaName}". Update the condition or the field.`);
        } else if (written && !written.has(conditionReferenceKey(ref))) {
            const { path, part } = ruleMismatch(ref, rebuilt, fieldAt);
            report('changed-condition-rule', path, ruleMismatchText(ref, use, path, part));
        }
    }
}

function inspectLink(link: ISchemaArrayDependency, schema: Schema,
    resolve: (iri: string) => SchemaField[] | undefined, lists: Set<string>,
    report: ReportFinding): void {
    const paths = [link.on, link.field];
    const ends = paths.map(path => resolveArrayDependencyItemFields(schema.fields, path, resolve));
    const usable = paths.map(path => lists.has(path.join('.')));
    for (const [index, path] of paths.entries()) {
        if (usable[index]) { continue; }
        const { state, listStep } = ends[index];
        if (state === 'unresolved') { continue; }
        const step = listStep === undefined ? path : path.slice(0, listStep + 1);
        report(state === 'missing' ? 'missing-linked-list' : 'unusable-linked-list', step, state === 'missing'
            ? schemaName => `the list "${text(path)}" does not exist in schema "${schemaName}". Update the link or add the list.`
            : step === path
                ? (schemaName, _, field) => `the Repeatable Link editor does not offer "${text(path)}" in schema "${schemaName}" as a list.${describe(field)} Update the link or the field.`
                : schemaName => `the Repeatable Link editor does not offer "${text(path)}" as a list, because the path goes through the list "${text(step)}" in schema "${schemaName}". Update the link or the field.`, paths);
    }
    const [source, target] = ends.map(end => end.fields);
    const check = (fields: SchemaField[], list: string[], path: string[], missing: string,
        place: string, relatedPaths?: string[][]): void => {
        const field = path.length === 1 ? fields.find(item => item.name === path[0]) : undefined;
        if (field && isArrayDependencyValueField(field)) { return; }
        const fullPath = [...list, ...path];
        if (path.length === 1 && !field) {
            report(missing, fullPath,
                schemaName => `the ${place} "${text(fullPath)}" does not exist in schema "${schemaName}". Update the link or add the field.`, relatedPaths);
        } else {
            report(missing === 'missing-link-title' ? 'unusable-link-title' : 'unusable-copy-field', fullPath,
                (schemaName, _, field) => `the Repeatable Link editor does not offer "${text(fullPath)}" in schema "${schemaName}" as a ${place}.${describe(field)} Update the link or the field.`, relatedPaths);
        }
    };
    for (const mapping of Array.isArray(link.valueMappings) ? link.valueMappings : []) {
        if (!Array.isArray(mapping?.source) || !Array.isArray(mapping?.target)) { continue; }
        const related = [[...link.on, ...mapping.source], [...link.field, ...mapping.target]];
        if (usable[0]) {
            check(source, link.on, mapping.source, 'missing-copy-source', 'copy source', related);
        }
        if (usable[1]) {
            check(target, link.field, mapping.target, 'missing-copy-target', 'copy target', related);
        }
    }
    if (usable[0] && Array.isArray(link.title) && link.title.length) {
        check(source, link.on, link.title, 'missing-link-title', 'row title field');
    }
}

export function createSchemaReferenceValidator() {
    const validate = createReadOnlyDefaultValidator();
    return (parent: SchemaReferenceDocument, resolveChild?: ResolveChild) =>
        validateChildReferences(parent, resolveChild, validate);
}

export function validateChildReferences(parent: SchemaReferenceDocument, resolveChild?: ResolveChild,
    validate = createReadOnlyDefaultValidator()): SchemaReferenceFinding[] {
    const { allOf, $comment } = parent.document;
    const rawLinks = SchemaHelper.parseSchemaComment($comment).arrayDependencies;
    const links: ISchemaArrayDependency[] = Array.isArray(rawLinks)
        ? rawLinks.filter(link => Array.isArray(link?.on) && Array.isArray(link?.field)) : [];
    if (!allOf?.length && !Reflect.get(parent.document, 'anyOf')?.length && !links.length) { return []; }

    const document = useChildDefinitions(parent.document, resolveChild);
    const schema = Schema.fromDocument(document);
    if (!schema) { return []; }
    const useChildModels = (fields: SchemaField[], seen: Set<string>): void => {
        for (const field of fields) {
            if (!field.isRef || seen.has(field.type)) { continue; }
            const definition = document.$defs?.[field.type];
            field.fields = (definition ? Schema.fromDocument({ ...definition, $defs: document.$defs })?.fields : undefined) ?? field.fields;
            useChildModels(field.fields ?? [], new Set(seen).add(field.type));
        }
    };
    useChildModels(schema.fields, new Set());
    const current = indexFields(schema);
    const parentName = parent.name || document.title || parent.iri || document.$id || 'Schema';
    const parentIri = parent.iri || document.$id;
    const findings = new Map<string, SchemaReferenceFinding>();
    const holder = (path: string[]): string => {
        for (let length = path.length - 1; length > 0; length--) {
            const field = current.get(path.slice(0, length).join('.'));
            if (field?.isRef) { return document.$defs?.[field.type]?.title || field.title || field.name; }
        }
        return parentName;
    };
    const report = (rule: SchemaReferenceFinding['rule'], key: string, ruleText: string): ReportFinding =>
        (reason, path, detail, relatedPaths = [path]) => {
            const iris = new Set<string>();
            for (const relatedPath of relatedPaths) {
                for (const part of hops(relatedPath)) {
                    const field = current.get(part.join('.'));
                    if (field?.isRef) { iris.add(field.type); }
                }
            }
            if (!iris.size) { return; }
            const identity = SchemaHelper.stableStringify([parentIri, rule, key, path, reason]);
            if (findings.has(identity)) { return; }
            findings.set(identity, {
                level: 'warning', parentIri, parentName, rule, ruleText, path, reason, identity, relatedIris: [...iris],
                message: `Schema "${parentName}", ${rule === 'link' ? 'Repeatable Link' : 'condition'} "${ruleText}": `
                    + detail(holder(path), parentName, current.get(path.join('.')))
            });
        };

    const childFields = new Map([...current.values()].filter(field => field.isRef && document.$defs?.[field.type])
        .map(field => [field.type, field.fields ?? []]));
    const resolveFields = (iri: string) => childFields.get(iri);

    if (schema.conditions.length) {
        const options = {
            triggers: new Set(collectConditionFields(schema.fields, resolveFields).map(option => option.path.join('.'))),
            targets: new Set(collectConditionTargetGroups(schema.fields, resolveFields)
                .flatMap(group => group.items.map(item => item.path.join('.'))))
        };
        const stored: SchemaConditionEvidence[] = [];
        const cache = new Map();
        const conditions = SchemaHelper.parseConditions(document, schema.contextURL, schema.fields, cache, null, stored);
        const serialized = new Map<SchemaCondition, { if: object | null; then?: object; else?: object }>();
        SchemaHelper.buildDocument(schema, schema.fields, conditions, true, (condition, node) => serialized.set(condition, node));
        for (const rule of stored) {
            const key = SchemaHelper.stableStringify(rule.storedIf);
            const node = serialized.get(rule.condition);
            const rebuilt: SchemaConditionEvidence[] = [];
            if (node) {
                const single = { ...document, allOf: [{ ...node, if: node.if ?? rule.storedIf }] };
                Reflect.deleteProperty(single, 'anyOf');
                SchemaHelper.parseConditions(single, schema.contextURL, schema.fields, cache, document.$defs, rebuilt);
            }
            inspectCondition(rule, rebuilt[0], document, options, validate,
                report('condition', key, SchemaHelper.describeIfCondition(rule.storedIf)), path => current.get(path.join('.')));
        }
    }

    const lists = new Set(collectArrayDependencyFieldGroups(schema.fields, resolveFields, field => field.name, [], '')
        .flatMap(group => group.items.map(item => item.pathStr)));
    const linkReport = (link: ISchemaArrayDependency): ReportFinding => report('link',
        SchemaHelper.stableStringify([link.on, link.field]), `${link.on.join(' → ')} to ${link.field.join(' → ')}`);
    for (const link of links) {
        inspectLink(link, schema, resolveFields, lists, linkReport(link));
    }
    if (links.length) {
        for (const { scope, link, path } of SchemaHelper.readOnlyDefaultLinkConflicts(document)) {
            if (scope.length) { continue; }
            linkReport(link)('read-only-copy-target', path,
                schemaName => `the copy target "${text(path)}" is locked by Read-only Default in schema "${schemaName}". Remove the Repeatable Link or Read-only Default.`);
        }
    }
    return [...findings.values()];
}
