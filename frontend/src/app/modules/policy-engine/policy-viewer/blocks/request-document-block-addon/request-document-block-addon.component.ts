import {
    ChangeDetectorRef,
    Component,
    Input,
    OnInit,
    inject,
} from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup } from '@angular/forms';
import { DocumentGenerator, ISchema, IUser, PresetPath, Schema, PolicyStatus } from '@guardian/interfaces';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { PolicyHelper } from 'src/app/services/policy-helper.service';
import { ProfileService } from 'src/app/services/profile.service';
import { WebSocketService } from 'src/app/services/web-socket.service';
import { DialogService } from 'primeng/dynamicdialog';
import { AbstractUIBlockComponent } from '../models/abstract-ui-block.component';
import { RequestDocumentFormComponent } from '../request-document-block/form/request-document-form.component';
import { TablePersistenceService } from 'src/app/services/table-persistence.service';
import { GeoFilePersistenceService } from 'src/app/services/geo-file-persistence.service';
import { FormTakeoverService } from '../../form-takeover/form-takeover.service';
import { SchemaRulesService } from 'src/app/services/schema-rules.service';
import { SchemaService } from 'src/app/services/schema.service';

interface IRequestDocumentAddonData {
    readonly: boolean;
    schema: ISchema;
    active: boolean;
    relayerAccount: boolean;
    enableAdditionalData: boolean;
    data: any;
    buttonName: string;
    hideWhenDiscontinued?: boolean;
    uiClass: string;
    dialogTitle: string;
    presetSchema?: any;
    presetFields: any[];
    presetConditions?: any[];
    user?: { username?: string, hederaAccountId?: string };
    restoreData: any;
    lookup?: { id: string };
}

/**
 * Component for display block of 'requestVcDocumentBlockAddon' types.
 */
@Component({
    selector: 'request-document-block-addon',
    templateUrl: './request-document-block-addon.component.html',
    styleUrls: ['./request-document-block-addon.component.scss'],
    standalone: false
})
export class RequestDocumentBlockAddonComponent
    extends AbstractUIBlockComponent<IRequestDocumentAddonData>
    implements OnInit {

    @Input('id') override id!: string;
    @Input('policyId') override policyId!: string;
    @Input('static') override static!: any;
    @Input('dryRun') dryRun!: any;
    @Input('savepointIds') override savepointIds?: string[] | null = null;
    @Input('policyStatus') policyStatus!: string;

    public isExist = false;
    public disabled = false;
    public schema: Schema | null;
    public dataForm: UntypedFormGroup;
    public ref: any;
    public title: any;
    public rowDocument: any;
    public needPreset: any;
    public presetDocument: any;
    public presetFields: any;
    // The user the server checks readonly user presets against (a virtual user in dry run)
    public presetUser?: { username?: string, hederaAccountId?: string };
    public presetReadonlyFields: any;
    public presetConditions: any[] | null = null;
    public presetSource: any = null;
    public lookup: { id: string } | null = null;
    public dialogLoading: boolean = false;
    public dialogTitle: any;
    public uiClass: any;
    public buttonName: any;
    public hideWhenDiscontinued?: boolean = false;
    public restoreData: any;
    public rules: any;
    public hideFields: any;
    public readonly: boolean = false;
    public form: RequestDocumentFormComponent | null = null;
    // Drafts are always allowed here: `edit` and `draft` are never set for the addon
    public readonly allowDraft: boolean = true;
    /** The addon request never stores a draft on the server, so Save Draft stays in this browser */
    public readonly draftEnabled: boolean = false;
    private formTakeover = inject(FormTakeoverService, { optional: true });
    private destroyed = false;
    public edit: boolean;
    public draft: boolean;
    public relayerAccount: boolean;
    public enableAdditionalData: boolean = false;
    public isLocalUser: boolean = true;

    constructor(
        policyEngineService: PolicyEngineService,
        wsService: WebSocketService,
        profile: ProfileService,
        policyHelper: PolicyHelper,
        private schemaRulesService: SchemaRulesService,
        private fb: UntypedFormBuilder,
        private dialogService: DialogService,
        private changeDetectorRef: ChangeDetectorRef,
        private schemaService: SchemaService,
        private tablePersist: TablePersistenceService,
        private geoFilePersist: GeoFilePersistenceService,
    ) {
        super(policyEngineService, profile, wsService);
        this.dataForm = this.fb.group({});
    }

    protected override _onSuccess(data: any) {
        // Resolve a schema reference (id, no document) to the full schema before setData.
        const schemaRef = data?.schema;
        if (schemaRef && !schemaRef.document && schemaRef.id) {
            this.loading = true;
            this.schemaService.evictSchemaById(schemaRef.id);
            this.schemaService.resolveSchemaById(schemaRef.id).subscribe({
                next: (full) => {
                    data.schema = full;
                    super._onSuccess(data);
                },
                error: (e) => this._onError(e)
            });
            return;
        }
        super._onSuccess(data);
    }

    ngOnInit(): void {
        this.init();
        (window as any).__requestLast = this;
        (window as any).__request = (window as any).__request || {};
        (window as any).__request[this.id] = this;
    }

    public get isDestroyed(): boolean {
        return this.destroyed;
    }

    // An open form outlives the block, as in RequestDocumentBlockComponent
    ngOnDestroy(): void {
        this.destroyed = true;
        this.destroy();
    }

    public __validate() {
        const errors: string[] = [];
        Object.keys(this.dataForm.controls).forEach(key => {
            if (!this.dataForm.get(key)?.valid) {
                errors.push(key);
            }
        });
        console.log(errors);
    }

    override setData(data: IRequestDocumentAddonData) {
        if (data) {
            this.readonly = !!data.readonly;
            const row = data.data;
            const schema = data.schema;
            const active = data.active;
            this.ref = row;
            this.lookup = data.lookup ?? null;
            this.schema = new Schema(schema);
            this.buttonName = data.buttonName;
            this.hideWhenDiscontinued = !!data.hideWhenDiscontinued;
            this.uiClass = data.uiClass;
            this.dialogTitle = data.dialogTitle;
            this.disabled = active === false;
            this.isExist = true;
            this.relayerAccount = !!data.relayerAccount && !this.dryRun;
            this.enableAdditionalData = !!data.enableAdditionalData && !this.dryRun;
            this.needPreset = !!data.presetSchema;
            this.presetFields = data.presetFields || [];
            this.presetConditions = (this.needPreset && data.presetConditions) || null;
            this.presetUser = data.user;
            this.restoreData = data.restoreData;
            this.presetReadonlyFields = this.needPreset
                ? this.presetFields.filter((item: any) => item.readonly && item.value)
                : [];
            this.presetSource = null;
            if (this.needPreset && row) {
                this.presetSource = this.getSource(row);
                this.rowDocument = this.getJson(row, this.presetFields);
                this.preset(this.rowDocument);
            }
        } else {
            this.ref = null;
            this.schema = null;
            this.disabled = false;
            this.isExist = false;
        }
    }

    isBtnVisible() {
        if (this.policyStatus === PolicyStatus.DISCONTINUED && this.hideWhenDiscontinued) {
            return false;
        }

        return true;
    }

    private getSource(data: any): any {
        const subject = data?.document?.credentialSubject;
        return (Array.isArray(subject) ? subject[0] : subject) || null;
    }

    private getJson(data: any, presetFields: any[]) {
        try {
            if (data) {
                let cs: any = {};
                if (Array.isArray(data.document.credentialSubject)) {
                    cs = data.document.credentialSubject[0];
                } else {
                    cs = data.document.credentialSubject;
                }
                const json = PresetPath.fill(cs, presetFields, this.schema?.fields, this.presetUser ?? this.user);
                return json;
            }
        } catch (error) {
            return null;
        }
        return null;
    }

    public preset(document: any) {
        this.presetDocument = document;
        this.changeDetectorRef.detectChanges();
        this.form?.detectChanges();
    }

    public getRef() {
        return this.ref.id;
    }

    public getAutosaveId() {
        return this.ref?.id ?? `${this.policyId}_${this.id}_${this?.user?.id}`;
    }

    public onDialog() {
        this.dataForm.reset();
        if (this.needPreset && this.rowDocument) {
            this.preset(this.rowDocument);
        } else {
            this.presetDocument = null;
        }

        this.showDocumentDialog();
    }

    /**
     * Opens a new form with the values of a submitted document, without resetting the
     * data form first. Uploaded files and tables stay linked.
     */
    public async duplicateSubmitted(values: any, sourceId: string | null) {
        this.preset(values);
        await this.tablePersist.restoreTablesFromDraft(values);
        await this.geoFilePersist.restoreGeoFilesFromDraft(values);
        this.showDocumentDialog(sourceId);
    }

    private showDocumentDialog(duplicatedFrom: string | null = null) {
        if (this.formTakeover) {
            this.formTakeover.open(RequestDocumentFormComponent, {
                parent: this,
                allowDraft: this.allowDraft,
                duplicatedFrom
            });
            return;
        }
        this.dialogService.open(RequestDocumentFormComponent, {
            showHeader: false,
            width: '90%',
            styleClass: 'guardian-dialog pv-scope',
            data: this,
            inputValues: { duplicatedFrom }
        });
    }

    public onDryRun() {
        if (this.schema) {
            const presetDocument = DocumentGenerator.generateDocument(this.schema, undefined, this.rowDocument);
            this.preset(presetDocument);
        }
    }

    public onRestoreClick() {
        return;
    }
}
