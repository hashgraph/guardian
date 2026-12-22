import { ITableFormulaActions } from '../../common/table-dialog/table-formula-actions';
import {Component, Input, OnDestroy, OnInit} from '@angular/core';
import { DialogService } from 'primeng/dynamicdialog';
import { GuardianDialogService } from '../../../services/guardian-dialog.service';
import { ColDef } from 'ag-grid-community';
import {IFieldControl, IFieldIndexControl} from '../schema-form-model/field-form';
import { CsvService, DeclaredColumn } from '../../../services/csv.service';
import {TableDialogComponent} from '../../common/table-dialog/table-dialog.component';
import {ArtifactService} from '../../../services/artifact.service';
import {IndexedDbRegistryService} from '../../../services/indexed-db-registry.service';
import { GzipService } from '../../../services/gzip.service';
import { ITableField, SchemaField } from '@guardian/interfaces';

import {DB_NAME, STORES_NAME} from "../../../constants";
import { firstValueFrom } from 'rxjs';
import { IPFSService } from 'src/app/services/ipfs.service';
import { tableCsvFileName } from '../../../utils/table-csv-file-name';

export interface ITableFieldRequired extends ITableField {
    columnKeys: string[];
    rows: Record<string, string>[];
}
@Component({
    selector: 'table-field',
    templateUrl: './table-field.component.html',
    styleUrls: ['./table-field.component.scss'],
    providers: [{ provide: DialogService, useClass: GuardianDialogService }],
    standalone: false
})

export class TableFieldComponent implements OnInit, OnDestroy {
    @Input() item!: IFieldControl<any> | IFieldIndexControl<any>;
    @Input() ownerField?: SchemaField;
    @Input() required: boolean = false;
    @Input() readonly: boolean = false;
    @Input() policyId?: string = '';
    @Input() blockId: string = '';
    @Input() delimiter: string = ',';
    @Input() formulaActions?: ITableFormulaActions | null;

    private hydrated = false;
    public previewError?: string;
    public isImporting = false;
    public importError?: string;

    private readonly MAX_PREVIEW_BYTES = 10 * 1024 * 1024;

    private readonly PREVIEW_COLUMNS_LIMIT = 8;
    private readonly PREVIEW_ROWS_LIMIT = 4;

    private blankPreviewRows?: Record<string, string>[];
    private blankPreviewKeys?: string;

    constructor(
        private dialog: DialogService,
        private csvService: CsvService,
        private artifactService: ArtifactService,
        private idb: IndexedDbRegistryService,
        private gzip: GzipService,
        private ipfsService: IPFSService
    ) {}

    private storesReady?: Promise<void>;

    get hasData(): boolean {
        const value = this.readTable();
        const hasColumns = (value.columnKeys?.length || 0) > 0;
        const hasRows = (value.rows?.length || 0) > 0;
        const hasFileBack = !!(value.idbKey || value.fileId);
        return hasColumns || hasRows || hasFileBack;
    }

    get previewHeaderKeysLimited(): string[] {
        const value = this.readTable();
        const keys = value.columnKeys || [];

        if (!keys.length && this.hasDeclaredColumns) {
            return this.declaredColumns()
                .map((column) => column.key)
                .slice(0, this.PREVIEW_COLUMNS_LIMIT);
        }

        return keys.slice(0, this.PREVIEW_COLUMNS_LIMIT);
    }

    public get hasDeclaredColumns(): boolean {
        return this.declaredColumns().length > 0;
    }

    public columnFormula(key: string) {
        return this.declaredColumns().some(column => column.key === key) ? this.formulaActions?.column(key) ?? null : null;
    }

    public previewHeaderNameFor(columnKey: string, columnIndex: number): string {
        return this.columnHeaderFor(columnKey, columnIndex);
    }

    public get previewGridTemplate(): string {
        const count = this.previewHeaderKeysLimited.length || this.PREVIEW_COLUMNS_LIMIT;
        return `48px repeat(${count}, minmax(80px, 1fr))`;
    }

    get previewRowsLimited(): Record<string, string>[] {
        const value = this.readTable();
        const rows = value.rows || [];

        if (!rows.length && this.hasDeclaredColumns) {
            const keys = this.previewHeaderKeysLimited;

            if (!this.blankPreviewRows || this.blankPreviewKeys !== keys.join('\u0000')) {
                const blank: Record<string, string> = {};
                for (const key of keys) {
                    blank[key] = '';
                }
                this.blankPreviewKeys = keys.join('\u0000');
                this.blankPreviewRows = Array.from(
                    { length: this.PREVIEW_ROWS_LIMIT },
                    () => ({ ...blank })
                );
            }

            return this.blankPreviewRows;
        }

        const limited = rows.slice(0, this.PREVIEW_ROWS_LIMIT);
        const keys = this.previewHeaderKeysLimited;

        return limited.map(row => {
            const normalized: Record<string, string> = {};
            for (const key of keys) {
                normalized[key] = row[key] ?? '';
            }
            return normalized;
        });
    }

    get isTooLargeForPreview(): boolean {
        const v = this.readTable();
        const hasBackedFile = !!((v.idbKey || '').trim() || (v.fileId || '').trim());
        const size = typeof v.sizeBytes === 'number' ? v.sizeBytes : 0;
        return hasBackedFile && size > this.MAX_PREVIEW_BYTES;
    }

    get isInvalidRequired(): boolean {
        return !!(this.required && this.item?.control && this.item.control.invalid);
    }

    private setPreviewLimitMessage(): void {
        this.previewError = this.isTooLargeForPreview
            ? 'File is too large for preview (>10 MB). You can still download it.'
            : undefined;
    }

    private ensureIdbStores(): Promise<void> {
        if (!this.storesReady) {
            this.storesReady = this.idb.registerStores(
                DB_NAME.TABLES,
                [
                    { name: STORES_NAME.DRAFT_STORE, options: { keyPath: 'id' } },
                    { name: STORES_NAME.FILES_STORE, options: { keyPath: 'id' } },
                    { name: STORES_NAME.FILES_VIEW_STORE, options: { keyPath: 'id' } },
                ]
            );
        }
        return this.storesReady;
    }

    private getDefaultTable(): ITableFieldRequired {
        return { type: 'table', columnKeys: [], rows: [] };
    }

    private declaredColumns(): DeclaredColumn[] {
        const item = this.item;
        const fromItem = item && 'field' in item
            ? item.field?.tableColumns ?? item.tableColumns
            : undefined;

        const columns = fromItem ?? this.ownerField?.tableColumns;
        return Array.isArray(columns) ? columns : [];
    }

    private storedColumnKeys(): string[] {
        const names = this.readTable().columnNames;
        if (!Array.isArray(names) || !names.length) {
            return [];
        }

        const keys = this.readTable().columnKeys;
        return Array.isArray(keys) ? keys : [];
    }

    private storedColumnNames(): string[] {
        const names = this.readTable().columnNames;
        return Array.isArray(names) ? names : [];
    }

    private columnHeaderFor(key: string, index: number): string {
        const declared = this.declaredColumns().find((column) => column.key === key);
        if (declared && declared.name) {
            return declared.name;
        }

        const storedName = this.storedColumnNames()[index];
        if (storedName) {
            return storedName;
        }

        return this.buildColumnHeader(index);
    }

    private headerRowForFile(columnKeys: string[]): string[] | undefined {
        if (!this.hasDeclaredColumns && !this.storedColumnNames().length) {
            return undefined;
        }

        return columnKeys.map((key, index) => this.columnHeaderFor(key, index));
    }


    private readTable(): ITableFieldRequired {
        const targetControl = this.getTargetElementControl();
        const rawValue = targetControl ? targetControl.value : this.localRawValue;

        if (typeof rawValue === 'string' && rawValue) {
            try {
                return JSON.parse(rawValue);
            } catch {
                return this.getDefaultTable();
            }
        }

        return this.getDefaultTable();
    }

    private safePatchValue(nextValue: string | null, emitEvent: boolean): void {
        const targetControl = this.getTargetElementControl();

        if (targetControl) {
            targetControl.patchValue(nextValue, { emitEvent });
            try {
                targetControl.updateValueAndValidity({ onlySelf: true, emitEvent });
            } catch {}
        } else {
            this.localRawValue = nextValue ?? undefined;
        }
    }

    private writeTable(
        next: Partial<ITableFieldRequired>,
        opts?: { emitEvent?: boolean; markDirty?: boolean }
    ): void {
        const current = this.readTable();

        const merged: ITableFieldRequired = {
            type: 'table',
            columnKeys: (Object.prototype.hasOwnProperty.call(next, 'columnKeys'))
                ? (next.columnKeys as string[])
                : current.columnKeys,
            columnNames: (Object.prototype.hasOwnProperty.call(next, 'columnNames'))
                ? next.columnNames
                : current.columnNames,
            rows: (Object.prototype.hasOwnProperty.call(next, 'rows'))
                ? (next.rows as Record<string, string>[])
                : current.rows,
            fileId: (Object.prototype.hasOwnProperty.call(next, 'fileId'))
                ? next.fileId
                : current.fileId,
            cid: (Object.prototype.hasOwnProperty.call(next, 'cid'))
                ? next.cid
                : current.cid,
            sizeBytes: (Object.prototype.hasOwnProperty.call(next, 'sizeBytes'))
                ? next.sizeBytes
                : current.sizeBytes,
            idbKey: (Object.prototype.hasOwnProperty.call(next, 'idbKey'))
                ? next.idbKey
                : current.idbKey,
        };

        const emitEvent = opts?.emitEvent ?? true;
        const markDirty = opts?.markDirty ?? true;

        const hasColumns = (merged.columnKeys?.length || 0) > 0;
        const hasRows = (merged.rows?.length || 0) > 0;
        const hasBack = !!((merged.idbKey || '').trim() || (merged.fileId || '').trim());
        const hasAnyData = hasColumns || hasRows || hasBack;

        const valueForControl: string | null = hasAnyData ? JSON.stringify(merged) : null;

        this.localRawValue = hasAnyData ? valueForControl! : undefined;
        this.safePatchValue(valueForControl, emitEvent);

        if (markDirty && !this.isFormArrayContainer(this.item?.control)) {
            this.item?.control?.markAsDirty();
            this.item?.control?.markAsTouched();
        }
    }

    get columnDefs(): ColDef[] {
        const table = this.readTable();
        return table.columnKeys.map((key, index) => ({
            field: key,
            headerName: this.columnHeaderFor(key, index),
            editable: !this.readonly,
            minWidth: 100,
            resizable: true,
        }));
    }

    get rowData(): Record<string, string>[] {
        return this.readTable().rows;
    }

    private localRawValue?: string;

    private isFormArrayContainer(control: any): boolean {
        return !!control && Array.isArray(control?.controls);
    }

    private getTargetElementControl(): any | null {
        if (!this.isFormArrayContainer(this.item?.control)) {
            return this.item?.control ?? null;
        }

        const list: any[] = Array.isArray((this.item as any)?.list) ? (this.item as any).list : [];
        const lastItem = list.length ? list[list.length - 1] : null;
        const elementControl = lastItem?.control ?? null;

        return elementControl && !this.isFormArrayContainer(elementControl) ? elementControl : null;
    }

    private async hasIdbRecord(idbKey: string): Promise<boolean> {
        const key = (idbKey || '').trim();
        if (!key) {
            return false;
        }
        try {
            const record = await this.idb.get(DB_NAME.TABLES, STORES_NAME.FILES_STORE, key);
            return !!record;
        } catch {
            return false;
        }
    }

    async ngOnInit(): Promise<void> {
        await this.ensureIdbStores();

        const current = this.readTable();
        const idbKey = (current.idbKey || '').trim();
        const hasLocal = await this.hasIdbRecord(idbKey);

        if (hasLocal) {
            const hasColumns = (current.columnKeys?.length || 0) > 0;
            const hasRows = (current.rows?.length || 0) > 0;
            const hasAnyData = hasColumns || hasRows || !!idbKey;
            this.safePatchValue(hasAnyData ? JSON.stringify(current) : null, false);
        } else {
            this.writeTable(
                {
                    columnKeys: Array.isArray(current.columnNames) && current.columnNames.length
                        ? (current.columnKeys ?? [])
                        : [],
                    columnNames: current.columnNames,
                    rows: [],
                    idbKey: undefined,
                    sizeBytes: undefined
                },
                { emitEvent: false, markDirty: false }
            );
        }

        this.setPreviewLimitMessage();
        this.hydrateFromFile(hasLocal)
        // this.hydrated = true;
    }

    ngOnDestroy(): void {
    }

    private async loadCsvTextFromIdb(idbKey: string): Promise<string | null> {
        const record: any = await this.idb.get(DB_NAME.TABLES, STORES_NAME.FILES_STORE, idbKey);

        if (!record || !record.blob) {
            return null;
        }

        const blob: Blob = record.blob;

        const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
        const isGzip = head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b;

        if (isGzip) {
            return await this.gzip.gunzipToText(blob);
        }

        return await blob.text();
    }

    private async loadCsvTextForEdit(): Promise<string | null> {
        const table = this.readTable();

        const idbKey = (table.idbKey || '').trim();
        if (idbKey) {
            const text = await this.loadCsvTextFromIdb(idbKey);
            if (text) { return text; }
        }

        const fileId = (table.fileId || '').trim();
        if (fileId) {
            const resp = await firstValueFrom(this.artifactService.getFileBlob(fileId));
            const gzBlob: Blob | undefined = resp instanceof Blob ? resp : (resp as any)?.body;
            if (!gzBlob) {
                throw new Error('No blob');
            }
            return await this.gzip.gunzipToText(gzBlob);
        }

        if (table.columnKeys.length && table.rows.length) {
            const file = this.csvService.toCsvFile(table.columnKeys, table.rows, 'table.csv', {
                delimiter: this.delimiter,
                bom: false,
                mime: 'text/csv;charset=utf-8',
                headerRow: this.headerRowForFile(table.columnKeys),
            });
            return await file.text();
        }

        return null;
    }

    private makePreview(
        columnKeys: string[],
        rows: Record<string, string>[],
        limitCols: number = 10,
        limitRows: number = 10
    ): { columnKeys: string[]; rows: Record<string, string>[] } {
        const previewColumnKeys = columnKeys.slice(0, Math.min(limitCols, columnKeys.length));

        const previewRows = rows.slice(0, Math.min(limitRows, rows.length)).map((row) => {
            const out: Record<string, string> = {};
            for (let i = 0; i < previewColumnKeys.length; i += 1) {
                const key = previewColumnKeys[i];
                out[key] = row[key] ?? '';
            }
            return out;
        });

        return { columnKeys: previewColumnKeys, rows: previewRows };
    }

    private buildCsvFile(
        columnKeys: string[],
        rows: Record<string, string>[],
        filename: string = 'table.csv'
    ): File {
        return this.csvService.toCsvFile(columnKeys, rows, filename, {
            delimiter: this.delimiter,
            bom: false,
            mime: 'text/csv;charset=utf-8',
            headerRow: this.headerRowForFile(columnKeys),
        });
    }

    async openModal(): Promise<void> {
        let parsedColumnKeys: string[] = [];
        let parsedRows: Record<string, string>[] = [];

        try {
            const csvText = await this.loadCsvTextForEdit();

            if (csvText) {
                const delimiter = this.delimiter;
                const parsed = this.csvService.parseCsvToTable(
                    csvText,
                    delimiter,
                    this.storedColumnKeys()
                );
                parsedColumnKeys = parsed.columnKeys;
                parsedRows = parsed.rows;
            } else {
                parsedColumnKeys = [];
                parsedRows = [];
            }
        } catch (e: any) {
            parsedColumnKeys = [];
            parsedRows = [];
        }

        if (this.hasDeclaredColumns) {
            parsedColumnKeys = this.declaredColumns().map((column) => column.key);
        }

        const columnDefs: ColDef[] = parsedColumnKeys.map((key, index) => ({
            field: key,
            headerName: this.columnHeaderFor(key, index),
            editable: !this.readonly,
            minWidth: 100,
            resizable: true,
        }));

        const ref = this.dialog.open(TableDialogComponent, {
            header: this.readonly ? 'View table' : 'Edit table',
            width: '90%',
            data: { columnDefs, rowData: parsedRows, fixedColumns: this.hasDeclaredColumns, readOnly: this.readonly,
                formulaActions: { column: (key: string) => this.columnFormula(key) } },
        })!;

        ref.onClose.subscribe(async (result: any) => {
            if (!result || this.readonly) { return; }

            const nextColumnKeys: string[] =
                (result.columnDefs || columnDefs)
                    .map((d: ColDef) => String(d.field || '').trim())
                    .filter(Boolean);

            const nextRows: Record<string, string>[] = result.rowData || parsedRows;

            try {
                const csvFile = this.buildCsvFile(nextColumnKeys, nextRows);
                const sizeBytes = csvFile.size;

                const gzippedFile =
                    await this.gzip.gzip(csvFile);

                const currentValue = this.readTable();
                const existingIdbKey = (currentValue.idbKey || '').trim();
                const idbKey = existingIdbKey || this.generateFreshIdbKey();

                await this.idb.put(DB_NAME.TABLES, STORES_NAME.FILES_STORE, {
                    id: idbKey,
                    blob: gzippedFile,
                    originalName: csvFile.name,
                    originalSize: sizeBytes,
                    gzSize: gzippedFile.size,
                    delimiter: this.delimiter,
                    createdAt: Date.now(),
                });

                const preview = this.makePreview(nextColumnKeys, nextRows, 10, 10);

                this.writeTable({
                    columnKeys: nextColumnKeys,
                    columnNames: this.headerRowForFile(nextColumnKeys),
                    rows: preview.rows,
                    sizeBytes,
                    idbKey,
                    fileId: undefined,
                    cid: undefined,
                });
            } catch (e: any) {
                this.writeTable({ columnKeys: nextColumnKeys, rows: nextRows });
                this.importError = e?.message || 'Failed to save table locally';
            }
        });
    }

    private generateFreshIdbKey(): string {
        return `${this.policyId}__${this.blockId}__${crypto.randomUUID()}`;
    }

    async onFileChange(event: Event): Promise<void> {
        const input = event.target as HTMLInputElement | null;
        const file = input?.files?.[0];

        if (!file) {
            return;
        }

        this.isImporting = true;
        this.importError = undefined;

        try {
            const delimiter = this.delimiter;
            const csvText = await file.text();

            const uploaded = this.csvService.parseCsvToTable(csvText, delimiter);
            const declared = this.declaredColumns();

            if (declared.length && uploaded.columnKeys.length !== declared.length) {
                const found = uploaded.columnKeys.length;
                this.importError =
                    `The file has ${found} ${found === 1 ? 'column' : 'columns'}, ` +
                    `but the schema declares ${declared.length}. ` +
                    `Columns must be separated by "${delimiter}". ` +
                    `Fix the file and upload it again.`;
                return;
            }

            const parsed = declared.length
                ? this.csvService.applyDeclaredColumns(uploaded, declared)
                : uploaded;

            const previewColumnCount = Math.min(10, parsed.columnKeys.length);
            const previewRowCount = Math.min(10, parsed.rows.length);

            const previewColumnKeys = parsed.columnKeys.slice(0, previewColumnCount);

            const previewRows = parsed.rows.slice(0, previewRowCount).map((row) => {
                const result: Record<string, string> = {};
                for (let index = 0; index < previewColumnKeys.length; index += 1) {
                    const key = previewColumnKeys[index];
                    result[key] = row[key] ?? '';
                }
                return result;
            });

            const columnNames = declared.length
                ? declared.map((column) => column.name)
                : undefined;

            const fileToStore = declared.length
                ? this.csvService.toCsvFile(parsed.columnKeys, parsed.rows, file.name, {
                    delimiter,
                    bom: false,
                    mime: 'text/csv;charset=utf-8',
                    headerRow: columnNames,
                })
                : file;

            const gzippedFile =
                await this.gzip.gzip(fileToStore);

            const currentValue = this.readTable();
            const existingIdbKey = (currentValue.idbKey || '').trim();
            const idbKey = existingIdbKey || this.generateFreshIdbKey();

            await this.idb.put(DB_NAME.TABLES, STORES_NAME.FILES_STORE, {
                id: idbKey,
                blob: gzippedFile,
                originalName: fileToStore.name,
                originalSize: fileToStore.size,
                gzSize: gzippedFile.size,
                delimiter,
                createdAt: Date.now(),
            });

            this.writeTable({
                columnKeys: parsed.columnKeys,
                columnNames,
                rows: previewRows,
                sizeBytes: fileToStore.size,
                idbKey,
                fileId: undefined,
                cid: undefined,
            });

            this.setPreviewLimitMessage();

        } catch (error: any) {
            this.importError = error?.message || 'Failed to import CSV';
        } finally {
            this.isImporting = false;
            if (input) {
                input.value = '';
            }
        }
    }

    public buildColumnHeader(index: number): string {
        let numberIndex = index;
        let label = '';

        for (;;) {
            label = String.fromCharCode((numberIndex % 26) + 65) + label;
            numberIndex = Math.floor(numberIndex / 26) - 1;
            if (numberIndex < 0) {
                break;
            }
        }

        return label;
    }

    private async clearIdbRecordIfAny(): Promise<void> {
        const table = this.readTable();
        const idbKey = (table.idbKey || '').trim();

        if (!idbKey) {
            return;
        }

        try {
            await this.idb.delete(DB_NAME.TABLES, STORES_NAME.FILES_STORE, idbKey);
        } catch (error) {
            console.warn('[table-field] Failed to delete IDB record:', error);
        }
    }

    async clearTable(): Promise<void> {
        this.isImporting = true;
        this.importError = undefined;

        try {
            await this.clearIdbRecordIfAny();

            this.writeTable(
                {
                    columnKeys: [],
                    rows: [],
                    fileId: undefined,
                    idbKey: undefined,
                    cid: undefined,
                    sizeBytes: undefined
                },
                { emitEvent: true, markDirty: true }
            );

            this.previewError = undefined;
        } finally {
            this.isImporting = false;
        }
    }

    private hydrateFromFile(hasLocal: boolean = false): void {
        if (this.hydrated) {
            return;
        }

        if (hasLocal) {
            this.hydrated = true;
            return;
        }

        if (!this.item || !this.item.control) {
            this.hydrated = true;
            return;
        }

        const tableValue = this.readTable();

        const hasColumns =
            Array.isArray(tableValue.columnKeys) &&
            tableValue.columnKeys.length > 0;

        const hasRows =
            Array.isArray(tableValue.rows) &&
            tableValue.rows.length > 0;

        const fileId =
            (tableValue.fileId ?? '').trim();

        const preset = this.item?.preset ? JSON.parse(this.item.preset) : undefined;
        const cid = (tableValue.cid ?? '').trim() || preset?.cid?.trim();

        if (!hasRows && fileId) {
            const delimiter = this.delimiter;

            this.artifactService
                .getFileBlob(fileId)
                .subscribe({
                    next: async (blob: Blob) => {
                        try {
                            const csvText =
                                await this.gzip.gunzipToText(blob);

                            const parsed =
                                this.csvService.parseCsvToTable(
                                    csvText,
                                    delimiter,
                                    this.storedColumnKeys()
                                );

                            const sizeBytes =
                                new Blob([csvText]).size;

                            this.writeTable(
                                {
                                    columnKeys: parsed.columnKeys,
                                    rows: parsed.rows,
                                    fileId,
                                    sizeBytes
                                },
                                {
                                    emitEvent: false,
                                    markDirty: false
                                }
                            );

                            this.hydrated = true;
                        } catch {
                            this.hydrated = true;
                        }
                    },
                    error: () => {
                        this.hydrated = true;
                    }
                });

            return;
        } else if (cid) {
            this.getFileByCid(cid);
        }

        this.hydrated = true;
    }

    private makeDownloadFileName(): string {
        const label = this.item && 'field' in this.item
            ? this.item.description
            : this.ownerField?.description;
        return tableCsvFileName(label);
    }

    async downloadCsv(): Promise<void> {
        try {
            const table = this.readTable();
            let csvText: string | null = null;

            const idbKey = (table.idbKey || '').trim();
            if (idbKey) {
                csvText = await this.loadCsvTextFromIdb(idbKey);
            }

            const fileId = (table.fileId || '').trim();
            if (!csvText && fileId) {
                const resp = await firstValueFrom(this.artifactService.getFileBlob(fileId));
                const gzBlob: Blob | undefined = resp instanceof Blob ? resp : (resp as any)?.body;
                if (!gzBlob) {
                    throw new Error('No blob');
                }
                csvText = await this.gzip.gunzipToText(gzBlob);
            }

            if (!csvText) {
                const delimiter = this.delimiter;
                const file = this.csvService.toCsvFile(
                    table.columnKeys || [],
                    table.rows || [],
                    'table.csv',
                    {
                        delimiter,
                        bom: false,
                        mime: 'text/csv;charset=utf-8',
                        headerRow: this.headerRowForFile(table.columnKeys || []),
                    }
                );
                csvText = await file.text();
            }

            const blob = new Blob([csvText || ''], { type: 'text/csv;charset=utf-8' });
            const objectUrl = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = objectUrl;
            anchor.download = this.makeDownloadFileName();
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            URL.revokeObjectURL(objectUrl);
        } catch (error) {
            this.importError = (error as any)?.message || 'Failed to download CSV';
        }
    }

    getFileByCid(cid:any){
        this.ipfsService.getFile(cid).subscribe(
                async (data: ArrayBuffer) => {
                    try {
                        const uint8 = new Uint8Array(data);
                        let csvText: string;

                        if (uint8.length >= 2 && uint8[0] === 0x1F && uint8[1] === 0x8B) {
                            csvText = await this.gzip.gunzipToText(data);
                        } else {
                            const decoder = new TextDecoder('utf-8');
                            csvText = decoder.decode(uint8);
                        }

                        const parsed = this.csvService.parseCsvToTable(
                            csvText,
                            this.delimiter,
                            this.storedColumnKeys()
                        );

                        const csvFile = this.buildCsvFile(parsed.columnKeys, parsed.rows);
                        const gzippedFile = await this.gzip.gzip(csvFile);

                        const currentValue = this.readTable();
                        const existingIdbKey = (currentValue.idbKey || '').trim();
                        const idbKey = existingIdbKey || this.generateFreshIdbKey();

                        await this.idb.put(DB_NAME.TABLES, STORES_NAME.FILES_STORE, {
                            id: idbKey,
                            blob: gzippedFile,
                            originalName: csvFile.name,
                            originalSize: csvFile.size,
                            gzSize: gzippedFile.size,
                            delimiter: this.delimiter,
                            createdAt: Date.now(),
                        });
                        
                        this.writeTable({
                            columnKeys: parsed.columnKeys,
                            rows: parsed.rows,
                            idbKey,
                            cid,
                            sizeBytes: csvFile.size,
                        });

                        this.hydrated = true;
                    } catch (e) {
                        console.error('error', e);
                        this.hydrated = true;
                    }
            });
    }
}
