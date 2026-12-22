import { Range, Workbook, Worksheet } from './models/workbook.js';
import { Dictionary, FieldTypes, IFieldTypes, resolveFieldHeader } from './models/dictionary.js';
import { xlsxToBoolean, xlsxToEntity, xlsxToFont, xlsxToPresetArray, xlsxToPresetValue, xlsxToUnit, xlsxToVisibility } from './models/value-converters.js';
import { Table } from './models/table.js';
import * as mathjs from 'mathjs';
import { XlsxSchemaConditions } from './models/schema-condition.js';
import { isAncestorType, isRelationType, ISchemaArrayDependency, IwaVersion, ModelHelper, relationParent, SchemaCategory, SchemaCondition, SchemaEntity, SchemaField, SchemaHelper } from '@guardian/interfaces';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { XlsxResult } from './models/xlsx-result.js';
import { XlsxEnum } from './models/xlsx-enum.js';
import { EnumTable, SharedEnumTable } from './models/enum-table.js';
import { XlsxSchema, XlsxTool } from './models/xlsx-schema.js';
import { XlsxExpressions } from './models/xlsx-expressions.js';
import { IFieldKey } from './interfaces/field-key.interface.js';
import { IOption } from './interfaces/option.interface.js';

interface ICondition {
    type: 'const' | 'formulae';
    value?: any;
    fieldPath?: string;
    compareValue?: any;
    op?: 'OR' | 'AND';
    items?: { fieldPath: string; compareValue: any; comparator?: 'contains' }[];
    invert?: boolean;
    comparator?: 'contains';
}

class UnsupportedReadOnlyDefaultError extends Error {}

export class XlsxToJson {
    // Sub-schema display name, kept off field.property so it doesn't collide with the IWA property path.
    private static readonly subSchemaNames = new WeakMap<SchemaField, string>();

    public static async parse(buffer: Buffer, options?: IOption): Promise<XlsxResult> {
        const preview = options?.preview === true;
        const xlsxResult = new XlsxResult();
        try {
            const workbook = new Workbook();
            await workbook.read(buffer as any);
            const worksheets = workbook.getWorksheets();
            const propertyCache = new Map<string, Set<string> | null>();

            // Pass 0: shared enum tab
            for (const worksheet of worksheets) {
                if (worksheet.name === Dictionary.SHARED_ENUM_SHEET) {
                    if (XlsxToJson.isSharedEnumSheet(worksheet)) {
                        const enums = await XlsxToJson.readSharedEnumSheet(worksheet, xlsxResult, preview);
                        for (const item of enums) {
                            xlsxResult.addEnum(item);
                        }
                    } else {
                        XlsxToJson.validateSharedEnumHeaders(worksheet, xlsxResult);
                    }
                }
            }

            // Pass 1: per-tab enum sheets (backward compatibility)
            for (const worksheet of worksheets) {
                if (XlsxToJson.isEnum(worksheet)) {
                    const item = await XlsxToJson.readEnumSheet(worksheet, xlsxResult);
                    if (item) {
                        xlsxResult.addEnum(item);
                        const loaded = await item.upload(preview);
                        if (!loaded) {
                            xlsxResult.addError({
                                type: 'error',
                                text: `Failed to upload enum "${worksheet.name}".`,
                                message: `Failed to upload enum "${worksheet.name}". `
                                    + `Check your IPFS configuration, or set "Loaded to IPFS" to "No" in the header of the "${worksheet.name}" enum sheet.`,
                                worksheet: worksheet.name
                            }, null);
                        }
                    }
                }
            }

            // Pass 2: schema sheets
            for (const worksheet of worksheets) {
                if (XlsxToJson.isSchema(worksheet)) {
                    const schema = await XlsxToJson.readSchemaSheet(worksheet, xlsxResult, propertyCache);
                    if (schema) {
                        if (schema.category === SchemaCategory.TOOL) {
                            xlsxResult.addTool(worksheet, schema as XlsxTool);
                        } else {
                            xlsxResult.addSchema(worksheet, schema as XlsxSchema);
                        }
                    }
                }
            }

            return xlsxResult;
        } catch (error) {
            if (error instanceof UnsupportedReadOnlyDefaultError && !preview) {
                throw error;
            }
            xlsxResult.addError({
                type: 'error',
                text: error instanceof UnsupportedReadOnlyDefaultError ? error.message : 'Failed to parse file.',
                message: error?.toString()
            }, null);
            xlsxResult.clear();
            return xlsxResult;
        }
    }

    /**
     * Resolve the Enums-tab columns by matching header text on the header row.
     * Returns null if any of the three required headers is missing.
     */
    private static resolveSharedEnumColumns(
        worksheet: Worksheet
    ): { name: number; ipfs: number; value: number } | null {
        const range = worksheet.getRange();
        let name: number | undefined;
        let ipfs: number | undefined;
        let value: number | undefined;
        for (let col = range.s.c; col < range.e.c; col++) {
            const header = worksheet.getValue<string>(col, SharedEnumTable.HEADER_ROW);
            if (header === Dictionary.ENUM_NAME) { name = col; }
            else if (header === Dictionary.ENUM_IPFS) { ipfs = col; }
            else if (header === Dictionary.ENUM_VALUE) { value = col; }
        }
        if (name === undefined || ipfs === undefined || value === undefined) {
            return null;
        }
        return { name, ipfs, value };
    }

    private static isSharedEnumSheet(worksheet: Worksheet): boolean {
        return XlsxToJson.resolveSharedEnumColumns(worksheet) !== null;
    }

    private static validateSharedEnumHeaders(worksheet: Worksheet, xlsxResult: XlsxResult): void {
        if (XlsxToJson.resolveSharedEnumColumns(worksheet)) {
            return;
        }
        const range = worksheet.getRange();
        const present = new Set<string>();
        for (let col = range.s.c; col < range.e.c; col++) {
            present.add(worksheet.getValue<string>(col, SharedEnumTable.HEADER_ROW));
        }
        const missing = [Dictionary.ENUM_NAME, Dictionary.ENUM_IPFS, Dictionary.ENUM_VALUE]
            .filter(header => !present.has(header));
        const text = `"${Dictionary.SHARED_ENUM_SHEET}" sheet is missing required header(s): ${missing.map(h => `"${h}"`).join(', ')}.`;
        xlsxResult.addError({
            type: 'error',
            text,
            message: text,
            worksheet: worksheet.name,
            row: SharedEnumTable.HEADER_ROW
        }, null);
    }

    private static isEnum(worksheet: Worksheet): boolean {
        if (worksheet.name === Dictionary.SHARED_ENUM_SHEET) {
            return false;
        }
        if (worksheet.name === Dictionary.README_SHEET) {
            return false;
        }
        if (worksheet.name === Dictionary.IWA_PROPERTIES_SHEET) {
            return false;
        }
        return !XlsxToJson.isSchema(worksheet);
    }

    private static isSchema(worksheet: Worksheet): boolean {
        const range = worksheet.getRange();
        const startCol = range.s.c;
        const startRow = range.s.r;
        const endCol = Math.min(range.e.c, startCol + 10);
        const endRow = Math.min(range.e.r, startRow + 10);
        for (let r = startRow; r < endRow; r++) {
            const headers = new Set<Dictionary | null>();
            for (let c = startCol; c < endCol; c++) {
                headers.add(resolveFieldHeader(worksheet.getValue<string>(c, r)));
            }
            if (headers.has(Dictionary.FIELD_TYPE) && headers.has(Dictionary.REQUIRED_FIELD)) {
                return true;
            }
        }
        return false;
    }

    private static async readEnumSheet(
        worksheet: Worksheet,
        xlsxResult: XlsxResult
    ): Promise<XlsxEnum | null> {
        const _enum = new XlsxEnum(worksheet);
        const range = worksheet.getRange();
        const table = new EnumTable(range.s);

        const startCol = range.s.c;
        const startRow = range.s.r;
        const endCol = range.e.c;

        let row = startRow;
        for (; row < range.e.r; row++) {
            const title = worksheet.getValue<string>(startCol, row);
            if (table.isHeader(title)) {
                table.setRow(title, row);
            } else {
                break;
            }
        }
        table.setEnd(endCol, row);

        if (table.getRow(Dictionary.ENUM_IPFS) !== -1) {
            _enum.setIPFS(xlsxToBoolean(worksheet.getValue<string>(startCol + 1, table.getRow(Dictionary.ENUM_IPFS))));
        }

        row = table.end.r;
        const items: Set<string> = new Set<string>();
        for (; row < range.e.r; row++) {
            const item = worksheet.getValue<string>(startCol, row);
            if (item) {
                if (items.has(item)) {
                    xlsxResult.addError({
                        type: 'warning',
                        text: 'Duplicate value.',
                        message: `Duplicate enum value at row ${row}. Each value in an enum list must be unique — remove or rename the repeated entry.`,
                        worksheet: worksheet.name,
                        row
                    }, null);
                } else {
                    items.add(item);
                }
            }
        }
        _enum.setData(Array.from(items));
        return _enum;
    }

    private static async readSharedEnumSheet(
        worksheet: Worksheet,
        xlsxResult: XlsxResult,
        preview: boolean
    ): Promise<XlsxEnum[]> {
        const result: XlsxEnum[] = [];
        const range = worksheet.getRange();
        const endRow = range.e.r;

        const cols = XlsxToJson.resolveSharedEnumColumns(worksheet);
        if (!cols) {
            return result;
        }

        let currentName: string = null;
        let currentIpfs: boolean = false;
        let currentItems: string[] = [];
        let currentItemsSet: Set<string> = new Set();
        let groupStartRow: number = SharedEnumTable.FIRST_DATA_ROW;
        const seenNames = new Set<string>();

        const flushGroup = async (
            enumName: string,
            ipfs: boolean,
            items: string[],
            startRow: number,
            nextRow: number
        ): Promise<void> => {
            if (!enumName) {
                return;
            }
            if (seenNames.has(enumName)) {
                xlsxResult.addError({
                    type: 'warning',
                    text: `Duplicate enum name "${enumName}" in the "${Dictionary.SHARED_ENUM_SHEET}" tab. The first definition is used; this one is ignored.`,
                    message: `Duplicate enum name "${enumName}" in the "${Dictionary.SHARED_ENUM_SHEET}" tab. The first definition is used; this one is ignored.`,
                    worksheet: worksheet.name,
                    row: startRow
                }, null);
                return;
            }
            seenNames.add(enumName);
            const _enum = new XlsxEnum(worksheet);
            _enum.setEnumName(enumName);
            _enum.setIPFS(ipfs);
            _enum.setData([...items]);
            _enum.setRange(Range.fromRows(startRow, nextRow - 1, cols.value));

            const loaded = await _enum.upload(preview);
            if (!loaded) {
                xlsxResult.addError({
                    type: 'error',
                    text: `Failed to upload enum "${enumName}".`,
                    message: `Failed to upload enum "${enumName}. `
                        + `Check your IPFS configuration, or set "Loaded to IPFS" to "No" for this entry in the "${Dictionary.SHARED_ENUM_SHEET}" tab.`,
                    worksheet: worksheet.name
                }, null);
                return;
            }
            result.push(_enum);
        };

        for (let row = SharedEnumTable.FIRST_DATA_ROW; row < endRow; row++) {
            const enumName = worksheet.getValue<string>(cols.name,  row);
            const ipfsRaw  = worksheet.getValue<string>(cols.ipfs,  row);
            const value    = worksheet.getValue<string>(cols.value, row);

            if (!enumName && !value) {
                continue;
            }

            if (enumName) {
                await flushGroup(currentName, currentIpfs, currentItems, groupStartRow, row);
                currentName   = enumName;
                currentIpfs   = xlsxToBoolean(ipfsRaw);
                currentItems  = [];
                currentItemsSet   = new Set();
                groupStartRow = row;
            }

            if (value) {
                if (currentItemsSet.has(value)) {
                    xlsxResult.addError({
                        type: 'warning',
                        text: 'Duplicate value.',
                        message: `Duplicate enum value "${value}" at row ${row}. Each value in an enum list must be unique — remove or rename the repeated entry.`,
                        worksheet: worksheet.name,
                        row
                    }, null);
                } else {
                    currentItemsSet.add(value);
                    currentItems.push(value);
                }
            }
        }
        await flushGroup(currentName, currentIpfs, currentItems, groupStartRow, endRow);

        return result;
    }

    private static async readSchemaSheet(
        worksheet: Worksheet,
        xlsxResult: XlsxResult,
        propertyCache: Map<string, Set<string> | null> = new Map()
    ): Promise<XlsxSchema | XlsxTool> {
        const schema: XlsxSchema = new XlsxSchema(worksheet);
        try {
            const range = worksheet.getRange();
            const table = new Table(range.s);

            const startCol = range.s.c;
            const endCol = range.e.c;
            const startRow = range.s.r;

            let row = startRow;

            for (; row < range.e.r; row++) {
                const title = worksheet.getValue<string>(startCol, row);
                if (row === startRow && table.isName(title)) {
                    table.setRow(Dictionary.SCHEMA_NAME, row);
                }
                if (table.isSchemaHeader(title)) {
                    table.setRow(title, row);
                } else if (table.isFieldHeader(title)) {
                    break;
                }
            }

            for (let col = startCol; col < endCol; col++) {
                const value = worksheet.getValue<string>(col, row);
                if (table.isFieldHeader(value)) {
                    table.setCol(value, col);
                }
            }

            const errorHeader = table.getErrorHeader();
            if (errorHeader) {
                xlsxResult.addError({
                    type: 'error',
                    text: `Invalid headers. Header "${errorHeader.title}" not set.`,
                    message: `Sheet "${worksheet.name}" is missing required column header "${errorHeader.title}". `
                        + `Ensure the header row contains all required columns matching the template exactly.`,
                    worksheet: worksheet.name
                }, schema);
                return schema;
            }

            table.setEnd(endCol, row);

            if (table.getRow(Dictionary.SCHEMA_NAME) !== -1) {
                const nameRow = table.getRow(Dictionary.SCHEMA_NAME);

                schema.name = worksheet.getValue<string>(startCol, table.getRow(Dictionary.SCHEMA_NAME));

                const normalizedName = schema.name?.trim();
                if (!normalizedName) {
                    xlsxResult.addError({
                        type: 'error',
                        text: 'Schema name is empty.',
                        message: `Schema name is empty on sheet "${worksheet.name}". Enter the schema name in the first cell of row 1.`,
                        worksheet: worksheet.name,
                        cell: worksheet.getPath(startCol, nameRow),
                        row: nameRow,
                        col: startCol,
                    }, schema);

                    schema.name = worksheet.name
                }
            }

            if (table.getRow(Dictionary.SCHEMA_DESCRIPTION) !== -1) {
                schema.description = worksheet.getValue<string>(startCol + 1, table.getRow(Dictionary.SCHEMA_DESCRIPTION));
            }
            if (table.getRow(Dictionary.SCHEMA_TYPE) !== -1) {
                schema.entity = xlsxToEntity(worksheet.getValue<string>(startCol + 1, table.getRow(Dictionary.SCHEMA_TYPE)));
            }
            if (table.getRow(Dictionary.SCHEMA_VERSION) !== -1) {
                const versionCell = worksheet.getValue<string | number>(startCol + 1, table.getRow(Dictionary.SCHEMA_VERSION));
                const rawVersion = versionCell === null || versionCell === undefined ? '' : String(versionCell).trim();
                if (rawVersion) {
                    if (ModelHelper.checkVersionFormat(rawVersion)) {
                        schema.schema.version = rawVersion;
                    } else {
                        xlsxResult.addError({
                            type: 'warning',
                            text: `Invalid Version "${rawVersion}".`,
                            message: `Sheet "${worksheet.name}" has a "${Dictionary.SCHEMA_VERSION}" value of "${rawVersion}", which is not a valid version. `
                                + `Expected digits separated by dots, e.g. 1.0.0. The existing schema version will be kept.`,
                            worksheet: worksheet.name,
                            row: table.getRow(Dictionary.SCHEMA_VERSION),
                        }, schema);
                    }
                }
            }

            if (table.getRow(Dictionary.IWA_VERSION) !== -1) {
                const rawVersion = worksheet.getValue<string>(startCol + 1, table.getRow(Dictionary.IWA_VERSION));
                const parsedVersion = XlsxToJson.parseIwaVersion(rawVersion);
                if (parsedVersion) {
                    schema.iwaVersion = parsedVersion;
                } else {
                    // No valid tag falls back to v1, not the current create-default.
                    schema.iwaVersion = IwaVersion.V1;
                    if (rawVersion) {
                        xlsxResult.addError({
                            type: 'warning',
                            text: `Unrecognized IWA Version "${rawVersion}".`,
                            message: `Sheet "${worksheet.name}" has an "IWA Version" value of "${rawVersion}", which is not recognized. `
                                + `Expected one of: V1, V3, 1.0.0, 3.0.0. The schema will be treated as IWA v1.`,
                            worksheet: worksheet.name,
                            row: table.getRow(Dictionary.IWA_VERSION),
                        }, schema);
                    }
                }
            } else {
                schema.iwaVersion = IwaVersion.V1;
            }

            let toolName: string;
            let messageId: string;
            if (table.getRow(Dictionary.SCHEMA_TOOL) !== -1) {
                toolName = worksheet.getValue<string>(startCol + 1, table.getRow(Dictionary.SCHEMA_TOOL));
            }
            if (table.getRow(Dictionary.SCHEMA_TOOL_ID) !== -1) {
                messageId = worksheet.getValue<string>(startCol + 1, table.getRow(Dictionary.SCHEMA_TOOL_ID));
            }
            if (toolName || messageId) {
                return new XlsxTool(worksheet, schema.name, messageId);
            }

            row = table.end.r + 1;
            const fields: SchemaField[] = [];
            const allFields = new Map<string, SchemaField>();
            const fieldPaths = new Map<string, string[]>();

            let parents: SchemaField[] = [];
            for (; row < range.e.r; row++) {
                const groupIndex = worksheet.getRow(row).getOutline();
                const field: SchemaField = XlsxToJson.readField(
                    worksheet,
                    table,
                    row,
                    xlsxResult,
                    schema.entity,
                    groupIndex > 0
                );
                if (field) {
                    allFields.set(field.title, field);
                    parents = parents.slice(0, groupIndex);
                    parents[groupIndex] = field;
                    fieldPaths.set(field.title, parents.slice(0, groupIndex + 1).map(p => p.name));
                    if (groupIndex === 0) {
                        XlsxToJson.addFieldByName(worksheet, table, row, xlsxResult, fields, field);
                    } else {
                        const parent = parents[groupIndex - 1];
                        if (parent) {
                            if (!parent.fields) {
                                parent.fields = [];
                            }
                            XlsxToJson.addFieldByName(worksheet, table, row, xlsxResult, parent.fields, field);
                        }
                    }
                }
            }

            XlsxToJson.resolveGeoDependencies(worksheet, table, fields, xlsxResult);

            // Create schemas for inline sub-schema fields
            const seenSchemaNames = new Map<string, SchemaField[]>();
            const inlineSchemas = new Map<string, XlsxSchema>();
            const createInlineSchemas = (schemaFields: SchemaField[]) => {
                for (const field of schemaFields) {
                    if (field.isRef && field.customType === 'subSchema') {
                        const name = XlsxToJson.subSchemaNames.get(field) || field.description;
                        const childFields = field.fields || [];
                        if (seenSchemaNames.has(name)) {
                            const existing = seenSchemaNames.get(name);
                            if (!XlsxToJson.inlineFieldsMatch(existing, childFields)) {
                                xlsxResult.addError({
                                    type: 'warning',
                                    text: `Sub-schema "${name}" is defined more than once with different fields. The first definition will be used.`,
                                    message: `Sub-schema "${name}" on sheet "${worksheet.name}" has conflicting field definitions across its occurrences. `
                                        + `Ensure every use of this sub-schema has the same fields, or rename one of them to distinguish them.`,
                                    worksheet: worksheet.name,
                                }, null);
                            }
                        } else {
                            seenSchemaNames.set(name, [...childFields]);
                            const syntheticSchema = new XlsxSchema(worksheet);
                            syntheticSchema.name = name;
                            syntheticSchema.update(childFields, [], new XlsxExpressions());
                            xlsxResult.addInlineSchema(syntheticSchema, worksheet.name);
                            inlineSchemas.set(name, syntheticSchema);
                            if (childFields.length) {
                                createInlineSchemas(childFields);
                            }
                        }
                    }
                }
            };
            createInlineSchemas(fields);

            await XlsxToJson.validateIwaProperties(worksheet, fields, schema.iwaVersion, propertyCache, xlsxResult);

            row = table.end.r + 1;
            const conditionCache: XlsxSchemaConditions[] = [];
            for (; row < range.e.r; row++) {
                const condition = XlsxToJson.readCondition(
                    worksheet,
                    table,
                    fields,
                    allFields,
                    fieldPaths,
                    conditionCache,
                    row,
                    xlsxResult
                );
                if (condition) {
                    conditionCache.push(condition);
                }
            }
            const arrayDependencies = XlsxToJson.readArrayDependencies(
                worksheet,
                table,
                allFields,
                fieldPaths,
                xlsxResult
            );
            row = table.end.r + 1;
            const expressions: XlsxExpressions = new XlsxExpressions();
            for (; row < range.e.r; row++) {
                XlsxToJson.readExpression(
                    worksheet,
                    table,
                    allFields,
                    expressions,
                    row,
                    xlsxResult
                );
            }

            if (schema.entity === SchemaEntity.VC || schema.entity === SchemaEntity.EVC) {
                fields.push({
                    name: 'policyId',
                    title: 'Policy Id',
                    description: 'Policy Id',
                    required: true,
                    isArray: false,
                    isRef: false,
                    type: 'string',
                    format: undefined,
                    pattern: undefined,
                    unit: undefined,
                    unitSystem: undefined,
                    customType: undefined,
                    readOnly: true,
                    isPrivate: undefined,
                    property: undefined,
                    isUpdatable: false,
                });
                fields.push({
                    name: 'ref',
                    title: 'Relationships',
                    description: 'Relationships',
                    required: false,
                    isArray: false,
                    isRef: false,
                    type: 'string',
                    format: undefined,
                    pattern: undefined,
                    unit: undefined,
                    unitSystem: undefined,
                    customType: undefined,
                    readOnly: true,
                    isPrivate: undefined,
                    property: undefined,
                    isUpdatable: false,
                });
                fields.push({
                    name: 'guardianVersion',
                    title: 'Guardian Version',
                    description: 'Guardian Version',
                    required: true,
                    isArray: false,
                    isRef: false,
                    type: 'string',
                    format: undefined,
                    pattern: undefined,
                    unit: undefined,
                    unitSystem: undefined,
                    customType: undefined,
                    readOnly: true,
                    isPrivate: undefined,
                    property: undefined,
                    isUpdatable: false,
                });
            }
            const allConditions = conditionCache.map(c => c.toJson());
            XlsxToJson.markRepeatableConditions(allConditions, fields, arrayDependencies);
            const conditions = XlsxToJson.moveInlineConditions(
                allConditions,
                fields,
                inlineSchemas
            );
            schema.schema.arrayDependencies = arrayDependencies;
            schema.update(fields, conditions, expressions);
            return schema;
        } catch (error) {
            if (error instanceof UnsupportedReadOnlyDefaultError) {
                throw error;
            }
            xlsxResult.addError({
                type: 'error',
                text: 'Failed to parse sheet.',
                message: error?.toString(),
                worksheet: worksheet.name
            }, schema);
            return schema;
        }
    }

    private static readonly NON_UPDATABLE_TYPES = new Set(['Help Text', 'Prefix', 'Postfix', 'Sub-Schema']);

    /**
     * Applies the schema editor rules to field flags:
     * auto calculated fields are single valued, Updatable is not available for display-only
     * and sub-schema types, Private only for top-level fields of an Encrypted VC schema.
     */
    private static readFieldFlags(
        worksheet: Worksheet,
        table: Table,
        field: SchemaField,
        fieldType: IFieldTypes | null,
        row: number,
        xlsxResult: XlsxResult,
        entity: SchemaEntity | undefined,
        nested: boolean
    ): void {
        const ignored = (header: Dictionary, reason: string) => {
            xlsxResult.addError({
                type: 'warning',
                text: `"${header}" is not available here and is ignored.`,
                message: `Sheet "${worksheet.name}", row ${row}: "${header}" is ignored because ${reason}.`,
                worksheet: worksheet.name,
                cell: worksheet.getPath(table.getCol(header), row),
                row,
                col: table.getCol(header)
            }, field);
        };

        const autocalculated = field.autocalculate || fieldType?.name === 'Auto-Calculate';
        if (autocalculated && field.isArray) {
            field.isArray = false;
            ignored(Dictionary.ALLOW_MULTIPLE_ANSWERS, 'an auto calculated field holds a single value');
        }

        if (table.hasCol(Dictionary.UPDATABLE)) {
            const updatable = xlsxToBoolean(worksheet.getValue<string>(table.getCol(Dictionary.UPDATABLE), row));
            const unsupported = fieldType
                ? XlsxToJson.NON_UPDATABLE_TYPES.has(fieldType.name)
                : !!field.isRef;
            if (updatable && unsupported) {
                ignored(Dictionary.UPDATABLE, 'the field type cannot be updated');
            } else {
                field.isUpdatable = updatable;
            }
        }

        if (table.hasCol(Dictionary.PRIVATE)) {
            const isPrivate = xlsxToBoolean(worksheet.getValue<string>(table.getCol(Dictionary.PRIVATE), row));
            if (entity !== SchemaEntity.EVC) {
                if (isPrivate) {
                    ignored(Dictionary.PRIVATE, 'the schema type is not "Encrypted Verifiable Credential"');
                }
            } else if (nested) {
                if (isPrivate) {
                    ignored(Dictionary.PRIVATE, 'it is only available for top-level fields');
                }
            } else {
                field.isPrivate = isPrivate;
            }
        }
    }

    private static readField(
        worksheet: Worksheet,
        table: Table,
        row: number,
        xlsxResult: XlsxResult,
        entity?: SchemaEntity,
        nested: boolean = false
    ): SchemaField {
        if (worksheet.empty(table.start.c, table.end.c, row)) {
            return null;
        }
        const field: SchemaField = {
            name: '',
            description: '',
            required: false,
            isArray: false,
            readOnly: false,
            hidden: false,
            type: null,
            format: null,
            pattern: null,
            unit: null,
            unitSystem: null,
            customType: null,
            property: null,
            isRef: null,
            order: row,
            isUpdatable: false,
        };
        try {
            const key = XlsxToJson.getFieldKey(worksheet, table, row);
            XlsxToJson.validateFieldKey(worksheet, table, row, key.name, xlsxResult);
            const type = worksheet.getValue<string>(table.getCol(Dictionary.FIELD_TYPE), row);
            const description = worksheet.getValue<string>(table.getCol(Dictionary.QUESTION), row);
            const required = xlsxToBoolean(worksheet.getValue<string>(table.getCol(Dictionary.REQUIRED_FIELD), row));
            const isArray = xlsxToBoolean(worksheet.getValue<string>(table.getCol(Dictionary.ALLOW_MULTIPLE_ANSWERS), row));
            const visibility = xlsxToVisibility(worksheet.getValue<string>(table.getCol(Dictionary.VISIBILITY), row));

            field.name = key.name;
            field.title = key.path;
            field.description = description;
            field.required = required;
            field.isArray = isArray;
            field.hidden = visibility === 'Hidden';
            field.autocalculate = visibility === 'Auto';

            if (table.hasCol(Dictionary.IWA_PROPERTY)) {
                const rawProperty = worksheet.getValue<string>(table.getCol(Dictionary.IWA_PROPERTY), row);
                const trimmedProperty = rawProperty === undefined || rawProperty === null
                    ? ''
                    : String(rawProperty).trim();
                field.property = trimmedProperty || null;
            }

            let typeError = false;
            const fieldType = FieldTypes.findByName(type);
            if (fieldType) {
                field.type = fieldType?.type;
                field.format = fieldType?.format;
                field.pattern = fieldType?.pattern;
                field.unit = fieldType?.unit;
                field.unitSystem = fieldType?.unitSystem;
                field.customType = fieldType?.customType;
                field.hidden = field.hidden || fieldType?.hidden;
                field.isRef = fieldType?.isRef;
                XlsxToJson.readFieldParams(
                    worksheet,
                    table,
                    field,
                    fieldType,
                    row,
                    xlsxResult
                );
            } else if (type) {
                const hyperlink = worksheet
                    .getCell(table.getCol(Dictionary.FIELD_TYPE), row)
                    .getLink();
                field.type = xlsxResult.addLink(type, hyperlink);
                field.isRef = true;
            } else {
                typeError = true;
                xlsxResult.addError({
                    type: 'error',
                    text: `Unknown field type (cell is empty).`,
                    message: `Field Type cell is empty. `
                        + `Supported types: Number, Integer, String, Boolean, Date, Time, DateTime, Duration, `
                        + `URL, URI, Email, Image, File, Table, Pattern, Help Text, GeoJSON, HederaAccount, `
                        + `Rich Text, Prefix, Postfix, Auto-Calculate, Enum, Sub-Schema, `
                        + `Country, Continent, State/Province.`,
                    worksheet: worksheet.name,
                    cell: worksheet.getPath(table.getCol(Dictionary.FIELD_TYPE), row),
                    row,
                    col: table.getCol(Dictionary.FIELD_TYPE),
                }, field);
            }

            XlsxToJson.readFieldFlags(worksheet, table, field, fieldType, row, xlsxResult, entity, nested);

            if (table.hasCol(Dictionary.ADVISORY_TEXT)
                && type !== 'Auto-Calculate' && SchemaHelper.supportsAdvisoryText(field)) {
                const advisoryText = worksheet.getCell(table.getCol(Dictionary.ADVISORY_TEXT), row).getValue<string>();
                if (typeof advisoryText === 'string' && advisoryText.trim()) {
                    field.advisoryText = advisoryText.trim();
                }
            }

            if (!typeError && !XlsxToJson.isAutoCalculate(type, field)) {
                let parseType = (val: any) => val;
                if (fieldType) {
                    parseType = fieldType.pars.bind(fieldType);
                }

                const exampleValue = worksheet
                    .getCell(table.getCol(Dictionary.ANSWER), row)
                    .getValue<any>();
                const example = field.isArray && !field.isRef
                    ? xlsxToPresetArray(field, exampleValue)?.map(parseType)
                    : parseType(xlsxToPresetValue(field, exampleValue))
                field.examples = example ? [example] : null;
                XlsxToJson.checkGeoPreset(
                    worksheet, table, field, Dictionary.ANSWER, exampleValue, example, row, xlsxResult
                );

                if (table.hasCol(Dictionary.DEFAULT)) {
                    const lockCol = table.getCol(Dictionary.READ_ONLY_DEFAULT);
                    const readOnlyDefault = table.hasCol(Dictionary.READ_ONLY_DEFAULT)
                        && !SchemaHelper.isDefaultReadOnlySystemField(field)
                        && xlsxToBoolean(worksheet.getValue<string>(lockCol, row));
                    const defaultCell = worksheet.getCell(table.getCol(Dictionary.DEFAULT), row);
                    const defaultValue = readOnlyDefault ? defaultCell.getValue<any>(true) : defaultCell.getValue<any>();
                    field.default = field.isArray && !field.isRef
                        ? xlsxToPresetArray(field, defaultValue)?.map(parseType)
                        : parseType(xlsxToPresetValue(field, defaultValue));
                    XlsxToJson.checkGeoPreset(
                        worksheet, table, field, Dictionary.DEFAULT, defaultValue, field.default, row, xlsxResult
                    );
                    if (readOnlyDefault) {
                        const hasDefault = SchemaHelper.hasVisibleDefault({ default: defaultValue });
                        if (hasDefault && (SchemaHelper.isUnsupportedDefaultReadOnlyType(field)
                            || (field.isRef && SchemaHelper.hasVisibleDefault(field)))) {
                            throw new UnsupportedReadOnlyDefaultError(
                                `Field "${field.name}": Read-only Default is not supported for this field type.`
                            );
                        }
                        const parsed = field.default;
                        if (hasDefault && (field.type === 'number' || field.type === 'integer')
                            && (Array.isArray(parsed) ? parsed.some(value => value === '') : parsed === '')) {
                            throw new UnsupportedReadOnlyDefaultError(
                                `Field "${field.name}": the Read-only Default does not match the field's format.`
                            );
                        }
                        if (hasDefault && SchemaHelper.isDefaultReadOnly({ ...field, defaultReadOnly: true })) {
                            field.defaultReadOnly = true;
                        } else {
                            const message = 'Read-only Default is ignored without a saved Default or for an unsupported field type.';
                            xlsxResult.addError({ type: 'warning', text: message, message,
                                worksheet: worksheet.name, row, col: lockCol, cell: worksheet.getPath(lockCol, row) }, field);
                        }
                    }
                }

                if (table.hasCol(Dictionary.SUGGEST)) {
                    const suggest = worksheet
                        .getCell(table.getCol(Dictionary.SUGGEST), row)
                        .getValue<any>();
                    field.suggest = field.isArray && !field.isRef
                        ? xlsxToPresetArray(field, suggest)?.map(parseType)
                        : parseType(xlsxToPresetValue(field, suggest));
                    XlsxToJson.checkGeoPreset(
                        worksheet, table, field, Dictionary.SUGGEST, suggest, field.suggest, row, xlsxResult
                    );
                }
            }

            return field;
        } catch (error) {
            if (error instanceof UnsupportedReadOnlyDefaultError) {
                throw error;
            }
            xlsxResult.addError({
                type: 'error',
                text: 'Failed to parse field.',
                message: `Failed to parse field at row ${row} on sheet "${worksheet.name}": ${error?.toString()}`,
                worksheet: worksheet.name,
                row
            }, field);
            return null;
        }
    }

    // Accepts 'V1'/'V3' (case-insensitive) or '1.0.0'/'3.0.0'; null if blank or unrecognized.
    private static parseIwaVersion(raw: any): IwaVersion | null {
        const text = raw === undefined || raw === null ? '' : String(raw).trim().toLowerCase();
        if (text === 'v1' || text === IwaVersion.V1) {
            return IwaVersion.V1;
        }
        if (text === 'v3' || text === IwaVersion.V3) {
            return IwaVersion.V3;
        }
        return null;
    }

    private static hasAnyProperty(fields: SchemaField[]): boolean {
        for (const field of fields) {
            if (field.property) {
                return true;
            }
            if (Array.isArray(field.fields) && field.fields.length && XlsxToJson.hasAnyProperty(field.fields)) {
                return true;
            }
        }
        return false;
    }

    // Null means "couldn't check" (e.g. DB unavailable) - callers must skip validation, not warn.
    private static async loadKnownPolicyProperties(iwaVersion: string): Promise<Set<string> | null> {
        try {
            const properties = await DatabaseServer.getPolicyProperties(iwaVersion);
            return new Set(properties.map((property) => property.title));
        } catch (error) {
            return null;
        }
    }

    /** @internal Called from unit tests. Renaming breaks them at run time, not at compile time. */
    private static checkFieldProperties(
        worksheet: Worksheet,
        fields: SchemaField[],
        known: Set<string>,
        iwaVersion: string,
        xlsxResult: XlsxResult
    ): void {
        for (const field of fields) {
            if (field.property && !known.has(field.property)) {
                xlsxResult.addError({
                    type: 'warning',
                    text: `Unknown IWA property "${field.property}".`,
                    message: `Field "${field.description}" on sheet "${worksheet.name}" references IWA property "${field.property}", `
                        + `which is not in the IWA ${iwaVersion === IwaVersion.V3 ? 'v3' : 'v1'} property list. `
                        + `The value is kept as entered.`,
                    worksheet: worksheet.name,
                    row: field.order,
                }, field);
            }
            if (Array.isArray(field.fields) && field.fields.length) {
                XlsxToJson.checkFieldProperties(worksheet, field.fields, known, iwaVersion, xlsxResult);
            }
        }
    }

    // Skips the database lookup when the sheet has no IWA Property values at all.
    private static async validateIwaProperties(
        worksheet: Worksheet,
        fields: SchemaField[],
        iwaVersion: string,
        propertyCache: Map<string, Set<string> | null>,
        xlsxResult: XlsxResult
    ): Promise<void> {
        if (!XlsxToJson.hasAnyProperty(fields)) {
            return;
        }
        let known = propertyCache.get(iwaVersion);
        if (known === undefined) {
            known = await XlsxToJson.loadKnownPolicyProperties(iwaVersion);
            propertyCache.set(iwaVersion, known);
        }
        if (known === null) {
            return;
        }
        XlsxToJson.checkFieldProperties(worksheet, fields, known, iwaVersion, xlsxResult);
    }

    private static checkGeoPreset(
        worksheet: Worksheet,
        table: Table,
        field: SchemaField,
        column: Dictionary,
        raw: any,
        parsed: any,
        row: number,
        xlsxResult: XlsxResult
    ): void {
        if (!isRelationType('geo', field.customType)) {
            return;
        }
        const text = raw === undefined || raw === null ? '' : String(raw).trim();
        if (!text || parsed) {
            return;
        }
        xlsxResult.addError({
            type: 'warning',
            text: `"${text}" is not a recognized ${field.customType}.`,
            message: `The "${column}" cell of field "${field.description}" contains "${text}", `
                + `which does not match any ${field.customType} in the dataset. `
                + `The field will be imported without that value.`,
            worksheet: worksheet.name,
            cell: worksheet.getPath(table.getCol(column), row),
            row,
            col: table.getCol(column)
        }, field);
    }

    private static findGeoParent(
        level: SchemaField[],
        child: SchemaField,
        reference: string
    ): SchemaField {
        const wanted = reference.trim().toLowerCase();
        for (const candidate of level) {
            if (candidate === child) {
                continue;
            }
            const key = (candidate.name || '').trim().toLowerCase();
            const description = (candidate.description || '').trim().toLowerCase();
            if (key === wanted || description === wanted) {
                return candidate;
            }
        }
        return null;
    }

    private static findGeoParentByKey(
        level: SchemaField[],
        child: SchemaField
    ): SchemaField {
        if (!child.dependency || !child.dependency.on) {
            return null;
        }
        for (const candidate of level) {
            if (candidate !== child && candidate.name === child.dependency.on) {
                return candidate;
            }
        }
        return null;
    }

    private static hasGeoCycle(level: SchemaField[], child: SchemaField): boolean {
        const seen = new Set<SchemaField>();
        let current: SchemaField = child;
        while (current) {
            if (seen.has(current)) {
                return true;
            }
            seen.add(current);
            current = XlsxToJson.findGeoParentByKey(level, current);
            if (current === child) {
                return true;
            }
        }
        return false;
    }

    /** @internal Called from unit tests. Renaming breaks them at run time, not at compile time. */
    private static resolveGeoDependencies(
        worksheet: Worksheet,
        table: Table,
        level: SchemaField[],
        xlsxResult: XlsxResult
    ): void {
        for (const field of level) {
            if (!field.dependency || !field.dependency.on) {
                continue;
            }
            if (field.dependency.kind !== 'geo') {
                continue;
            }
            if (!isRelationType('geo', field.customType)) {
                continue;
            }
            const reference = field.dependency.on;
            const parent = XlsxToJson.findGeoParent(level, field, reference);
            if (!parent) {
                field.dependency = null;
                xlsxResult.addError({
                    type: 'error',
                    text: `Field "${reference}" not found.`,
                    message: `Field "${field.description}" declares "${reference}" in the Parameter column, `
                        + `but no field with that key or description exists at the same level. `
                        + `Enter the Key of the parent geographic field, or clear the cell.`,
                    worksheet: worksheet.name,
                    cell: worksheet.getPath(table.getCol(Dictionary.PARAMETER), field.order),
                    row: field.order,
                    col: table.getCol(Dictionary.PARAMETER)
                }, field);
                continue;
            }
            if (!isAncestorType('geo', parent.customType, field.customType)) {
                const allowed = relationParent('geo', field.customType);
                field.dependency = null;
                xlsxResult.addError({
                    type: 'error',
                    text: `"${parent.description}" is not a valid parent for "${field.description}".`,
                    message: `Field "${field.description}" depends on "${parent.description}", `
                        + `but a "${field.customType}" field can only depend on `
                        + `${allowed ? `a "${allowed}" field or its own ancestors` : 'nothing'}.`,
                    worksheet: worksheet.name,
                    cell: worksheet.getPath(table.getCol(Dictionary.PARAMETER), field.order),
                    row: field.order,
                    col: table.getCol(Dictionary.PARAMETER)
                }, field);
                continue;
            }
            field.dependency = { on: parent.name, kind: 'geo' };
        }
        for (const field of level) {
            if (
                field.dependency &&
                field.dependency.kind === 'geo' &&
                XlsxToJson.hasGeoCycle(level, field)
            ) {
                field.dependency = null;
                xlsxResult.addError({
                    type: 'error',
                    text: `Circular dependency on field "${field.description}".`,
                    message: `Field "${field.description}" is part of a circular chain of geographic `
                        + `dependencies. Remove one of the Parameter values in the chain.`,
                    worksheet: worksheet.name,
                    cell: worksheet.getPath(table.getCol(Dictionary.PARAMETER), field.order),
                    row: field.order,
                    col: table.getCol(Dictionary.PARAMETER)
                }, field);
            }
        }
        for (const field of level) {
            if (Array.isArray(field.fields) && field.fields.length) {
                XlsxToJson.resolveGeoDependencies(worksheet, table, field.fields, xlsxResult);
            }
        }
    }

    private static parseTableColumns(param: string): { name: string; key: string }[] {
        let value: unknown;
        try {
            value = JSON.parse(param);
        } catch {
            throw new Error('Table field Parameter must be a valid JSON array.');
        }
        if (!Array.isArray(value) || !value.length) {
            throw new Error('Table field Parameter must contain at least one column.');
        }

        const columns: { name: string; key: string }[] = [];
        const keys = new Set<string>();
        for (const item of value) {
            if (!item || typeof item !== 'object' || Array.isArray(item)) {
                throw new Error('Each Table column must contain a name and key.');
            }
            const name = typeof item.name === 'string' ? item.name.trim() : '';
            const key = typeof item.key === 'string' ? item.key.trim() : '';
            if (!name || !key) {
                throw new Error('Each Table column must contain a non-empty name and key.');
            }
            if (/\s/.test(key)) {
                throw new Error(`Table column key "${key}" must not contain whitespace.`);
            }
            if (keys.has(key)) {
                throw new Error(`Table column key "${key}" must be unique.`);
            }
            keys.add(key);
            columns.push({ name, key });
        }
        return columns;
    }

    private static readFieldParams(
        worksheet: Worksheet,
        table: Table,
        field: SchemaField,
        fieldType: IFieldTypes,
        row: number,
        xlsxResult: XlsxResult
    ): void {
        try {
            const param = worksheet.getValue<string>(table.getCol(Dictionary.PARAMETER), row);
            if (fieldType.name === 'Table' && param) {
                field.tableColumns = XlsxToJson.parseTableColumns(param);
            }
            if (fieldType.name === 'Prefix') {
                const format = worksheet
                    .getCell(table.getCol(Dictionary.ANSWER), row)
                    .getFormat();
                field.unit = xlsxToUnit(format);
            }
            if (fieldType.name === 'Postfix') {
                const format = worksheet
                    .getCell(table.getCol(Dictionary.ANSWER), row)
                    .getFormat();
                field.unit = xlsxToUnit(format);
            }
            if (fieldType.name === 'Sub-Schema') {
                const subSchemaName = param || field.description;
                field.type = xlsxResult.addLink(subSchemaName, null);
                XlsxToJson.subSchemaNames.set(field, subSchemaName);
            }
            if (isRelationType('geo', fieldType.customType)) {
                if (param && relationParent('geo', fieldType.customType)) {
                    field.dependency = { on: param, kind: 'geo' };
                } else {
                    field.dependency = null;
                }
            }
            if (fieldType.name === 'Enum') {
                if (!param) {
                    field.enumName = '';
                    field.enum = [];
                    field.remoteLink = null;
                    xlsxResult.addError({
                        type: 'error',
                        text: 'Enum field is missing a value in the Parameter column.',
                        message: 'Enum field is missing a value in the Parameter column.',
                        worksheet: worksheet.name,
                        row
                    }, field);
                    return;
                }
                let enumName: string = param;
                let enumObject = xlsxResult.getEnumByName(enumName);

                if (!enumObject) {
                    // Legacy fallback: per-tab enum sheet referenced by hyperlink or name.
                    const hyperlink = worksheet
                        .getCell(table.getCol(Dictionary.PARAMETER), row)
                        .getLink();
                    const legacyName = hyperlink?.worksheet || enumName;
                    if (legacyName) {
                        enumName = legacyName;
                        enumObject = xlsxResult.getEnum(legacyName);
                    }
                }

                if (enumObject) {
                    field.enumName = enumObject?.enumName || '';
                    if (enumObject.loaded) {
                        field.enum = enumObject?.getEnum();
                        field.remoteLink = enumObject?.getLink();
                    } else {
                        field.enum = [];
                        field.remoteLink = null;
                        xlsxResult.addError({
                            type: 'error',
                            text: `Enum "${enumName}" failed to load.`,
                            message: `Enum "${enumName}" was found in the "Enums" tab but failed to upload to IPFS. `
                                + `Try setting "Loaded to IPFS" to "No" in the Enums tab, or check your IPFS configuration.`,
                            worksheet: worksheet.name,
                            row
                        }, field);
                    }
                } else {
                    field.enumName = '';
                    field.enum = [];
                    field.remoteLink = null;
                    xlsxResult.addError({
                        type: 'error',
                        text: `Enum named "${enumName}" not found.`,
                        message: `Enum named "${enumName}" not found.`,
                        worksheet: worksheet.name,
                        row
                    }, field);
                }
                if (!(field.enum || field.remoteLink)) {
                    xlsxResult.addError({
                        type: 'error',
                        text: `Enum "${enumName}" has no values.`,
                        message: `Enum "${enumName}" was found but contains no values. Add at least one value in the "Value" column of the "Enums" tab.`,
                        worksheet: worksheet.name,
                        row
                    }, field);
                }
            }

            if (fieldType.name === 'Help Text') {
                if (field.required === true) {
                    xlsxResult.addError({
                        type: 'error',
                        text: `Invalid configuration: "Help Text" cannot be required.`,
                        message: `Field type "Help Text" must not have "Required Field" = Yes. Set it to No.`,
                        worksheet: worksheet.name,
                        cell: worksheet.getPath(table.getCol(Dictionary.REQUIRED_FIELD), row),
                        row,
                        col: table.getCol(Dictionary.REQUIRED_FIELD),
                    }, field);
                }
            }

            if (field.autocalculate && !param) {
                xlsxResult.addError({
                    type: 'error',
                    text: `Auto-Calculate field is missing an expression.`,
                    message: `Row ${row}: Auto-Calculate field "${field.description}" has no expression in the Parameter column. `
                        + `Enter an expression that uses the keys of other fields, e.g. "fieldA + fieldB".`,
                    worksheet: worksheet.name,
                    cell: worksheet.getPath(table.getCol(Dictionary.PARAMETER), row),
                    row,
                    col: table.getCol(Dictionary.PARAMETER),
                }, field);
            }

            if (param) {
                if (fieldType.name === 'Prefix') {
                    field.unit = param;
                }
                if (fieldType.name === 'Postfix') {
                    field.unit = param;
                }
                if (fieldType.name === 'Help Text') {
                    const font = xlsxToFont(param);
                    field.font = font;
                    field.textBold = font.bold;
                    field.textItalic = font.italic;
                    field.textColor = font.color;
                    field.textSize = font.size;
                }
                if (fieldType.name === 'Pattern') {
                    field.pattern = param;
                }
                if (field.autocalculate) {
                    field.expression = param;
                }
            }
        } catch (error) {
            xlsxResult.addError({
                type: 'error',
                text: `Failed to parse params for field "${field.description || '(unknown)'}" (${fieldType.name}).`,
                message: `Row ${row}: Failed to parse params for "${field.description || '(unknown)'}" (type: ${fieldType.name}): ${error?.toString()}`,
                worksheet: worksheet.name,
                row
            }, field);
        }
    }

    private static readCondition(
        worksheet: Worksheet,
        table: Table,
        fields: SchemaField[],
        allFields: Map<string, SchemaField>,
        fieldPaths: Map<string, string[]>,
        conditionCache: XlsxSchemaConditions[],
        row: number,
        xlsxResult: XlsxResult
    ): XlsxSchemaConditions | undefined {
        if (worksheet.empty(table.start.c, table.end.c, row)) {
            return null;
        }

        const key = XlsxToJson.getFieldKey(worksheet, table, row);
        const field = allFields.get(key.path) || fields.find((f) => f.title === key.path);
        const targetPath = fieldPaths.get(key.path);
        const isNested = targetPath && targetPath.length > 1;

        try {
            if (worksheet.outColumnRange(table.getCol(Dictionary.VISIBILITY))) {
                return;
            }
            const cell = worksheet.getCell(table.getCol(Dictionary.VISIBILITY), row);
            let result: ICondition | null = null;

            let rawConditionValue: string = '';
            try {
                if (cell.isFormulae()) {
                    rawConditionValue = cell.getFormulae();
                    result = XlsxToJson.parseCondition(rawConditionValue);
                } else if (cell.isValue()) {
                    rawConditionValue = xlsxToVisibility(cell.getValue<string>());
                    result = XlsxToJson.parseCondition(rawConditionValue);
                }
            } catch (error) {
                xlsxResult.addError({
                    type: 'error',
                    text: `Invalid visibility condition on field "${field?.description || key.path}".`,
                    message: `Row ${row}: Failed to parse Visibility formula "${rawConditionValue}". `
                        + `Supported formats: blank (always visible), "hidden" or "No" (always hidden), `
                        + `EXACT(Gn,"value") or NOT(EXACT(Gn,"value")) for "=", `
                        + `ISNUMBER(FIND(","&"value"&",",","&Gn&",")) for array "contains", `
                        + `where Gn is an "Test Value" cell reference. `
                        + `Error: ${error?.toString()}`,
                    worksheet: worksheet.name,
                    cell: worksheet.getPath(table.getCol(Dictionary.VISIBILITY), row),
                    row,
                    col: table.getCol(Dictionary.VISIBILITY),
                }, field);
            }

            if (!result) {
                return;
            }

            if (result.type === 'const') {
                if (field) { field.hidden = field.hidden || !result.value; }
                return;
            }

            const addToCondition = (holder: XlsxSchemaConditions, invert: boolean) => {
                if (isNested && field) {
                    holder.addTarget(field, targetPath, invert);
                } else if (field) {
                    holder.addField(field, invert);
                }
            };

            if (result.op && Array.isArray(result.items)) {
                const resolved = result.items.map(it => {
                    const trigger = allFields.get(it.fieldPath) || fields.find(f => f.title === it.fieldPath);
                    if (!trigger) {
                        throw new Error(`Invalid target in ${result.op} condition: ${it.fieldPath}`);
                    }
                    return { field: trigger, value: it.compareValue, fieldPath: fieldPaths.get(it.fieldPath), comparator: it.comparator };
                });

                const conditionKey = { op: result.op, items: resolved };
                const existed = conditionCache.find(c => (c as any).equal(conditionKey));
                const holder = existed || new XlsxSchemaConditions(conditionKey as any);

                addToCondition(holder, !!result.invert);
                if (!existed) {
                    return holder;
                }
                return null;
            } else {
                const trigger = allFields.get(result.fieldPath) || fields.find((f) => f.title === result.fieldPath);
                if (!trigger) {
                    throw new Error('Invalid trigger field');
                }
                const triggerPath = fieldPaths.get(result.fieldPath);
                const condition = conditionCache.find(c => c.equal(trigger, result.compareValue, triggerPath, result.comparator));
                if (condition) {
                    addToCondition(condition, result.invert);
                    return null;
                } else {
                    const newCondition = new XlsxSchemaConditions(trigger, result.compareValue, triggerPath, result.comparator);
                    addToCondition(newCondition, result.invert);
                    return newCondition;
                }
            }

        } catch (error) {
            xlsxResult.addError({
                type: 'error',
                text: `Failed to resolve condition for field "${field?.description || key?.path}".`,
                message: `Row ${row}: Visibility condition references a field that does not exist on this sheet. `
                    + `Make sure the cell reference in EXACT(Gn, ...) points to an "Test Value" cell of a field defined above this row. `
                    + `Error: ${error?.toString()}`,
                worksheet: worksheet.name,
                cell: worksheet.getPath(table.getCol(Dictionary.VISIBILITY), row),
                row,
                col: table.getCol(Dictionary.VISIBILITY),
            }, field);
            return;
        }
    }

    /**
     * The conditions of an inline sub-schema are written on its nested rows, so the sheet read
     * gives them back as root conditions with paths like `box.kind`. A condition whose trigger
     * and targets all sit inside one inline sub-schema belongs to that sub-schema: it is moved
     * there with paths relative to it. A condition that also touches the root, or another
     * sub-schema, stays at the root.
     * @returns the conditions that stay at the root
     */
    private static moveInlineConditions(
        conditions: SchemaCondition[],
        fields: SchemaField[],
        inlineSchemas: Map<string, XlsxSchema>
    ): SchemaCondition[] {
        const remaining: SchemaCondition[] = [];
        const moved = new Map<XlsxSchema, { condition: SchemaCondition; key: string }[]>();
        for (const condition of conditions) {
            const home = XlsxToJson.inlineHome(condition, fields);
            const name = home && (XlsxToJson.subSchemaNames.get(home.field) || home.field.description);
            const owner = name ? inlineSchemas.get(name) : undefined;
            if (!home || !owner) {
                remaining.push(condition);
                continue;
            }
            const relative = XlsxToJson.relativeCondition(condition, home.prefix.length);
            const key = XlsxToJson.conditionKey(relative);
            const list = moved.get(owner) || [];
            if (!list.some(item => item.key === key)) {
                list.push({ condition: relative, key });
            }
            moved.set(owner, list);
        }
        for (const [owner, list] of moved) {
            const own = list.map(item => item.condition);
            owner.update(owner.schema.fields, own, owner.expressions || new XlsxExpressions());
        }
        return remaining;
    }

    /**
     * The inline sub-schema that holds a whole condition, or null when the condition touches
     * anything outside one sub-schema.
     */
    private static inlineHome(
        condition: SchemaCondition,
        fields: SchemaField[]
    ): { prefix: string[]; field: SchemaField } | null {
        if (condition.thenFields?.length || condition.elseFields?.length) {
            return null;
        }
        const triggers: any[] = SchemaHelper.getConditionTriggerPredicates(condition.ifCondition);
        const targets = [...(condition.thenTargets || []), ...(condition.elseTargets || [])];
        if (!triggers.length || !targets.length) {
            return null;
        }
        // The sub-schema that holds the whole condition is the deepest one that contains the
        // trigger and every target, however deep each of them sits inside it.
        const paths: string[][] = [];
        for (const trigger of triggers) {
            if (!Array.isArray(trigger?.fieldPath) || trigger.fieldPath.length < 2) {
                return null;
            }
            paths.push(trigger.fieldPath);
        }
        for (const target of targets) {
            if (!Array.isArray(target.fieldPath) || target.fieldPath.length < 2) {
                return null;
            }
            paths.push(target.fieldPath);
        }
        let prefix: string[] = paths[0].slice(0, -1);
        for (const path of paths) {
            const parent = path.slice(0, -1);
            let length = 0;
            while (length < prefix.length && length < parent.length && prefix[length] === parent[length]) {
                length++;
            }
            prefix = prefix.slice(0, length);
        }
        if (!prefix.length) {
            return null;
        }
        let level = fields;
        let hop: SchemaField | undefined;
        for (const name of prefix) {
            hop = level.find(field => field.name === name);
            if (!hop?.isRef || hop.customType !== 'subSchema') {
                return null;
            }
            level = hop.fields || [];
        }
        return hop ? { prefix, field: hop } : null;
    }

    /**
     * The same condition with its paths made relative to a sub-schema `cut` segments deep. A
     * target directly in the sub-schema becomes one of its fields.
     */
    private static relativeCondition(condition: SchemaCondition, cut: number): SchemaCondition {
        const predicate = (item: any): any => {
            const { fieldPath, ...rest } = item;
            return fieldPath.length - cut > 1 ? { ...rest, fieldPath: fieldPath.slice(cut) } : rest;
        };
        const ic: any = condition.ifCondition;
        const ifCondition = Array.isArray(ic?.AND) ? { AND: ic.AND.map(predicate) }
            : Array.isArray(ic?.OR) ? { OR: ic.OR.map(predicate) }
                : predicate(ic);
        const split = (targets: any[] | undefined) => {
            const fieldsOut: SchemaField[] = [];
            const targetsOut: { field: SchemaField; fieldPath: string[] }[] = [];
            for (const target of targets || []) {
                const rest = target.fieldPath.slice(cut);
                if (rest.length === 1) {
                    fieldsOut.push(target.field);
                } else {
                    targetsOut.push({ ...target, fieldPath: rest });
                }
            }
            return { fieldsOut, targetsOut };
        };
        const thenPart = split(condition.thenTargets);
        const elsePart = split(condition.elseTargets);
        return {
            ifCondition,
            thenFields: thenPart.fieldsOut,
            elseFields: elsePart.fieldsOut,
            ...(thenPart.targetsOut.length ? { thenTargets: thenPart.targetsOut } : {}),
            ...(elsePart.targetsOut.length ? { elseTargets: elsePart.targetsOut } : {}),
        } as SchemaCondition;
    }

    private static conditionKey(condition: SchemaCondition): string {
        const predicate = (p: any) => [p.field?.name, p.fieldPath, p.fieldValue, p.comparator];
        const ic: any = condition.ifCondition;
        return JSON.stringify([
            Array.isArray(ic?.AND) ? ['AND', ic.AND.map(predicate)] : Array.isArray(ic?.OR) ? ['OR', ic.OR.map(predicate)] : predicate(ic),
            condition.thenFields?.map(f => f.name), condition.elseFields?.map(f => f.name),
            condition.thenTargets?.map(t => t.fieldPath), condition.elseTargets?.map(t => t.fieldPath),
        ]);
    }

    /**
     * A formula cannot say "each" for a path through a repeatable sub-schema, so a condition
     * read from the sheet without a comparator on such a path means each. The `contains`
     * formula is read as `contains` already. A condition whose trigger and target arrays are
     * tied by a repeatable link is decided entry by entry and keeps no comparator.
     */
    private static markRepeatableConditions(
        conditions: SchemaCondition[],
        fields: SchemaField[],
        arrayDependencies: ISchemaArrayDependency[]
    ): void {
        for (const condition of conditions) {
            const targetArrays = [...(condition?.thenTargets ?? []), ...(condition?.elseTargets ?? [])]
                .flatMap(target => SchemaHelper.getConditionPathArrays(fields, target.fieldPath ?? []));
            for (const predicate of SchemaHelper.getConditionTriggerPredicates(condition?.ifCondition)) {
                const path = (predicate as any)?.fieldPath;
                if ((predicate as any)?.comparator || !Array.isArray(path) || path.length < 2) {
                    continue;
                }
                const triggerArrays = SchemaHelper.getConditionPathArrays(fields, path);
                if (triggerArrays.length && !SchemaHelper.isLinkedArrayPair(arrayDependencies, triggerArrays, targetArrays)) {
                    (predicate as any).comparator = 'equals';
                }
            }
        }
    }

    private static readExpression(
        worksheet: Worksheet,
        table: Table,
        allFields: Map<string, SchemaField>,
        expressions: XlsxExpressions,
        row: number,
        xlsxResult: XlsxResult
    ): XlsxSchemaConditions | undefined {
        if (worksheet.empty(table.start.c, table.end.c, row)) {
            return null;
        }

        const key = XlsxToJson.getFieldKey(worksheet, table, row);
        const description = worksheet.getValue<string>(table.getCol(Dictionary.QUESTION), row);
        const groupIndex = worksheet.getRow(row).getOutline();
        const type = worksheet.getValue<string>(table.getCol(Dictionary.FIELD_TYPE), row);

        expressions.addVariable(key, description, groupIndex);

        const field = allFields.get(key.path);
        try {
            if (field && !field.isRef) {
                if (XlsxToJson.isAutoCalculate(type, field)) {
                    const formulae = worksheet.getFormulae(table.getCol(Dictionary.ANSWER), row);
                    if (formulae) {
                        field.formulae = formulae;
                    }
                }
            }
        } catch (error) {
            xlsxResult.addError({
                type: 'error',
                text: 'Failed to parse expression.',
                message: `Row ${row}: Failed to parse Auto-Calculate expression on sheet "${worksheet.name}". `
                    + `Ensure the formula in the Test Value column is a valid math expression. Error: ${error?.toString()}`,
                worksheet: worksheet.name,
                cell: worksheet.getPath(table.getCol(Dictionary.ANSWER), row),
                row,
                col: table.getCol(Dictionary.ANSWER),
            }, field);
            return;
        }
    }

    private static readArrayDependencies(
        worksheet: Worksheet,
        table: Table,
        allFields: Map<string, SchemaField>,
        fieldPaths: Map<string, string[]>,
        xlsxResult: XlsxResult
    ): ISchemaArrayDependency[] {
        const dependencies: ISchemaArrayDependency[] = [];
        if (!table.hasCol(Dictionary.REPEATABLE_LINKS)) {
            return dependencies;
        }
        const col = table.getCol(Dictionary.REPEATABLE_LINKS);
        const range = worksheet.getRange();
        const rows = new Map<ISchemaArrayDependency, number>();
        const rejected: string[][] = [];
        const fieldAt = (row: number) => {
            const key = worksheet.getPath(table.getCol(Dictionary.ANSWER), row);
            return { field: allFields.get(key), path: fieldPaths.get(key) };
        };
        const isInside = (path: string[], parent: string[]): boolean =>
            path.length > parent.length && parent.every((name, index) => path[index] === name);
        const isRepeatable = (field: SchemaField): boolean => !!field.isArray && !!field.isRef;
        const addError = (row: number, field: SchemaField, reason: string): void => {
            xlsxResult.addError({
                type: 'error',
                text: `Invalid repeatable link on field "${field?.description || worksheet.getPath(col, row)}".`,
                message: `Row ${row}: ${reason} `
                    + `Supported formats: =A7 or =A7&" | "&A8 on a repeatable field, `
                    + `and =A8 on a field inside a linked entry, `
                    + `where A7 and A8 are "Key" cells of the fields that give the value.`,
                worksheet: worksheet.name,
                cell: worksheet.getPath(col, row),
                row,
                col,
            }, field);
        };
        const reject = (row: number, field: SchemaField, path: string[], reason: string): void => {
            addError(row, field, reason);
            if (field && path && isRepeatable(field)) {
                rejected.push(path);
            }
        };

        for (let row = table.end.r + 1; row < range.e.r; row++) {
            if (worksheet.outColumnRange(col)) {
                break;
            }
            const cell = worksheet.getCell(col, row);
            const value = cell.isFormulae() ? cell.getFormulae() : cell.isValue() ? String(cell.getValue<string>() ?? '') : '';
            if (!value.trim()) {
                continue;
            }
            const { field, path } = fieldAt(row);
            const match = value.trim().replace(/^=/, '')
                .match(/^\$?[A-Z]{1,3}\$?(\d+)(?:\s*&\s*"\s*\|\s*"\s*&\s*\$?[A-Z]{1,3}\$?(\d+))?$/i);
            if (!match) {
                reject(row, field, path, `"${value}" cannot be read as a repeatable link.`);
                continue;
            }
            if (!field || !path) {
                addError(row, field, 'This row has no field.');
                continue;
            }
            const source = fieldAt(Number(match[1]));
            const title = match[2] ? fieldAt(Number(match[2])) : null;
            if (!source.field || !source.path || (title && (!title.field || !title.path))) {
                reject(row, field, path, 'The reference points to a row with no field.');
                continue;
            }
            if (isRepeatable(field)) {
                if (!isRepeatable(source.field)) {
                    reject(row, field, path, `The source "${source.path.join('.')}" is not a repeatable field.`);
                    continue;
                }
                if (title && !isInside(title.path, source.path)) {
                    reject(row, field, path, `The display name "${title.path.join('.')}" is not a field inside "${source.path.join('.')}".`);
                    continue;
                }
                const dependency: ISchemaArrayDependency = { on: source.path, field: path, kind: 'array' };
                if (title) {
                    dependency.title = title.path.slice(source.path.length);
                }
                dependencies.push(dependency);
                xlsxResult.registerArrayDependency(dependency, worksheet, row, col);
                rows.set(dependency, row);
            } else {
                const owner = dependencies
                    .filter(dependency => isInside(path, dependency.field))
                    .sort((a, b) => b.field.length - a.field.length)[0];
                if (!owner && rejected.some(parent => isInside(path, parent))) {
                    continue;
                }
                if (title || !owner) {
                    addError(row, field, 'A copied value must be on a field inside a linked entry and refer to one field.');
                    continue;
                }
                if (!isInside(source.path, owner.on)) {
                    addError(row, field, `The copied value "${source.path.join('.')}" is not a field inside "${owner.on.join('.')}".`);
                    continue;
                }
                owner.valueMappings = [...(owner.valueMappings || []), {
                    source: source.path.slice(owner.on.length),
                    target: path.slice(owner.field.length)
                }];
            }
        }

        const sources = new Map(dependencies.map(dependency => [dependency.field.join('.'), dependency.on.join('.')]));
        const cyclic = dependencies.filter(dependency => {
            const start = dependency.field.join('.');
            const seen = new Set<string>();
            let current = sources.get(start);
            while (current !== undefined && !seen.has(current)) {
                if (current === start) {
                    return true;
                }
                seen.add(current);
                current = sources.get(current);
            }
            return false;
        });
        for (const dependency of cyclic) {
            const row = rows.get(dependency);
            addError(row, fieldAt(row).field, `The link "${dependency.on.join('.')}" → "${dependency.field.join('.')}" is part of a cycle.`);
        }
        return dependencies.filter(dependency => !cyclic.includes(dependency));
    }

    private static parseCondition(formulae: string): ICondition {
        if (formulae === '') {
            return null;
        }

        if (formulae === 'TRUE') {
            return { type: 'const', value: true };
        }
        if (formulae === 'FALSE') {
            return { type: 'const', value: false };
        }
        if (formulae === 'Hidden') {
            return { type: 'const', value: false };
        }
        if (formulae === 'Auto') {
            return { type: 'const', value: true };
        }

        const nodes = mathjs.parse(formulae);

        const toPair = (
            first: mathjs.SymbolNode | mathjs.ConstantNode,
            second: mathjs.SymbolNode | mathjs.ConstantNode
        ) => {
            if (first.type === 'SymbolNode' && second.type === 'ConstantNode') {
                return { fieldPath: first.name, compareValue: (second as mathjs.ConstantNode).value };
            }
            if (first.type === 'ConstantNode' && second.type === 'SymbolNode') {
                return { fieldPath: (second as mathjs.SymbolNode).name, compareValue: (first as mathjs.ConstantNode).value };
            }
            return null;
        };

        // Matches `","&X&","` - the delimiter padding `EXACT`'s "contains" export wraps values
        // and field cells in - and returns X. Anything else (a plain cell/value, unrelated
        // concatenation) is not this shape and returns null.
        const parsePaddedConcat = (node: mathjs.MathNode): mathjs.SymbolNode | mathjs.ConstantNode | null => {
            const outer = node as any;
            if (outer?.type !== 'OperatorNode' || outer.op !== '&' || outer.args?.length !== 2) {
                return null;
            }
            const trailingComma = outer.args[1];
            if (!(trailingComma.type === 'ConstantNode' && trailingComma.value === ',')) {
                return null;
            }
            const inner = outer.args[0];
            if (inner?.type !== 'OperatorNode' || inner.op !== '&' || inner.args?.length !== 2) {
                return null;
            }
            const leadingComma = inner.args[0];
            if (!(leadingComma.type === 'ConstantNode' && leadingComma.value === ',')) {
                return null;
            }
            const value = inner.args[1];
            if (value.type === 'FunctionNode' && value.fn?.name?.toUpperCase() === 'SUBSTITUTE' && value.args?.length === 3) {
                const [target, oldText, newText] = value.args;
                if (
                    target.type === 'SymbolNode' &&
                    oldText.type === 'ConstantNode' &&
                    oldText.value === ', ' &&
                    newText.type === 'ConstantNode' &&
                    newText.value === ','
                ) {
                    return target;
                }
            }
            if (value.type === 'SymbolNode' || value.type === 'ConstantNode') {
                return value;
            }
            return null;
        };

        const parseFn = (node: mathjs.MathNode, invert: boolean): ICondition => {
            if (node.type === 'FunctionNode') {
                const fn = node as mathjs.FunctionNode;
                const name = fn.fn.name?.toUpperCase();

                if (name === 'NOT' && fn.args.length === 1) {
                    return parseFn(fn.args[0], !invert);
                }

                if (name === 'EXACT' && fn.args.length === 2) {
                    const a = fn.args[0] as mathjs.SymbolNode | mathjs.ConstantNode;
                    const b = fn.args[1] as mathjs.SymbolNode | mathjs.ConstantNode;

                    const pair = toPair(a, b);
                    if (!pair) {
                        throw new Error(`Unsupported EXACT signature in "${formulae}"`)
                    };

                    return {
                        type: 'formulae',
                        fieldPath: pair.fieldPath,
                        compareValue: pair.compareValue,
                        invert
                    };
                }

                if (name === 'ISNUMBER' && fn.args.length === 1) {
                    const inner = fn.args[0];
                    const innerFn = (inner as any)?.type === 'FunctionNode' ? inner as mathjs.FunctionNode : null;
                    if (innerFn && innerFn.fn.name?.toUpperCase() === 'FIND' && innerFn.args.length === 2) {
                        const needle = parsePaddedConcat(innerFn.args[0]);
                        const haystack = parsePaddedConcat(innerFn.args[1]);
                        if (needle && haystack) {
                            const pair = toPair(needle, haystack);
                            if (!pair) {
                                throw new Error(`Unsupported "contains" signature in "${formulae}"`);
                            }
                            return {
                                type: 'formulae',
                                fieldPath: pair.fieldPath,
                                compareValue: pair.compareValue,
                                comparator: 'contains',
                                invert
                            };
                        }
                    }
                }

                if ((name === 'OR' || name === 'AND') && fn.args.length >= 2) {
                    const items: { fieldPath: string; compareValue: any; comparator?: 'contains' }[] = [];
                    for (const arg of fn.args) {
                        const parsed = parseFn(arg, false);
                        if (!(parsed?.type === 'formulae' && parsed.fieldPath && parsed.compareValue !== undefined && !parsed.op)) {
                            throw new Error(`Unsupported argument inside ${name} in "${formulae}"`);
                        }
                        items.push({ fieldPath: parsed.fieldPath, compareValue: parsed.compareValue, comparator: parsed.comparator });
                    }
                    return {
                        type: 'formulae',
                        op: name as 'OR' | 'AND',
                        items,
                        invert
                    };
                }
            }

            if ((node as any).type === 'AssignmentNode') {
                const assign = node as any;
                const obj = assign.object;
                const val = assign.value;
                if (obj?.type === 'SymbolNode' && val?.type === 'ConstantNode') {
                    return { type: 'formulae', fieldPath: obj.name, compareValue: val.value, invert };
                }
            }

            throw new Error(`Failed to parse formulae: ${formulae}.`);
        };

        return parseFn(nodes, false);
    }

    private static isAutoCalculate(type: string, field: SchemaField): boolean {
        return field.hidden || type === 'Auto-Calculate';
    }

    private static inlineFieldsMatch(a: SchemaField[], b: SchemaField[]): boolean {
        if (a.length !== b.length) {
            return false;
        }
        for (let i = 0; i < a.length; i++) {
            if (a[i].description !== b[i].description) {
                return false;
            }
            if (a[i].isRef && a[i].customType === 'subSchema') {
                if (!XlsxToJson.inlineFieldsMatch(a[i].fields || [], b[i].fields || [])) {
                    return false;
                }
            } else if (a[i].type !== b[i].type) {
                return false;
            }
        }
        return true;
    }

    private static getFieldKey(
        worksheet: Worksheet,
        table: Table,
        row: number
    ): IFieldKey {
        const path = worksheet.getPath(table.getCol(Dictionary.ANSWER), row);
        const fullPath = worksheet.getFullPath(table.getCol(Dictionary.ANSWER), row);
        let name: string;
        if (table.getCol(Dictionary.KEY) !== -1) {
            name = worksheet.getValue<string>(table.getCol(Dictionary.KEY), row) || path;
        } else {
            name = path;
        }
        if (name) {
            name = name.trim();
        }
        return { name, path, fullPath }
    }

    private static validateFieldKey(
        worksheet: Worksheet,
        table: Table,
        row: number,
        name: string,
        xlsxResult: XlsxResult
    ): void {
        if (name && name.includes('.')) {
            xlsxResult.addError({
                type: 'error',
                text: `Invalid field key.`,
                message: `Key "${name}" contains a dot ('.'), which is reserved as a path separator. Rename the field key in the Key column before importing.`,
                worksheet: worksheet.name,
                cell: worksheet.getPath(table.getCol(Dictionary.KEY), row),
                row,
                col: table.getCol(Dictionary.KEY),
            }, null);
        }
        if (name && name.includes(':')) {
            xlsxResult.addError({
                type: 'error',
                text: `Invalid field key.`,
                message: `Key "${name}" contains a colon (':'), which is reserved by JSON-LD for prefix:term compaction. Rename the field key in the Key column before importing.`,
                worksheet: worksheet.name,
                cell: worksheet.getPath(table.getCol(Dictionary.KEY), row),
                row,
                col: table.getCol(Dictionary.KEY),
            }, null);
        }
    }

    private static addFieldByName(
        worksheet: Worksheet,
        table: Table,
        row: number,
        xlsxResult: XlsxResult,
        fields: SchemaField[],
        field: SchemaField
    ) {
        if (fields.find((item) => item.name === field.name)) {
            xlsxResult.addError({
                type: 'error',
                text: `Failed to parse field.`,
                message: `Row ${row}: Field key "${field.name}" already exists on sheet "${worksheet.name}". Each field must have a unique key — rename it in the Key column.`,
                worksheet: worksheet.name,
                cell: worksheet.getPath(table.getCol(Dictionary.KEY), row),
                row,
                col: table.getCol(Dictionary.KEY),
            }, field);
        }
        fields.push(field);
    }
}
