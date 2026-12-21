import { Component, EventEmitter, Input, OnInit, Output, SimpleChanges, ViewEncapsulation } from '@angular/core';
import { IExternalDataSource } from '@guardian/interfaces';
import { PolicyBlock } from '../../../../structures';
import {
    BindingMode, IMappingRow, IParameterRow, addMappingRow, columnOn, parameterRows, pruneBindings, setBinding,
    toggleColumn, unmappedFields
} from '../../../data-sources/external-block-form';

/**
 * Settings for block of 'externalLookupAddon' type.
 */
@Component({
    selector: 'external-lookup-config',
    templateUrl: './external-lookup-config.component.html',
    styleUrls: ['./external-lookup-config.component.scss'],
    encapsulation: ViewEncapsulation.Emulated,
    standalone: false
})
export class ExternalLookupConfigComponent implements OnInit {
    @Input('block') currentBlock!: PolicyBlock;
    @Input('readonly') readonly!: boolean;
    @Output() onInit = new EventEmitter();

    private item!: PolicyBlock;

    public propHidden: any = { source: false, parameters: false, mapping: false, texts: false, columns: false };
    public properties!: any;
    public dataSources: IExternalDataSource[] = [];
    public dataSource: IExternalDataSource | null = null;
    public rows: IParameterRow[] = [];
    public formFields: { name: string; title: string }[] = [];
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
        this.properties.mapping = this.properties.mapping || [];
        if (this.properties.allowNew === undefined) {
            this.properties.allowNew = true;
        }
        const list = block.rootParent?.properties?.externalDataSources;
        this.dataSources = Array.isArray(list) ? list : [];
        this.formFields = this.loadFormFields(block);
        this.refresh();
    }

    /**
     * Fields of the schema of the request block this addon sits in
     */
    private loadFormFields(block: PolicyBlock): { name: string; title: string }[] {
        const schemaId = block.parent?.properties?.schema;
        const schema = (block.moduleVariables?.schemas || []).find((item: any) => item.value == schemaId)?.data;
        return (schema?.fields || []).map((field: any) => ({ name: field.name, title: field.title || field.name }));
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

    public get sourceOptions(): { label: string; value: string }[] {
        return (this.dataSource?.fields || []).map((field) => ({ label: field.label, value: field.path }));
    }

    /**
     * The form fields a mapping row can choose: its own and the ones not mapped yet
     */
    public fieldOptions(row: IMappingRow): { label: string; value: string }[] {
        const free = this.freeFormFields.map((field) => ({ label: field.title, value: field.name }));
        return [{ label: this.titleOf(row.field), value: row.field }, ...free];
    }

    public isColumn(path: string): boolean {
        return columnOn(this.properties.columns, path);
    }

    public setColumn(path: string, on: boolean) {
        this.properties.columns = toggleColumn(this.dataSource, this.properties.columns, path, on);
        this.onSave();
    }

    public get freeFormFields() {
        return unmappedFields(this.formFields, this.properties.mapping);
    }

    public labelOf(path: string): string {
        return this.dataSource?.fields.find((field) => field.path === path)?.label || path;
    }

    public titleOf(name: string): string {
        return this.formFields.find((field) => field.name === name)?.title || name;
    }

    public onDataSource() {
        this.properties.columns = [];
        this.properties.mapping = [];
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

    public addMapping() {
        const field = this.freeFormFields[0]?.name;
        if (field) {
            this.properties.mapping = addMappingRow(this.properties.mapping, field, this.dataSource?.fields[0]?.path || '');
            this.onSave();
        }
    }

    public removeMapping(index: number) {
        this.properties.mapping = this.properties.mapping.filter((_: IMappingRow, i: number) => i !== index);
        this.onSave();
    }

    public onHide(item: any, prop: any) {
        item[prop] = !item[prop];
    }

    public onSave() {
        this.item.changed = true;
    }
}
