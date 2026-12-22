import { TableFormulaCellComponent } from './table-formula-cell.component';
import { ITableFormulaActions } from './table-formula-actions';
import { TableFormulaHeaderComponent } from './table-formula-header.component';
import {Component, Input, OnInit} from '@angular/core';
import {
    BodyScrollEvent, CellEditingStoppedEvent, ColDef, GridApi, GridReadyEvent, ICellRendererParams,
    ModuleRegistry, AllCommunityModule, themeQuartz
} from 'ag-grid-community';
import { DynamicDialogRef, DynamicDialogConfig } from 'primeng/dynamicdialog';

ModuleRegistry.registerModules([AllCommunityModule]);

@Component({
    selector: 'app-table-dialog',
    templateUrl: './table-dialog.component.html',
    styleUrls: ['./table-dialog.component.scss'],
    standalone: false
})
export class TableDialogComponent implements OnInit {
    theme = themeQuartz.withParams({ rowHeight: 42, headerHeight: 48 });

    public readOnly: boolean = false;

    private fixedColumns: boolean = false;
    private fixedColumnKeys: string[] = [];

    private dataColumnDefs: ColDef[] = [];

    public columnDefs: ColDef[] = [];

    rowData: any[] = [];
    defaultColDef: ColDef = { editable: true, resizable: true, minWidth: 100 };

    private api?: GridApi;

    private initRows = 100;
    private initCols = 26;
    private rowGrowChunk = 100;
    private colGrowChunk = 10;
    private growThreshold = 10;

    private rowNumberCol: ColDef = {
        headerName: '№',
        colId: '__row__',
        minWidth: 48,
        pinned: 'left',
        suppressMovable: true,
        resizable: true,
        suppressSizeToFit: true,
        editable: false,
        sortable: false,
        filter: false,
        menuTabs: [],
        valueGetter: p => (p.node?.rowIndex ?? 0) + 1,
        cellClass: 'row-number-cell',
        headerClass: 'row-number-header'
    };

    constructor(
        private ref: DynamicDialogRef,
        private config: DynamicDialogConfig
    ) {}

    ngOnInit(): void {
        const data = (this.config?.data ?? {}) as {
            columnDefs?: ColDef[];
            rowData?: any[];
            readOnly?: boolean;
            fixedColumns?: boolean;
            formulaActions?: ITableFormulaActions;
        };

        this.readOnly = !!data.readOnly;

        if (data.columnDefs?.length) {
            this.dataColumnDefs = data.columnDefs.map(c => ({
                ...c,
                editable: !this.readOnly,
                ...(data.formulaActions?.cell ? {
                    cellRendererSelector: (params: ICellRendererParams) => data.formulaActions?.cell?.(String(c.field), params.node.sourceRowIndex)
                        ? { component: TableFormulaCellComponent, params: { formulaActions: data.formulaActions, columnKey: String(c.field) } }
                        : undefined
                } : {}),
                ...(data.formulaActions?.column(String(c.field)) ? {
                    headerComponentParams: {
                        ...c.headerComponentParams,
                        innerHeaderComponent: TableFormulaHeaderComponent,
                        innerHeaderComponentParams: { formulaActions: data.formulaActions, columnKey: String(c.field) }
                    }
                } : {})
            }));
        }
        if (data.rowData?.length) {
            this.rowData = data.rowData.map(r => ({ ...r }));
        }

        this.fixedColumns = !!data.fixedColumns && this.dataColumnDefs.length > 0;

        if (this.fixedColumns) {
            this.fixedColumnKeys = this.dataColumnDefs.map(def => String(def.field || ''));

            if (!this.rowData.length && !this.readOnly) {
                this.rowData = Array.from({ length: this.initRows }, () => this.makeEmptyRow());
            }
        } else if (!this.dataColumnDefs.length || (!this.rowData.length && !this.readOnly)) {
            this.initBlank(this.initRows, this.initCols);
        }

        this.columnDefs = [this.rowNumberCol, ...this.dataColumnDefs];
    }

    private updateRowNumberWidth(): void {
        if (!this.api) {
            return;
        }

        const totalRows = Math.max(1, this.rowData.length);
        const digitCount = Math.floor(Math.log10(totalRows)) + 1;
        const calculatedWidth = Math.max(56, 32 + digitCount * 10);

        this.api.setColumnWidths([
            {
                key: '__row__',
                newWidth: calculatedWidth
            }
        ]);
    }

    onGridReady(e: GridReadyEvent): void {
        this.api = e.api;
        setTimeout(() => {
            this.api?.sizeColumnsToFit();
            this.updateRowNumberWidth();
        }, 0);
    }

    onGridSizeChanged(): void {
        this.api?.sizeColumnsToFit();
        this.updateRowNumberWidth();
    }

    onPasteStart(ev: any): void {
        if (this.readOnly) {
            return;
        }

        const data: any[][] = ev?.data || [];
        if (!Array.isArray(data) || !data.length) {
            return;
        }

        const rows = data.length;
        const cols = Math.max(...data.map(r => r.length));
        const startRow = ev?.target?.rowIndex ?? 0;
        const startColKey = ev?.target?.column?.getColId?.() as string | undefined;
        const startCol = startColKey ? this.colIndexByKey(startColKey) : 0;
        this.ensureSize(startRow + rows, startCol + cols);
    }

    onCellEditStop(ev: CellEditingStoppedEvent): void {
        if (this.readOnly) {
            return;
        }

        const r = ev.rowIndex ?? 0;
        const c = this.colIndexByKey(ev.column.getColId());
        if (r >= this.rowData.length - 1) {
            this.ensureSize(this.rowData.length + this.rowGrowChunk, this.dataColumnDefs.length);
        }
        if (c >= this.dataColumnDefs.length - 1) {
            this.ensureSize(this.rowData.length, this.dataColumnDefs.length + this.colGrowChunk);
        }
    }

    onBodyScroll(_ev: BodyScrollEvent): void {
        if (!this.api) { return; }
        const lastIdx = this.api.getLastDisplayedRowIndex() ?? (this.rowData.length - 1);
        if (!this.readOnly && lastIdx >= this.rowData.length - this.growThreshold) {
            this.ensureSize(this.rowData.length + this.rowGrowChunk, this.dataColumnDefs.length);
        }

        const displayed: any[] = (this.api as any).getDisplayedCenterColumns?.() ?? [];
        const rightMost = displayed[displayed.length - 1];
        if (rightMost) {
            const idx = this.colIndexByKey(rightMost.getColId());
            if (idx >= this.dataColumnDefs.length - this.growThreshold) {
                this.ensureSize(this.rowData.length, this.dataColumnDefs.length + this.colGrowChunk);
            }
        }
    }

    private initBlank(rows: number, cols: number): void {
        this.dataColumnDefs = Array.from({ length: cols }, (_, i) => this.makeColDef(i));
        this.rowData = Array.from({ length: rows }, () => this.makeEmptyRow());
    }

    private ensureSize(minRows: number, minCols: number): void {
        let columnsChanged = false;
        let rowsChanged = false;

        if (!this.fixedColumns && minCols > this.dataColumnDefs.length) {
            const start = this.dataColumnDefs.length;
            for (let i = start; i < minCols; i++) {
                this.dataColumnDefs.push(this.makeColDef(i));
            }
            this.columnDefs = [this.rowNumberCol, ...this.dataColumnDefs];
            this.api?.setGridOption('columnDefs', this.columnDefs);
            columnsChanged = true;

            for (const row of this.rowData) {
                for (let i = start; i < minCols; i++) {
                    row[this.colKey(i)] ??= '';
                }
            }
        }

        if (minRows > this.rowData.length) {
            const extra = Array.from({ length: minRows - this.rowData.length }, () => this.makeEmptyRow());
            this.rowData = this.rowData.concat(extra);
            this.api?.setGridOption('rowData', this.rowData);
            rowsChanged = true;
        }

        if (columnsChanged) {
            this.api?.sizeColumnsToFit();
        }

        if (rowsChanged) {
            this.updateRowNumberWidth();
        }
    }

    private makeColDef(i: number): ColDef {
        const key = this.colKey(i);
        return { field: key, colId: key, headerName: this.colName(i), editable: !this.readOnly };
    }

    private makeEmptyRow(): any {
        const obj: any = {};
        for (const def of this.dataColumnDefs) { obj[String(def.field || '')] = ''; }
        return obj;
    }

    private colName(index: number): string {
        let n = index;
        let s = '';
        for (;;) { s = String.fromCharCode((n % 26) + 65) + s; n = Math.floor(n / 26) - 1; if (n < 0) { break; } }
        return s;
    }

    private colKey(i: number): string { return `C${i + 1}`; }
    private colIndexByKey(key: string): number {
        if (this.fixedColumns) {
            return this.fixedColumnKeys.indexOf(key);
        }
        return parseInt(key.slice(1), 10) - 1;
    }

    cancel(): void {
        this.ref.close(null);
    }

    save(): void {
        if (this.readOnly) {
            this.ref.close(null);
            return;
        }

        this.api?.stopEditing();
        this.ref.close({
            columnDefs: this.dataColumnDefs,
            rowData: this.rowData
        });
    }
}
