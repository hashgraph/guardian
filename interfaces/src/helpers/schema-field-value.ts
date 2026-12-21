import { Ajv } from 'ajv';
import addFormats from 'ajv-formats';
import moment from 'moment';
import type { SchemaField } from '../interface/schema-field.interface.js';

export function coerceConditionValue(value: any, type: string): any {
    if (type === 'number' || type === 'integer') {
        const n = Number(value);
        return Number.isNaN(n) ? value : n;
    }
    if (type === 'boolean') {
        if (typeof value === 'boolean') { return value; }
        const s = String(value).trim().toLowerCase();
        if (s === 'true' || s === '1') { return true; }
        if (s === 'false' || s === '0') { return false; }
        return value;
    }
    if (type === 'string' && value !== null && value !== undefined) {
        return String(value);
    }
    return value;
}

type FieldValueFormat = Pick<SchemaField, 'type' | 'format' | 'pattern' | 'customType'>;

const numberPatterns = {
    number: /^-?\d*(\.\d+)?$/,
    integer: /^-?\d*$/
};

export function formatSchemaFieldValue(
    { type, format, pattern, customType }: FieldValueFormat,
    value: any
): { value: unknown } | undefined {
    if (format === 'date') {
        const date = moment(value);
        return { value: date.isValid() ? date.format('YYYY-MM-DD') : '' };
    }
    if (format === 'date-time') {
        const date = moment(value);
        return { value: date.isValid() ? date.seconds(0).milliseconds(0).toISOString() : '' };
    }
    if (format === 'time') {
        const time = moment(value, 'hh:mm:ss');
        return { value: time.isValid() ? time.milliseconds(0).format('HH:mm:ss') : '' };
    }
    if (type === 'number' || type === 'integer') {
        if (typeof value === 'string' && (pattern ? value.match(pattern) : numberPatterns[type].test(value))) {
            const parsed = type === 'integer' ? Number.parseInt(value, /^\s*[-+]?0x/i.test(value) ? 16 : 10) : Number.parseFloat(value);
            if (Number.isFinite(parsed)) {
                return { value: parsed };
            }
        }
        return { value };
    }
    if (customType === 'geo' || customType === 'sentinel') {
        try {
            return { value: JSON.parse(value) };
        } catch {
            return { value };
        }
    }
    return undefined;
}

function containsReference(rule: any): boolean {
    if (!rule || typeof rule !== 'object') {
        return false;
    }
    if (Array.isArray(rule)) {
        return rule.some(containsReference);
    }
    return typeof rule.$ref === 'string'
        || ['properties', 'patternProperties', 'dependencies'].some(key =>
            Object.values(rule[key] || {}).some(containsReference))
        || ['items', 'additionalItems', 'additionalProperties', 'propertyNames', 'contains',
            'allOf', 'anyOf', 'oneOf', 'not', 'if', 'then', 'else'].some(key => containsReference(rule[key]));
}

export function createReadOnlyDefaultValidator(): (rule: object | boolean, value: unknown) => boolean {
    let validator: Ajv;
    return (rule, value) => {
        if (containsReference(rule)) {
            return true;
        }
        if (!validator) {
            validator = new Ajv({ strictSchema: false, addUsedSchema: false });
            addFormats.default(validator);
        }
        try {
            return validator.validate(rule, value) === true;
        } catch {
            return false;
        }
    };
}

export function getReadOnlyDefaultValue(
    field: SchemaField,
    property?: any,
    validate = createReadOnlyDefaultValidator()
): unknown {
    if (property === undefined) {
        const scalarRule = {
            type: field.type || undefined, format: field.format || undefined,
            pattern: field.pattern || undefined, enum: field.enum
        };
        property = field.isArray ? { type: 'array', items: scalarRule } : scalarRule;
    }
    const value = field.isArray && !Array.isArray(field.default) ? [field.default] : field.default;
    if (validate(property, value)) {
        return value;
    }
    const convert = (input: unknown): unknown => {
        const formatted = formatSchemaFieldValue(field, input);
        return formatted ? formatted.value : input;
    };
    if (field.isArray) {
        const itemRule = (property.oneOf?.[0] ?? property).items ?? true;
        return value.map(item => validate(itemRule, item) ? item : convert(item));
    }
    return convert(value);
}
