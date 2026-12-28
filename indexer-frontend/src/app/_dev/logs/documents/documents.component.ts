import { Component, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { DialogService, DynamicDialogRef } from 'primeng/dynamicdialog';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { Table, TableModule } from 'primeng/table';
import { DataDialog } from '../data-dialog/data-dialog';
import { LogsService } from './../../services/logs.service';

const EMPTY_OPTION = { value: null, label: 'None' };

@Component({
    selector: 'app-documents',
    templateUrl: './documents.component.html',
    styleUrl: './documents.component.scss',
    standalone: true,
    imports: [
        FormsModule,
        InputTextModule,
        SelectModule,
        TableModule,
        PaginatorModule
    ]
})
export class DocumentsComponent {
    public loading: boolean = true;

    public pageIndex: number = 0;
    public pageSize: number = 20;
    public total: number = 0;
    public items: any[] = [];
    public orderField: string = '';
    public orderDir: string = '';

    @ViewChild(Table) table!: Table;

    private dialogRef: DynamicDialogRef | null = null;

    public filters: any = {
        actions: [EMPTY_OPTION],
        statuses: [EMPTY_OPTION],
        types: [EMPTY_OPTION],
        currentStatus: '',
        currentAction: '',
        currentType: '',
        currentTimestamp: '',
    }

    constructor(
        private logsService: LogsService,
        private dialogService: DialogService
    ) {
    }

    ngOnInit() {
        this.loading = true;
        this.loadFilters();
    }

    ngOnDestroy(): void {
        this.dialogRef?.close();
    }

    private loadFilters() {
        this.loading = true;
        this.logsService.getDocumentFilters().subscribe({
            next: (filters) => {
                this.filters.actions = [EMPTY_OPTION];
                this.filters.statuses = [EMPTY_OPTION];
                this.filters.types = [EMPTY_OPTION];
                if (filters) {
                    if (Array.isArray(filters.actions)) {
                        for (const value of filters.actions) {
                            this.filters.actions.push({
                                value: value,
                                label: value
                            })
                        }
                    }
                    if (Array.isArray(filters.statuses)) {
                        for (const value of filters.statuses) {
                            this.filters.statuses.push({
                                value: value,
                                label: value
                            })
                        }
                    }
                    if (Array.isArray(filters.types)) {
                        for (const value of filters.types) {
                            this.filters.types.push({
                                value: value,
                                label: value
                            })
                        }
                    }
                }
                this.loadData();
            },
            error: ({ message }) => {
                this.loading = false;
                console.error(message);
            }
        });
    }

    private loadData() {
        this.loading = true;

        const option: any = {
            pageIndex: this.pageIndex,
            pageSize: this.pageSize,
        };
        if (this.orderDir) {
            option.orderDir = this.orderDir.toUpperCase();
            option.orderField = this.orderField;
        }
        if (this.filters.currentStatus) {
            option.status = this.filters.currentStatus;
        }
        if (this.filters.currentType) {
            option.type = this.filters.currentType;
        }
        if (this.filters.currentAction) {
            option.action = this.filters.currentAction;
        }
        if (this.filters.currentTimestamp) {
            option.timestamp = this.filters.currentTimestamp;
        }
        this.logsService.getDocuments(option).subscribe({
            next: (messages) => {
                if (messages) {
                    const { items, total } = messages;
                    this.items = items;
                    this.total = total;
                } else {
                    this.items = [];
                    this.total = 0;
                }
                for (const row of this.items) {
                    row.__options = JSON.stringify(row.options);
                    row.__documents = JSON.stringify(row.documents);
                    row.__files = JSON.stringify(row.files);
                }
                setTimeout(() => {
                    this.loading = false;
                }, 500);
            },
            error: ({ message }) => {
                this.loading = false;
                console.error(message);
            }
        });
    }

    public onPage({ page = 0, rows = this.pageSize }: PaginatorState) {
        this.pageIndex = page;
        this.pageSize = rows;
        this.loadData();
    }

    public onSort({ field, order }: { field: string; order: number }) {
        const isThirdClick = this.orderField === field && this.orderDir === 'desc';
        if (isThirdClick) {
            this.table.reset();
            this.orderDir = '';
        } else {
            this.orderDir = order > 0 ? 'asc' : 'desc';
        }
        this.orderField = field;
        this.loadData();
    }

    public onFilter() {
        this.pageIndex = 0;
        this.loadData();
    }

    public onInput(event: any) {
        const value = (event.target.value || '').trim();
        let timestamp: string = '';
        if (/[0-9]{10}\.[0-9]{9}/.test(value)) {
            timestamp = value;
        }
        if (this.filters.currentTimestamp !== timestamp) {
            this.filters.currentTimestamp = timestamp;
            this.pageIndex = 0;
            this.loadData();
        }
    }

    public onDetails(text: any, isArray: boolean) {
        let data: string;
        try {
            if (isArray) {
                const a = text.map((e: any) => JSON.parse(e));
                data = JSON.stringify(a, null, 4);
            } else {
                data = JSON.stringify(text, null, 4);
            }
        } catch (error) {
            data = text;
        }
        this.dialogRef = this.dialogService.open(DataDialog, {
            showHeader: false,
            dismissableMask: true,
            width: '1000px',
            contentStyle: { padding: '0' },
            data: { data },
        }) || this.dialogRef;
    }
}
