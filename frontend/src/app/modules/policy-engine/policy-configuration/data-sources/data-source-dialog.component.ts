import { Component, OnInit } from '@angular/core';
import { DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { IExternalConnection, IExternalDataSource, IExternalParameter } from '@guardian/interfaces';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import {
    dataSourceProblems,
    downloadJson,
    exportFileName,
    IResponseNode,
    newParameter,
    optionsFromResponse,
    parameterInput,
    ParameterInput,
    pickFromResponse,
    requestLine,
    responseTree,
    serializeExport,
    setParameterInput,
    setParameterUse
} from './data-source-form';

/**
 * Editor of one data source, with the Try it panel. It works on a copy: Cancel changes nothing.
 */
@Component({
    selector: 'app-data-source-dialog',
    templateUrl: './data-source-dialog.component.html',
    styleUrls: ['./data-source-dialog.component.scss'],
    standalone: false
})
export class DataSourceDialogComponent implements OnInit {
    public ds!: IExternalDataSource;
    public isNew: boolean = false;
    public readonly: boolean = false;
    public policyId: string = '';
    public connections: IExternalConnection[] = [];
    /**
     * Sample values of the filters, by parameter name
     */
    public samples: { [name: string]: string } = {};
    public optionsOpen: number | null = null;
    public submitted: boolean = false;

    public trying: boolean = false;
    public result: any = null;
    public parsed: any = null;
    public tree: IResponseNode[] = [];

    public readonly uses = [
        { label: 'Fixed value', value: 'fixed' },
        { label: 'Filter for users', value: 'filter' }
    ];
    public readonly inputs = [
        { label: 'Text', value: 'text' },
        { label: 'List of options', value: 'options' },
        { label: 'Date', value: 'date' }
    ];

    constructor(
        public ref: DynamicDialogRef,
        public config: DynamicDialogConfig,
        private policyEngine: PolicyEngineService
    ) {
    }

    ngOnInit(): void {
        const data = this.config.data || {};
        this.ds = JSON.parse(JSON.stringify(data.dataSource));
        this.isNew = !!data.isNew;
        this.readonly = !!data.readonly;
        this.policyId = data.policyId;
        this.connections = data.connections || [];
    }

    public get problems(): string[] {
        return dataSourceProblems(this.ds);
    }

    public get filters(): IExternalParameter[] {
        return this.ds.parameters.filter((p) => p.name && p.mode === 'filter');
    }

    public get requestLine(): string {
        return requestLine(this.ds, this.samples);
    }

    public get connection(): IExternalConnection | undefined {
        return this.connections.find((c) => c.name === this.ds.connection);
    }

    /**
     * The connection is listed, so it exists on this instance; an empty list means the user may not read it
     */
    public get connectionState(): 'ready' | 'nokey' | 'missing' | 'unknown' {
        if (!this.ds.connection) {
            return 'unknown';
        }
        if (!this.connections.length) {
            return 'unknown';
        }
        const connection = this.connection;
        return !connection ? 'missing' : connection.keySet ? 'ready' : 'nokey';
    }

    public get canTry(): boolean {
        return !this.trying && !!this.ds.connection && !!this.policyId && this.connectionState !== 'missing';
    }

    public get statusClass(): string {
        const status = this.result?.status;
        return status >= 200 && status < 300 ? 'ok' : 'bad';
    }

    public input(parameter: IExternalParameter): ParameterInput {
        return parameterInput(parameter);
    }

    public addParameter(): void {
        this.ds.parameters.push(newParameter());
    }

    public removeParameter(index: number): void {
        const [removed] = this.ds.parameters.splice(index, 1);
        if (removed?.name) {
            delete this.samples[removed.name];
        }
        this.optionsOpen = null;
    }

    public setUse(parameter: IExternalParameter, use: 'fixed' | 'filter'): void {
        setParameterUse(parameter, use);
    }

    public setInput(parameter: IExternalParameter, input: ParameterInput): void {
        setParameterInput(parameter, input);
    }

    public toggleOptions(index: number): void {
        this.optionsOpen = this.optionsOpen === index ? null : index;
    }

    public addOption(parameter: IExternalParameter): void {
        parameter.options = [...(parameter.options || []), { value: '', label: '' }];
    }

    public removeOption(parameter: IExternalParameter, index: number): void {
        parameter.options = (parameter.options || []).filter((_, i) => i !== index);
    }

    public takeValues(parameter: IExternalParameter): void {
        if (!this.parsed) {
            return;
        }
        const taken = optionsFromResponse(this.ds, this.parsed, parameter.name);
        const known = new Set((parameter.options || []).map((o) => o.value));
        parameter.options = [...(parameter.options || []), ...taken.filter((o) => !known.has(o.value))];
    }

    public removeField(index: number): void {
        this.ds.fields.splice(index, 1);
    }

    /**
     * An element of a list has no key of its own in the response
     */
    public isItem(node: IResponseNode): boolean {
        return node.path.endsWith(']');
    }

    public valueClass(node: IResponseNode): string {
        return node.preview.startsWith('"') ? 'ds-str' : /^-?\d/.test(node.preview) ? 'ds-num' : 'ds-plain';
    }

    public isPicked(node: IResponseNode): boolean {
        const items = this.ds.response.itemsPath;
        if (node.path === items && items) {
            return true;
        }
        if (node.path === this.ds.response.totalPath && node.path) {
            return true;
        }
        const prefix = items ? `${items}[0].` : '';
        return !!prefix && node.path.startsWith(prefix) && this.ds.fields.some((f) => f.path === node.path.slice(prefix.length));
    }

    public pick(node: IResponseNode): void {
        if (this.readonly || !this.parsed) {
            return;
        }
        pickFromResponse(this.ds, this.parsed, node.path);
    }

    public send(): void {
        if (!this.canTry) {
            return;
        }
        this.trying = true;
        this.result = null;
        this.parsed = null;
        this.tree = [];
        const filters: { [name: string]: string } = {};
        for (const parameter of this.filters) {
            const value = this.samples[parameter.name];
            if (value) {
                filters[parameter.name] = value;
            }
        }
        this.policyEngine.tryDataSource(this.policyId, {
            dataSource: this.ds,
            filters,
            page: this.ds.paging?.firstPage ?? 1,
            pageSize: 1
        }).subscribe((result) => {
            this.trying = false;
            this.result = result;
            this.showBody(result?.raw);
        }, (e) => {
            this.trying = false;
            this.result = { error: { message: e?.error?.message || e?.message || 'The request failed' } };
        });
    }

    private showBody(raw: string | undefined): void {
        try {
            this.parsed = JSON.parse(raw || '');
            this.tree = responseTree(this.parsed);
        } catch {
            this.parsed = null;
            this.tree = [];
        }
    }

    public onExport(): void {
        downloadJson(exportFileName(this.ds.name), serializeExport([this.ds]));
    }

    public onSave(): void {
        this.submitted = true;
        if (this.problems.length) {
            return;
        }
        this.ref.close(this.ds);
    }

    public onCancel(): void {
        this.ref.close(null);
    }
}
