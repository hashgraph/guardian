import { Component } from '@angular/core';
import { DialogService, DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { PolicyFolder, PolicyItem, SchemaVariables } from '../../structures';
import { UntypedFormBuilder, UntypedFormGroup } from '@angular/forms';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { VCViewerDialog } from 'src/app/modules/schema-engine/vc-dialog/vc-dialog.component';
import { ArtifactService } from 'src/app/services/artifact.service';
import { CsvService } from 'src/app/services/csv.service';
import { GzipService } from 'src/app/services/gzip.service';
import { IndexedDbRegistryService } from 'src/app/services/indexed-db-registry.service';
import { SchemaFormRailState } from '../../../schema-engine/schema-form-nav/schema-form-rail-state.service';
import {
    hydrateDocumentTables,
    TABLE_TEST_MAX_CELLS
} from '../math-editor-dialog/math-model/table-hydration';

@Component({
    selector: 'test-code-dialog',
    templateUrl: './test-code-dialog.component.html',
    styleUrls: [
        './test-code-dialog.component.scss',
        '../../styles/properties.scss'
    ],
    providers: [SchemaFormRailState],
    standalone: false
})
export class TestCodeDialog {
    public initDialog = false;
    public loading = true;
    public title: string;
    public block: PolicyItem;
    public folder: PolicyFolder;
    public readonly: boolean;
    public step: string;
    public resultStep: string;
    public expression: string;
    public codeMirrorOptions: any = {
        theme: 'default',
        mode: 'javascript',
        styleActiveLine: true,
        lineNumbers: true,
        lineWrapping: true,
        foldGutter: false,
        gutters: [
            'CodeMirror-linenumbers',
        ],
        autoCloseBrackets: true,
        matchBrackets: true,
        lint: true,
        readonly: false,
        autoFocus: true
    };
    public codeMirrorOptions2: any = {
        theme: 'default',
        mode: 'javascript',
        styleActiveLine: true,
        lineNumbers: true,
        lineWrapping: true,
        foldGutter: false,
        gutters: [
            'CodeMirror-linenumbers',
        ],
        autoCloseBrackets: true,
        matchBrackets: true,
        lint: true,
        readonly: true,
        autoFocus: true
    };
    public result: any;
    public dataType: string;
    public schemaId: string;
    public schema: any;
    public jsonValue: string;
    public schemas!: SchemaVariables[];
    public policyId: string;
    public schemaValue: UntypedFormGroup;
    public fileExtension = 'json';
    public fileLabel = 'Add json .json file';
    public fileValue: any;
    public fileBuffer: any;
    public historyValue: any;
    public history: any[];
    public tag: string;
    public blockType: string;
    public isPolicy: boolean;
    public _value: any;
    public error: any;

    constructor(
        public ref: DynamicDialogRef,
        public config: DynamicDialogConfig,
        private fb: UntypedFormBuilder,
        private dialogService: DialogService,
        private policyEngineService: PolicyEngineService,
        private artifactService: ArtifactService,
        private gzipService: GzipService,
        private csvService: CsvService,
        private idb: IndexedDbRegistryService,
    ) {
        this.initDialog = false;
        this.title = this.config.header || '';
        this.block = this.config.data?.block;
        this.folder = this.config.data?.folder;
        this.readonly = this.config.data?.readonly;
        this.policyId = this.config.data?.policyId;
        this.step = 'prop';
        this.resultStep = 'output';
        this.dataType = 'schema';
        this.expression = this.block?.properties?.expression || '';
        this.jsonValue = '';
        this.schemas = this.block?.moduleVariables?.schemas || [];
        this.schemaValue = this.fb.group({});
        this.history = [];
        this.tag = this.block?.tag;
        this.blockType = this.block?.blockType;
        this.isPolicy = this.block?.rootParent.isPolicy;
    }

    ngOnInit() {
        this.initDialog = false;
    }

    ngAfterContentInit() {
        setTimeout(() => {
            this.initDialog = true;
            this.loadHistory();
        }, 100);
    }

    ngOnDestroy(): void {
    }

    public initForm($event: any) {
        this.schemaValue = $event;
    }

    public onClose(): void {
        this.ref.close(null);
    }

    public onChangeSchema() {
        this.schema = this.schemas?.find((s) => s.value === this.schemaId)?.data;
    }

    private loadHistory(): void {
        if (this.isPolicy) {
            this.policyEngineService
                .getBlockHistory(this.policyId, this.block?.tag)
                .subscribe((result) => {
                    this.history = result || [];
                    setTimeout(() => {
                        this.loading = false;
                    }, 1000);
                }, (e) => {
                    console.error(e.error);
                    this.loading = false;
                });
        } else {
            this.history = [];
            setTimeout(() => {
                this.loading = false;
            }, 1000);
        }
    }

    public async onTest(): Promise<void> {
        this.loading = true;
        const input = this.cloneValue(this.getValue());

        try {
            await hydrateDocumentTables(
                input,
                {
                    artifactService: this.artifactService,
                    gzipService: this.gzipService,
                    csvService: this.csvService,
                    idb: this.idb
                },
                { maxCells: TABLE_TEST_MAX_CELLS }
            );
        } catch (error) {
            this.loading = false;
            this.result = {
                input: '',
                logs: '',
                output: '',
                errors: String(error)
            };
            this.step = 'result';
            this.resultStep = 'errors';
            return;
        }

        const block = this.block.getJSON();
        const data = {
            type: this.dataType,
            input: 'RunEvent',
            output: 'RunEvent',
            document: input
        }
        this.policyEngineService
            .runBlock(this.policyId, {
                block,
                data
            })
            .subscribe((result) => {
                this.loading = true;
                this.result = {
                    input: result.input ? JSON.stringify(result.input, null, 4) : '',
                    logs: result.logs?.join('\r\n') || '',
                    output: result.output ? JSON.stringify(result.output, null, 4) : '',
                    errors: result.errors?.join('\r\n') || '',
                };
                this.step = 'result';
                if (result.errors?.length) {
                    this.resultStep = 'errors';
                } else {
                    this.resultStep = 'output';
                }
                setTimeout(() => {
                    this.loading = false;
                }, 1000);
            }, (e) => {
                console.error(e.error);
                this.loading = false;
                this.result = {
                    input: '',
                    logs: [],
                    output: '',
                    errors: [String(e.error)]
                };
            });
    }

    public onStep(step: string) {
        this.error = null;
        try {
            this._value = this.getJsonValue();
        } catch (error) {
            console.error(error);
            this.error = error?.toString();
            return;
        }
        this.step = step;
        this.setValue(this._value);
        if (this.step === 'result' || this.step === 'code') {
            this.loading = true;
            setTimeout(() => {
                this.loading = false;
            }, 1000);
        } else {
            this.loading = false;
        }
    }

    public onResultStep(step: string) {
        this.resultStep = step;
    }

    public importFromFile(event: any) {
        const reader = new FileReader()
        reader.readAsText(event);
        reader.addEventListener('load', (e: any) => {
            this.fileBuffer = e.target.result;
            this.fileValue = JSON.parse(this.fileBuffer);
        });
    }

    private cloneValue(value: any): any {
        if (value === null || value === undefined || typeof value !== 'object') {
            return value;
        }

        return JSON.parse(JSON.stringify(value));
    }

    private getValue() {
        switch (this.dataType) {
            case 'schema':
                return this.schemaValue.value;
            case 'json':
                try {
                    const json = JSON.parse(this.jsonValue);
                    return json;
                } catch (error) {
                    console.error(error)
                    return null;
                }
            case 'file':
                return this.fileValue;
            case 'history':
                return this.historyValue;
            default:
                return null;
        }
    }

    private getJsonValue() {
        switch (this.dataType) {
            case 'schema':
                return this.schemaValue.value;
            case 'json':
                const json = JSON.parse(this.jsonValue);
                return json;
            case 'file':
                return this.fileValue;
            case 'history':
                return this._value;
            default:
                return this._value;
        }
    }

    private setValue(value: any) {
        switch (this.dataType) {
            case 'schema':
                this._value = value;
                this.schemaValue.setValue(value);
                break;
            case 'json':
                this._value = value;
                try {
                    this.jsonValue = JSON.stringify(value, null, 4);
                } catch (error) {
                    console.error(error)
                }
                break;
            case 'file':
                this._value = value;
                try {
                    this.fileValue = JSON.stringify(value, null, 4);
                } catch (error) {
                    console.error(error)
                }
                break;
            case 'history':
                this._value = value;
                break;
            default:
                this._value = value;
                break;
        }
    }

    public onChangeCode() {
        if (this.block && this.block.properties) {
            this.block.properties.expression = this.expression;
        }
    }

    public getHeader() {
        switch (this.step) {
            case 'prop':
                return 'Properties';
            case 'data':
                return 'Input Data';
            case 'code':
                return 'Code';
            case 'result':
                return 'Result';
            default:
                return null;
        }
    }

    public viewDocument($event: any, item: any) {
        if ($event.stopPropagation) {
            $event.stopPropagation();
        }
        const dialogRef = this.dialogService.open(VCViewerDialog, {
            showHeader: false,
            width: '90%',
            styleClass: 'guardian-dialog',
            data: {
                dryRun: true,
                document: item.document,
                title: 'Document',
                type: 'JSON',
            }
        })!;
        dialogRef.onClose.subscribe(async (result) => { });
    }

    public onSelectHistory(item: any) {
        this.historyValue = item.id;
        for (const element of this.history) {
            element.selected = false;
        }
        item.selected = true;
    }
}
