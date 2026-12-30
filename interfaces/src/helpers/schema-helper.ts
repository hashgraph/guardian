import { GenerateUUIDv4, IOwner, ISchema, ISchemaDocument, SchemaCondition, SchemaIfCondition, SchemaField, SchemaFieldPredicate, SchemaPredicateComparator, ISchemaArrayDependency } from '../index.js';

import { SchemaDataTypes } from '../interface/schema-document.interface.js';
import { SchemaCategory } from '../type/schema-category.type.js';
import { IIwaFieldRemap, IIwaUpgradeReport, mapIwaPathV1ToV3 } from '../type/iwa-version.type.js';
import { Schema } from '../models/schema.js';
import geoJson from './geojson-schema/geo-json.js';
import { ModelHelper } from './model-helper.js';
import { createReadOnlyDefaultValidator, getReadOnlyDefaultValue } from './schema-field-value.js';
import SentinelHubSchema from './sentinel-hub/sentinel-hub-schema.js';

export interface SchemaConditionReference {
    path: string[];
    field?: SchemaField;
    unresolved: boolean;
    items: number[];
    branch: 'if' | 'then' | 'else';
    required?: boolean;
    predicate?: { value: any; comparator?: SchemaPredicateComparator };
    property?: object;
}

export interface SchemaConditionEvidence {
    condition: SchemaCondition;
    storedIf: object;
    references: SchemaConditionReference[];
}

export interface ReadOnlyDefaultLinkConflict {
    scope: string[];
    link: ISchemaArrayDependency;
    path: string[];
}

/**
 * Schema helper class
 */
export class SchemaHelper {
    private static readonly readOnlyDefaultRules = new WeakMap<SchemaField, object>();
    private static readonly SCHEMA_FIELD_RUNTIME_KEYS = new Set([
        'path',
        'fullPath',
        'fullType',
        'arrayLvl',
        'errors'
    ]);

    /**
     * Clone schema values without runtime-only field properties and circular references.
     * @param value
     * @param ignoredKeys
     * @param seen
     */
    public static cloneSchemaRuntimeValue(
        value: any,
        ignoredKeys: Set<string> = SchemaHelper.SCHEMA_FIELD_RUNTIME_KEYS,
        seen: WeakSet<object> = new WeakSet()
    ): any {
        if (!value || typeof value !== 'object') {
            return value;
        }
        if (seen.has(value)) {
            return undefined;
        }
        seen.add(value);
        try {
            if (Array.isArray(value)) {
                return value
                    .map((item) => SchemaHelper.cloneSchemaRuntimeValue(item, ignoredKeys, seen))
                    .filter((item) => item !== undefined);
            }
            const result: any = {};
            for (const [key, child] of Object.entries(value)) {
                if (ignoredKeys.has(key) || child === undefined) {
                    continue;
                }
                const cloned = SchemaHelper.cloneSchemaRuntimeValue(child, ignoredKeys, seen);
                if (cloned !== undefined) {
                    result[key] = cloned;
                }
            }
            return result;
        } finally {
            seen.delete(value);
        }
    }

    /**
     * Stable JSON stringifier for hash and equality checks.
     * @param value
     */
    public static stableStringify(value: any): string {
        if (Array.isArray(value)) {
            return `[${value.map((item) => SchemaHelper.stableStringify(item)).join(',')}]`;
        }
        if (value && typeof value === 'object') {
            const entries = Object.keys(value)
                .filter((key) => value[key] !== undefined)
                .sort()
                .map((key) => `${JSON.stringify(key)}:${SchemaHelper.stableStringify(value[key])}`);
            return `{${entries.join(',')}}`;
        }
        return JSON.stringify(value);
    }

    /**
     * Walk through every JSON schema property, including nested object and array item
     * properties, and fields declared only inside a condition's `then`/`else` branch.
     * Condition branches reuse the same path as the enclosing document rather than
     * appending a segment, since they describe alternate states of the same field set,
     * not a nested sub-structure.
     * @param document
     * @param visitor
     * @param path
     */
    public static walkDocumentProperties(
        document: any,
        visitor: (property: any, path: string[], name: string) => void,
        path: string[] = [],
        insideConditionBranch: boolean = false
    ): void {
        if (!document || typeof document !== 'object') {
            return;
        }
        const properties = document.properties;
        if (properties && typeof properties === 'object') {
            for (const [name, property] of Object.entries<any>(properties)) {
                // A condition branch can carry `false` for a field it forbids
                // (buildForbid); that is a marker, not a field, and has no
                // slot for a templateFieldId.
                if (!property || typeof property !== 'object') {
                    continue;
                }
                /*
                 * A condition branch can also carry a cross-schema constraint
                 * wrapper (buildCrossRequired/buildCrossForbidden), keyed by
                 * the name of a real ref field elsewhere in this document -
                 * e.g. `parentRef: { required: ['childField'] }`. Every real
                 * field built inside a condition carries `type` or `$ref`;
                 * the wrapper carries neither, only `properties`/`required`.
                 * Scoped to condition branches only: outside one, a bare
                 * `oneOf` with no `type`/`$ref` is a legitimate top-level
                 * shape (buildDocument's own `@context`/`type` properties),
                 * which this must not start excluding.
                 */
                if (insideConditionBranch && property.type === undefined && property.$ref === undefined) {
                    continue;
                }
                const fieldPath = [...path, name];
                visitor(property, fieldPath, name);
                const target = property?.type === SchemaDataTypes.array ? property.items : property;
                SchemaHelper.walkDocumentProperties(target, visitor, fieldPath, insideConditionBranch);
            }
        }
        if (Array.isArray(document.allOf)) {
            for (const entry of document.allOf) {
                SchemaHelper.walkDocumentProperties(entry?.then, visitor, path, true);
                SchemaHelper.walkDocumentProperties(entry?.else, visitor, path, true);
            }
        }
    }

    /**
     * Resolve the object that carries a field's $comment.
     *
     * Mirrors parseProperty(): a oneOf wrapper is unwrapped first, and for an
     * array the comment stays on the outer level rather than on items.
     */
    private static getCommentTarget(property: any): any {
        if (property && Array.isArray(property.oneOf) && property.oneOf.length) {
            return property.oneOf[0];
        }
        return property;
    }

    /**
     * Remap every IWA property path in a schema document from v1 to v3.
     *
     * Walks nested objects and array items, not just top-level properties, so
     * a property buried inside an array of objects is remapped too.
     *
     * With apply=false the document is left untouched and only the report is
     * produced, which is what the confirmation dialog is built from. With
     * apply=true the document is mutated in place: renamed properties are
     * rewritten and properties v3 dropped are cleared.
     */
    public static remapIwaPropertiesToV3(
        document: ISchemaDocument,
        apply: boolean
    ): IIwaUpgradeReport {
        const report: IIwaUpgradeReport = { unchanged: [], renamed: [], unmappable: [] };
        SchemaHelper.walkDocumentProperties(document, (property, path) => {
            const target = SchemaHelper.getCommentTarget(property);
            if (!target || !target.$comment) {
                return;
            }
            const comment = SchemaHelper.parseSchemaComment(target.$comment);
            const from = comment?.property;
            if (!from) {
                return;
            }
            const to = mapIwaPathV1ToV3(String(from));
            const entry: IIwaFieldRemap = { field: path.join('.'), from: String(from), to };
            if (to === null) {
                report.unmappable.push(entry);
                if (apply) {
                    delete comment.property;
                    target.$comment = JSON.stringify(comment);
                }
                return;
            }
            if (to === from) {
                report.unchanged.push(entry);
                return;
            }
            report.renamed.push(entry);
            if (apply) {
                comment.property = to;
                target.$comment = JSON.stringify(comment);
            }
        });
        return report;
    }

    /**
     * Collect template field ids by field path and as a set.
     * @param document
     */
    public static collectTemplateFieldIds(document: any): {
        byPath: Map<string, string>,
        ids: Set<string>
    } {
        const byPath = new Map<string, string>();
        const ids = new Set<string>();
        SchemaHelper.walkDocumentProperties(document, (property, path) => {
            if (property?.templateFieldId) {
                const id = String(property.templateFieldId);
                byPath.set(path.join('.'), id);
                ids.add(id);
            }
        });
        return { byPath, ids };
    }

    /**
     * Create stable template field ids for every field in a template schema.
     * @param document
     * @param previousDocument
     */
    public static prepareTemplateFieldIds(document: any, previousDocument?: any): void {
        SchemaHelper.syncTemplateFieldIds(document, previousDocument, true);
    }

    /**
     * Preserve template field ids for fields copied from a template schema.
     * @param document
     * @param previousDocument
     */
    public static preserveTemplateFieldIds(document: any, previousDocument?: any): void {
        SchemaHelper.syncTemplateFieldIds(document, previousDocument, false);
    }

    /**
     * Remove all template field ids from a schema document.
     * @param document
     */
    public static removeTemplateFieldIds(document: any): void {
        const strip = (node: any) => {
            SchemaHelper.walkDocumentProperties(node, (property) => {
                delete property.templateFieldId;
            });
            /*
             * walkDocumentProperties only follows `properties`, so embedded sub-schema
             * definitions under `$defs` kept their markers after a detach. That left the
             * document inconsistent with the cleaned sub-schema rows, and the markers
             * leaked into subsequently published documents.
             *
             * Only removal walks $defs; ensureTemplateFieldIds is deliberately left
             * alone, so this cannot start minting ids in places that never had them.
             */
            const defs = node?.$defs;
            if (defs && typeof defs === 'object') {
                for (const def of Object.values<any>(defs)) {
                    strip(def);
                }
            }
        };
        strip(document);
    }

    /**
     * Ensure every field in a template schema has a template field id.
     * @param document
     */
    public static ensureTemplateFieldIds(document: any): boolean {
        let changed = false;
        SchemaHelper.walkDocumentProperties(document, (property) => {
            if (!property.templateFieldId) {
                property.templateFieldId = GenerateUUIDv4();
                changed = true;
            }
        });
        return changed;
    }

    private static syncTemplateFieldIds(
        document: any,
        previousDocument: any,
        createMissing: boolean
    ): void {
        const previous = SchemaHelper.collectTemplateFieldIds(previousDocument);
        SchemaHelper.walkDocumentProperties(document, (property, path) => {
            const incoming = property?.templateFieldId ? String(property.templateFieldId) : '';
            const previousByPath = previous.byPath.get(path.join('.'));
            if (incoming && previous.ids.has(incoming)) {
                property.templateFieldId = incoming;
            } else if (previousByPath) {
                property.templateFieldId = previousByPath;
            } else if (createMissing) {
                property.templateFieldId = GenerateUUIDv4();
            } else {
                delete property.templateFieldId;
            }
        });
    }

    /**
     * Parse Property
     * @param name
     * @param property
     */
    public static parseProperty(name: string, property: any): SchemaField {
        const field: SchemaField = {
            name: null,
            templateFieldId: null,
            title: null,
            description: null,
            type: null,
            format: null,
            pattern: null,
            unit: null,
            unitSystem: null,
            property: null,
            isArray: null,
            isUpdatable: null,
            isRef: null,
            readOnly: null,
            required: null,
            fields: null,
            conditions: null,
            context: null,
            customType: null,
            comment: null,
            isPrivate: null,
            examples: null,
            default: null,
        };
        let _property = property;
        const readonly = _property.readOnly;
        if (_property.oneOf && _property.oneOf.length) {
            _property = _property.oneOf[0];
        }
        field.name = name;
        field.templateFieldId = property.templateFieldId || _property.templateFieldId || null;
        field.title = property.title || _property.title || name;
        field.description = property.description || _property.description || name;
        field.isArray = _property.type === SchemaDataTypes.array;
        field.comment = _property.$comment;
        field.examples = Array.isArray(_property.examples) ? _property.examples : null;
        field.default = _property.default;
        if (field.isArray) {
            _property = _property.items;
        }
        field.isRef = !!(_property.$ref && !_property.type);
        if (field.isRef) {
            field.type = _property.$ref;
        } else {
            field.type = _property.type ? String(_property.type) : null;
            field.format = _property.format ? String(_property.format) : null;
            field.pattern = _property.pattern ? String(_property.pattern) : null;
            field.enum = _property.enum;
            field.remoteLink = _property.$ref;
        }
        field.readOnly = !!(_property.readOnly || readonly);
        return field;
    }

    /**
     * Parse Field
     * @param name
     * @param property
     * @param required
     * @param hidden
     * @param url
     */
    public static parseField(name: string, prop: any, required: boolean, url: string): SchemaField {
        const field: SchemaField = SchemaHelper.parseProperty(name, prop);
        const {
            unit,
            unitSystem,
            property,
            customType,
            textColor,
            textSize,
            textBold,
            textItalic,
            orderPosition,
            availableOptions,
            isPrivate,
            hidden,
            suggest,
            autocalculate,
            expression,
            isUpdatable,
            dependency,
            enumName,
            tableColumns,
            conditionRequired,
            conditionUserOrdered,
            advisoryText,
            defaultReadOnly,
        } = SchemaHelper.parseFieldComment(field.comment);
        field.suggest = suggest;
        if (typeof advisoryText === 'string' && advisoryText.trim()) {
            field.advisoryText = advisoryText.trim();
        }
        if (field.isRef) {
            const { type } = SchemaHelper.parseRef(field.type);
            field.context = {
                type,
                context: [url]
            };
        } else {
            field.unit = unit ? String(unit) : null;
            field.unitSystem = unitSystem ? String(unitSystem) : null;
            field.textColor = textColor;
            field.textSize = textSize;
            field.textBold = textBold;
            field.textItalic = textItalic;
            if (textColor) {
                if (!field.font) {
                    field.font = {};
                }
                field.font.color = textColor;
            }
            if (textSize) {
                if (!field.font) {
                    field.font = {};
                }
                field.font.size = textSize;
            }
            if (textBold) {
                if (!field.font) {
                    field.font = {};
                }
                field.font.bold = textBold;
            }
            if (textItalic) {
                if (!field.font) {
                    field.font = {};
                }
                field.font.italic = textItalic;
            }
        }
        field.availableOptions = availableOptions;
        field.property = property ? String(property) : null;
        field.customType = customType ? String(customType) : null;
        field.dependency = dependency && dependency.on ? dependency : null;
        field.isPrivate = isPrivate;
        // A field a condition reveals carries its required flag in `$comment` rather than in
        // the branch's `required` array: JSON Schema applies `else` whenever `if` fails, so a
        // branch `required` would demand fields of a condition that was never asked. See
        // `validateConditionFields`, which enforces the flag against the active branch.
        field.required = required || !!conditionRequired;
        field.conditionUserOrdered = !!conditionUserOrdered;
        field.hidden = !!hidden;
        field.autocalculate = !!autocalculate;
        field.expression = expression;
        field.order = orderPosition || -1;
        field.isUpdatable = isUpdatable;
        field.enumName = enumName;
        if (Array.isArray(tableColumns)) {
            field.tableColumns = tableColumns;
        }
        if (SchemaHelper.isDefaultReadOnly({ ...field, defaultReadOnly })) {
            field.defaultReadOnly = true;
            SchemaHelper.readOnlyDefaultRules.set(field, prop);
        }
        return field;
    }

    /**
     * Build Field
     * @param field
     * @param name
     * @param contextURL
     * @param orderPosition
     */
    public static buildField(
        field: SchemaField, name: string, contextURL: string, orderPosition?: number, preserveReadOnlyDefaults = true
    ): any {
        let item: any;
        const property: any = {};

        property.title = field.title || name;
        property.description = field.description || name;
        property.readOnly = !!field.readOnly;
        if (field.templateFieldId) {
            property.templateFieldId = field.templateFieldId;
        }

        if (field.examples) {
            property.examples = field.examples;
        }
        if (field.default || (preserveReadOnlyDefaults && SchemaHelper.isDefaultReadOnly(field))) {
            property.default = field.default;
        }

        if (field.isArray) {
            property.type = SchemaDataTypes.array;
            property.items = {};
            item = property.items;
        } else {
            item = property;
        }

        if (field.isRef) {
            item.$ref = field.type;
        } else {
            item.type = field.type;
            if (field.remoteLink) {
                item.$ref = field.remoteLink;
            }
            if (field.enum) {
                item.enum = field.enum;
            }
            if (field.format) {
                item.format = field.format;
            }
            if (field.pattern) {
                item.pattern = field.pattern;
            }
        }

        const settings = field.defaultReadOnly && !Object.hasOwn(property, 'default')
            ? { ...field, defaultReadOnly: undefined }
            : field;
        property.$comment = SchemaHelper.buildFieldComment(settings, name, contextURL, orderPosition);

        return property;
    }

    /**
     * Parse reference
     * @param data
     */
    public static parseRef(data: string | ISchema): {
        /**
         * Schema iri
         */
        iri: string | null;
        /**
         * Schema type
         */
        type: string | null;
        /**
         * Schema UUID
         */
        uuid: string | null;
        /**
         * Schema version
         */
        version: string | null;
    } {
        try {
            let ref: string;
            if (typeof data === 'string') {
                ref = data;
            } else {
                let document = data.document;
                if (typeof document === 'string') {
                    document = JSON.parse(document) as ISchemaDocument;
                }
                ref = document.$id;
            }
            if (ref) {
                const id = ref.split('#');
                const keys = id[id.length - 1].split('&');
                return {
                    iri: ref,
                    type: id[id.length - 1],
                    uuid: keys[0] || null,
                    version: keys[1] || null
                };
            }
            return {
                iri: null,
                type: null,
                uuid: null,
                version: null
            };
        } catch (error) {
            return {
                iri: null,
                type: null,
                uuid: null,
                version: null
            };
        }
    }

    /**
     * Record in a property's `$comment` that the field is required by the condition branch
     * that declares it.
     *
     * `$comment` is an annotation keyword, so ajv ignores it — which is the point: the flag
     * has to survive a save/parse round trip without letting JSON Schema demand the field
     * from a branch that was never asked.
     * @param property property node of a branch
     */
    public static markConditionRequired(property: any): void {
        if (!property || typeof property !== 'object') {
            return;
        }
        const comment = SchemaHelper.parseFieldComment(property.$comment);
        comment.conditionRequired = true;
        property.$comment = JSON.stringify(comment);
    }

    /**
     * The predicates a condition's `if` reads, as single field names.
     *
     * Multi-segment (cross-schema) paths are returned as null: which branch of which
     * sub-schema reveals them is not knowable from this schema's condition list, so they
     * are treated as always readable.
     * @param condition
     */
    public static getConditionPredicates(condition: SchemaCondition): (string | null)[] {
        const ic: any = condition?.ifCondition;
        if (!ic) {
            return [];
        }
        const name = (p: any): string | null => {
            if (p?.fieldPath?.length > 1) {
                return null;
            }
            return p?.field?.name ?? null;
        };
        if (Array.isArray(ic.AND)) {
            return ic.AND.map(name);
        }
        if (Array.isArray(ic.OR)) {
            return ic.OR.map(name);
        }
        return [name(ic)];
    }

    /**
     * True when a condition's `if` is answered by any single predicate rather than all of
     * them, which changes how its reachability combines.
     * @param condition
     */
    public static isConditionDisjunctive(condition: SchemaCondition): boolean {
        return Array.isArray((condition?.ifCondition as any)?.OR);
    }

    /**
     * The predicates a condition's `if` reads, as the raw predicate objects (field + value),
     * not just field names - distinct from `getConditionPredicates`, which returns field
     * names only for reachability analysis. Used to build a condition's trigger signature.
     * @param ifCondition
     */
    public static getConditionTriggerPredicates(ifCondition: any): SchemaFieldPredicate[] {
        if (!ifCondition) {
            return [];
        }
        if (Array.isArray(ifCondition.AND)) {
            return ifCondition.AND;
        }
        if (Array.isArray(ifCondition.OR)) {
            return ifCondition.OR;
        }
        return [ifCondition];
    }

    /**
     * A condition's identity across template versions is its trigger field(s)' templateFieldId
     * plus the value(s) it compares against - templateFieldId alone isn't enough, since two
     * separate conditions can share the same trigger field with different values (e.g. one
     * per enum option). Neither `allOf` array position nor trigger field name is stable enough
     * to use either. Returns null when any predicate's field lacks a templateFieldId - wholly
     * policy-authored, or otherwise unmatchable.
     * @param condition
     */
    public static getConditionTriggerSignature(condition: SchemaCondition): string[] | null {
        const ifCondition: any = condition?.ifCondition;
        if (!ifCondition) {
            return null;
        }
        // AND vs OR must be part of the signature too - the same predicates combined either
        // way would otherwise produce the same sorted parts and be treated as one condition.
        const combinator = Array.isArray(ifCondition.AND) ? 'AND' : Array.isArray(ifCondition.OR) ? 'OR' : 'SINGLE';
        const predicates = SchemaHelper.getConditionTriggerPredicates(ifCondition);
        const parts: string[] = [];
        for (const predicate of predicates) {
            const id = (predicate as any)?.field?.templateFieldId;
            if (!id) {
                return null;
            }
            parts.push(`${id}:${JSON.stringify((predicate as any).fieldValue)}`);
        }
        return [combinator, ...parts.sort()];
    }

    /**
     * Finds the condition in `conditions` whose own trigger signature matches `signature`
     * exactly, or -1 if none does. Shared so every consumer that needs to locate "the same
     * condition" across two condition lists (by signature, not array position or name) uses
     * one implementation.
     * @param conditions
     * @param signature
     */
    public static findConditionIndexBySignature(conditions: SchemaCondition[], signature: string[]): number {
        return (conditions || []).findIndex((condition) => {
            const candidate = SchemaHelper.getConditionTriggerSignature(condition);
            return !!candidate && candidate.length === signature.length && candidate.every((part, i) => part === signature[i]);
        });
    }

    private static getConditionFieldIdentity(field: any): string {
        return field?.templateFieldId || field?.name || '';
    }

    private static getParsedConditionTargetPaths(targets: any[]): string[][] {
        return (targets || [])
            .map((target: any) => target?.fieldPath || [])
            .filter((fieldPath: string[]) => fieldPath.length > 0);
    }

    /**
     * Content hash for the per-condition lock - trigger (operator/field/value/comparator) and
     * cross-schema target paths only. Branch field membership is deliberately excluded: a locked
     * condition still allows adding or removing branch fields (each governed by its own per-field
     * lock and the whole-schema custom-fields lock), so hashing them here would reject those
     * UI-permitted edits. Trigger field/value changes are already caught by the signature match.
     * @param condition
     */
    public static getConditionComparableFields(condition: any): any {
        return {
            op: condition?.ifCondition?.AND ? 'AND' : condition?.ifCondition?.OR ? 'OR' : 'SINGLE',
            if: SchemaHelper.getConditionTriggerPredicates(condition?.ifCondition).map((predicate: any) => [
                SchemaHelper.getConditionFieldIdentity(predicate.field),
                predicate.fieldPath || [],
                SchemaHelper.cloneSchemaRuntimeValue(predicate.fieldValue),
                predicate.comparator || 'equals'
            ]),
            thenTargets: SchemaHelper.getParsedConditionTargetPaths(condition?.thenTargets),
            elseTargets: SchemaHelper.getParsedConditionTargetPaths(condition?.elseTargets)
        };
    }

    public static getConditionComparableHash(condition: any): string {
        return SchemaHelper.stableStringify(SchemaHelper.getConditionComparableFields(condition));
    }

    /**
     * Walks a repeatable-link path (e.g. `['parent']` or `['grandparent', 'child']`) down a
     * field tree to the field it ultimately names.
     * @param fields
     * @param fieldPath
     */
    public static resolveFieldByPath(fields: SchemaField[], fieldPath: string[]): SchemaField | null {
        let current = fields || [];
        for (let i = 0; i < fieldPath.length - 1; i++) {
            const next = current.find((field) => field.name === fieldPath[i]);
            if (!next) {
                return null;
            }
            current = next.fields || [];
        }
        return current.find((field) => field.name === fieldPath[fieldPath.length - 1]) || null;
    }

    /**
     * Repeatable ancestors of a condition path: every field on the path, the last one excluded,
     * that can hold several entries. Each result is the path from the document root to that field.
     * @param fields fields of the schema the path starts at
     * @param path condition path, the last segment being the field the condition reads or sets
     * @param resolveFields fields of a reference field whose own `fields` are not attached
     */
    public static getConditionPathArrays(
        fields: SchemaField[],
        path: string[],
        resolveFields?: (hop: SchemaField) => SchemaField[] | undefined
    ): string[][] {
        const arrays: string[][] = [];
        let current = fields || [];
        for (let i = 0; i < (path?.length || 0) - 1; i++) {
            const hop = current.find((field) => field.name === path[i]);
            if (!hop || hop.isArray) {
                arrays.push(path.slice(0, i + 1));
            }
            if (!hop) {
                break;
            }
            current = (hop.fields?.length ? hop.fields : resolveFields?.(hop)) || [];
        }
        return arrays;
    }

    /**
     * True when a trigger reads through repeatable fields that a repeatable link ties to a
     * repeatable field on the target side. Such a condition is decided entry by entry.
     * @param dependencies repeatable links of the schema
     * @param triggerArrays repeatable ancestors of the trigger path
     * @param targetArrays repeatable ancestors of the target paths
     */
    public static isLinkedArrayPair(
        dependencies: ISchemaArrayDependency[],
        triggerArrays: string[][],
        targetArrays: string[][]
    ): boolean {
        if (!dependencies?.length || !triggerArrays?.length || !targetArrays?.length) {
            return false;
        }
        const parent = new Map<string, string>();
        const find = (key: string): string => {
            let root = key;
            while (parent.get(root) !== root) {
                root = parent.get(root) as string;
            }
            return root;
        };
        for (const dependency of dependencies) {
            const on = dependency?.on || [];
            const field = dependency?.field || [];
            if (!Array.isArray(on) || !Array.isArray(field)) {
                continue;
            }
            const a = on.join('.');
            const b = field.join('.');
            for (const key of [a, b]) {
                if (!parent.has(key)) {
                    parent.set(key, key);
                }
            }
            parent.set(find(a), find(b));
        }
        const groups = (arrays: string[][]) => arrays
            .map((array) => array.join('.'))
            .filter((key) => parent.has(key))
            .map(find);
        const triggerGroups = new Set(groups(triggerArrays));
        return groups(targetArrays).some((group) => triggerGroups.has(group));
    }

    /**
     * Whether a condition row reads through repeatable fields, and whether a repeatable link
     * ties them to the condition's targets, so that the condition is decided entry by entry.
     * @param schema
     * @param condition
     * @param predicate one row of the condition's `if`
     * @param resolveFields fields of a reference field whose own `fields` are not attached
     */
    public static getPredicateArrayContext(
        schema: Schema | null,
        condition: SchemaCondition,
        predicate: SchemaFieldPredicate,
        resolveFields?: (hop: SchemaField) => SchemaField[] | undefined
    ): { crossesArray: boolean; linked: boolean } {
        const path = predicate?.fieldPath?.length > 1 ? predicate.fieldPath : [predicate?.field?.name];
        const triggerArrays = SchemaHelper.getConditionPathArrays(schema?.fields, path, resolveFields);
        if (!triggerArrays.length) {
            return { crossesArray: false, linked: false };
        }
        const targetArrays = [...(condition.thenTargets ?? []), ...(condition.elseTargets ?? [])]
            .flatMap((target) => SchemaHelper.getConditionPathArrays(schema?.fields, target.fieldPath, resolveFields));
        return {
            crossesArray: true,
            linked: SchemaHelper.isLinkedArrayPair(schema?.arrayDependencies, triggerArrays, targetArrays)
        };
    }

    /**
     * `contains` only means anything against an array (the field itself, or a repeatable field
     * on its path), and a stored 'each' only on a path through repeatable fields; evaluation
     * already reads a stale `contains` as equals - see `testPredicateValue`. This does the same
     * cleanup at the data level, so a stored condition doesn't keep a comparator that no longer matches its
     * field's current type (and so it doesn't silently reactivate if the field is ever toggled
     * back to an array with a value nobody re-checked).
     * A comparator on a path whose repeatable fields a link decides entry by entry is dropped
     * too: that condition always reads one entry at a time.
     * @param schema
     * @param resolveFields fields of a reference field whose own `fields` are not attached
     */
    public static resetStaleComparators(
        schema: Schema,
        resolveFields?: (hop: SchemaField) => SchemaField[] | undefined
    ): void {
        for (const condition of schema.conditions ?? []) {
            for (const predicate of SchemaHelper.getConditionTriggerPredicates(condition.ifCondition)) {
                if (!predicate || predicate.comparator === undefined) {
                    continue;
                }
                const { crossesArray, linked } = SchemaHelper.getPredicateArrayContext(schema, condition, predicate, resolveFields);
                const isArrayField = !!(predicate.field?.isArray && !predicate.field?.isRef);
                if (
                    linked ||
                    (predicate.comparator === 'contains' && !isArrayField && !crossesArray) ||
                    (predicate.comparator === 'equals' && !crossesArray)
                ) {
                    delete predicate.comparator;
                }
            }
        }
    }

    /**
     * Which condition branch reveals each field, by field name.
     *
     * A name revealed by more than one condition is ambiguous — there is no way to tell
     * which branch owns it — and is reported as such so callers can fall back to treating
     * it as always asked.
     * @param conditions
     */
    public static buildRevealMap(
        conditions: SchemaCondition[]
    ): Map<string, { condition: SchemaCondition, branch: 'then' | 'else' }[]> {
        const map = new Map<string, { condition: SchemaCondition, branch: 'then' | 'else' }[]>();
        const add = (name: string, condition: SchemaCondition, branch: 'then' | 'else') => {
            if (!name) {
                return;
            }
            const list = map.get(name);
            if (list) {
                list.push({ condition, branch });
            } else {
                map.set(name, [{ condition, branch }]);
            }
        };
        for (const condition of (conditions || [])) {
            for (const field of (condition.thenFields || [])) {
                add(field.name, condition, 'then');
            }
            for (const field of (condition.elseFields || [])) {
                add(field.name, condition, 'else');
            }
        }
        return map;
    }

    /**
     * True when the fields a condition's `if` reads are actually being asked.
     *
     * A field is being asked when it is declared outright, or when the condition branch
     * that reveals it is the active one — recursively, so a chain of conditions is only
     * reachable while every link above it holds. This is what separates "the field was
     * answered differently" from "the field was never asked": the first makes the `else`
     * branch active, the second makes neither branch apply.
     *
     * `evaluate` decides whether a condition's `if` holds. It is supplied by the caller so
     * the same traversal serves the form, which reads live controls, and document
     * validation, which reads submitted JSON.
     * @param condition
     * @param revealMap
     * @param evaluate
     * @param visited
     */
    public static isConditionReachable(
        condition: SchemaCondition,
        revealMap: Map<string, { condition: SchemaCondition, branch: 'then' | 'else' }[]>,
        evaluate: (condition: SchemaCondition) => boolean,
        visited: Set<SchemaCondition> = new Set()
    ): boolean {
        if (!condition || visited.has(condition)) {
            // A cycle cannot be resolved either way; treat it as asked so nothing is
            // silently dropped from the form or the document.
            return true;
        }
        visited.add(condition);
        try {
            const predicates = SchemaHelper.getConditionPredicates(condition);
            if (!predicates.length) {
                return false;
            }
            const readable = (name: string | null): boolean => {
                if (name === null) {
                    // Cross-schema path, or a predicate with no field: always readable.
                    return true;
                }
                const reveals = revealMap.get(name);
                if (!reveals?.length || reveals.length > 1) {
                    // Declared outright, or ambiguous: treated as asked.
                    return true;
                }
                const { condition: owner, branch } = reveals[0];
                if (!SchemaHelper.isConditionReachable(owner, revealMap, evaluate, visited)) {
                    return false;
                }
                return evaluate(owner) === (branch === 'then');
            };
            return SchemaHelper.isConditionDisjunctive(condition)
                ? predicates.some(readable)
                : predicates.every(readable);
        } finally {
            visited.delete(condition);
        }
    }

    /**
     * Loose scalar equality shared by server-side condition validation and (via
     * `testPredicateValue`) array comparators. Numeric strings compare numerically; everything
     * else falls back to a trimmed string comparison.
     * @param a
     * @param b
     */
    public static valuesEqual(a: any, b: any): boolean {
        if (a === b) {
            return true;
        }
        if (a === null || a === undefined || b === null || b === undefined) {
            return false;
        }
        // Booleans and blank/whitespace strings are deliberately excluded: `Number('')` and
        // `Number(false)` are both 0, which would otherwise make `''`/`false` spuriously equal
        // to a fieldValue of 0.
        const isNumericLike = (v: any): boolean =>
            typeof v === 'number' || (typeof v === 'string' && v.trim() !== '');
        if (isNumericLike(a) && isNumericLike(b)) {
            const an = Number(a);
            const bn = Number(b);
            if (!Number.isNaN(an) && !Number.isNaN(bn)) {
                return an === bn;
            }
        }
        return String(a).trim() === String(b).trim();
    }

    /**
     * Dispatches a predicate's comparator against an actual value. Shared by server-side
     * validation and the frontend form so `contains`/"each element equals" are implemented
     * exactly once; callers supply their own scalar-equality function so the form can keep its
     * `moment()` date handling without forcing it onto the server (or vice versa).
     *
     * `equals` (including absent, its default) means "each element equals" whenever the actual
     * value is an array - there is deliberately no separate "legacy, predates array comparators"
     * carve-out: `equals` is one universal default for every field, array or scalar alike.
     * @param comparator absent means 'equals'
     * @param actual the field's actual (resolved) value
     * @param expected the predicate's literal value
     * @param equalsFn scalar comparator used for 'equals' and for each element under
     * 'contains'/'equals'-on-array; defaults to `valuesEqual`
     */
    public static testPredicateValue(
        comparator: SchemaPredicateComparator | undefined,
        actual: any,
        expected: any,
        equalsFn: (a: any, b: any) => boolean = SchemaHelper.valuesEqual
    ): boolean {
        if (comparator === 'contains' && Array.isArray(actual)) {
            return actual.some((el: any) => equalsFn(el, expected));
        }
        if (Array.isArray(actual)) {
            return actual.length > 0 && actual.every((el: any) => equalsFn(el, expected));
        }
        return equalsFn(actual, expected);
    }

    public static describeIfCondition(node: any): string {
        if (!node) { return ''; }
        if (Array.isArray(node.anyOf)) {
            return node.anyOf.map((b: any) => SchemaHelper.describeIfCondition(b)).filter(Boolean).join(' OR ');
        }
        if (Array.isArray(node.allOf)) {
            return node.allOf.map((b: any) => SchemaHelper.describeIfCondition(b)).filter(Boolean).join(' AND ');
        }
        if (node.properties) {
            return Object.entries(node.properties as Record<string, any>)
                .map(([key, val]) => SchemaHelper.describeIfConditionLeaf(val, key))
                .filter(Boolean)
                .join(', ');
        }
        return '';
    }

    private static describeIfConditionLeaf(node: any, leafKey: string): string {
        if (!node) { return ''; }
        const leaf = SchemaHelper.readConstLeaf(node);
        if (leaf) {
            if (leaf.comparator === 'contains') {
                return `${leafKey} contains '${leaf.value}'`;
            }
            if (leaf.comparator === 'equals') {
                return `every element of ${leafKey} = '${leaf.value}'`;
            }
            return `${leafKey} = '${leaf.value}'`;
        }
        // A repeatable sub-schema on the path: `items` (each entry) or `contains` (some entry).
        const entries = node.items?.properties ? node.items : (node.contains?.properties ? node.contains : null);
        if (entries) {
            const inner = Object.entries(entries.properties as Record<string, any>)
                .map(([key, val]) => SchemaHelper.describeIfConditionLeaf(val, key))
                .filter(Boolean)
                .join(', ');
            return inner ? `${node.items?.properties ? 'each' : 'some'} entry of ${leafKey}: ${inner}` : '';
        }
        if (node.properties) {
            return Object.entries(node.properties as Record<string, any>)
                .map(([key, val]) => SchemaHelper.describeIfConditionLeaf(val, key))
                .filter(Boolean)
                .join(', ');
        }
        if (Array.isArray(node.anyOf)) {
            return node.anyOf.map((b: any) => SchemaHelper.describeIfConditionLeaf(b, leafKey)).filter(Boolean).join(' OR ');
        }
        if (Array.isArray(node.allOf)) {
            return node.allOf.map((b: any) => SchemaHelper.describeIfConditionLeaf(b, leafKey)).filter(Boolean).join(' AND ');
        }
        return '';
    }

    /**
     * Reads a compiled `if.properties[name]` leaf and reports which comparator it encodes:
     * a bare `const` (absent comparator), `contains.const` ('contains'), or `items.const`
     * (explicit 'equals' - "each element equals"). Shared by server-side predicate extraction
     * and (via ajv error/coercion walkers) VCJS, so the three known leaf shapes are recognized
     * in exactly one place.
     * @param node
     */
    public static readConstLeaf(node: any): { value: any; comparator?: SchemaPredicateComparator } | null {
        if (!node || typeof node !== 'object') {
            return null;
        }
        if (Object.prototype.hasOwnProperty.call(node, 'const')) {
            return { value: node.const };
        }
        if (node.contains && Object.prototype.hasOwnProperty.call(node.contains, 'const')) {
            return { value: node.contains.const, comparator: 'contains' };
        }
        if (node.items && Object.prototype.hasOwnProperty.call(node.items, 'const')) {
            return { value: node.items.const, comparator: 'equals' };
        }
        return null;
    }

    /**
     * Values a predicate path points at when the path runs through repeatable fields that no
     * entry scopes: every entry of every such array is visited and the values are flattened
     * into one list. `crossed` is false when no unscoped array was met. `count` is the number
     * of values at the end of the path, or 0 when an array on the path holds no entries.
     * @param data document
     * @param path field path
     * @param entries array path to entry index
     */
    public static resolveAggregatedConditionValues(
        data: any,
        path: string[],
        entries?: Record<string, number> | null
    ): { values: any[]; crossed: boolean; count: number } {
        let crossed = false;
        let emptyHop = false;
        let nodes: any[] = [data];
        for (let i = 0; i < path.length; i++) {
            const next: any[] = [];
            for (const node of nodes) {
                if (node === null || node === undefined || typeof node !== 'object') {
                    next.push(undefined);
                    continue;
                }
                if (i > 0 && Array.isArray(node)) {
                    const key = path.slice(0, i).join('.');
                    if (entries && Object.prototype.hasOwnProperty.call(entries, key)) {
                        next.push(node[entries[key]]?.[path[i]]);
                        continue;
                    }
                    crossed = true;
                    if (node.length === 0) {
                        emptyHop = true;
                    }
                    for (const element of node) {
                        next.push(element !== null && typeof element === 'object' ? element[path[i]] : undefined);
                    }
                    continue;
                }
                next.push(node[path[i]]);
            }
            nodes = next;
        }
        return { values: crossed ? nodes.flat(Infinity) : nodes, crossed, count: emptyHop ? 0 : nodes.length };
    }

    /**
     * Tests the values gathered by `resolveAggregatedConditionValues`. `contains` needs one
     * value that matches. `each` needs at least one entry on the path, no empty array on the
     * path, and every value to match, as the exported `items` rule with `minItems` does. An
     * empty list at the leaf adds no value.
     * @param comparator stored comparator
     * @param aggregated gathered values
     * @param expected value the condition compares against
     * @param equalsFn scalar comparison
     */
    public static testAggregatedValues(
        comparator: SchemaPredicateComparator | undefined,
        aggregated: { values: any[]; count: number },
        expected: any,
        equalsFn: (a: any, b: any) => boolean = SchemaHelper.valuesEqual
    ): boolean {
        if (comparator === 'contains') {
            return aggregated.values.some((value) => equalsFn(value, expected));
        }
        return aggregated.count > 0 && aggregated.values.every((value) => equalsFn(value, expected));
    }

    /**
     * Resolve the value(s) a predicate path points at in a document.
     * Arrays met mid-path are indexed by `entries` (array path, dot-joined, to entry index);
     * with `anyEntry` every element is visited; otherwise the array is not traversed.
     * @param data document
     * @param path field path
     * @param entries array path to entry index
     * @param anyEntry visit every array element
     * @returns candidate values
     */
    public static resolveConditionValues(
        data: any,
        path: string[],
        entries?: Record<string, number> | null,
        anyEntry: boolean = false
    ): any[] {
        let nodes: any[] = [data];
        for (let i = 0; i < path.length; i++) {
            const next: any[] = [];
            for (const node of nodes) {
                if (node === null || node === undefined || typeof node !== 'object') {
                    next.push(undefined);
                    continue;
                }
                if (i > 0 && Array.isArray(node)) {
                    const key = path.slice(0, i).join('.');
                    if (entries && Object.prototype.hasOwnProperty.call(entries, key)) {
                        next.push(node[entries[key]]?.[path[i]]);
                        continue;
                    }
                    if (anyEntry) {
                        for (const element of node) {
                            if (element === null || element === undefined || typeof element !== 'object') {
                                next.push(undefined);
                            } else {
                                next.push(element[path[i]]);
                            }
                        }
                        continue;
                    }
                }
                next.push(node[path[i]]);
            }
            nodes = next;
        }
        return nodes;
    }

    /**
     * Evaluate an if-condition against a document.
     * @param ifCondition predicate, `{ AND }` or `{ OR }`
     * @param data document
     * @param equalsFn equality used by predicates
     * @param options array entry scoping
     * @returns true if the condition matches
     */
    public static evaluateIfCondition(
        ifCondition: SchemaIfCondition | null | undefined,
        data: any,
        equalsFn: (a: any, b: any) => boolean = SchemaHelper.valuesEqual,
        options?: { entries?: Record<string, number> | null; anyEntry?: boolean }
    ): boolean {
        const ic: any = ifCondition;
        const test = (p: any): boolean => {
            const path = (p?.fieldPath?.length > 1) ? p.fieldPath : [p?.field?.name];
            if (!path[0]) {
                return false;
            }
            // A comparator on a path through repeatable fields means the whole list of values is
            // tested; without one the path keeps its entry-by-entry meaning.
            if (p?.comparator !== undefined && path.length > 1) {
                const aggregated = SchemaHelper.resolveAggregatedConditionValues(data, path, options?.entries);
                if (aggregated.crossed) {
                    return SchemaHelper.testAggregatedValues(p.comparator, aggregated, p.fieldValue, equalsFn);
                }
            }
            const candidates = SchemaHelper.resolveConditionValues(
                data, path, options?.entries, !!options?.anyEntry
            );
            return candidates.some((v) =>
                SchemaHelper.testPredicateValue(p?.comparator, v, p.fieldValue, equalsFn)
            );
        };
        if (!ic) {
            return false;
        }
        if (Array.isArray(ic.AND)) {
            return ic.AND.length > 0 && ic.AND.every(test);
        }
        if (Array.isArray(ic.OR)) {
            return ic.OR.some(test);
        }
        return test(ic);
    }

    /**
     * Validate the fields a schema's conditions reveal against a submitted document.
     *
     * `buildDocument` declares the shape of every branch but does not mark branch fields
     * required, because JSON Schema applies `else` whenever `if` fails — including when the
     * field the `if` reads was never asked, which would demand fields no form can show.
     * The rules that cannot be expressed there are enforced here instead:
     *
     * - a required field of the active branch must be present;
     * - no field of a condition whose `if` is unreachable may be present at all.
     *
     * Branch exclusivity for reachable conditions is still enforced by the schema itself.
     * @param conditions
     * @param data submitted document (credentialSubject)
     * @returns human readable errors, empty when the document is consistent
     */
    public static validateConditionFields(conditions: SchemaCondition[], data: any): string[] {
        const errors: string[] = [];
        if (!Array.isArray(conditions) || !conditions.length || !data || typeof data !== 'object') {
            return errors;
        }

        const present = (value: any): boolean =>
            value !== undefined && value !== null && value !== '';
        const evaluate = (condition: SchemaCondition): boolean =>
            SchemaHelper.evaluateIfCondition(condition?.ifCondition, data);

        const revealMap = SchemaHelper.buildRevealMap(conditions);
        for (const condition of conditions) {
            const reachable = SchemaHelper.isConditionReachable(condition, revealMap, evaluate);
            const thenFields = condition.thenFields || [];
            const elseFields = condition.elseFields || [];

            if (!reachable) {
                for (const field of [...thenFields, ...elseFields]) {
                    if (present(data[field.name])) {
                        errors.push(
                            `Field "${field.name}" is not allowed: the condition that reveals it is not applicable.`
                        );
                    }
                }
                continue;
            }

            const active = evaluate(condition) ? thenFields : elseFields;
            for (const field of active) {
                if (field.required && !present(data[field.name])) {
                    errors.push(`Field "${field.name}" is required.`);
                }
            }
        }
        return errors;
    }

    /**
     * True only when a field is certainly hidden for a submitted document: it is revealed
     * by conditions, and none of them is both reachable and active on a branch holding it.
     *
     * Fails closed. A field no condition reveals, or one whose revealing condition reads a
     * cross-schema path (which this level cannot resolve), is reported as not hidden, so
     * callers keep their strict checks for it.
     * @param conditions schema conditions
     * @param data submitted document (credentialSubject)
     * @param fieldName top-level field name
     * @returns true if the field is hidden for this document
     */
    public static isFieldHiddenByConditions(
        conditions: SchemaCondition[] | null | undefined,
        data: any,
        fieldName: string
    ): boolean {
        if (!Array.isArray(conditions) || !conditions.length || !data || typeof data !== 'object') {
            return false;
        }
        const has = (fields: SchemaField[] | undefined): boolean =>
            !!fields?.some((field) => field.name === fieldName);
        const owners = conditions.filter(
            (condition) => has(condition.thenFields) || has(condition.elseFields)
        );
        if (!owners.length) {
            return false;
        }
        const evaluate = (condition: SchemaCondition): boolean =>
            SchemaHelper.evaluateIfCondition(condition?.ifCondition, data);
        const revealMap = SchemaHelper.buildRevealMap(conditions);
        return owners.every((owner) => {
            if (SchemaHelper.getConditionPredicates(owner).some((name) => name === null)) {
                return false;
            }
            if (!SchemaHelper.isConditionReachable(owner, revealMap, evaluate)) {
                return true;
            }
            return !has(evaluate(owner) ? owner.thenFields : owner.elseFields);
        });
    }

    /**
     * Parse conditions
     * @param document
     * @param context
     * @param fields
     * @param defs
     */
    public static parseConditions(
        document: ISchemaDocument,
        context: string,
        fields: SchemaField[],
        schemaCache: Map<string, any>,
        defs: any = null,
        evidence?: SchemaConditionEvidence[]
    ): SchemaCondition[] {
        if (!document) {
            return [];
        }
        const results: SchemaCondition[] = [];

        const subSchemas = document.$defs || defs;
        const conditionNodes = new Map<SchemaCondition, any>();
        let references: SchemaConditionReference[] | undefined;

        const buildFields = (node: any) =>
            SchemaHelper.parseFields(node, context, schemaCache, subSchemas) as SchemaField[];

        // refField.fields isn't always inlined; fall back to the parse cache, then a fresh parse.
        const refFieldsOf = (refField: any): SchemaField[] => {
            if (refField?.fields?.length) {
                return refField.fields;
            }
            const iri = refField?.type;
            if (!iri) {
                return [];
            }
            const cached = schemaCache?.get(iri);
            if (cached?.fields?.length) {
                return cached.fields;
            }
            const subDocument = subSchemas?.[iri];
            if (!subDocument) {
                return [];
            }
            return SchemaHelper.parseFields(subDocument, context, schemaCache, subSchemas) as SchemaField[];
        };

        const predicatesFromProperties = (
            props: any,
            currentFields: SchemaField[] = fields,
            pathSoFar: string[] = [],
            scope: ISchemaDocument | null = document,
            unresolved = false
        ): SchemaFieldPredicate[] => {
            const preds: SchemaFieldPredicate[] = [];
            for (const key of Object.keys(props || {})) {
                const rule = props[key];
                if (!rule) { continue; }
                const leaf = SchemaHelper.readConstLeaf(rule);
                if (leaf) {
                    const f = currentFields.find(x => x.name === key);
                    const fullPath = [...pathSoFar, key];
                    references?.push({
                        branch: 'if', path: fullPath, field: f, unresolved, items: [],
                        predicate: leaf, property: scope?.properties?.[key] || undefined
                    });
                    if (f) {
                        preds.push({
                            field: f,
                            fieldValue: leaf.value,
                            fieldPath: fullPath.length > 1 ? fullPath : undefined,
                            ...(leaf.comparator ? { comparator: leaf.comparator } : {}),
                        });
                    }
                } else if (rule.properties || rule.items?.properties || rule.contains?.properties) {
                    // A repeatable ancestor reads as `items` (each entry) or `contains` (some entry).
                    const aggregate: SchemaPredicateComparator | undefined = rule.properties ? undefined
                        : (rule.items?.properties ? 'equals' : 'contains');
                    const properties = rule.properties || rule.items?.properties || rule.contains?.properties;
                    const refField = currentFields.find(x => x.name === key && x.isRef);
                    const childFields = refFieldsOf(refField);
                    if (childFields.length) {
                        const nested = predicatesFromProperties(
                            properties, childFields, [...pathSoFar, key], subSchemas?.[refField.type] ?? null, unresolved
                        );
                        preds.push(...(aggregate
                            ? nested.map((pred) => ({ ...pred, comparator: pred.comparator ?? aggregate }))
                            : nested));
                    } else if (references) {
                        predicatesFromProperties(
                            properties, childFields, [...pathSoFar, key],
                            subSchemas?.[refField?.type] ?? null, unresolved || (!!refField && !subSchemas?.[refField.type])
                        );
                    }
                }
            }
            return preds;
        };

        const toIfCondition = (nodeIf: any): SchemaCondition['ifCondition'] | null => {
            if (!nodeIf || typeof nodeIf !== 'object') {
                return null;
            }

            if (Array.isArray(nodeIf.anyOf)) {
                const branches = nodeIf.anyOf
                    .map((b: any) => predicatesFromProperties(b?.properties))
                    .filter(arr => arr.length > 0);

                const flat = branches.flat();
                if (flat.length === 1) {
                    return flat[0];
                }

                return { OR: flat };
            }

            if (Array.isArray(nodeIf.allOf)) {
                const parts = nodeIf.allOf
                    .map((b: any) => predicatesFromProperties(b?.properties))
                    .filter(arr => arr.length > 0);

                const flat = parts.flat();
                if (flat.length === 1) {
                    return flat[0];
                }

                return { AND: flat };
            }

            if (nodeIf.properties) {
                const preds = predicatesFromProperties(nodeIf.properties);
                if (preds.length === 0) {
                    return null;
                }
                if (preds.length === 1) {
                    return preds[0];
                }
                return { AND: preds };
            }

            return null;
        };

        const extractCrossFromLevel = (
            node: any,
            refFieldsAtLevel: SchemaField[],
            pathPrefix: string[],
            branch: 'then' | 'else',
            items: number[] = [],
            unresolved = false
        ): {
            thenTargets: { field: SchemaField; fieldPath: string[] }[];
            elseTargets: { field: SchemaField; fieldPath: string[] }[];
            cleanProps: any;
            hasCrossKeys: boolean;
        } => {
            const thenTargets: { field: SchemaField; fieldPath: string[] }[] = [];
            const elseTargets: { field: SchemaField; fieldPath: string[] }[] = [];
            const cleanProps: any = {};
            let hasCrossKeys = false;

            if (!node?.properties) {
                return { thenTargets, elseTargets, cleanProps: node?.properties, hasCrossKeys };
            }

            for (const key of Object.keys(node.properties)) {
                const val = node.properties[key];
                const refField = refFieldsAtLevel.find(f => f.name === key && f.isRef);
                const wrapper = val && !val.$comment && !val.type && !val.$ref;
                if (wrapper && (refField || (references && (val.required || val.properties || val.items)))) {
                    hasCrossKeys ||= !!refField;
                    const childPath = [...pathPrefix, key];
                    const childFields: SchemaField[] = refFieldsOf(refField);
                    // Repeatable sub-schemas carry the constraint under `items`; documents saved
                    // before that wrapper was emitted carry it directly on the property.
                    const body = val.items ?? val;
                    const wrapped = val.items ? [...items, pathPrefix.length] : items;
                    const unknownChild = unresolved || (!!refField && !childFields.length && !subSchemas?.[refField.type]);
                    if (Array.isArray(body.required)) {
                        for (const fieldName of body.required) {
                            const childField = childFields.find(f => f.name === fieldName);
                            references?.push({
                                branch, path: [...childPath, fieldName], field: childField, items: wrapped,
                                unresolved: unknownChild, required: true
                            });
                            if (refField && childField) {
                                thenTargets.push({ field: childField, fieldPath: [...childPath, fieldName] });
                            }
                        }
                    }
                    if (body.properties) {
                        for (const fieldName of Object.keys(body.properties)) {
                            const subVal = body.properties[fieldName];
                            if (subVal === false) {
                                const childField = childFields.find(f => f.name === fieldName);
                                references?.push({
                                    branch, path: [...childPath, fieldName], field: childField, items: wrapped,
                                    unresolved: unknownChild, required: false
                                });
                                if (refField && childField) {
                                    elseTargets.push({ field: childField, fieldPath: [...childPath, fieldName] });
                                }
                            } else {
                                const subRefField = childFields.find(f => f.name === fieldName && f.isRef);
                                if (subRefField || references) {
                                    const subResult = extractCrossFromLevel(
                                        { properties: { [fieldName]: subVal } }, childFields,
                                        childPath, branch, wrapped, unknownChild
                                    );
                                    if (refField) {
                                        thenTargets.push(...subResult.thenTargets);
                                        elseTargets.push(...subResult.elseTargets);
                                    }
                                }
                            }
                        }
                    }
                    if (!refField) { cleanProps[key] = val; }
                } else {
                    cleanProps[key] = val;
                }
            }
            return { thenTargets, elseTargets, cleanProps, hasCrossKeys };
        };

        const extractCrossTargets = (node: any, branch: 'then' | 'else'): {
            thenTargets: { field: SchemaField; fieldPath: string[] }[];
            elseTargets: { field: SchemaField; fieldPath: string[] }[];
            cleanNode: any;
        } => {
            if (!node?.properties) {
                return { thenTargets: [], elseTargets: [], cleanNode: node };
            }
            const result = extractCrossFromLevel(node, fields, [], branch);
            if (!result.hasCrossKeys) {
                return { thenTargets: [], elseTargets: [], cleanNode: node };
            }
            const cleanNode: any = { ...node };
            if (result.cleanProps && Object.keys(result.cleanProps).length) {
                cleanNode.properties = result.cleanProps;
                if (Array.isArray(node.required)) {
                    cleanNode.required = node.required.filter((n: string) => n in result.cleanProps);
                }
            } else {
                delete cleanNode.properties;
                delete cleanNode.required;
            }
            return {
                thenTargets: result.thenTargets,
                elseTargets: result.elseTargets,
                cleanNode: Object.keys(cleanNode).length ? cleanNode : null,
            };
        };

        const dedupeTargets = (targets: { field: SchemaField; fieldPath: string[] }[]) =>
            [...new Map(targets.map(t => [t.fieldPath.join('.'), t])).values()];

        const parseArray = (arr: any[]): SchemaCondition[] => {
            const out: SchemaCondition[] = [];
            for (const n of arr || []) {
                if (!n?.if) {
                    continue;
                }
                references = evidence ? [] : undefined;
                const ifCondition = toIfCondition(n.if);
                const { thenTargets, elseTargets, cleanNode: cleanThen } = extractCrossTargets(n.then, 'then');
                const {
                    thenTargets: elseRequiredTargets,
                    elseTargets: elseForbiddenTargets,
                    cleanNode: cleanElse,
                } = extractCrossTargets(n.else, 'else');
                const thenFields = buildFields(cleanThen);
                const elseFields = buildFields(cleanElse);
                const allThenTargets = dedupeTargets([...thenTargets, ...elseForbiddenTargets]);
                const allElseTargets = dedupeTargets([...elseTargets, ...elseRequiredTargets]);
                const condition: SchemaCondition = { ifCondition, thenFields, elseFields };
                if (allThenTargets.length) { condition.thenTargets = allThenTargets; }
                if (allElseTargets.length) { condition.elseTargets = allElseTargets; }
                conditionNodes.set(condition, n);
                if (references) {
                    evidence?.push({ condition, storedIf: n.if, references });
                }
                out.push(condition);
            }
            return out;
        };

        if (Array.isArray(document.allOf)) {
            results.push(...parseArray(document.allOf));
        }
        if (Array.isArray((document as any).anyOf)) {
            results.push(...parseArray((document as any).anyOf));
        }

        const lockedDefaultNames = new Set([
            ...fields,
            ...results.flatMap(condition => [...condition.thenFields, ...condition.elseFields])
        ].filter(field => SchemaHelper.isDefaultReadOnly(field)).map(field => field.name));
        if (lockedDefaultNames.size) {
            for (const condition of results) {
                const n = conditionNodes.get(condition);
                if (!SchemaHelper.getConditionTriggerPredicates(condition.ifCondition).length) {
                    continue;
                }
                for (const name of lockedDefaultNames) {
                    if (n.then?.properties?.[name] === false && !condition.elseFields.some(field => field.name === name)) {
                        (condition.thenForbiddenDefaults ??= []).push(name);
                    }
                    if (n.else?.properties?.[name] === false && !condition.thenFields.some(field => field.name === name)) {
                        (condition.elseForbiddenDefaults ??= []).push(name);
                    }
                }
            }
        }

        return results;
    }

    /**
     * Clone a SchemaField array
     */
    private static cloneFields(fields: SchemaField[]): SchemaField[] {
        return fields.map((f) => {
            const clone: SchemaField = { ...f };
            const rule = SchemaHelper.readOnlyDefaultRules.get(f);
            if (rule) {
                SchemaHelper.readOnlyDefaultRules.set(clone, rule);
            }
            if (Array.isArray(f.fields)) {
                clone.fields = SchemaHelper.cloneFields(f.fields);
            }
            return clone;
        });
    }

    /**
     * Parse fields
     * @param document
     * @param contextURL
     * @param defs
     * @param includeSystemProperties
     */
    public static parseFields(
        document: ISchemaDocument,
        contextURL: string,
        schemaCache: Map<string, any>,
        defs?: any,
        includeSystemProperties: boolean = false
    ): SchemaField[] {
        const fields: SchemaField[] = [];
        const fieldsWithPositions: SchemaField[] = [];

        if (!document || !document.properties) {
            return fields;
        }

        const required = {};
        if (document.required) {
            for (const element of document.required) {
                required[element] = true;
            }
        }

        const properties = Object.keys(document.properties);
        for (const name of properties) {
            const property = document.properties[name];
            if (property === false) { continue; }
            if (!includeSystemProperties && property.readOnly) {
                continue;
            }
            const field = SchemaHelper.parseField(name, property, !!required[name], contextURL);
            if (field.isRef) {
                if (!schemaCache.has(field.type)) {
                    const subSchemas = defs || document.$defs;
                    const subDocument = subSchemas[field.type];
                    const subFields = SchemaHelper.parseFields(
                        subDocument,
                        contextURL,
                        schemaCache,
                        subSchemas
                    );
                    const subConditions = SchemaHelper.parseConditions(
                        subDocument,
                        contextURL,
                        subFields,
                        schemaCache,
                        subSchemas
                    );
                    schemaCache.set(field.type, {
                        fields: subFields,
                        conditions: subConditions,
                    });
                }
                const subSchema = schemaCache.get(field.type);
                field.fields = SchemaHelper.cloneFields(subSchema.fields);
                field.conditions = subSchema.conditions;
            }
            if (field.order === -1) {
                fields.push(field);
            } else {
                fieldsWithPositions.push(field);
            }
        }
        fieldsWithPositions.sort((a, b) => a.order < b.order ? -1 : 1);
        return [...fields, ...fieldsWithPositions];
    }

    /**
     * Update schema fields
     * @param document
     * @param fn
     */
    public static updateFields(document: ISchemaDocument, fn: (name: string, property: any) => any): ISchemaDocument {
        if (!document || !document.properties) {
            return document;
        }
        const properties = Object.keys(document.properties);
        for (const name of properties) {
            const property = document.properties[name];
            document.properties[name] = fn(name, property);
        }
        return document;
    }

    /**
     * Build document from schema
     * @param schema
     * @param fields
     * @param conditions
     */
    public static buildDocument(
        schema: Schema, fields: SchemaField[], conditions: SchemaCondition[], preserveReadOnlyDefaults?: boolean,
        onCondition?: (condition: SchemaCondition, node: { if: object | null; then?: object; else?: object }) => void
    ): ISchemaDocument {
        const type = SchemaHelper.buildType(schema.uuid, schema.version);
        const ref = SchemaHelper.buildRef(type);
        const document = {
            $id: ref,
            $comment: SchemaHelper.buildSchemaComment(
                type,
                SchemaHelper.buildUrl(schema.contextURL, ref),
                schema.previousVersion,
                schema.arrayDependencies
            ),
            title: schema.name,
            description: schema.description,
            type: SchemaDataTypes.object,
            properties: {
                '@context': {
                    oneOf: [
                        { type: SchemaDataTypes.string },
                        {
                            type: SchemaDataTypes.array,
                            items: { type: SchemaDataTypes.string }
                        },
                    ],
                    readOnly: true
                },
                type: {
                    oneOf: [
                        {
                            type: SchemaDataTypes.string
                        },
                        {
                            type: SchemaDataTypes.array,
                            items: {
                                type: SchemaDataTypes.string
                            }
                        },
                    ],
                    readOnly: true
                },
                id: {
                    type: SchemaDataTypes.string,
                    readOnly: true
                }
            },
            required: ['@context', 'type'],
            additionalProperties: false,
            allOf: []
        };

        // For each segment but the last: does it hold a list of entries.
        const pathArrayFlags = (path: string[]): boolean[] => {
            const flags: boolean[] = [];
            let level: SchemaField[] = fields;
            for (let i = 0; i < path.length - 1; i++) {
                const hop = level.find(f => f.name === path[i]);
                flags.push(!!hop?.isArray);
                level = hop?.fields || [];
            }
            return flags;
        };

        const serializeIf = (cond: SchemaCondition): any => {
            const ic = cond.ifCondition;
            if (!ic) {
                return null;
            }

            const single = (p: SchemaFieldPredicate | { field: SchemaField; fieldValue: any }) => {
                const path = ('fieldPath' in p && p.fieldPath && p.fieldPath.length > 1)
                    ? p.fieldPath
                    : [p.field.name];
                const comparator: SchemaPredicateComparator | undefined = (p as SchemaFieldPredicate).comparator;
                const isArrayField = !!(p.field?.isArray && !p.field?.isRef);
                const hopIsArray = comparator !== undefined && path.length > 1
                    ? pathArrayFlags(path) : [];
                let node: any;
                if (comparator === 'contains' && isArrayField) {
                    node = { contains: { const: p.fieldValue } };
                } else if (isArrayField) {
                    // Under a repeatable hop an entry may hold no values; the evaluator skips it.
                    node = hopIsArray.some(Boolean)
                        ? { items: { const: p.fieldValue } }
                        : { items: { const: p.fieldValue }, minItems: 1 };
                } else {
                    node = { const: p.fieldValue };
                }
                for (let i = path.length - 1; i >= 0; i--) {
                    node = { properties: { [path[i]]: node }, required: [path[i]] };
                    // The value of the previous segment is a list of such objects.
                    if (i > 0 && hopIsArray[i - 1]) {
                        node = comparator === 'contains' ? { contains: node } : { items: node, minItems: 1 };
                    }
                }
                return node;
            };

            if ('field' in ic && 'fieldValue' in ic) {
                return single(ic);
            }

            if ('AND' in ic && Array.isArray(ic.AND)) {
                if (ic.AND.length === 0) {
                    return null;
                }
                if (ic.AND.length === 1) {
                    return single(ic.AND[0]);
                }
                return {
                    allOf: ic.AND.map(p => single(p))
                };
            }

            if ('OR' in ic && Array.isArray(ic.OR)) {
                if (ic.OR.length === 0) {
                    return null;
                }
                if (ic.OR.length === 1) {
                    return single(ic.OR[0]);
                }
                return {
                    anyOf: ic.OR.map(p => single(p))
                };
            }

            return null;
        };

        const deepMergeSchemaObj = (a: any, b: any): any => {
            if (a === null || a === undefined) { return b; }
            if (b === null || b === undefined) { return a; }
            if (b === false || a === false) { return false; }
            const result: any = { ...a };
            for (const key of Object.keys(b)) {
                if (key === 'properties') {
                    result.properties = { ...(a.properties || {}) };
                    for (const pk of Object.keys(b.properties)) {
                        result.properties[pk] = (a.properties?.[pk] !== undefined)
                            ? deepMergeSchemaObj(a.properties[pk], b.properties[pk])
                            : b.properties[pk];
                    }
                } else if (key === 'required') {
                    result.required = [...new Set([...(a.required || []), ...(b.required || [])])];
                } else if (key === 'items' && a.items) {
                    result.items = deepMergeSchemaObj(a.items, b.items);
                } else {
                    result[key] = b[key];
                }
            }
            if (Array.isArray(result.required) && result.properties) {
                result.required = result.required.filter(
                    (name: string) => result.properties[name] !== false
                );
                if (result.required.length === 0) { delete result.required; }
            }
            return result;
        };

        /**
         * Walks `path` down a cross-schema constraint tree, creating the node of every hop, and
         * returns the node that holds the target field itself. The hop of a repeatable
         * sub-schema is wrapped in `items`: `properties` is only honoured on objects, so without
         * the wrapper the constraint is inert and the condition enforces nothing for any entry.
         */
        const crossContainer = (root: any, path: string[], wrapItems: boolean = true): any => {
            let node = root;
            let level: SchemaField[] = fields;
            for (let i = 0; i < path.length - 1; i++) {
                const hop = level.find(f => f.name === path[i]);
                if (!node.properties) { node.properties = {}; }
                if (!node.properties[path[i]]) { node.properties[path[i]] = {}; }
                node = node.properties[path[i]];
                if (wrapItems && hop?.isArray) {
                    if (!node.items) { node.items = {}; }
                    node = node.items;
                }
                level = hop?.fields || [];
            }
            return node;
        };

        // An IF read through a list (or an unresolved hop) without a comparator compiles to a
        // vacuous `if`, so its targets must not be wrapped in `items`: only the form pairs entries.
        const rowCrossesList = (path: string[]): boolean => {
            let level: SchemaField[] = fields;
            for (let i = 0; i < path.length - 1; i++) {
                const hop = level.find(f => f.name === path[i]);
                if (!hop || hop.isArray) { return true; }
                level = hop.fields || [];
            }
            return false;
        };

        const triggerCrossesList = (cond: SchemaCondition): boolean => {
            const rows: any[] = SchemaHelper.getConditionTriggerPredicates(cond.ifCondition);
            return rows.some(row => {
                const path = row?.fieldPath;
                return Array.isArray(path) && path.length >= 2 && rowCrossesList(path);
            });
        };

        // True when every predicate that reads through a list carries a comparator: the `if`
        // then holds a real `items`/`contains` test instead of a vacuous one.
        const triggerIsAggregated = (cond: SchemaCondition): boolean => {
            const rows: any[] = SchemaHelper.getConditionTriggerPredicates(cond.ifCondition);
            return rows.every(row => {
                const path = row?.fieldPath;
                if (!Array.isArray(path) || path.length < 2) { return true; }
                if (!rowCrossesList(path)) { return true; }
                return row.comparator !== undefined && pathArrayFlags(path).some(Boolean);
            });
        };

        const buildCrossRequired = (
            targets?: { field: SchemaField; fieldPath: string[] }[],
            wrapItems: boolean = true,
        ): any | undefined => {
            if (!targets?.length) { return undefined; }
            const root: any = {};
            for (const t of targets) {
                // Intentional: optional targets are still hidden via buildCrossForbidden elsewhere.
                if (!t.field.required) { continue; }
                const path = t.fieldPath;
                if (!path || path.length < 2) { continue; }
                const node = crossContainer(root, path, wrapItems);
                const fieldName = path[path.length - 1];
                if (!node.required) { node.required = []; }
                if (!node.required.includes(fieldName)) { node.required.push(fieldName); }
            }
            return Object.keys(root).length ? root : undefined;
        };

        const buildCrossForbidden = (
            targets?: { fieldPath: string[] }[],
            wrapItems: boolean = true,
        ): any | undefined => {
            if (!targets?.length) { return undefined; }
            const root: any = {};
            for (const t of targets) {
                const path = t.fieldPath;
                if (!path || path.length < 2) { continue; }
                const node = crossContainer(root, path, wrapItems);
                if (!node.properties) { node.properties = {}; }
                node.properties[path[path.length - 1]] = false;
            }
            return Object.keys(root).length ? root : undefined;
        };

        const buildForbid = (sub?: SchemaField[]) => {
            if (!sub?.length) { return undefined; }
            const props: any = {};
            for (const f of sub) { props[f.name] = false; }
            return { properties: props };
        };

        const serializeCondition = (cond: SchemaCondition) => {
            const ifNode = serializeIf(cond);
            if (!ifNode && !onCondition) {
                return null;
            }

            // `required` is deliberately not emitted for the fields a branch reveals.
            // JSON Schema cannot tell "the field was answered differently" from "the field
            // was never asked": when a condition reads a field that another condition
            // reveals, closing the outer condition drops the read field from the document,
            // the `if` fails, and `else` applies — demanding fields the form never showed,
            // which no submission can satisfy. The flag is carried in each property's
            // `$comment` instead, where ajv does not act on it, and
            // `SchemaHelper.validateConditionFields` enforces it against the active branch.
            const buildSub = (sub?: SchemaField[]) => {
                const req: string[] = [];
                const props: any = {};
                SchemaHelper.getFieldsFromObject(sub || [], req, props, schema.contextURL, preserveReadOnlyDefaults);
                for (const name of req) {
                    SchemaHelper.markConditionRequired(props[name]);
                }
                return Object.keys(props).length ? { properties: props } : undefined;
            };

            const wrapItems = !triggerCrossesList(cond) || triggerIsAggregated(cond);
            const thenObj = deepMergeSchemaObj(
                deepMergeSchemaObj(
                    deepMergeSchemaObj(buildSub(cond.thenFields), buildCrossRequired(cond.thenTargets, wrapItems)),
                    buildCrossForbidden(cond.elseTargets, wrapItems)
                ),
                buildForbid(cond.elseFields?.filter(f => !cond.thenFields?.some(t => t.name === f.name)))
            );
            const elseObj = deepMergeSchemaObj(
                deepMergeSchemaObj(
                    deepMergeSchemaObj(buildSub(cond.elseFields), buildCrossRequired(cond.elseTargets, wrapItems)),
                    buildCrossForbidden(cond.thenTargets, wrapItems)
                ),
                buildForbid(cond.thenFields?.filter(f => !cond.elseFields?.some(t => t.name === f.name)))
            );

            onCondition?.(cond, { if: ifNode, then: thenObj, else: elseObj });
            if (!ifNode || (!thenObj && !elseObj)) {
                return null;
            }
            const obj: any = { if: ifNode };
            if (thenObj) {
                obj.then = thenObj;
            }
            if (elseObj) {
                obj.else = elseObj;
            }
            return obj;
        };

        const conditionNodes = (conditions || [])
            .map(serializeCondition)
            .filter(Boolean);

        if (conditionNodes.length) {
            (document as any).allOf = conditionNodes;
        } else {
            delete (document as any).allOf;
        }

        SchemaHelper.getFieldsFromObject(fields, document.required, document.properties, schema.contextURL, preserveReadOnlyDefaults);

        const conditionFieldNames = new Set<string>();
        for (const cond of (conditions || [])) {
            for (const f of (cond.thenFields || [])) { conditionFieldNames.add(f.name); }
            for (const f of (cond.elseFields || [])) { conditionFieldNames.add(f.name); }
        }
        if (conditionFieldNames.size && Array.isArray(document.required)) {
            const fieldNameCount = new Map<string, number>();
            for (const f of (fields || [])) {
                fieldNameCount.set(f.name, (fieldNameCount.get(f.name) ?? 0) + 1);
            }
            document.required = document.required.filter(
                (name: string) =>
                    !conditionFieldNames.has(name) || (fieldNameCount.get(name) ?? 0) > 1
            );
        }

        return document;
    }

    public static hasVisibleDefault(field: Pick<SchemaField, 'default'>): boolean {
        const value = field.default;
        return value !== null && value !== undefined && value !== ''
            && (!Array.isArray(value) || value.length > 0);
    }

    public static allowsDefaultReadOnly(category: SchemaCategory): boolean {
        return category === SchemaCategory.POLICY || category === SchemaCategory.MODULE
            || category === SchemaCategory.TOOL || category === SchemaCategory.TEMPLATE;
    }

    public static supportsDefaultReadOnly(field: SchemaField): boolean {
        return !!field && !SchemaHelper.isDefaultReadOnlySystemField(field)
            && !field.isRef && field.type !== 'null' && field.customType !== 'file'
            && !SchemaHelper.isUnsupportedDefaultReadOnlyType(field);
    }

    public static isDefaultReadOnlySystemField(field: SchemaField): boolean {
        return !!field.readOnly || ['id', 'policyId', 'ref', 'guardianVersion'].includes(field.name);
    }

    public static isUnsupportedDefaultReadOnlyType(field: SchemaField): boolean {
        const reference = field.isRef ? field.type : field.remoteLink;
        if (['table', 'geo', 'sentinel'].includes(field.customType) || ['#GeoJSON', '#SentinelHUB'].includes(reference)) {
            return true;
        }
        if (field.customType !== 'richText') {
            return false;
        }
        const values = Array.isArray(field.default) ? field.default : [field.default];
        return values.some(value => typeof value === 'string' && value.includes('ipfs://'));
    }

    public static isDefaultReadOnly(field: SchemaField): boolean {
        return !!field && field.defaultReadOnly === true
            && SchemaHelper.hasVisibleDefault(field) && SchemaHelper.supportsDefaultReadOnly(field);
    }

    private static *readOnlyDefaultSchemaNodes(root: any, includeDefinitions = true, seen = new Set<object>()): Generator<any> {
        if (!root || typeof root !== 'object' || seen.has(root)) {
            return;
        }
        seen.add(root);
        yield root;
        for (const key of includeDefinitions ? ['properties', '$defs'] : ['properties']) {
            for (const child of Object.values(root[key] || {})) {
                yield* SchemaHelper.readOnlyDefaultSchemaNodes(child, includeDefinitions, seen);
            }
        }
        for (const key of ['items', 'oneOf', 'allOf', 'anyOf']) {
            const child = root[key];
            for (const entry of Array.isArray(child) ? child : [child]) {
                yield* SchemaHelper.readOnlyDefaultSchemaNodes(entry, includeDefinitions, seen);
            }
        }
        yield* SchemaHelper.readOnlyDefaultSchemaNodes(root.then, includeDefinitions, seen);
        yield* SchemaHelper.readOnlyDefaultSchemaNodes(root.else, includeDefinitions, seen);
    }

    public static hasDefaultReadOnlyComment(document: ISchemaDocument | string): boolean {
        if (typeof document === 'string') {
            return document.includes('defaultReadOnly') || document.includes('\\u');
        }
        for (const node of SchemaHelper.readOnlyDefaultSchemaNodes(document)) {
            if (typeof node.$comment === 'string'
                && (node.$comment.includes('defaultReadOnly') || node.$comment.includes('\\u'))) {
                return true;
            }
        }
        return false;
    }

    public static getReadOnlyDefaultValue(
        field: SchemaField,
        validate = createReadOnlyDefaultValidator()
    ): unknown {
        return getReadOnlyDefaultValue(field, SchemaHelper.readOnlyDefaultRules.get(field), validate);
    }

    public static validateReadOnlyDefaults(
        schema: Pick<ISchema, 'category' | 'system'> & { document?: ISchemaDocument | string },
        category = schema?.category ?? (schema?.system ? SchemaCategory.SYSTEM : undefined),
        validateDefinitions = true
    ): void {
        SchemaHelper.checkReadOnlyDefaults(schema, category, validateDefinitions);
    }

    public static readOnlyDefaultLinkConflicts(document: ISchemaDocument): ReadOnlyDefaultLinkConflict[] {
        const conflicts: ReadOnlyDefaultLinkConflict[] = [];
        SchemaHelper.checkReadOnlyDefaults({ document }, undefined, true, conflicts);
        return conflicts;
    }

    private static checkReadOnlyDefaults(
        schema: Pick<ISchema, 'category' | 'system'> & { document?: ISchemaDocument | string },
        category: SchemaCategory | undefined,
        validateDefinitions: boolean,
        conflicts?: ReadOnlyDefaultLinkConflict[]
    ): void {
        const raw = schema?.document;
        if (!SchemaHelper.hasDefaultReadOnlyComment(raw)) {
            return;
        }
        const document: ISchemaDocument = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const scopes: { comment: string; path: string[] }[] = [];
        const locked: { path: string[]; value: unknown; property: object }[] = [];
        const lockedProperties = new Set<object>();
        const conditionTargets: string[][] = [];
        const branchRules = new Map<string, object[]>();
        const validateDefault = createReadOnlyDefaultValidator();
        const collectConditionTargets = (branch: any, prefix: string[], collectRules = true): void => {
            if (conflicts || !branch || typeof branch !== 'object') {
                return;
            }
            if (Array.isArray(branch.required)) {
                for (const name of branch.required) {
                    conditionTargets.push([...prefix, name]);
                }
            }
            for (const [name, part] of Object.entries(branch.properties || {})) {
                const path = [...prefix, name];
                conditionTargets.push(path);
                if (collectRules && part && typeof part === 'object' && !Array.isArray(part)) {
                    const key = JSON.stringify(path);
                    const rules = branchRules.get(key) || [];
                    rules.push(part);
                    branchRules.set(key, rules);
                }
                collectConditionTargets(part, path, collectRules);
            }
            collectConditionTargets(branch.items, prefix, collectRules);
            for (const keyword of ['allOf', 'anyOf', 'oneOf']) {
                const group = branch[keyword];
                for (const entry of Array.isArray(group) ? group : []) {
                    collectConditionTargets(entry, prefix, false);
                }
            }
        };
        const collectConditionsInField = (node: any, prefix: string[]): void => {
            if (!node || typeof node !== 'object') {
                return;
            }
            if (node.if) {
                collectConditionTargets(node.then, prefix, false);
                collectConditionTargets(node.else, prefix, false);
            }
            for (const [name, part] of Object.entries(node.properties || {})) {
                collectConditionsInField(part, [...prefix, name]);
            }
            collectConditionsInField(node.items, prefix);
            for (const group of [node.allOf, node.anyOf, node.oneOf]) {
                for (const entry of Array.isArray(group) ? group : []) {
                    collectConditionsInField(entry, prefix);
                }
            }
        };
        const visit = (node: ISchemaDocument, prefix: string[], ancestors: Set<ISchemaDocument>, defs?: ISchemaDocument['$defs']): void => {
            if (!node || ancestors.has(node)) {
                return;
            }
            const next = new Set(ancestors).add(node);
            const definitions = node.$defs || defs;
            if (node.$comment) {
                scopes.push({ comment: node.$comment, path: prefix });
            }
            const visitProperty = (name: string, property: any): void => {
                const target = SchemaHelper.getCommentTarget(property);
                if (!target || typeof target !== 'object') {
                    return;
                }
                const path = [...prefix, name];
                if (typeof target?.$comment === 'string'
                    && (target.$comment.includes('defaultReadOnly') || target.$comment.includes('\\u'))) {
                    const comment = SchemaHelper.parseFieldComment(target.$comment);
                    if (comment.defaultReadOnly === true) {
                        const label = `Field "${path.join('.')}"`;
                        const field = SchemaHelper.parseField(name, property, false, '');
                        if (SchemaHelper.isDefaultReadOnlySystemField(field)) {
                            return;
                        }
                        const hasDefault = SchemaHelper.hasVisibleDefault(field);
                        if (!conflicts && hasDefault && category && !SchemaHelper.allowsDefaultReadOnly(category)) {
                            throw new Error(`${label}: Read-only Default is only supported in policy, module, tool and template schemas.`);
                        }
                        if (!conflicts && hasDefault && (field.isRef || SchemaHelper.isUnsupportedDefaultReadOnlyType(field))) {
                            throw new Error(`${label}: Read-only Default is not supported for this field type.`);
                        }
                        if (conflicts && SchemaHelper.isDefaultReadOnly(field)) {
                            locked.push({ path, value: undefined, property });
                        } else if (SchemaHelper.isDefaultReadOnly(field)) {
                            if (field.autocalculate) {
                                throw new Error(`${label}: remove Auto Calculate or Read-only Default.`);
                            }
                            if (field.isUpdatable) {
                                throw new Error(`${label}: remove Updatable field or Read-only Default.`);
                            }
                            collectConditionsInField(property, path);
                            const defaultValue = SchemaHelper.getReadOnlyDefaultValue(field, validateDefault);
                            if (!validateDefault(property, defaultValue)) {
                                throw new Error(`${label}: the Read-only Default does not match the field's format.`);
                            }
                            locked.push({ path, value: defaultValue, property });
                            lockedProperties.add(target);
                        }
                    }
                }
                const ref = (target?.type === SchemaDataTypes.array ? target.items : target)?.$ref;
                if (validateDefinitions && ref && !property.readOnly) {
                    visit(definitions?.[ref], path, next, definitions);
                }
            };
            const declared = new Set<string>();
            for (const [name, property] of Object.entries(node.properties || {})) {
                visitProperty(name, property);
                if (property && !property.readOnly) {
                    declared.add(name);
                }
            }
            if (Reflect.get(node, 'if')) {
                collectConditionTargets(Reflect.get(node, 'then'), prefix, false);
                collectConditionTargets(Reflect.get(node, 'else'), prefix, false);
            }
            for (const entries of [node.allOf, Reflect.get(node, 'anyOf')]) {
                for (const entry of Array.isArray(entries) ? entries : []) {
                    if (!entry?.if) {
                        continue;
                    }
                    for (const branch of [entry.then, entry.else]) {
                        collectConditionTargets(branch, prefix);
                        if (prefix.length) {
                            continue;
                        }
                        for (const [name, property] of Object.entries<any>(branch?.properties || {})) {
                            if (property && !property.readOnly && !declared.has(name)) {
                                declared.add(name);
                                visitProperty(name, property);
                            }
                        }
                    }
                }
            }
        };
        visit(document, [], new Set());

        const startsWith = (path: string[], prefix: string[]) =>
            prefix.length <= path.length && prefix.every((part, index) => path[index] === part);
        if (!conflicts) {
            let changed = false;
            for (const node of SchemaHelper.readOnlyDefaultSchemaNodes(document, validateDefinitions)) {
                if (!lockedProperties.has(node) && typeof node.$comment === 'string'
                    && (node.$comment.includes('defaultReadOnly') || node.$comment.includes('\\u'))) {
                    const comment = SchemaHelper.parseFieldComment(node.$comment);
                    if (Object.hasOwn(comment, 'defaultReadOnly')) {
                        delete comment.defaultReadOnly;
                        node.$comment = JSON.stringify(comment);
                        changed = true;
                    }
                }
            }
            if (changed && typeof raw === 'string') {
                schema.document = document;
            }
            if (!locked.length) {
                return;
            }
            for (const { path, value, property } of locked) {
                const part = conditionTargets.find(target => target.length > path.length && startsWith(target, path));
                if (part) {
                    throw new Error(`Field "${path.join('.')}": remove the condition on its part "${part.join('.')}" or Read-only Default.`);
                }
                const rules = branchRules.get(JSON.stringify(path)) || [];
                if (rules.some(rule => rule !== property && !validateDefault(rule, value))) {
                    throw new Error(`Field "${path.join('.')}": the Read-only Default does not match the field's rule in a condition.`);
                }
            }
        }
        for (const scope of scopes) {
            const links = SchemaHelper.parseSchemaComment(scope.comment).arrayDependencies;
            for (const link of Array.isArray(links) ? links : []) {
                if (!Array.isArray(link?.field)) {
                    continue;
                }
                const list = [...scope.path, ...link.field];
                for (const { path } of locked) {
                    const conflict = startsWith(list, path)
                        || (Array.isArray(link.valueMappings) && link.valueMappings.some(mapping => {
                            if (!Array.isArray(mapping?.target) || !mapping.target.length) {
                                return false;
                            }
                            const target = [...list, ...mapping.target];
                            return startsWith(target, path) || startsWith(path, target);
                        }));
                    if (conflict) {
                        if (!conflicts) {
                            throw new Error(`Field "${path.join('.')}": remove the Repeatable Link targeting this field or Read-only Default.`);
                        }
                        conflicts.push({ scope: scope.path, link, path });
                    }
                }
            }
        }
    }

    /**
     * Check that the field can carry advisory text
     * @param field
     */
    public static supportsAdvisoryText(field: SchemaField): boolean {
        return !!field && !field.readOnly && !field.autocalculate
            && !['policyId', 'ref', 'guardianVersion'].includes(field.name)
            && field.type !== 'null';
    }

    /**
     * Build Field comment
     * @param field
     * @param name
     * @param url
     * @param orderPosition
     */
    public static buildFieldComment(field: SchemaField, name: string, url: string, orderPosition?: number): string {
        const comment: any = {};
        comment.term = name;
        comment['@id'] = field.isRef ?
            SchemaHelper.buildUrl(url, field.type) :
            'https://www.schema.org/text';
        if (![null, undefined].includes(field.isPrivate)) {
            comment.isPrivate = field.isPrivate;
        }
        if (field.advisoryText?.trim() && SchemaHelper.supportsAdvisoryText({ ...field, name })) {
            comment.advisoryText = field.advisoryText.trim();
        }
        if (SchemaHelper.isDefaultReadOnly({ ...field, name })) {
            comment.defaultReadOnly = true;
        }
        if (field.unit) {
            comment.unit = field.unit;
        }
        if (field.unitSystem) {
            comment.unitSystem = field.unitSystem;
        }
        if (field.property) {
            comment.property = field.property;
        }
        if (field.customType) {
            comment.customType = field.customType;
        }
        if (field.textColor) {
            comment.textColor = field.textColor;
        }
        if (field.textSize) {
            comment.textSize = field.textSize;
        }
        if (field.textBold) {
            comment.textBold = field.textBold;
        }
        if (field.textItalic) {
            comment.textItalic = field.textItalic;
        }
        if (field.availableOptions) {
            comment.availableOptions = field.availableOptions;
        }
        if (Number.isInteger(orderPosition) && orderPosition >= 0) {
            comment.orderPosition = orderPosition;
        }
        if (field.hidden) {
            comment.hidden = !!field.hidden;
        }
        if (field.conditionUserOrdered) {
            comment.conditionUserOrdered = true;
        }
        if (field.suggest) {
            comment.suggest = field.suggest;
        }
        if (field.autocalculate) {
            comment.autocalculate = field.autocalculate;
        }
        if (field.expression) {
            comment.expression = field.expression;
        }
        if (field.isUpdatable) {
            comment.isUpdatable = field.isUpdatable;
        }
        if (field.dependency && field.dependency.on) {
            comment.dependency = field.dependency;
        }
        if (field.enumName) {
            comment.enumName = field.enumName;
        }
        if (Array.isArray(field.tableColumns) && field.tableColumns.length) {
            comment.tableColumns = field.tableColumns;
        }
        return JSON.stringify(comment);
    }

    /**
     * Build type
     * @param uuid
     * @param version
     */
    public static buildType(uuid: string, version?: string): string {
        const type = uuid;
        if (version) {
            return `${type}&${version}`;
        }
        return type;
    }

    /**
     * Build reference
     * @param type
     */
    public static buildRef(type: string): string {
        return `#${type}`;
    }

    /**
     * Build URL
     * @param contextURL
     * @param ref
     */
    public static buildUrl(contextURL: string, ref: string): string {
        return `${contextURL || ''}${ref || ''}`;
    }

    /**
     * Get version
     * @param data
     */
    public static getVersion(data: ISchema) {
        try {
            let document = data.document;
            if (typeof document === 'string') {
                document = JSON.parse(document) as ISchemaDocument;
            }
            const { version } = SchemaHelper.parseRef(document.$id);
            const { previousVersion } = SchemaHelper.parseSchemaComment(document.$comment);
            return { version, previousVersion };
        } catch (error) {
            return { version: null, previousVersion: null }
        }
    }

    /**
     * Set version
     * @param data
     * @param version
     * @param previousVersion
     */
    public static setVersion(data: ISchema, version: string, previousVersion: string) {
        let document = data.document;
        if (typeof document === 'string') {
            document = JSON.parse(document) as ISchemaDocument;
        }
        const uuid = data.uuid;
        const type = SchemaHelper.buildType(uuid, version);
        const ref = SchemaHelper.buildRef(type);
        document.$id = ref;
        const { arrayDependencies } = SchemaHelper.parseSchemaComment(document.$comment);
        document.$comment = SchemaHelper.buildSchemaComment(
            type, SchemaHelper.buildUrl(data.contextURL, ref), previousVersion, arrayDependencies
        );
        data.version = version;
        data.document = document;
        return data;
    }

    /**
     * Update version
     * @param data
     * @param newVersion
     */
    public static updateVersion(data: ISchema, newVersion: string) {
        let document = data.document;
        if (typeof document === 'string') {
            document = JSON.parse(document) as ISchemaDocument;
        }

        const { uuid } = SchemaHelper.parseRef(document.$id);
        const { previousVersion } = SchemaHelper.parseSchemaComment(document.$comment);

        const _owner = data.creator || data.owner;
        const _uuid = data.uuid || uuid;

        if (!ModelHelper.checkVersionFormat(newVersion)) {
            throw new Error('Invalid version format');
        }

        if (ModelHelper.versionCompare(newVersion, previousVersion) <= 0) {
            throw new Error('Version must be greater than ' + previousVersion);
        }

        data.version = newVersion;
        data.owner = _owner;
        data.creator = _owner;
        data.uuid = _uuid;

        const type = SchemaHelper.buildType(_uuid, newVersion);
        const ref = SchemaHelper.buildRef(type);
        document.$id = ref;
        const { arrayDependencies } = SchemaHelper.parseSchemaComment(document.$comment);
        document.$comment = SchemaHelper.buildSchemaComment(
            type, SchemaHelper.buildUrl(data.contextURL, ref), previousVersion, arrayDependencies
        );
        data.document = document;
        return data;
    }

    /**
     * Update owner
     * @param data
     * @param newOwner
     */
    public static updateOwner(data: ISchema, newOwner: IOwner) {
        let document = data.document;
        if (typeof document === 'string') {
            document = JSON.parse(document) as ISchemaDocument;
        }

        const { version, uuid } = SchemaHelper.parseRef(document.$id);
        const { previousVersion } = SchemaHelper.parseSchemaComment(document.$comment);
        data.version = data.version || version;
        data.uuid = data.uuid || uuid;
        data.owner = newOwner.owner || newOwner.username;
        data.creator = newOwner.creator || newOwner.username;
        const type = SchemaHelper.buildType(data.uuid, data.version);
        const ref = SchemaHelper.buildRef(type);
        document.$id = ref;
        const { arrayDependencies } = SchemaHelper.parseSchemaComment(document.$comment);
        document.$comment = SchemaHelper.buildSchemaComment(
            type, SchemaHelper.buildUrl(data.contextURL, ref), previousVersion, arrayDependencies
        );
        data.document = document;
        return data;
    }

    /**
     * Update permission
     * @param data
     * @param did
     */
    public static updatePermission(data: ISchema[], owner: IOwner) {
        for (const element of data) {
            element.isOwner = element.owner && element.owner === owner.owner;
            element.isCreator = element.creator && element.creator === owner.creator;
        }
    }

    /**
     * Map schemas
     * @param data
     */
    public static map(data: ISchema[]): Schema[] {
        if (data) {
            return data.map(e => new Schema(e));
        }
        return [];
    }

    /**
     * Validate schema
     * @param schema
     */
    public static validate(schema: ISchema) {
        try {
            if (!schema.name) {
                return false;
            }
            if (!schema.uuid) {
                return false;
            }
            if (!schema.document) {
                return false;
            }
            let doc = schema.document;
            if (typeof doc === 'string') {
                doc = JSON.parse(doc) as ISchemaDocument;
            }
            if (!doc.$id) {
                return false;
            }
        } catch (error) {
            return false;
        }
        return true;
    }

    /**
     * Find references
     * @param target
     * @param schemas
     */
    public static findRefs(target: Schema, schemas: Schema[]) {
        const map = {};
        const schemaMap: Record<string, any> = {
            '#GeoJSON': geoJson,
            '#SentinelHUB': SentinelHubSchema
        };
        for (const element of schemas) {
            schemaMap[element.iri] = element.document;
        }
        for (const field of target.fields) {
            if (field.isRef && schemaMap[field.type]) {
                map[field.type] = schemaMap[field.type];
            }
        }

        return SchemaHelper.uniqueRefs(map, {});
    }

    /**
     * Get unique refs
     * @param map
     * @param newMap
     * @private
     */
    private static uniqueRefs(map: any, newMap: any) {
        const keys = Object.keys(map);
        for (const iri of keys) {
            if (!newMap[iri]) {
                const oldSchema = map[iri];
                const newSchema = { ...oldSchema };
                delete newSchema.$defs;
                newMap[iri] = newSchema;
                if (oldSchema.$defs) {
                    SchemaHelper.uniqueRefs(oldSchema.$defs, newMap);
                }
            }
        }
        return newMap;
    }

    /**
     * Get context
     * @param item
     */
    public static getContext(item: ISchema): {
        /**
         * Type
         */
        'type': string,
        /**
         * Context
         */
        '@context': string[]
    } {
        try {
            const { type } = SchemaHelper.parseRef(item.iri);
            return {
                'type': type,
                '@context': [item.contextURL]
            };
        } catch (error) {
            return null;
        }
    }

    /**
     * Increment version
     * @param previousVersion
     * @param versions
     */
    public static incrementVersion(previousVersion: string, versions: string[]) {
        const map = {};
        versions.push(previousVersion);
        for (const element of versions) {
            if (!element) {
                continue
            }
            const _index = element.lastIndexOf('.');
            const _max = element.slice(0, _index);
            const _min = parseInt(element.slice(_index + 1), 10);
            if (map[_max]) {
                map[_max] = Math.max(map[_max], _min);
            } else {
                map[_max] = _min;
            }
        }
        if (!previousVersion) {
            previousVersion = '1.0.0';
        }
        const index = previousVersion.lastIndexOf('.');
        const max = previousVersion.slice(0, index);
        return max + '.' + ((map[max] ?? -1) + 1);
    }

    /**
     * Update IRI
     * @param schema
     */
    public static updateIRI(schema: ISchema): ISchema {
        try {
            if (schema.document) {
                let document = schema.document;
                if (typeof document === 'string') {
                    document = JSON.parse(document) as ISchemaDocument;
                }
                schema.iri = document.$id || null;
            } else {
                const type = SchemaHelper.buildType(schema.uuid, schema.version);
                const ref = SchemaHelper.buildRef(type);
                schema.iri = ref;
            }
            return schema;
        } catch (error) {
            schema.iri = null;
            return schema;
        }
    }

    /**
     * Update fields context
     * @param fields
     * @param json
     * @param parent
     * @private
     */
    private static _updateFieldsContext(
        fields: SchemaField[],
        json: any,
        parent?: SchemaField
    ): any {
        if (Object.prototype.toString.call(json) === '[object Array]') {
            for (const item of json) {
                SchemaHelper._updateFieldsContext(fields, item, parent);
            }
            return json;
        }

        if (Object.prototype.toString.call(json) !== '[object Object]') {
            return json;
        }

        if (parent) {
            if (parent.context.type === 'GeoJSON') {
                json['@context'] = parent.context.context;
            } else {
                json.type = parent.context.type;
                json['@context'] = parent.context.context;
            }
        } else {
            delete json.type;
            delete json['@context'];
        }

        for (const field of fields) {
            const value = json[field.name];
            if (field.isRef && value) {
                SchemaHelper._updateFieldsContext(field.fields, value, field);
            } else if (
                Object.prototype.toString.call(value) === '[object Object]'
            ) {
                delete value.type;
                delete value['@context'];
            }
        }

        return json;
    }

    /**
     * Update object context
     * @param schema
     * @param json
     */
    public static updateObjectContext(schema: Schema, json: any): any {
        json = SchemaHelper._updateFieldsContext(schema.fields, json);
        json.type = schema.type;
        json['@context'] = [schema.contextURL];
        return json;
    }

    /**
     * Get fields from object
     * @param fields
     * @param required
     * @param properties
     * @param contextURL
     * @private
     */
    private static getFieldsFromObject(
        fields: SchemaField[], required: string[], properties: any, contextURL: string, preserveReadOnlyDefaults?: boolean
    ) {
        const fieldsWithoutSystemFields = fields.filter(item => !item.readOnly);
        for (const field of fields) {
            const property = SchemaHelper.buildField(
                field, field.name, contextURL, fieldsWithoutSystemFields.indexOf(field), preserveReadOnlyDefaults
            );
            if (/\s/.test(field.name)) {
                throw new Error(`Field key '${field.name}' must not contain spaces`);
            }
            if (properties[field.name]) {
                continue;
            }
            if (field.required) {
                required.push(field.name);
            }
            properties[field.name] = property;
        }
    }

    /**
     * Parse Field comment
     * @param comment
     */
    public static parseFieldComment(comment: string): any {
        try {
            const item = JSON.parse(comment);
            return item || {};
        } catch (error) {
            return {};
        }
    }

    /**
     * Parses a field's raw comment/$comment string and strips orderPosition and
     * conditionUserOrdered. A field's position in schema.fields (and the flag marking it as
     * user-ordered) is cosmetic (drag-reorder, condition selection, legacy normalization)
     * and must not count as a change when hashing a field for content-only comparison,
     * e.g. template field lock checks.
     * @param comment
     */
    public static cleanCommentForHash(comment: unknown): any {
        if (typeof comment !== 'string') {
            return comment;
        }
        const parsed = SchemaHelper.parseFieldComment(comment);
        delete parsed.orderPosition;
        delete parsed.conditionUserOrdered;
        return parsed;
    }

    public static equalArrayDependencies(a: ISchemaArrayDependency, b: ISchemaArrayDependency): boolean {
        const mappings = (link: ISchemaArrayDependency) => (link.valueMappings || [])
            .map(pair => JSON.stringify([pair.source, pair.target])).sort();
        return JSON.stringify([a.on, a.field, a.kind, a.title || [], mappings(a)])
            === JSON.stringify([b.on, b.field, b.kind, b.title || [], mappings(b)]);
    }

    public static collectArrayDependencies(
        document: ISchemaDocument | null | undefined,
        dependencies?: ISchemaArrayDependency[]
    ): ISchemaArrayDependency[] {
        const result: ISchemaArrayDependency[] = [...(dependencies
            ?? SchemaHelper.parseSchemaComment(document?.$comment).arrayDependencies ?? [])];
        const key = (path: string[]): string => JSON.stringify(path);
        const sourceOf = (path: string[]): ISchemaArrayDependency | undefined =>
            result.find(link => key(link.field) === key(path));
        const isAbove = (path: string[], start: string[]): boolean => {
            const seen = new Set<string>();
            for (let current = start; current && !seen.has(key(current)); current = sourceOf(current)?.on) {
                if (key(current) === key(path)) {
                    return true;
                }
                seen.add(key(current));
            }
            return false;
        };
        const add = (links: ISchemaArrayDependency[], path: string[]): void => {
            const own = links.map(link => ({ ...link, on: [...path, ...link.on], field: [...path, ...link.field] }));
            for (const link of own) {
                if (!result.some(existing => SchemaHelper.equalArrayDependencies(existing, link))
                    && !isAbove(link.field, link.on)) {
                    result.push(link);
                }
            }
        };
        const visit = (node: any, path: string[], defs: any, ancestors: Set<object>, own = true): void => {
            if (!node || typeof node !== 'object' || ancestors.has(node)) {
                return;
            }
            const next = new Set([...ancestors, node]);
            const definitions = node.$defs || defs;
            if (own) {
                const links = SchemaHelper.parseSchemaComment(node.$comment).arrayDependencies;
                add(Array.isArray(links) ? links : [], path);
            }
            for (const name of Object.keys(node.properties || {})) {
                const property = node.properties[name];
                if (!property || property.type === 'array' || property.items) {
                    continue;
                }
                const child = property.$ref ? definitions?.[property.$ref] : property;
                visit(child, [...path, name], definitions, next);
            }
            for (const branch of node.allOf || []) {
                visit(branch, path, definitions, next, false);
            }
            for (const branch of [node.then, node.else]) {
                visit(branch, path, definitions, next, false);
            }
        };
        visit(document, [], document?.$defs, new Set(), false);
        return result;
    }

    /**
     * Build Schema comment
     * @param type
     * @param url
     * @param version
     */
    public static buildSchemaComment(
        type: string,
        url: string,
        version?: string,
        arrayDependencies?: ISchemaArrayDependency[]
    ): string {
        if (!arrayDependencies || !arrayDependencies.length) {
            if (version) {
                return `{ "@id": "${url}", "term": "${type}", "previousVersion": "${version}" }`;
            }
            return `{ "@id": "${url}", "term": "${type}" }`;
        }
        const comment: any = { '@id': url, term: type };
        if (version) {
            comment.previousVersion = version;
        }
        comment.arrayDependencies = arrayDependencies;
        return JSON.stringify(comment);
    }

    /**
     * Parse Schema comment
     * @param comment
     */
    public static parseSchemaComment(comment: string): any {
        try {
            const item = JSON.parse(comment);
            return item || {};
        } catch (error) {
            return {};
        }
    }

    /**
     * Check Schema Key
     * @param schema
     * @private
     */
    public static checkSchemaKey(schema: ISchema): boolean {
        if (schema?.document?.properties) {
            for (const key in schema?.document?.properties) {
                if (/\s/.test(key)) {
                    throw new Error(`Field key '${key}' must not contain spaces`);
                }
            }
        }
        return true;
    }

    /**
     * Get schema name with detailed information
     * @param name Name
     * @param version Version
     * @param status Status
     * @returns Name
     */
    public static getSchemaName(
        name?: string,
        version?: string,
        status?: string
    ) {
        let result = name || '';
        if (version) {
            result += ` (${version})`;
        }
        if (status) {
            result += ` (${status})`;
        }
        return result;
    }

    /**
     * Get schema name with detailed information
     * @param name Name
     * @param version Version
     * @param status Status
     * @returns Name
     */
    public static checkErrors(schema: Schema): any[] {
        const errors = [];
        if (Array.isArray(schema.errors)) {
            for (const error of schema.errors) {
                errors.push({
                    target: {
                        type: 'schema'
                    },
                    ...error
                });
            }
        }
        if (Array.isArray(schema.fields)) {
            for (const field of schema.fields) {
                if (Array.isArray(field.errors)) {
                    for (const error of field.errors) {
                        errors.push({
                            ...error,
                            target: {
                                type: 'field',
                                field: field.name,
                            }
                        });
                    }
                }
            }
        }
        const normalizeIfCondition = (ifCondition: any): {
            mode: 'IF' | 'AND' | 'OR',
            field?: string,
            fieldValue?: any,
            predicates?: { field: string, value: any }[]
        } | null => {
            if (!ifCondition) {
                return null;
            }

            if (Array.isArray(ifCondition.AND)) {
                return {
                    mode: 'AND',
                    predicates: ifCondition.AND
                        .filter((p: any) => p?.field?.name)
                        .map((p: any) => ({ field: p.field.name, fieldValue: p.fieldValue }))
                };
            }
            if (Array.isArray(ifCondition.OR)) {
                return {
                    mode: 'OR',
                    predicates: ifCondition.OR
                        .filter((p: any) => p?.field?.name)
                        .map((p: any) => ({ field: p.field.name, fieldValue: p.fieldValue }))
                };
            }

            if (ifCondition.field?.name !== undefined) {
                return {
                    mode: 'IF',
                    field: ifCondition.field.name,
                    fieldValue: ifCondition.fieldValue
                };
            }

            if (Array.isArray(ifCondition.predicates) && ifCondition.predicates.length) {
                const mode = ifCondition.op === 'ANY_OF' ? 'OR' : 'AND';
                const preds = ifCondition.predicates
                    .filter((p: any) => p?.field?.name)
                    .map((p: any) => ({ field: p.field.name, value: p.value }));
                if (preds.length === 1) {
                    return { mode: 'IF', field: preds[0].field, fieldValue: preds[0].value };
                }
                return { mode, predicates: preds };
            }

            return null;
        };

        if (Array.isArray(schema.conditions)) {
            schema.conditions.forEach((condition: any, idx: number) => {
                if (Array.isArray(condition.errors)) {
                    const norm = normalizeIfCondition(condition.ifCondition);
                    for (const error of condition.errors) {
                        const target: any = { type: 'condition', index: idx };

                        if (norm) {
                            target.mode = norm.mode;
                            if (norm.mode === 'IF') {
                                target.field = norm.field;
                                target.fieldValue = norm.fieldValue;
                            } else {
                                target.predicates = norm.predicates || [];
                            }
                        } else {
                            target.mode = 'IF';
                            target.field = condition?.ifCondition?.field?.name;
                            target.fieldValue = condition?.ifCondition?.fieldValue;
                        }

                        errors.push({
                            ...error,
                            target
                        });
                    }
                }
            });
        }
        return errors;
    }
}
