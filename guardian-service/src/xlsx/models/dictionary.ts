import { getAllContinents, getAllCountries, getContinentName, getCountryName, isContinent, isCountry } from '@guardian/interfaces';

export interface IFieldTypes {
    name?: string;
    type?: string;
    format?: string;
    pattern?: any;
    isRef?: boolean;
    hidden?: boolean;
    unit?: string;
    unitSystem?: string;
    customType?: string;
    pars?: (value: any) => any;
}

function geoCode(
    value: any,
    isCode: (code: string) => boolean,
    options: { value: string, name: string }[]
): string {
    const raw = geoText(value);
    if (!raw) {
        return '';
    }
    if (isCode(raw)) {
        return raw;
    }
    const lower = raw.toLowerCase();
    const match = options.find((option) => option.name.toLowerCase() === lower);
    return match ? match.value : '';
}

export function geoDisplayValue(customType: string, value: any): any {
    if (typeof value !== 'string' || !value) {
        return value;
    }
    if (customType === 'country') {
        return getCountryName(value) || value;
    }
    if (customType === 'continent') {
        return getContinentName(value) || value;
    }
    return value;
}

function geoText(value: any): string {
    return value === undefined || value === null ? '' : String(value).trim();
}

export enum Dictionary {
    REQUIRED_FIELD = 'Required Field',
    FIELD_TYPE = 'Type',
    PARAMETER = 'Parameter',
    QUESTION = 'Description',
    ALLOW_MULTIPLE_ANSWERS = 'Allow Multiple Answers',
    ANSWER = 'Test Value',
    KEY = 'Key',
    IWA_PROPERTY = 'IWA Property',
    UPDATABLE = 'Updatable Field',
    PRIVATE = 'Private Field',
    AUTO_CALCULATE = 'Auto-Calculate',
    SUB_SCHEMA = 'Sub-Schema',
    SCHEMA_NAME = 'Schema',
    SCHEMA_DESCRIPTION = 'Schema Description',
    VISIBILITY = 'Visibility',
    SCHEMA_TYPE = 'Schema Type',
    SCHEMA_VERSION = 'Schema Version',
    IWA_VERSION = 'IWA Version',
    SCHEMA_TOOL = 'Tool',
    SCHEMA_TOOL_ID = 'Tool Id',
    ENUM_NAME = 'Enum Name',
    ENUM_IPFS = 'Loaded to IPFS',
    ENUM_VALUE = 'Value',
    SHARED_ENUM_SHEET = 'Enums',
    IWA_PROPERTIES_SHEET = 'IWA Properties',
    README_SHEET = 'README',
    DEFAULT = 'Default Value',
    SUGGEST = 'Suggest Value',
    REPEATABLE_LINKS = 'Repeatable Links',
    ADVISORY_TEXT = 'Advisory Text',
    READ_ONLY_DEFAULT = 'Read-only Default',
}

/**
 * Old column label to current label. Import accepts both, export writes the current one.
 * Register a renamed column here.
 */
export const LEGACY_FIELD_HEADERS: ReadonlyMap<string, Dictionary> = new Map([
    ['Field Type', Dictionary.FIELD_TYPE],
    ['Question', Dictionary.QUESTION],
    ['Answer', Dictionary.ANSWER],
    ['Default', Dictionary.DEFAULT],
    ['Suggest', Dictionary.SUGGEST],
]);

/** Same for the schema header block. */
export const LEGACY_SCHEMA_HEADERS: ReadonlyMap<string, Dictionary> = new Map([
    ['Description', Dictionary.SCHEMA_DESCRIPTION],
]);

/** Current or legacy label to current label, null if not a field column. */
export function resolveFieldHeader(label: string): Dictionary | null {
    if (LEGACY_FIELD_HEADERS.has(label)) {
        return LEGACY_FIELD_HEADERS.get(label);
    }
    return Object.values(Dictionary).includes(label as Dictionary) ? label as Dictionary : null;
}

export class FieldTypes {
    public static default: IFieldTypes[] = [
        {
            name: 'Number',
            type: 'number',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => {
                const v = Number(value);
                return Number.isFinite(v) ? v : ''
            }
        },
        {
            name: 'Integer',
            type: 'integer',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => {
                const v = Number(value);
                return Number.isInteger(v) ? v : ''
            }
        },
        {
            name: 'String',
            type: 'string',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'Boolean',
            type: 'boolean',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => {
                if (typeof value === 'string') {
                    return value.toLowerCase() === 'true';
                }
                return !!value;
            }
        },
        {
            name: 'Date',
            type: 'string',
            format: 'date',
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => (value)
        },
        {
            name: 'Time',
            type: 'string',
            format: 'time',
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => (value)
        },
        {
            name: 'DateTime',
            type: 'string',
            format: 'date-time',
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => (value)
        },
        {
            name: 'Duration',
            type: 'string',
            format: 'duration',
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => (value)
        },
        {
            name: 'URL',
            type: 'string',
            format: 'url',
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'URI',
            type: 'string',
            format: 'uri',
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'Email',
            type: 'string',
            format: 'email',
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'Image',
            type: 'string',
            format: undefined,
            pattern: '^ipfs:\/\/.+',
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'File',
            type: 'string',
            format: undefined,
            pattern: '^ipfs:\/\/.+',
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: 'file',
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'Table',
            type: 'string',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: 'table',
            hidden: false,
            pars: (value: any) => value
        },
        {
            name: 'Enum',
            type: 'string',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: 'enum',
            hidden: false,
            pars: (value: any) => (value)
        },
        {
            name: 'Help Text',
            type: 'null',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => (value)
        },
        {
            name: 'GeoJSON',
            type: '#GeoJSON',
            format: undefined,
            pattern: undefined,
            isRef: true,
            unit: undefined,
            unitSystem: undefined,
            customType: 'geo',
            hidden: false,
            pars: (value: any) => (value)
        },
        {
            name: 'SentinelHUB',
            type: '#SentinelHUB',
            isRef: true,
            customType: 'sentinel',
            pars: (value: any) => value
        },
        {
            name: 'Postfix',
            type: 'number',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: '',
            unitSystem: 'postfix',
            customType: undefined,
            hidden: false,
            pars: (value: any) => {
                const v = Number(value);
                return Number.isFinite(v) ? v : ''
            }
        },
        {
            name: 'Prefix',
            type: 'number',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: '',
            unitSystem: 'prefix',
            customType: undefined,
            hidden: false,
            pars: (value: any) => {
                const v = Number(value);
                return Number.isFinite(v) ? v : ''
            }
        },
        {
            name: 'HederaAccount',
            type: 'string',
            format: undefined,
            pattern: '^\\d+\\.\\d+\\.\\d+$',
            isRef: false,
            customType: 'hederaAccount',
            unit: undefined,
            unitSystem: undefined,
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'Rich Text',
            type: 'string',
            format: undefined,
            pattern: undefined,
            isRef: false,
            customType: 'richText',
            unit: undefined,
            unitSystem: undefined,
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'Auto-Calculate',
            type: 'number',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: true,
            pars: (value: any) => (value)
        },
        {
            name: 'Pattern',
            type: 'string',
            format: undefined,
            pattern: true,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: undefined,
            hidden: false,
            pars: (value: any) => String(value)
        },
        {
            name: 'Sub-Schema',
            type: null,
            format: undefined,
            pattern: undefined,
            isRef: true,
            unit: undefined,
            unitSystem: undefined,
            customType: 'subSchema',
            hidden: false,
            pars: (value: any) => value
        },
        {
            name: 'Country',
            type: 'string',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: 'country',
            hidden: false,
            pars: (value: any) => geoCode(value, isCountry, getAllCountries())
        },
        {
            name: 'Continent',
            type: 'string',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: 'continent',
            hidden: false,
            pars: (value: any) => geoCode(value, isContinent, getAllContinents())
        },
        {
            name: 'State/Province',
            type: 'string',
            format: undefined,
            pattern: undefined,
            isRef: false,
            unit: undefined,
            unitSystem: undefined,
            customType: 'state',
            hidden: false,
            pars: (value: any) => geoText(value)
        },
    ];

    private static _equal(a: any, b: any): boolean {
        return (a === b) || (!a && !b);
    }

    private static _equalPattern(defaultType: any, field: any): boolean {
        if (defaultType === true) {
            return !!field;
        } else {
            return FieldTypes._equal(defaultType, field);
        }
    }

    public static equal(
        defaultType: IFieldTypes,
        field: IFieldTypes
    ): boolean {
        return (
            FieldTypes._equal(defaultType.type, field.type) &&
            FieldTypes._equal(defaultType.format, field.format) &&
            FieldTypes._equal(defaultType.isRef, field.isRef) &&
            FieldTypes._equal(defaultType.unitSystem, field.unitSystem) &&
            FieldTypes._equal(defaultType.customType, field.customType) &&
            // FieldTypes._equal(defaultType.hidden, field.hidden) &&
            FieldTypes._equalPattern(defaultType.pattern, field.pattern)
        )
    }

    public static isBuiltInRef(field: IFieldTypes): boolean {
        return !!field.isRef && (field.customType === 'geo' || field.customType === 'sentinel');
    }

    public static findByName(name: string): IFieldTypes {
        for (const type of FieldTypes.default) {
            if (type.name === name) {
                return type;
            }
        }
        return null;
    }

    public static findByValue(field: IFieldTypes): IFieldTypes {
        for (const defaultType of FieldTypes.default) {
            if (FieldTypes.equal(defaultType, field)) {
                return defaultType;
            }
        }
        return null;
    }
}
