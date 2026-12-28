import { Component, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { DialogService, DynamicDialogRef } from 'primeng/dynamicdialog';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { Table, TableModule } from 'primeng/table';
import { DataDialog } from '../data-dialog/data-dialog';
import { LogsService } from './../../services/logs.service';

@Component({
    selector: 'app-messages',
    templateUrl: './messages.component.html',
    styleUrl: './messages.component.scss',
    standalone: true,
    imports: [
        FormsModule,
        InputTextModule,
        SelectModule,
        TableModule,
        PaginatorModule
    ]
})
export class MessagesComponent {
    public loading: boolean = true;

    public pageIndex: number = 0;
    public pageSize: number = 20;
    public total: number = 0;
    public items: any[] = [];
    public orderField: string = '';
    public orderDir: string = '';

    public readonly types = [
        { value: null, label: 'None' },
        { value: 'Message', label: 'Message' },
        { value: 'Chunk', label: 'Chunk' }
    ];

    public readonly statuses = [
        { value: null, label: 'None' },
        { value: 'COMPRESSING', label: 'Compressing' },
        { value: 'COMPRESSED', label: 'Compressed' },
        { value: 'LOADING', label: 'Loading' },
        { value: 'LOADED', label: 'Loaded' },
        { value: 'UNSUPPORTED', label: 'Unsupported' },
        { value: 'ERROR', label: 'Error' }
    ];

    @ViewChild(Table) table!: Table;

    private dialogRef: DynamicDialogRef | null = null;

    public status: string = '';
    public type: string = '';
    public timestamp: string = '';
    
    constructor(
        private logsService: LogsService,
        private dialogService: DialogService
    ) {
    }

    ngOnInit() {
        this.loading = true;
        this.loadData();
    }

    ngOnDestroy(): void {
        this.dialogRef?.close();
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
        if (this.status) {
            option.status = this.status;
        }
        if (this.type) {
            option.type = this.type;
        }
        if (this.timestamp) {
            option.timestamp = this.timestamp;
        }
        this.logsService.getMessages(option).subscribe({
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
                    row.__message = this.parsMessage(row.message);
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

    private parsMessage(buffer: string): string {
        try {
            return atob(buffer);
        } catch (error) {
            return buffer
        }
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
        if (this.timestamp !== value) {
            this.timestamp = value;
            this.pageIndex = 0;
            this.loadData();
        }
    }

    public onDetails(buffer: any) {
        let data: string;
        try {
            data = JSON.stringify(JSON.parse(atob(buffer)), null, 4);
        } catch (error) {
            data = buffer;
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
