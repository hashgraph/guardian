import { CheckResult, IPresetCondition, IPresetFieldMapping, PresetPath, removeObjectProperties, Schema, SchemaField, SchemaHelper } from '@guardian/interfaces';
import { VcDocument as VcDocumentCollection } from '@guardian/common/entity/vc-document';
import deepEqual from 'deep-equal';
import type { BlockValidator } from '../block-validators/index.js';
import { PolicyUtils } from './utils.js';

export function validateReadonlyPresets(
    validator: Pick<BlockValidator, 'getSchema' | 'addError'>,
    options: { schema?: unknown; presetSchema?: unknown; presetFields?: IPresetFieldMapping[] }
): void {
    const { schema: iri, presetSchema, presetFields: mappings } = options;
    if (!presetSchema || typeof iri !== 'string') {
        return;
    }
    const targets = (Array.isArray(mappings) ? mappings : []).filter(mapping =>
        mapping?.readonly && mapping.value && typeof mapping.name === 'string' && mapping.name
        && (!PresetPath.isNested(mapping) || PresetPath.isCompatible(mapping)));
    if (!targets.length) {
        return;
    }
    const schema = validator.getSchema(iri);
    if (!SchemaHelper.hasDefaultReadOnlyComment(schema?.document)) {
        return;
    }
    const fields = new Schema(schema).fields;
    const locked = (items: SchemaField[], prefix: string): string[] =>
        (items || []).flatMap(field => {
            const path = prefix + field.name;
            return SchemaHelper.isDefaultReadOnly(field) ? [path] : locked(field.fields, path + '.');
        });
    for (const path of locked(fields, '')) {
        if (targets.some(({ name }) => name === path || name.startsWith(path + '.') || path.startsWith(name + '.'))) {
            validator.addError(`Field "${path}": remove preset readonly or Read-only Default.`);
        }
    }
}

/**
 * Policy validation of `presetConditions`: the source must be a field of the preset schema and
 * the target a field of the block schema. A condition that fails this would hide its target for
 * everyone (the source never matches) or be dropped silently (the target is gone).
 * @param validator block validator
 * @param options block options (`schema`, `presetSchema`, `presetConditions`, `editType`)
 */
export function validatePresetConditions(
    validator: Pick<BlockValidator, 'getSchema' | 'addError'>,
    options: { schema?: unknown; presetSchema?: unknown; presetConditions?: IPresetCondition[]; editType?: unknown }
): void {
    const { schema: iri, presetSchema, presetConditions, editType } = options;
    if (!presetSchema || typeof presetSchema !== 'string' || typeof iri !== 'string'
        || editType === 'edit' || !Array.isArray(presetConditions)) {
        return;
    }
    const conditions = presetConditions.filter((item) => PresetPath.isCondition(item));
    if (!conditions.length) {
        return;
    }
    const fieldsOf = (schemaIri: string): SchemaField[] | null => {
        const schema = validator.getSchema(schemaIri);
        return schema ? new Schema(schema).fields : null;
    };
    const sourceFields = fieldsOf(presetSchema);
    const targetFields = fieldsOf(iri);
    for (const condition of conditions) {
        // A missing schema is reported by the schema checks of the block
        if (sourceFields && !PresetPath.findField(sourceFields, condition.source)) {
            validator.addError(`Preset condition: source "${condition.source}" is not a field of the preset schema.`);
        }
        if (targetFields && !PresetPath.findField(targetFields, condition.target)) {
            validator.addError(`Preset condition: target "${condition.target}" is not a field of the schema.`);
        }
    }
}

/**
 * Checks that the readonly preset fields of a request were not modified.
 * Used by the request block and by its addon.
 * @param options block options (`presetSchema`, `presetFields`)
 * @param schema schema of the block (its fields and conditions)
 * @param document submitted document
 * @param documentRef preset document
 * @param user submitting user: `username` and `hederaAccountId` mappings expect its values
 */
export function checkReadonlyPreset(
    options: any,
    schema: any,
    document: any,
    documentRef: VcDocumentCollection,
    user?: { username?: string, hederaAccountId?: string }
): CheckResult {
    if (
        !options.presetFields ||
        !options.presetFields.length ||
        !options.presetSchema
    ) {
        return { valid: true };
    }

    const readonly = options.presetFields.filter(
        (item: any) => item.readonly && item.value
    );
    if (!readonly.length || !document || !documentRef) {
        return { valid: true };
    }

    const presetDocument = PolicyUtils.getCredentialSubject(documentRef);
    if (!presetDocument) {
        return {
            error: 'Readonly preset fields can not be verified.',
            valid: false,
        };
    }

    const presetDocumentCopy = removeObjectProperties(
        ['@context'],
        JSON.parse(JSON.stringify(presetDocument))
    );
    // Conditions are evaluated on the submitted document with the readonly preset values on top.
    // A readonly value the user can not change must not be dodged by editing the condition input
    const hiddenCheckDocument = withReadonlyValues(document, readonly, presetDocumentCopy, schema, user);
    const sizes = new Map<string, ArraySize>();
    const conditions = activeConditions(options, schema);
    for (const field of readonly) {
        // The form does not fill an incompatible nested mapping, so there is no value to compare.
        // A plain root mapping is always copied as before
        if (PresetPath.isNested(field) && !PresetPath.isCompatible(field)) {
            continue;
        }
        const nested = PresetPath.isNested(field);
        const actualRaw = nested
            ? PresetPath.read(document, field.name)
            : document[field.name];
        const expectedRaw = isUserMapping(field)
            ? userMappingValue(field, schema, user)
            : nested
                ? PresetPath.sourceValue(presetDocumentCopy, field)
                : presetDocumentCopy[field.value];
        // The submitted document is already stamped with this schema's `type`/`@context`
        // on sub-schema objects, the preset has the other schema's: compare data only
        collectSize(sizes, schema, field, actualRaw, expectedRaw);
        const targetField = PresetPath.findField(schema?.fields, field.name);
        const actual = PresetPath.withoutSystemKeys(actualRaw, targetField);
        const shown = PresetPath.withoutSystemKeys(expectedRaw, targetField);
        // A field the block hides by its own condition is legitimately absent
        const expected = conditions.length
            ? dropHidden(shown, depthOf(schema, field), [], field.name, conditions, presetDocumentCopy)
            : shown;
        // A field hidden by a false condition is legitimately absent from the document.
        // This is decided per entry, so one hidden row does not excuse the others
        const mask = hiddenMask(schema?.conditions, schema?.fields, hiddenCheckDocument, field.name);
        const expectedChecked = alignHidden(actual, expected, mask);
        if (!deepEqual(trimPadding(actual, expectedChecked), expectedChecked)) {
            return {
                error: `Readonly preset field (${field.name}) can not be modified.`,
                valid: false,
            };
        }
    }

    // The entries of an array filled by readonly mappings come from the preset document:
    // none can be added or removed, even one that carries no readonly value
    for (const [path, size] of sizes) {
        if (!sameSize(size.actual, size.expected)) {
            return {
                error: `Readonly preset array (${path}) entries can not be added or removed.`,
                valid: false,
            };
        }
    }

    return { valid: true };
}

/**
 * Fields the request block hides by its own conditions (`presetConditions`), as schema paths.
 * Their `required` mark is not enforced by the schema validation: `checkPresetConditions`
 * requires them where the condition shows them.
 * @param options block options (`presetSchema`, `presetConditions`)
 */
export function presetConditionPaths(options: any): string[] {
    return [...new Set<string>(activeConditions(options).map((item) => item.target))];
}

/**
 * The conditions of the block that are in force.
 * @param options block options (`presetSchema`, `presetConditions`)
 * @param schema schema of the block: conditions on a field it does not have are left out
 */
function activeConditions(options: any, schema?: any): IPresetCondition[] {
    if (!options?.presetSchema || options.editType === 'edit' || !Array.isArray(options.presetConditions)) {
        return [];
    }
    // A condition whose target is gone from the block schema has nothing to hide or require
    return options.presetConditions.filter((item: IPresetCondition) =>
        PresetPath.isCondition(item) && (!schema?.fields || !!PresetPath.findField(schema.fields, item.target))
    );
}

/**
 * Checks the submitted document against the visibility conditions of the request block,
 * evaluated on the document the form was created from.
 * A field the condition hides must be empty, a required field it shows must be there.
 * @param options block options (`presetSchema`, `presetConditions`)
 * @param schema schema of the block (its fields)
 * @param document submitted document
 * @param documentRef preset document
 * @param enforceRequired false for a draft or a preview: a field the condition shows may still be empty
 */
export function checkPresetConditions(
    options: any,
    schema: any,
    document: any,
    documentRef: VcDocumentCollection,
    enforceRequired: boolean = true
): CheckResult {
    const conditions = activeConditions(options, schema);
    if (!conditions.length || !document || !documentRef) {
        return { valid: true };
    }
    const presetDocument = PolicyUtils.getCredentialSubject(documentRef);
    if (!presetDocument) {
        return {
            error: 'Preset conditions can not be verified.',
            valid: false,
        };
    }
    const source = removeObjectProperties(['@context'], JSON.parse(JSON.stringify(presetDocument)));

    for (const condition of conditions) {
        const targetField = PresetPath.findField(schema?.fields, condition.target);
        const targetIsList = !!targetField?.isArray && !!targetField?.isRef;
        const fullDepth = schema?.fields
            ? arrayDepth(schema.fields, condition.target)
            : PresetPath.sourceDepth(document, condition.target);
        const schemaHidden = hiddenMask(schema?.conditions, schema?.fields, document, condition.target);
        const targetValue = PresetPath.read(document, condition.target);

        const notAllowed = (value: any, indexes: number[]): string | null => {
            const qualified = [...indexes.map(String), condition.target].join('.');
            const hidden = PresetPath.hiddenBy(source, [condition], qualified);
            const present = hasValue(PresetPath.withoutSystemKeys(value, targetField));
            if (hidden && present) {
                return `Field (${displayPath(schema?.fields, condition.target, indexes)}) is not allowed: ${describeCondition(condition, false)}.`;
            }
            return null;
        };

        const missing = (value: any, indexes: number[]): string | null => {
            const qualified = [...indexes.map(String), condition.target].join('.');
            const hidden = PresetPath.hiddenBy(source, [condition], qualified);
            // Another condition on the same field may hide it: then nothing is demanded
            const hiddenByAny = !!PresetPath.hiddenBy(source, conditions, qualified);
            const present = hasValue(PresetPath.withoutSystemKeys(value, targetField));
            // An optional object above the target that the document leaves out means nothing is demanded below it
            const demanded = !parentMissing(document, condition.target, indexes)
                && !maskAt(schemaHidden, indexes)
                && (!!targetField?.required || !!condition.required);
            const filled = targetIsList ? Array.isArray(value) && value.length > 0 : present;
            if (!hidden && !hiddenByAny && !filled && enforceRequired && demanded) {
                return `Field (${displayPath(schema?.fields, condition.target, indexes)}) is required: ${describeCondition(condition, true)}.`;
            }
            return null;
        };

        // The entry walk skips a list sent as a plain object, so a hidden list must be rejected here
        const wholeList = (value: any, indexes: number[]): string | null =>
            (!Array.isArray(value) && notAllowed(value, indexes)) || missing(value, indexes);

        const error = targetIsList
            ? walkTarget(targetValue, fullDepth, [], notAllowed)
                || walkTarget(targetValue, fullDepth - 1, [], wholeList)
            : walkTarget(targetValue, fullDepth, [], (value, indexes) =>
                notAllowed(value, indexes) || missing(value, indexes));
        if (error) {
            return { error, valid: false };
        }
    }
    return { valid: true };
}

/**
 * True for a mapping that takes the value from the user, not from the preset document.
 */
function isUserMapping(mapping: { value?: string }): boolean {
    return mapping.value === 'username' || mapping.value === 'hederaAccountId';
}

/**
 * Value the form puts in the target of a user mapping, shaped as `PresetPath.read` of the target path.
 * It is built by the same `PresetPath.fill` the form uses, so a target the form leaves empty expects nothing.
 */
function userMappingValue(mapping: IPresetFieldMapping, schema: any, user?: { username?: string, hederaAccountId?: string }): any {
    const filled = PresetPath.fill({}, [mapping], schema?.fields, user || {});
    return PresetPath.read(filled, mapping.name);
}

/**
 * The condition as a sentence for an error: `source is value`, `source contains value`, or
 * their negations. An object or array value is printed as JSON.
 */
function describeCondition(condition: IPresetCondition, holds: boolean): string {
    const value = condition.value !== null && typeof condition.value === 'object'
        ? JSON.stringify(condition.value)
        : String(condition.value);
    if (condition.comparator === 'contains') {
        return `${condition.source} ${holds ? 'contains' : 'does not contain'} ${value}`;
    }
    return `${condition.source} ${holds ? 'is' : 'is not'} ${value}`;
}

function depthOf(schema: any, field: any): number {
    return Number.isInteger(field.nameLevel) ? field.nameLevel : arrayDepth(schema?.fields, field.name);
}

/**
 * The expected value with the entries the block hides left out (undefined), as the form
 * does not build them.
 */
function dropHidden(
    value: any,
    depth: number,
    indexes: number[],
    name: string,
    conditions: IPresetCondition[],
    source: any
): any {
    if (depth > 0) {
        return Array.isArray(value)
            ? value.map((item, index) => dropHidden(item, depth - 1, [...indexes, index], name, conditions, source))
            : value;
    }
    const path = [...indexes.map(String), name].join('.');
    if (PresetPath.hiddenBy(source, conditions, path)) {
        return undefined;
    }
    // A mapped object keeps no child the block hides
    const inner = conditions.filter((item) => item.target.startsWith(`${name}.`));
    return inner.length ? pruneHidden(value, path.split('.'), inner, source) : value;
}

/**
 * The value without the children a condition hides. Lists inside the value are walked
 * entry by entry, their indexes are added to the path.
 */
function pruneHidden(value: any, path: string[], conditions: IPresetCondition[], source: any): any {
    if (Array.isArray(value)) {
        return value.map((item, index) => pruneHidden(item, [...path, String(index)], conditions, source));
    }
    if (!value || typeof value !== 'object') {
        return value;
    }
    const result: any = {};
    for (const [key, child] of Object.entries(value)) {
        const childPath = [...path, key];
        if (!PresetPath.hiddenBy(source, conditions, childPath.join('.'))) {
            result[key] = pruneHidden(child, childPath, conditions, source);
        }
    }
    return result;
}

function arrayDepth(fields: any[] | undefined, path: string): number {
    let list = fields || [];
    let depth = 0;
    for (const key of path.split('.')) {
        const item = list.find((child) => child.name === key);
        if (!item) {
            break;
        }
        if (item.isArray && item.isRef) {
            depth++;
        }
        list = item.fields || [];
    }
    return depth;
}

function walkTarget(
    value: any,
    depth: number,
    indexes: number[],
    check: (value: any, indexes: number[]) => string | null
): string | null {
    if (depth > 0) {
        if (!Array.isArray(value)) {
            return null;
        }
        for (let i = 0; i < value.length; i++) {
            const error = walkTarget(value[i], depth - 1, [...indexes, i], check);
            if (error) {
                return error;
            }
        }
        return null;
    }
    return check(value, indexes);
}

/**
 * True if an object above the target is absent from the document. The schema requires a field
 * only inside an object that exists, so nothing is demanded of it otherwise.
 * @param document submitted document
 * @param path target path, array levels included
 * @param indexes entry index of every array on the path
 */
function parentMissing(document: any, path: string, indexes: number[]): boolean {
    const keys = path.split('.');
    let current = document;
    let next = 0;
    for (let i = 0; i < keys.length - 1; i++) {
        current = current?.[keys[i]];
        if (Array.isArray(current) && next < indexes.length) {
            current = current[indexes[next++]];
        }
        if (current === undefined || current === null) {
            return true;
        }
    }
    return false;
}

function hasValue(value: any): boolean {
    if (value === undefined || value === null) {
        return false;
    }
    if (Array.isArray(value)) {
        return value.some(hasValue);
    }
    if (typeof value === 'object') {
        return Object.values(value).some(hasValue);
    }
    return true;
}

/**
 * `rows[1].parameters.fy` for the path `rows.parameters.fy` and the entry index 1.
 */
function displayPath(fields: any[] | undefined, path: string, indexes: number[]): string {
    let list = fields || [];
    let next = 0;
    return path.split('.').map((key) => {
        const item = list.find((child) => child.name === key);
        list = item?.fields || [];
        const index = item?.isArray && item?.isRef && next < indexes.length ? `[${indexes[next++]}]` : '';
        return `${key}${index}`;
    }).join('.');
}

/**
 * Number of entries of an array and of the arrays inside its entries.
 */
interface Shape {
    length: number;
    items: (Shape | null)[];
}

/**
 * Expected and submitted entry counts of one array filled by readonly mappings.
 */
interface ArraySize {
    actual: Shape | null;
    expected: Shape | null;
}

function shapeOf(value: any, depth: number): Shape | null {
    if (depth <= 0) {
        return null;
    }
    if (!Array.isArray(value)) {
        return { length: 0, items: [] };
    }
    return { length: value.length, items: value.map((item) => shapeOf(item, depth - 1)) };
}

/**
 * The longest of two shapes at every level: several mappings into one array may come from
 * sources of different length, and the form creates as many entries as the longest.
 */
function mergeShapes(a: Shape | null, b: Shape | null): Shape | null {
    if (!a || !b) {
        return a || b;
    }
    const length = Math.max(a.length, b.length);
    const items: (Shape | null)[] = [];
    for (let i = 0; i < length; i++) {
        items.push(mergeShapes(a.items[i] || null, b.items[i] || null));
    }
    return { length, items };
}

function sameSize(actual: Shape | null, expected: Shape | null): boolean {
    if (!expected) {
        return true;
    }
    if (!actual) {
        return expected.length === 0;
    }
    return actual.length === expected.length
        && expected.items.every((item, index) => sameSize(actual.items[index] || null, item));
}

/**
 * Remembers the entry counts of the array a nested readonly mapping writes into.
 * Mappings into the same array are merged, so the longest source decides.
 */
function collectSize(sizes: Map<string, ArraySize>, schema: any, field: any, actualRaw: any, expectedRaw: any): void {
    if (!PresetPath.isNested(field) || !PresetPath.isCompatible(field) || !schema?.fields) {
        return;
    }
    // Last array on the target path and how many arrays lead to it
    const keys = String(field.name).split('.');
    let list: any[] = schema.fields;
    let depth = 0;
    let last = -1;
    for (let i = 0; i < keys.length; i++) {
        const item = list.find((child) => child.name === keys[i]);
        if (!item) {
            return;
        }
        if (item.isArray && item.isRef) {
            depth++;
            last = i;
        }
        list = item.fields || [];
    }
    // A field that is absent as a whole (hidden) is left to the value check
    if (last < 0 || actualRaw === undefined) {
        return;
    }
    const path = keys.slice(0, last + 1).join('.');
    const current = sizes.get(path);
    sizes.set(path, {
        actual: current ? current.actual : shapeOf(actualRaw, depth),
        expected: mergeShapes(current ? current.expected : null, shapeOf(expectedRaw, depth)),
    });
}

/**
 * True for a missing value, or for a list whose entries are all missing (an array path
 * where every entry hides the field).
 */
function isEmpty(value: any): boolean {
    if (Array.isArray(value)) {
        return value.length > 0 && value.every(isEmpty);
    }
    return value === undefined || value === null;
}

/**
 * Submitted document with the readonly preset values and the submitting user's values written over it (other user values are unknown here).
 */
function withReadonlyValues(
    document: any,
    readonly: any[],
    presetDocument: any,
    schema: any,
    user?: { username?: string, hederaAccountId?: string }
): any {
    const mappings = readonly.filter((item: any) => !isUserMapping(item));
    const filled = PresetPath.fill(presetDocument, mappings, schema?.fields, {});
    const merged = JSON.parse(JSON.stringify(document));
    for (const mapping of readonly.filter(isUserMapping)) {
        const value = userMappingValue(mapping, schema, user);
        if (value !== undefined) {
            PresetPath.write(merged, schema?.fields, mapping.name, value);
        }
    }
    for (const mapping of mappings) {
        if (!PresetPath.isNested(mapping)) {
            if (filled[mapping.name] !== undefined) {
                merged[mapping.name] = filled[mapping.name];
            }
        } else if (PresetPath.isCompatible(mapping)) {
            const value = PresetPath.sourceValue(presetDocument, mapping);
            if (value !== undefined) {
                PresetPath.write(merged, schema?.fields, mapping.name, value);
            }
        }
    }
    return merged;
}

/**
 * Marks where the field at a dotted path is hidden by a false condition, at the root schema or
 * in a sub-schema. The result has the shape of `PresetPath.read`: one list level per array.
 */
function hiddenMask(
    conditions: any[] | null | undefined,
    fields: any[] | null | undefined,
    data: any,
    path: string
): any {
    return orMask(
        fieldHiddenMask(conditions, fields, data, path),
        crossHiddenMask(conditions, fields, data, path)
    );
}

/**
 * Same shape as `hiddenMask`, for the fields a condition reveals (`thenFields`, `elseFields`).
 */
function fieldHiddenMask(
    conditions: any[] | null | undefined,
    fields: any[] | null | undefined,
    data: any,
    path: string
): any {
    if (Array.isArray(data)) {
        return data.map((entry) => fieldHiddenMask(conditions, fields, entry, path));
    }
    if (!data || typeof data !== 'object') {
        return false;
    }
    const [head, ...rest] = String(path).split('.');
    if (SchemaHelper.isFieldHiddenByConditions(conditions, data, head)) {
        return true;
    }
    if (!rest.length) {
        return false;
    }
    const child = (fields || []).find((item: any) => item.name === head);
    if (!child || data[head] === undefined || data[head] === null) {
        return false;
    }
    return fieldHiddenMask(child.conditions, child.fields, data[head], rest.join('.'));
}

/**
 * Hidden where either mask says so. Both have the shape of `PresetPath.read`.
 */
function orMask(first: any, second: any): any {
    if (first === true || second === true) {
        return true;
    }
    if (Array.isArray(first) || Array.isArray(second)) {
        const left = Array.isArray(first) ? first : [];
        const right = Array.isArray(second) ? second : [];
        return Array.from({ length: Math.max(left.length, right.length) }, (_, index) =>
            orMask(left[index], right[index])
        );
    }
    return false;
}

/**
 * Same shape as `hiddenMask`, for the fields a cross-schema condition reveals
 * (`thenTargets`, `elseTargets`: a path into a sibling sub-schema, from the level that owns
 * the condition). The field is hidden where every condition that targets it is not showing it.
 * A trigger inside a list is paired with the target entry of the same index, as the form does.
 */
function crossHiddenMask(
    conditions: any[] | null | undefined,
    fields: any[] | null | undefined,
    data: any,
    path: string
): any {
    if (Array.isArray(data)) {
        return data.map((entry) => crossHiddenMask(conditions, fields, entry, path));
    }
    if (!data || typeof data !== 'object') {
        return false;
    }
    const keys = String(path).split('.');
    const own = ownCrossMask(conditions, data, keys);
    if (keys.length < 2) {
        return own;
    }
    const child = (fields || []).find((item: any) => item.name === keys[0]);
    if (!child || data[keys[0]] === undefined || data[keys[0]] === null) {
        return own;
    }
    return orMask(own, crossHiddenMask(child.conditions, child.fields, data[keys[0]], keys.slice(1).join('.')));
}

function ownCrossMask(conditions: any[] | null | undefined, data: any, keys: string[]): any {
    const sameBranch = (targets: any[] | undefined) =>
        (targets || []).some((target) =>
            Array.isArray(target?.fieldPath)
            && target.fieldPath.length === keys.length
            && target.fieldPath.every((key: string, index: number) => key === keys[index])
        );
    const owners = (Array.isArray(conditions) ? conditions : []).filter(
        (condition) => sameBranch(condition?.thenTargets) || sameBranch(condition?.elseTargets)
    );
    if (!owners.length || keys.length < 2) {
        return false;
    }
    const revealMap = SchemaHelper.buildRevealMap(conditions as any[]);
    const holds = (condition: any) => SchemaHelper.evaluateIfCondition(condition?.ifCondition, data);
    const showing = (condition: any, indexes: number[]): boolean => {
        // A trigger that another condition left out was never asked: the condition does not apply
        if (!SchemaHelper.isConditionReachable(condition, revealMap, holds)) {
            return false;
        }
        const entries = triggerEntries(condition?.ifCondition, data, indexes);
        if (entries === false) {
            // The trigger list has no entry for this target entry: the form never governs it
            return false;
        }
        if (!entries) {
            // The trigger sits in a list the target does not share: not decided here
            return true;
        }
        const matched = SchemaHelper.evaluateIfCondition(condition.ifCondition, data, undefined, { entries });
        return sameBranch(condition.thenTargets) ? matched : !matched;
    };
    const walk = (node: any, position: number, indexes: number[]): any => {
        if (position === keys.length - 1) {
            return !owners.some((condition) => showing(condition, indexes));
        }
        const next = node?.[keys[position]];
        if (next === undefined || next === null) {
            return false;
        }
        if (Array.isArray(next)) {
            return next.map((entry, index) => walk(entry, position + 1, [...indexes, index]));
        }
        return walk(next, position + 1, indexes);
    };
    return walk(data, 0, []);
}

/**
 * The array entries a condition reads for one target entry: the arrays met on each trigger
 * path take the target indexes in order. Null if the trigger has more lists than the target,
 * false if a trigger list is shorter than the target entry index.
 */
function triggerEntries(ifCondition: any, data: any, indexes: number[]): Record<string, number> | null | false {
    const predicates: any[] = ifCondition?.AND || ifCondition?.OR || [ifCondition];
    const entries: Record<string, number> = {};
    for (const predicate of predicates) {
        const path: string[] = predicate?.fieldPath?.length > 1 ? predicate.fieldPath : [predicate?.field?.name];
        let node = data;
        let used = 0;
        for (let i = 0; i < path.length - 1 && node !== undefined && node !== null; i++) {
            node = node[path[i]];
            if (Array.isArray(node)) {
                if (used >= indexes.length) {
                    return null;
                }
                const index = indexes[used++];
                if (index >= node.length) {
                    return false;
                }
                entries[path.slice(0, i + 1).join('.')] = index;
                node = node[index];
            }
        }
    }
    return entries;
}

/**
 * The mask value of one entry: `indexes` pick the list entries, one per list level.
 */
function maskAt(mask: any, indexes: number[]): boolean {
    let current = mask;
    for (const index of indexes) {
        if (!Array.isArray(current)) {
            break;
        }
        current = current[index];
    }
    return current === true;
}

/**
 * Expected value where the hidden entries expect nothing: they take the submitted value
 * if it is missing. A value sent for a hidden field is still compared with the preset.
 */
function alignHidden(actual: any, expected: any, mask: any): any {
    if (mask === true) {
        return isEmpty(actual) ? actual : expected;
    }
    if (Array.isArray(mask) && Array.isArray(expected)) {
        return expected.map((item, index) =>
            alignHidden(Array.isArray(actual) ? actual[index] : undefined, item, mask[index])
        );
    }
    return expected;
}

/**
 * Drops the trailing missing entries of the submitted value beyond the expected length.
 * Two mappings into one target array from sources of different length make the form create
 * as many entries as the longer source, so the shorter one reads as missing there.
 * A value in such an entry is kept, so it is still compared (and rejected).
 */
function trimPadding(actual: any, expected: any): any {
    if (!Array.isArray(actual) || !Array.isArray(expected)) {
        return actual;
    }
    let end = actual.length;
    while (end > expected.length && isEmpty(actual[end - 1])) {
        end--;
    }
    return actual.slice(0, end).map((item, index) => trimPadding(item, expected[index]));
}
