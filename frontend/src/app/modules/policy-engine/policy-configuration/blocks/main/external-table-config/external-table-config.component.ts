import { Component, EventEmitter, Input, OnInit, Output, SimpleChanges, ViewEncapsulation } from '@angular/core';
import { IExternalDataSource } from '@guardian/interfaces';
import { PolicyBlock } from '../../../../structures';
import {
    BindingMode, IParameterRow, columnOn, parameterRows, pruneBindings, setBinding, toggleColumn
} from '../../../data-sources/external-block-form';

/**
 * Settings for block of 'externalTableBlock' type.
 */
@Component({
    selector: 'external-table-config',
    templateUrl: './external-table-config.component.html',
    styleUrls: ['./external-table-config.component.scss'],
    encapsulation: ViewEncapsulation.Emulated,
    standalone: false
})
export class ExternalTableConfigComponent implements OnInit {
    @Input('block') currentBlock!: PolicyBlock;
    @Input('readonly') readonly!: boolean;
    @Output() onInit = new EventEmitter();

    private item!: PolicyBlock;

    public propHidden: any = { source: false, parameters: false, columns: false, ui: false };
    public properties!: any;
    public dataSources: IExternalDataSource[] = [];
    public dataSource: IExternalDataSource | null = null;
    public rows: IParameterRow[] = [];
    public modeOptions = [
        { label: 'Data source default', value: 'default' },
        { label: 'Fixed value', value: 'fixed' },
        { label: 'Show as a filter', value: 'filter' }
    ];

    ngOnInit(): void {
        this.onInit.emit(this);
        this.load(this.currentBlock);
    }

    ngOnChanges(changes: SimpleChanges) {
        this.load(this.currentBlock);
    }

    load(block: PolicyBlock) {
        this.item = block;
        this.properties = block.properties;
        this.properties.parameters = this.properties.parameters || {};
        this.properties.columns = this.properties.columns || [];
        const list = block.rootParent?.properties?.externalDataSources;
        this.dataSources = Array.isArray(list) ? list : [];
        this.refresh();
    }

    private refresh() {
        this.dataSource = this.dataSources.find((ds) => ds.id === this.properties.dataSource) || null;
        this.rows = parameterRows(this.dataSource, this.properties.parameters);
    }

    public get missing(): boolean {
        return !!this.properties?.dataSource && !this.dataSource;
    }

    /**
     * The data sources of the policy for the select: the name, the method and the path
     */
    public get dataSourceOptions(): { label: string; value: string }[] {
        return this.dataSources.map((ds) => ({ label: `${ds.name} · ${ds.method} ${ds.path}`, value: ds.id }));
    }

    public isColumn(path: string): boolean {
        return columnOn(this.properties.columns, path);
    }

    public setColumn(path: string, on: boolean) {
        this.properties.columns = toggleColumn(this.dataSource, this.properties.columns, path, on);
        this.onSave();
    }

    public onDataSource() {
        this.properties.columns = [];
        this.dataSource = this.dataSources.find((ds) => ds.id === this.properties.dataSource) || null;
        this.properties.parameters = pruneBindings(this.dataSource, { ...this.properties.parameters });
        this.refresh();
        this.onSave();
    }

    public onMode(row: IParameterRow, mode: BindingMode) {
        row.mode = mode;
        this.properties.parameters = setBinding({ ...this.properties.parameters }, row.name, mode, row.value);
        this.onSave();
    }

    public onValue(row: IParameterRow) {
        if (row.mode === 'fixed') {
            this.properties.parameters = setBinding({ ...this.properties.parameters }, row.name, 'fixed', row.value);
            this.onSave();
        }
    }

    public onHide(item: any, prop: any) {
        item[prop] = !item[prop];
    }

    public onSave() {
        this.item.changed = true;
    }
}
