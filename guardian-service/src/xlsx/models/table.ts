import ExcelJS, { Border } from 'exceljs';
import { Dictionary, LEGACY_FIELD_HEADERS, LEGACY_SCHEMA_HEADERS } from './dictionary.js';
import { IPoint } from './workbook.js';
import { TableHeader } from './table-header.js';

const color = (rgb: string): any => {
    return {
        argb: ('FF' + rgb)
    }
}

const background = (rgb: string): any => {
    return {
        type: 'pattern',
        pattern: 'solid',
        fgColor: color(rgb)
    }
}

export class Table {
    private readonly _fieldHeaders: Map<string, TableHeader>;
    private readonly _schemaHeaders: Map<string, TableHeader>;
    // Backward-compat aliases: old column/label names to canonical Dictionary key
    private readonly _fieldAliases: Map<string, string>;
    private readonly _schemaAliases: Map<string, string>;

    public readonly schemaNameStyle: Partial<ExcelJS.Style>;
    public readonly schemaHeadersStyle: Partial<ExcelJS.Style>;
    public readonly schemaItemStyle: Partial<ExcelJS.Style>;

    public readonly fieldHeadersStyle: Partial<ExcelJS.Style>;
    public readonly fieldItemStyle: Partial<ExcelJS.Style>;

    public readonly subHeadersStyle: Partial<ExcelJS.Style>;
    public readonly subItemStyle: Partial<ExcelJS.Style>;

    public readonly linkStyle: Partial<ExcelJS.Style>;
    public readonly paramStyle: Partial<ExcelJS.Style>;

    public readonly start: IPoint;
    public end: IPoint;

    constructor(start: IPoint) {
        this.start = start;

        const headerColor1 = 'D8E4BC';
        const backgroundColor1 = 'FFFFFF';
        const headerColor2 = 'FABF8F';
        const backgroundColor2 = 'FDE9D9';
        const headerColor3 = 'E2E2E2';
        const backgroundColor3 = 'F2F2F2';
        const headerFont = {
            size: 14,
            bold: true
        };
        const itemFont = {
            size: 11,
            bold: false
        };

        const border1: Partial<Border> = {
            style: 'thin',
            color: color('000000')
        };
        const border2: Partial<Border> = {
            style: 'thin',
            color: color('BBBBBB')
        };
        const border3: Partial<Border> = {
            style: 'dashed',
            color: color('888888')
        };

        //Schema Table
        this.schemaNameStyle = {
            font: headerFont,
            alignment: {
                horizontal: 'center'
            },
            fill: background(headerColor1),
            border: {
                left: border1,
                right: border1,
                top: border1,
                bottom: border1
            }
        };

        this.schemaHeadersStyle = {
            font: headerFont,
            fill: background(headerColor1),
            border: {
                left: border1,
                right: border1,
                top: border1,
                bottom: border1
            }
        };

        this.schemaItemStyle = {
            font: itemFont,
            fill: background(backgroundColor1),
            alignment: {
                wrapText: true
            },
            border: {
                left: border1,
                right: border1,
                top: border1,
                bottom: border1
            }
        };

        //Field Table
        this.fieldHeadersStyle = {
            font: headerFont,
            fill: background(headerColor2),
            border: {
                left: border1,
                right: border1,
                top: border1,
                bottom: border1
            }
        };
        this.fieldItemStyle = {
            font: itemFont,
            fill: background(backgroundColor2),
            alignment: {
                wrapText: true
            },
            border: {
                left: border1,
                right: border1,
                bottom: border2
            }
        }

        //Sub-Field Table
        this.subHeadersStyle = {
            fill: background(headerColor3),
        };
        this.subItemStyle = {
            font: itemFont,
            fill: background(backgroundColor3),
            alignment: {
                wrapText: true
            },
            border: {
                left: border3,
                right: border3,
                bottom: border2
            }
        }

        //Other
        this.linkStyle = {
            font: {
                size: 11,
                bold: false,
                underline: true,
                color: color('0000FF')
            },
            alignment: {
                wrapText: true
            }
        }
        this.paramStyle = {
            font: {
                size: 11,
                bold: false
            },
            alignment: {
                wrapText: false
            }
        }

        this._fieldHeaders = new Map<string, TableHeader>();
        this._fieldHeaders.set(Dictionary.KEY,
            new TableHeader(Dictionary.KEY, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(50)
        );
        this._fieldHeaders.set(Dictionary.QUESTION,
            new TableHeader(Dictionary.QUESTION, true)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(70)
        );
        this._fieldHeaders.set(Dictionary.FIELD_TYPE,
            new TableHeader(Dictionary.FIELD_TYPE, true)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(40)
        );
        this._fieldHeaders.set(Dictionary.REQUIRED_FIELD,
            new TableHeader(Dictionary.REQUIRED_FIELD, true)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(20)
        );
        this._fieldHeaders.set(Dictionary.VISIBILITY,
            new TableHeader(Dictionary.VISIBILITY, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(20)
        );
        this._fieldHeaders.set(Dictionary.PARAMETER,
            new TableHeader(Dictionary.PARAMETER, true)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(40)
        );
        this._fieldHeaders.set(Dictionary.ALLOW_MULTIPLE_ANSWERS,
            new TableHeader(Dictionary.ALLOW_MULTIPLE_ANSWERS, true)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(30)
        );
        this._fieldHeaders.set(Dictionary.UPDATABLE,
            new TableHeader(Dictionary.UPDATABLE, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(20)
        );
        this._fieldHeaders.set(Dictionary.PRIVATE,
            new TableHeader(Dictionary.PRIVATE, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(20)
        );
        this._fieldHeaders.set(Dictionary.DEFAULT,
            new TableHeader(Dictionary.DEFAULT, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(50)
        );
        this._fieldHeaders.set(Dictionary.SUGGEST,
            new TableHeader(Dictionary.SUGGEST, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(50)
        );
        this._fieldHeaders.set(Dictionary.ANSWER,
            new TableHeader(Dictionary.ANSWER, true)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(50)
        );
        this._fieldHeaders.set(Dictionary.IWA_PROPERTY,
            new TableHeader(Dictionary.IWA_PROPERTY, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(50)
        );
        this._fieldHeaders.set(Dictionary.REPEATABLE_LINKS,
            new TableHeader(Dictionary.REPEATABLE_LINKS, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(40)
        );
        this._fieldHeaders.set(Dictionary.ADVISORY_TEXT,
            new TableHeader(Dictionary.ADVISORY_TEXT, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(50)
        );
        this._fieldHeaders.set(Dictionary.READ_ONLY_DEFAULT,
            new TableHeader(Dictionary.READ_ONLY_DEFAULT, false)
                .setStyle(this.fieldHeadersStyle)
                .setWidth(25)
        );
        // Separate from _fieldHeaders so aliases do not count as columns
        this._fieldAliases = new Map(LEGACY_FIELD_HEADERS);

        this._schemaHeaders = new Map<string, TableHeader>();
        this._schemaHeaders.set(Dictionary.SCHEMA_NAME,
            new TableHeader(Dictionary.SCHEMA_NAME, false)
                .setStyle(this.schemaNameStyle)
        );
        this._schemaHeaders.set(Dictionary.SCHEMA_DESCRIPTION,
            new TableHeader(Dictionary.SCHEMA_DESCRIPTION, false)
                .setStyle(this.schemaHeadersStyle)
        );
        this._schemaAliases = new Map(LEGACY_SCHEMA_HEADERS);
        this._schemaHeaders.set(Dictionary.SCHEMA_TYPE,
            new TableHeader(Dictionary.SCHEMA_TYPE, false)
                .setStyle(this.schemaHeadersStyle)
        );
        this._schemaHeaders.set(Dictionary.SCHEMA_VERSION,
            new TableHeader(Dictionary.SCHEMA_VERSION, false)
                .setStyle(this.schemaHeadersStyle)
        );
        this._schemaHeaders.set(Dictionary.IWA_VERSION,
            new TableHeader(Dictionary.IWA_VERSION, false)
                .setStyle(this.schemaHeadersStyle)
        );

        this._schemaHeaders.set(Dictionary.SCHEMA_TOOL,
            new TableHeader(Dictionary.SCHEMA_TOOL, false)
                .setStyle(this.schemaHeadersStyle)
        );
        this._schemaHeaders.set(Dictionary.SCHEMA_TOOL_ID,
            new TableHeader(Dictionary.SCHEMA_TOOL_ID, false)
                .setStyle(this.schemaHeadersStyle)
        );

        this.end = this.start;
    }

    public get fieldHeaders(): IterableIterator<TableHeader> {
        return this._fieldHeaders.values();
    }

    public get schemaHeaders(): IterableIterator<TableHeader> {
        return this._schemaHeaders.values();
    }

    public hasCol(name: Dictionary | string): boolean {
        const header = this._fieldHeaders.get(this._fieldAliases.get(name) ?? name);
        return !!header && header.column !== -1;
    }

    public getCol(name: Dictionary | string): number {
        return this._fieldHeaders.get(this._fieldAliases.get(name) ?? name).column;
    }

    public getRow(name: Dictionary): number {
        return this._schemaHeaders.get(name).row;
    }

    public setCol(name: string, col: number): void {
        const key = this._fieldAliases.get(name) ?? name;
        this._fieldHeaders.get(key)?.setPoint(col, -1);
    }

    public setRow(name: string, row: number): void {
        const key = this._schemaAliases.get(name) ?? name;
        this._schemaHeaders.get(key)?.setPoint(-1, row);
    }

    public setDefault(tool: boolean): void {
        let row = this.start.r;
        let col = this.start.c;

        this._schemaHeaders.get(Dictionary.SCHEMA_NAME).setPoint(col, row++);
        this._schemaHeaders.get(Dictionary.SCHEMA_DESCRIPTION).setPoint(col, row++);
        this._schemaHeaders.get(Dictionary.SCHEMA_TYPE).setPoint(col, row++);
        this._schemaHeaders.get(Dictionary.SCHEMA_VERSION).setPoint(col, row++);
        this._schemaHeaders.get(Dictionary.IWA_VERSION).setPoint(col, row++);

        if (tool) {
            this._schemaHeaders.get(Dictionary.SCHEMA_TOOL).setPoint(col, row++);
            this._schemaHeaders.get(Dictionary.SCHEMA_TOOL_ID).setPoint(col, row++);
        } else {
            this._schemaHeaders.delete(Dictionary.SCHEMA_TOOL);
            this._schemaHeaders.delete(Dictionary.SCHEMA_TOOL_ID);
        }

        this._fieldHeaders.get(Dictionary.KEY).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.QUESTION).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.FIELD_TYPE).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.REQUIRED_FIELD).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.VISIBILITY).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.PARAMETER).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.ALLOW_MULTIPLE_ANSWERS).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.UPDATABLE).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.PRIVATE).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.DEFAULT).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.SUGGEST).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.ANSWER).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.IWA_PROPERTY).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.REPEATABLE_LINKS).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.ADVISORY_TEXT).setPoint(col++, row);
        this._fieldHeaders.get(Dictionary.READ_ONLY_DEFAULT).setPoint(col++, row);

        this.end = {
            c: this.start.c + this._fieldHeaders.size,
            r: this.start.r + this._schemaHeaders.size,
        };
    }

    public setEnd(c: number, r: number) {
        this.end = { c, r };
    }

    public getErrorHeader(): TableHeader | null {
        for (const header of this._fieldHeaders.values()) {
            if (header.required && header.column === -1) {
                return header;
            }
        }
        for (const header of this._schemaHeaders.values()) {
            if (header.required && header.row === -1) {
                return header;
            }
        }
        return null;
    }

    public isName(value: string): boolean {
        return true;
    }

    public isSchemaHeader(value: string): boolean {
        return this._schemaHeaders.has(value) || this._schemaAliases.has(value);
    }

    public isFieldHeader(value: string): boolean {
        return this._fieldHeaders.has(value) || this._fieldAliases.has(value);
    }
}
