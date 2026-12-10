import { SchemaHelper } from './schema-helper.js';

/**
 * One preset mapping of a request block (`presetFields` item).
 *
 * `name` is a field of the block schema, `value` is a field of the preset schema.
 * Both are plain names for old policies and may be dotted paths (`a.b.c`) for nested
 * fields. Arrays on the path are implicit: a path that crosses an array reads and
 * writes one value per entry, as nested arrays (the same convention as the Math block).
 */
export interface IPresetFieldMapping {
    name: string;
    value: string;
    title?: string;
    readonly?: boolean;
    /** Number of arrays on the `name` path. Stored only for nested mappings. */
    nameLevel?: number;
    /** Number of arrays on the `value` path. Stored only for nested mappings. */
    valueLevel?: number;
}

/**
 * One visibility condition of a request block (`presetConditions` item): the field `target`
 * of the block schema is shown only while the field `source` of the preset document matches
 * `value`. A value that does not match, or is empty, hides the target.
 *
 * Arrays follow the same convention as the mappings: a source without arrays governs every
 * entry of the target, a source inside an array governs the entry with the same index. How
 * many arrays a path crosses is read from the document, nothing about it is stored.
 */
export interface IPresetCondition {
    source: string;
    target: string;
    value: any;
    comparator?: 'equals' | 'contains';
    title?: string;
    /** The target must be filled while it is shown. Without it a shown target keeps the schema's own rule. */
    required?: boolean;
}

/**
 * Nested path helpers for request block presets.
 *
 * Plain (undotted) mappings are not handled here: callers keep their original
 * `doc[name] = source[value]` code for them, so existing policies behave as before.
 */
export class PresetPath {
    /**
     * True if the mapping uses a nested path on either side.
     * @param mapping
     */
    public static isNested(mapping: { name?: string, value?: string } | null | undefined): boolean {
        return !!mapping && (
            (typeof mapping.name === 'string' && mapping.name.includes('.')) ||
            (typeof mapping.value === 'string' && mapping.value.includes('.'))
        );
    }

    /**
     * First segment of a path (the top-level field of the document).
     * @param path
     */
    public static root(path: string): string {
        return String(path || '').split('.')[0];
    }

    /**
     * Read a path. Every array on the path adds one level of nesting to the result,
     * so `a.b` with `a` an array of objects gives `[b0, b1, ...]`.
     * @param doc
     * @param path
     */
    public static read(doc: any, path: string): any {
        if (!path || doc === null || doc === undefined) {
            return undefined;
        }
        return PresetPath._read(doc, path.split('.'), 0);
    }

    private static _read(value: any, keys: string[], index: number): any {
        if (index >= keys.length) {
            return value;
        }
        if (value === null || value === undefined || typeof value !== 'object') {
            return undefined;
        }
        const next = value[keys[index]];
        if (Array.isArray(next)) {
            return next.map((item) => PresetPath._read(item, keys, index + 1));
        }
        return PresetPath._read(next, keys, index + 1);
    }

    /**
     * Reduce the nesting of a value read from a deeper path, e.g. `[][].x` into `[].x`.
     * The outer levels are merged, the innermost grouping is kept.
     * @param value
     * @param from array levels of the value
     * @param to array levels wanted
     */
    public static flatten(value: any, from: number | undefined, to: number | undefined): any {
        if (!Number.isInteger(from) || !Number.isInteger(to) || (from as number) <= (to as number)) {
            return value;
        }
        if (!Array.isArray(value)) {
            return value;
        }
        return value.flat((from as number) - (to as number));
    }

    /**
     * True if the source can feed the target: a source with fewer arrays than the target
     * has no entries to spread over, and a target without arrays can not take an array.
     * @param mapping
     */
    public static isCompatible(mapping: IPresetFieldMapping): boolean {
        if (!Number.isInteger(mapping.nameLevel) || !Number.isInteger(mapping.valueLevel)) {
            return true;
        }
        const from = mapping.valueLevel as number;
        const to = mapping.nameLevel as number;
        // A target without arrays holds one value: a source with arrays has no single value to give
        return to === 0 ? from === 0 : from >= to;
    }

    /**
     * Value a mapping takes from the preset document, flattened to the target depth.
     * @param source preset credential subject
     * @param mapping
     */
    public static sourceValue(source: any, mapping: IPresetFieldMapping): any {
        const value = PresetPath.read(source, mapping.value);
        return PresetPath.flatten(value, mapping.valueLevel, mapping.nameLevel);
    }

    /**
     * Builds the form data of a preset: one value per mapping, taken from the preset document.
     * Plain mappings copy `source[value]` as before, nested ones are written into their objects
     * and array entries. `username` and `hederaAccountId` take the value from the user.
     * @param source preset credential subject
     * @param mappings `presetFields` of the block
     * @param fields fields of the block schema (they say which segments are arrays)
     * @param user current user
     */
    public static fill(
        source: any,
        mappings: IPresetFieldMapping[],
        fields: any[] | null | undefined,
        user: { username?: string, hederaAccountId?: string }
    ): any {
        const json: any = {};
        const writesInside = (mapping: IPresetFieldMapping) => typeof mapping.name === 'string' && mapping.name.includes('.');
        const apply = (mapping: IPresetFieldMapping) => {
            if (mapping.value === 'username' || mapping.value === 'hederaAccountId') {
                const value = mapping.value === 'username' ? user.username : user.hederaAccountId;
                if (writesInside(mapping)) {
                    PresetPath.write(json, fields, mapping.name, value);
                } else {
                    json[mapping.name] = value;
                }
                return;
            }
            if (PresetPath.isNested(mapping)) {
                // Nested path (object or array entries); plain names keep the code below
                if (PresetPath.isCompatible(mapping)) {
                    PresetPath.write(json, fields, mapping.name, PresetPath.sourceValue(source, mapping));
                }
                return;
            }
            // Objects are copied: a nested mapping into the same root writes into it
            const plain = source[mapping.value];
            json[mapping.name] = plain && typeof plain === 'object' ? JSON.parse(JSON.stringify(plain)) : plain;
        };
        const inside = (mapping: IPresetFieldMapping) => PresetPath.isNested(mapping) || writesInside(mapping);
        mappings.filter((mapping) => !inside(mapping)).forEach(apply);
        mappings.filter(inside).forEach(apply);
        return json;
    }

    /**
     * Coarse kind of a schema field, used to tell whether a value of one field can fill another.
     * @param field schema field
     */
    public static fieldKind(field: any): string {
        if (!field) {
            return '';
        }
        if (field.isRef) {
            return (field.type === '#GeoJSON' || field.context?.type === 'GeoJSON') ? 'geojson' : 'object';
        }
        const custom = field.customType;
        if (custom && custom !== 'enum') {
            return String(custom);
        }
        if (custom === 'enum' || field.enum || field.remoteLink) {
            return 'enum';
        }
        return String(field.type || '');
    }

    /**
     * True if a value of the source field can fill the target field. This is only a hint for the
     * editor: the same kind always fits, an integer fits a number, and plain values fit a string.
     * Objects, GeoJSON, files and the like fit only the same kind.
     * @param target field of the block schema
     * @param source field of the preset schema
     */
    public static isTypeCompatible(target: any, source: any): boolean {
        const to = PresetPath.fieldKind(target);
        const from = PresetPath.fieldKind(source);
        if (!to || !from || to === from) {
            return true;
        }
        if (to === 'number') {
            return from === 'integer';
        }
        if (to === 'string') {
            return ['integer', 'number', 'boolean', 'enum', 'country', 'continent', 'state'].includes(from);
        }
        return false;
    }

    /**
     * Find a field of a schema by its dotted path.
     * @param fields fields of the schema
     * @param path dotted path
     */
    public static findField(fields: any[] | null | undefined, path: string): any {
        let list = fields || [];
        let found: any = null;
        for (const key of String(path || '').split('.')) {
            found = list.find((item) => item.name === key);
            if (!found) {
                return null;
            }
            list = found.fields || [];
        }
        return found;
    }

    /**
     * Copy of a value without the system keys the platform adds to sub-schema objects
     * (`type` and `@context`, see `SchemaHelper.updateObjectContext`), so values from two
     * different schemas can be compared by their data only.
     *
     * A submitted document is already stamped with the block schema's keys while a stored
     * preset carries the preset schema's, so the two never match without this.
     * A `type` the sub-schema declares as its own field, or the `type` of GeoJSON, is data
     * and is kept.
     * @param value
     * @param field schema field that describes the value (the sub-schema is `field.fields`)
     */
    public static withoutSystemKeys(value: any, field: any): any {
        if (Array.isArray(value)) {
            return value.map((item) => PresetPath.withoutSystemKeys(item, field));
        }
        if (!field?.isRef || !value || typeof value !== 'object') {
            return value;
        }
        const children: any[] = field.fields || [];
        const result: any = {};
        const isGeo = field.context?.type === 'GeoJSON';
        const ownType = children.some((item) => item.name === 'type');
        for (const key of Object.keys(value)) {
            if (key === '@context') {
                continue;
            }
            if (key === 'type' && !isGeo && !ownType) {
                continue;
            }
            const child = children.find((item) => item.name === key);
            result[key] = child ? PresetPath.withoutSystemKeys(value[key], child) : value[key];
        }
        return result;
    }

    /**
     * A condition is in force once it has a source, a target and a value. Like a schema
     * condition, it may compare to an empty string. One that lacks a field (as the config
     * editor stores it while it is being edited) is ignored everywhere.
     * @param condition
     */
    public static isCondition(condition: IPresetCondition | null | undefined): boolean {
        return !!condition?.source && !!condition?.target
            && condition.value !== undefined && condition.value !== null;
    }

    /**
     * Splits a path that carries entry indexes (`rows.0.parameters.fy`) into the schema path
     * (`rows.parameters.fy`) and the indexes, outermost array first.
     * @param path
     */
    public static splitIndexes(path: string): { name: string, indexes: number[] } {
        const names: string[] = [];
        const indexes: number[] = [];
        for (const key of String(path || '').split('.')) {
            if (/^\d+$/.test(key)) {
                indexes.push(Number(key));
            } else {
                names.push(key);
            }
        }
        return { name: names.join('.'), indexes };
    }

    /**
     * True if the value read from the preset document meets the condition. The comparison is
     * the one of the schema conditions: a field that is absent or null never matches, `''`
     * matches only a field that is present and empty, an array meets `equals` when every
     * entry equals and `contains` when some entry does.
     * @param condition
     * @param actual
     */
    public static conditionMatches(condition: IPresetCondition, actual: any): boolean {
        if (actual === undefined || actual === null) {
            return false;
        }
        return SchemaHelper.testPredicateValue(condition.comparator, actual, condition.value);
    }

    /**
     * Number of arrays the path crosses in a document. The last segment is the value itself,
     * so an array there is a list of values, not a level.
     * @param source
     * @param path
     */
    public static sourceDepth(source: any, path: string): number {
        const keys = String(path || '').split('.');
        const levels = (value: any, index: number): number => {
            if (value === null || value === undefined || typeof value !== 'object' || index >= keys.length - 1) {
                return 0;
            }
            const next = value[keys[index]];
            if (Array.isArray(next)) {
                return next.reduce((max: number, item: any) => Math.max(max, levels(item, index + 1)), 0) + 1;
            }
            return levels(next, index + 1);
        };
        return levels(source, 0);
    }

    /**
     * Result of a condition for the whole preset document: one boolean, or nested arrays
     * of booleans (one level per array on the source path) when the source is inside arrays.
     * The levels are read from the document: a stored level would go stale when the preset
     * schema changes (an object that became a list of entries) and compare a whole list as
     * one value.
     * @param source preset credential subject
     * @param condition
     */
    public static conditionResult(source: any, condition: IPresetCondition): any {
        const shape = (value: any, depth: number): any => {
            if (depth <= 0) {
                return PresetPath.conditionMatches(condition, value);
            }
            return Array.isArray(value) ? value.map((item) => shape(item, depth - 1)) : [];
        };
        return shape(PresetPath.read(source, condition.source), PresetPath.sourceDepth(source, condition.source));
    }

    /**
     * The condition that hides a field, or null when the field is shown. A field inside a
     * hidden object is hidden too.
     * @param source preset credential subject
     * @param conditions `presetConditions` of the block
     * @param path path of the field, entry indexes included (`rows.0.parameters.fy`)
     */
    public static hiddenBy(
        source: any,
        conditions: IPresetCondition[] | null | undefined,
        path: string
    ): IPresetCondition | null {
        if (!conditions?.length || !source) {
            return null;
        }
        const { name, indexes } = PresetPath.splitIndexes(path);
        for (const condition of conditions) {
            // A hidden object hides everything inside it
            const covers = condition.target === name || name.startsWith(`${condition.target}.`);
            if (!covers || !PresetPath.isCondition(condition)) {
                continue;
            }
            let result = PresetPath.conditionResult(source, condition);
            for (const index of indexes) {
                if (!Array.isArray(result)) {
                    break;
                }
                result = result[index];
            }
            const shown = Array.isArray(result) ? result.flat(Infinity).some(Boolean) : result === true;
            if (!shown) {
                return condition;
            }
        }
        return null;
    }

    /**
     * Write a value to a nested path of a target document, creating objects and array
     * entries on the way. Array entries are created from the shape of the value. An object
     * the value does not reach (the source has nothing for it) is not created.
     * @param target document to fill
     * @param fields fields of the target schema (they say which segments are arrays)
     * @param path dotted path
     * @param value value shaped as the path (one array level per array on the path)
     * @returns false if the path does not fit the schema or the value
     */
    public static write(target: any, fields: any[] | null | undefined, path: string, value: any): boolean {
        if (!target || !path) {
            return false;
        }
        return PresetPath._write(target, fields || [], path.split('.'), 0, value);
    }

    private static _write(parent: any, fields: any[], keys: string[], index: number, value: any): boolean {
        const key = keys[index];
        if (index === keys.length - 1) {
            // A missing value leaves no key behind, so it does not make its object look filled
            if (value !== undefined && value !== null) {
                parent[key] = value;
            }
            return true;
        }
        const field = fields.find((item) => item.name === key);
        if (!field || !field.isRef) {
            return false;
        }
        if (field.isArray) {
            if (!Array.isArray(value)) {
                return false;
            }
            if (!Array.isArray(parent[key])) {
                parent[key] = [];
            }
            let written = true;
            for (let i = 0; i < value.length; i++) {
                if (!parent[key][i] || typeof parent[key][i] !== 'object') {
                    parent[key][i] = {};
                }
                written = PresetPath._write(parent[key][i], field.fields || [], keys, index + 1, value[i]) && written;
            }
            return written;
        }
        // An object is attached only when something was written into it: an empty one would be
        // taken by the form as a filled sub-schema, although the source has no value for it
        const existing = parent[key] && typeof parent[key] === 'object' && !Array.isArray(parent[key]);
        const child = existing ? parent[key] : {};
        const ok = PresetPath._write(child, field.fields || [], keys, index + 1, value);
        if (!existing && Object.keys(child).length) {
            parent[key] = child;
        }
        return ok;
    }
}
