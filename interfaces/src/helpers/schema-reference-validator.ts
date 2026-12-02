import type { ISchemaArrayDependency } from '../interface/schema-array-dependency.interface.js';
import type { IOwner } from '../interface/owner.interface.js';
import type { ISchema } from '../interface/schema.interface.js';
import { SchemaStatus } from '../type/schema-status.type.js';
import type { ISchemaDocument } from '../interface/schema-document.interface.js';
import type { SchemaField } from '../interface/schema-field.interface.js';
import type { SchemaCondition } from '../interface/schema-condition.interface.js';
import { Schema } from '../models/schema.js';
import { getArrayDependencyValueField, resolveArrayDependencyItemFields } from './schema-array-link-fields.js';
import { coerceConditionValue, createReadOnlyDefaultValidator } from './schema-field-value.js';
import { SchemaHelper } from './schema-helper.js';
import type { SchemaConditionEvidence, SchemaConditionReference } from './schema-helper.js';

export interface SchemaReferenceFinding {
    level: 'error' | 'warning';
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
type FindingMessage = (schemaName: string, parentName: string) => string;
type ReportFinding = (level: SchemaReferenceFinding['level'], reason: string, path: string[],
    detail: FindingMessage, relatedPaths?: string[][]) => void;
type FieldIndex = ReturnType<typeof indexFields>;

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

function* hops(path: string[]) {
    for (let length = 1; length <= path.length; length++) {
        yield path.slice(0, length);
    }
}

function referenceKey(reference: SchemaConditionReference): string {
    return SchemaHelper.stableStringify([reference.branch, reference.required, reference.path, reference.predicate?.value]);
}

function listChanges(reference: SchemaConditionReference, rebuilt: SchemaConditionReference | undefined,
    current: FieldIndex, previous: FieldIndex | undefined, wrapItems: boolean | undefined): { path: string[]; isArray: boolean }[] {
    const changes: { path: string[]; isArray: boolean }[] = [];
    if (!reference.field || reference.unresolved) { return changes; }

    for (const path of hops(reference.path)) {
        const terminal = path.length === reference.path.length;
        if (terminal && (reference.branch !== 'if' || reference.field.isRef)) { break; }
        const name = path.join('.');
        const field = current.get(name);
        if (!field) { break; }
        const isArray = !!field.isArray;
        const old = previous?.get(name);
        const index = path.length - 1;
        if (reference.branch === 'if') {
            const encoded = terminal && !!reference.predicate?.comparator;
            const newlyEncoded = terminal && !!rebuilt?.predicate?.comparator;
            if ((!terminal && old && !!old.isArray !== isArray)
                || (encoded && !isArray)
                || (!encoded && (newlyEncoded || wrapItems === undefined) && old && !old.isArray && isArray)) {
                changes.push({ path, isArray });
            }
        } else {
            const encoded = reference.items.includes(index);
            const newlyEncoded = rebuilt?.items.includes(index);
            if ((encoded && !isArray)
                || (!encoded && old && !!old.isArray !== isArray && (newlyEncoded || wrapItems !== true))) {
                changes.push({ path, isArray });
            }
        }
    }
    return changes;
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

function inspectCondition(evidence: SchemaConditionEvidence, rebuilt: SchemaConditionEvidence | undefined,
    document: ISchemaDocument, current: FieldIndex, previous: FieldIndex | undefined,
    validate: ReturnType<typeof createReadOnlyDefaultValidator>, isTargetRequired: (ref: SchemaConditionReference) => boolean,
    report: ReportFinding, wrapItems?: boolean): void {
    const rebuiltReferences = new Map(rebuilt?.references.map(ref => [referenceKey(ref), ref]));
    let ifBroken = false;
    const shape = (ref: SchemaConditionReference): boolean => {
        const changes = listChanges(ref, rebuiltReferences.get(referenceKey(ref)), current, previous, wrapItems);
        for (const { path, isArray } of changes) {
            report('warning', 'changed-cardinality', path,
                (schemaName, parentName) => `"${text(path)}" in schema "${schemaName}" became ${isArray ? 'a list (was one value)' : 'one value (was a list)'}. Open schema "${parentName}" and save it again to update the condition.`);
        }
        return changes.length > 0;
    };

    for (const ref of evidence.references) {
        if (ref.branch !== 'if' || ref.path.length < 2 || ref.unresolved) { continue; }
        if (!ref.field) {
            report('warning', 'missing-condition-predicate', ref.path,
                schemaName => `the condition checks "${text(ref.path)}", but this field no longer exists in schema "${schemaName}". This part of the condition can never match. Update the condition or restore the field.`);
            ifBroken = true;
        } else {
            ifBroken = shape(ref) || ifBroken;
            if (!conditionLiteralFits(ref, document, validate)) {
                report('warning', 'invalid-condition-value', ref.path,
                    schemaName => `the field "${text(ref.path)}" in schema "${schemaName}" can no longer hold the value "${String(ref.predicate?.value)}". This part of the condition can never match. Update the condition or the field.`);
                ifBroken = true;
            }
        }
    }

    const targets = evidence.references.filter(ref => ref.branch !== 'if' && !ref.unresolved);
    for (const ref of targets) {
        if (!ref.field) {
            if (!ref.required && targets.some(target => target.required
                && SchemaHelper.stableStringify(target.path) === SchemaHelper.stableStringify(ref.path))) { continue; }
            report(ref.required && !ifBroken ? 'error' : 'warning', 'missing-condition-target', ref.path,
                schemaName => `the condition ${ref.required ? 'requires' : 'shows or hides'} "${text(ref.path)}", but this field no longer exists in schema "${schemaName}". Update the condition or restore the field.`);
        } else if (ref.required && !isTargetRequired(ref)) {
            report('warning', 'optional-condition-target', ref.path,
                schemaName => `the condition requires "${text(ref.path)}", but this field is no longer required in schema "${schemaName}". Update the condition or make the field required again.`);
        } else {
            shape(ref);
        }
    }
}

function inspectLink(link: ISchemaArrayDependency, schema: Schema,
    resolve: (iri: string) => SchemaField[] | undefined, isRequired: (path: string[], fallback: boolean) => boolean,
    report: ReportFinding): void {
    const source = resolveArrayDependencyItemFields(schema.fields, link.on, resolve);
    const target = resolveArrayDependencyItemFields(schema.fields, link.field, resolve);
    if (source.state !== 'ok' || target.state !== 'ok') {
        const endpoints = [[source, link.on, target], [target, link.field, source]] as const;
        for (const [end, path, other] of endpoints) {
            if (end.state === 'unresolved' || end.state === 'ok' || other.state === 'unresolved') { continue; }
            const single = end.state === 'terminal-single';
            const detail: FindingMessage = single
                ? schemaName => `"${text(path)}" in schema "${schemaName}" now holds one value instead of a list, so the link no longer applies. Update the link or make the field a list again.`
                : end.state === 'through-list'
                    ? () => `the list "${text(path)}" is now inside another list. Update the link or change the containing field back to one value.`
                    : schemaName => `the list "${text(path)}" no longer exists in schema "${schemaName}". Update the link or restore the list.`;
            report(!single && other.state === 'ok' ? 'error' : 'warning',
                single ? 'single-linked-list' : 'missing-linked-list', path, detail, [link.on, link.field]);
        }
        return;
    }

    for (const mapping of Array.isArray(link.valueMappings) ? link.valueMappings : []) {
        if (!Array.isArray(mapping?.source) || !Array.isArray(mapping?.target)) { continue; }
        const from = getArrayDependencyValueField(source.fields, mapping.source);
        const to = getArrayDependencyValueField(target.fields, mapping.target);
        const sourcePath = [...link.on, ...mapping.source];
        const targetPath = [...link.field, ...mapping.target];
        const paths = [sourcePath, targetPath];
        if (from.state === 'changed' || to.state === 'changed') {
            for (const [end, path] of [[from, sourcePath], [to, targetPath]] as const) {
                if (end.state === 'changed') {
                    report('error', 'changed-copy-field', path,
                        schemaName => `the copy field "${text(path)}" in schema "${schemaName}" is now a list or a sub-schema, so the copied value can never match. Update the link or change the field back.`, paths);
                }
            }
        } else if (from.state === 'unresolved' || to.state === 'unresolved') {
            continue;
        } else if (to.state === 'missing') {
            report(from.state === 'missing' ? 'warning' : 'error', 'missing-copy-target', targetPath,
                from.state === 'missing'
                    ? () => `both copy fields "${text(sourcePath)}" and "${text(targetPath)}" no longer exist. Remove the mapping from the link.`
                    : schemaName => `the copy target "${text(targetPath)}" no longer exists in schema "${schemaName}". Update the link or restore the field.`, paths);
        } else if (from.state === 'missing') {
            report(isRequired(targetPath, !!to.field?.required) ? 'error' : 'warning', 'missing-copy-source', sourcePath,
                schemaName => `the copy source "${text(sourcePath)}" no longer exists in schema "${schemaName}". Update the link or restore the field.`, paths);
        }
    }

    if (Array.isArray(link.title) && link.title.length && getArrayDependencyValueField(source.fields, link.title).state === 'missing') {
        const titlePath = [...link.on, ...link.title];
        report('warning', 'missing-link-title', titlePath,
            schemaName => `the row title field "${text(titlePath)}" no longer exists in schema "${schemaName}", so rows use the default numbered titles. Update the link or restore the field.`);
    }
}

export function createSchemaReferenceValidator() {
    const validate = createReadOnlyDefaultValidator();
    return (parent: SchemaReferenceDocument, resolveChild?: ResolveChild, previousDocument?: ISchemaDocument) =>
        validateChildReferences(parent, resolveChild, previousDocument, validate);
}

export function validateChildReferences(parent: SchemaReferenceDocument, resolveChild?: ResolveChild,
    previousDocument?: ISchemaDocument, validate = createReadOnlyDefaultValidator()): SchemaReferenceFinding[] {
    const { allOf, $comment } = parent.document;
    const rawLinks = SchemaHelper.parseSchemaComment($comment).arrayDependencies;
    const links: ISchemaArrayDependency[] = Array.isArray(rawLinks)
        ? rawLinks.filter(link => Array.isArray(link?.on) && Array.isArray(link?.field)) : [];
    if (!allOf?.length && !Reflect.get(parent.document, 'anyOf')?.length && !links.length) { return []; }

    const document = useChildDefinitions(parent.document, resolveChild);
    const schema = Schema.fromDocument(document);
    if (!schema) { return []; }
    const current = indexFields(schema);
    const before = previousDocument && Schema.fromDocument(useChildDefinitions(previousDocument));
    const previous = before ? indexFields(before) : undefined;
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
        (level, reason, path, detail, relatedPaths = [path]) => {
            const iris = new Set<string>();
            for (const relatedPath of relatedPaths) {
                for (const part of hops(relatedPath)) {
                    const field = current.get(part.join('.'));
                    if (field?.isRef) { iris.add(field.type); }
                }
            }
            if (!iris.size) { return; }
            const identity = SchemaHelper.stableStringify([parentIri, rule, key, path, reason]);
            const finding = {
                level, parentIri, parentName, rule, ruleText, path, reason, identity, relatedIris: [...iris],
                message: `Schema "${parentName}", ${rule === 'link' ? 'Repeatable Link' : 'condition'} "${ruleText}": `
                    + detail(holder(path), parentName)
            };
            if (!findings.has(identity) || level === 'error') { findings.set(identity, finding); }
        };

    const childSchemas = new Map<string, Schema | null>();
    const isRequiredInChild = (path: string[], fallback: boolean): boolean => {
        const container = current.get(path.slice(0, -1).join('.'));
        const iri = container?.isRef ? container.type : undefined;
        const definition = iri && document.$defs?.[iri];
        if (!iri || !definition) { return fallback; }
        if (!childSchemas.has(iri)) {
            childSchemas.set(iri, Schema.fromDocument({ ...definition, $defs: document.$defs }));
        }
        const field = childSchemas.get(iri)?.fields?.find(item => item.name === path.at(-1));
        return !!(field?.required ?? fallback);
    };

    if (schema.conditions.length) {
        const isTargetRequired = (ref: SchemaConditionReference): boolean => isRequiredInChild(ref.path, !!ref.field?.required);
        const stored: SchemaConditionEvidence[] = [];
        const rebuilt: SchemaConditionEvidence[] = [];
        const cache = new Map();
        const conditions = SchemaHelper.parseConditions(document, schema.contextURL, schema.fields, cache, null, stored);
        const serialized = new Map<SchemaCondition, { ifNode: object; wrapItems: boolean }>();
        const next = SchemaHelper.buildDocument(schema, schema.fields, conditions, true,
            (condition, ifNode, wrapItems) => serialized.set(condition, { ifNode, wrapItems }));
        SchemaHelper.parseConditions(next, schema.contextURL, schema.fields, cache, document.$defs, rebuilt);
        const nextByIf = new Map(rebuilt.map(rule => [rule.storedIf, rule]));
        for (const rule of stored) {
            const key = SchemaHelper.stableStringify(rule.storedIf);
            const entry = serialized.get(rule.condition);
            const nextRule = entry && nextByIf.get(entry.ifNode);
            inspectCondition(rule, nextRule, document, current, previous, validate, isTargetRequired,
                report('condition', key, SchemaHelper.describeIfCondition(rule.storedIf)), entry?.wrapItems);
        }
    }

    const childFields = new Map([...current.values()].filter(field => field.isRef && document.$defs?.[field.type])
        .map(field => [field.type, field.fields ?? []]));
    const resolveFields = (iri: string) => childFields.get(iri);
    const linkReport = (link: ISchemaArrayDependency): ReportFinding => report('link',
        SchemaHelper.stableStringify([link.on, link.field]), `${link.on.join(' → ')} to ${link.field.join(' → ')}`);
    for (const link of links) {
        inspectLink(link, schema, resolveFields, isRequiredInChild, linkReport(link));
    }
    if (links.length) {
        for (const { scope, link, path } of SchemaHelper.readOnlyDefaultLinkConflicts(document)) {
            if (scope.length) { continue; }
            linkReport(link)('error', 'read-only-copy-target', path,
                schemaName => `the copy target "${text(path)}" is locked by Read-only Default in schema "${schemaName}". Remove the Repeatable Link or Read-only Default.`);
        }
    }
    return [...findings.values()];
}
