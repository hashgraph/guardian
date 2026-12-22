import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { DialogService } from 'primeng/dynamicdialog';
import { Subject, takeUntil } from 'rxjs';
import { GenerateUUIDv4, IExternalConnection, IExternalDataSource } from '@guardian/interfaces';
import { ExternalConnectionsService } from 'src/app/services/external-connections.service';
import { CustomConfirmDialogComponent } from 'src/app/modules/common/custom-confirm-dialog/custom-confirm-dialog.component';
import { PolicyTemplate } from '../../structures';
import { DataSourceDeleteDialogComponent } from './data-source-delete-dialog.component';
import { DataSourceDialogComponent } from './data-source-dialog.component';
import {
    downloadJson,
    emptyDataSource,
    exportFileName,
    fieldsSummary,
    importDataSources,
    parameterInput,
    parseImport,
    serializeExport,
    usedBy
} from './data-source-form';

/**
 * The Data sources section of Policy Details: a collapsible summary per data source, with Edit, Export and Delete,
 * and Import, Export all and Add data source. Editing opens the data source editor.
 */
@Component({
    selector: 'policy-data-sources',
    templateUrl: './policy-data-sources.component.html',
    styleUrls: ['./policy-data-sources.component.scss'],
    standalone: false
})
export class PolicyDataSourcesComponent implements OnInit, OnDestroy {
    @Input() policy!: PolicyTemplate;
    @Input() readonly: boolean = false;

    /**
     * The list of data sources was changed: the policy has to be saved, a reload would lose it
     */
    @Output() changed = new EventEmitter<void>();

    public collapsed: { [id: string]: boolean } = {};
    public connections: IExternalConnection[] = [];
    public message: string = '';

    /**
     * The message with the name of a downloaded file set apart, so the template can show it in monospace
     */
    public get messageParts(): { text: string, file: boolean }[] {
        return (this.message || '').split(/([^\s]+\.json)/).filter(Boolean).map((text) => ({ text, file: /\.json$/.test(text) }));
    }
    public error: string = '';

    private readonly destroy$ = new Subject<void>();

    constructor(
        private dialogService: DialogService,
        private connectionsService: ExternalConnectionsService
    ) {
    }

    ngOnInit(): void {
        // a user without the permission to read connections gets no status, not an error.
        // The list is filled in place: an editor opened before the answer holds this same array.
        this.connectionsService.list().pipe(takeUntil(this.destroy$)).subscribe((list) => {
            this.connections.splice(0, this.connections.length, ...(list || []));
        }, () => {
            this.connections.splice(0, this.connections.length);
        });
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    public get list(): IExternalDataSource[] {
        return this.policy.externalDataSources;
    }

    public connectionState(ds: IExternalDataSource): 'ready' | 'nokey' | 'missing' | 'unknown' {
        if (!this.connections.length) {
            return 'unknown';
        }
        const connection = this.connections.find((c) => c.name === ds.connection);
        return !connection ? 'missing' : connection.keySet ? 'ready' : 'nokey';
    }

    public fixed(ds: IExternalDataSource): string[] {
        return ds.parameters.filter((p) => p.mode === 'fixed' && p.name).map((p) => `${p.name}=${p.value ?? ''}`);
    }

    public filters(ds: IExternalDataSource): { name: string, count: number | null, hover: string }[] {
        return ds.parameters.filter((p) => p.mode === 'filter' && p.name).map((p) => {
            const options = parameterInput(p) === 'options' ? (p.options || []) : null;
            return {
                name: p.name,
                count: options ? options.length : null,
                hover: options ? options.map((o) => o.label || o.value).join(', ') : ''
            };
        });
    }

    public fields(ds: IExternalDataSource): string {
        return fieldsSummary(ds);
    }

    public used(ds: IExternalDataSource): string[] {
        return usedBy(this.policy.allBlocks, ds.id);
    }

    public isCollapsed(ds: IExternalDataSource): boolean {
        return !!this.collapsed[ds.id];
    }

    public toggle(ds: IExternalDataSource): void {
        this.collapsed[ds.id] = !this.collapsed[ds.id];
    }

    public onAdd(): void {
        this.edit(emptyDataSource(GenerateUUIDv4(), this.connections.length === 1 ? this.connections[0].name : ''), true);
    }

    public onEdit(ds: IExternalDataSource): void {
        this.edit(ds, false);
    }

    private edit(ds: IExternalDataSource, isNew: boolean): void {
        const ref = this.dialogService.open(DataSourceDialogComponent, {
            showHeader: false,
            width: '94vw',
            styleClass: 'guardian-dialog ds-editor-dialog',
            data: {
                dataSource: ds,
                isNew,
                readonly: this.readonly,
                policyId: this.policy.id,
                connections: this.connections
            }
        });
        ref?.onClose.pipe(takeUntil(this.destroy$)).subscribe((result: IExternalDataSource | null) => {
            if (result) {
                this.save(result);
            }
        });
    }

    private save(ds: IExternalDataSource): void {
        const list = this.list;
        const index = list.findIndex((item) => item.id === ds.id);
        this.policy.externalDataSources = index >= 0
            ? list.map((item, i) => (i === index ? ds : item))
            : [...list, ds];
        this.message = '';
        this.changed.emit();
    }

    public onDelete(ds: IExternalDataSource): void {
        const blocks = this.used(ds);
        const ref = this.dialogService.open(DataSourceDeleteDialogComponent, {
            showHeader: false,
            width: '500px',
            styleClass: 'guardian-dialog ds-delete-dialog',
            data: {
                header: `Delete “${ds.name}”?`,
                blocks,
                text: blocks.length
                    ? `Used by ${blocks.join(', ')}. Those blocks will show a configuration error until they pick another data source.`
                    : 'No block uses this data source.',
            }
        });
        ref?.onClose.pipe(takeUntil(this.destroy$)).subscribe((result: string) => {
            if (result === 'Delete') {
                this.remove(ds);
            }
        });
    }

    private remove(ds: IExternalDataSource): void {
        this.policy.externalDataSources = this.list.filter((item) => item.id !== ds.id);
        this.changed.emit();
    }

    public onExport(ds: IExternalDataSource): void {
        downloadJson(exportFileName(ds.name), serializeExport([ds]));
        this.message = `Downloaded ${exportFileName(ds.name)}. The connection is referenced by name; nothing secret is included.`;
    }

    public onExportAll(): void {
        const name = `${(this.policy.name || 'policy').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}.data-sources.json`;
        downloadJson(name, serializeExport(this.list));
        this.message = `Downloaded ${name} (${this.list.length} data ${this.list.length === 1 ? 'source' : 'sources'}). Connections are referenced by name; nothing secret is included.`;
    }

    public onImportFile(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input?.files?.[0];
        if (!file) {
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            this.importText(String(reader.result || ''));
            input.value = '';
        };
        reader.readAsText(file);
    }

    /**
     * Adds the data sources of an exported file. When names already exist, asks whether to replace them.
     * @param text File content
     */
    public importText(text: string): void {
        const { dataSources, error } = parseImport(text);
        this.error = error || '';
        if (error) {
            return;
        }
        const names = dataSources.filter((item) => this.list.some((d) => d.name === item.name)).map((item) => item.name);
        if (!names.length) {
            this.applyImport(dataSources, false);
            return;
        }
        const ref = this.dialogService.open(CustomConfirmDialogComponent, {
            showHeader: false,
            width: '500px',
            styleClass: 'guardian-dialog',
            data: {
                header: 'Data sources already exist',
                text: `${names.join(', ')} ${names.length === 1 ? 'exists' : 'exist'} in this policy.`,
                buttons: [
                    { name: 'Cancel', class: 'secondary' },
                    { name: 'Keep both', class: 'secondary' },
                    { name: 'Replace', class: 'primary' }
                ]
            }
        });
        ref?.onClose.pipe(takeUntil(this.destroy$)).subscribe((result: string) => {
            if (result === 'Replace' || result === 'Keep both') {
                this.applyImport(dataSources, result === 'Replace');
            }
        });
    }

    private applyImport(incoming: IExternalDataSource[], replace: boolean): void {
        this.policy.externalDataSources = importDataSources(this.list, incoming, replace, GenerateUUIDv4);
        this.message = `Imported ${incoming.length} data ${incoming.length === 1 ? 'source' : 'sources'}.`;
        this.changed.emit();
    }
}
