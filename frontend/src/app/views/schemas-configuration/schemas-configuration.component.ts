import { ChangeDetectorRef, Component, DoCheck, ElementRef, EventEmitter, HostListener, NgZone, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpResponse } from '@angular/common/http';
import { EMPTY, Observable, Subject, Subscription, firstValueFrom, forkJoin, of } from 'rxjs';
import { IPFSService } from 'src/app/services/ipfs.service';
import { SchemaFormPreferencesService } from 'src/app/services/schema-form-preferences.service';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, shareReplay, switchMap, take, takeUntil } from 'rxjs/operators';
import { collectArrayDependencyFieldGroups, collectConditionFields, collectConditionTargetGroups, isArrayDependencyValueField, resolveArrayDependencyItemFields, DefaultFieldDictionary, DocumentGenerator, IFormulaLink, isAncestorType, isGeoCustomType, ISchema, relationAncestors, ModuleStatus, ISchemaTemplate, Schema, SchemaCategory, SchemaCondition, SchemaConditionTarget, SchemaEntity, SchemaField, SchemaHelper, SchemaStatus, ISchemaArrayDependency, ISchemaArrayDependencyMapping, DEFAULT_IWA_VERSION, IwaVersion, resolveIwaVersion, IPropertySuggestionResult, IPropertySuggestionRequest, SchemaReferenceValidationRequest } from '@guardian/interfaces';
import { SchemaService } from 'src/app/services/schema.service';
import { TagsService } from 'src/app/services/tag.service';
import { ProjectComparisonService } from 'src/app/services/project-comparison.service';
import { AISearchService } from 'src/app/services/ai-search.service';
import { DialogService } from 'primeng/dynamicdialog';
import { SchemaFormRailState } from 'src/app/modules/schema-engine/schema-form-nav/schema-form-rail-state.service';
import { IwaUpgradeDialogComponent } from 'src/app/modules/schema-engine/iwa-upgrade-dialog/iwa-upgrade-dialog.component';
import { SchemaDeleteDialogComponent } from 'src/app/modules/schema-engine/schema-delete-dialog/schema-delete-dialog.component';
import { ExportSchemaDialog } from 'src/app/modules/schema-engine/export-schema-dialog/export-schema-dialog.component';
import { SetVersionDialog } from 'src/app/modules/schema-engine/set-version-dialog/set-version-dialog.component';
import { EnumEditorDialog } from 'src/app/modules/schema-engine/enum-editor-dialog/enum-editor-dialog.component';
import { CodeEditorDialogComponent } from 'src/app/modules/policy-engine/dialogs/code-editor-dialog/code-editor-dialog.component';
import { ExportPolicyDialog } from 'src/app/modules/policy-engine/dialogs/export-policy-dialog/export-policy-dialog.component';
import { PublishSchemaTemplateDialog } from 'src/app/modules/policy-engine/dialogs/publish-schema-template-dialog/publish-schema-template-dialog.component';
import { FieldTypeUI, FIELD_TYPES_UI } from 'src/app/modules/schema-engine/field-type-ui';
import { RichTextEditorComponent } from 'src/app/modules/schema-engine/rich-text-editor/rich-text-editor.component';
import { markdownToHtml } from 'src/app/modules/schema-engine/rich-text-editor/markdown';
import { SchemaTemplatesService } from 'src/app/services/schema-templates.service';
import { ToastService } from 'src/app/services/toast.service';
import { CustomConfirmDialogComponent } from 'src/app/modules/common/custom-confirm-dialog/custom-confirm-dialog.component';
import { updateOverflowTitle } from 'src/app/utils/overflow-title';
import { FormulasService } from 'src/app/services/formulas.service';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { ProfileService } from 'src/app/services/profile.service';
import { FormulasTree } from 'src/app/modules/formulas/models/formula-tree';
import { IFormulaLinkScope } from 'src/app/modules/formulas/models/form-formulas';
import { IFieldFormulaRow, IFieldFormulasView, IFieldScope, SchemaFieldFormulas } from './schema-field-formulas';
import { SchemaListResizeDirective } from './schema-list-layout.directive';
import { Popover } from 'primeng/popover';

export interface DrillEntry {
    fieldLabel: string;
    /** key of the sub-schema field drilled into; the drill path is the formula link path prefix */
    fieldName: string;
    field?: SchemaField;
    fields: SchemaField[];
    schemaIri: string;
    rootKey?: string;
}

const PLACE_STORAGE_KEY = 'sc-editor-location';

interface EditorPlace {
    where: string;
    path: string[];
    field: string;
    tab: 'builder' | 'preview';
    drillTab: 'fields' | 'conditions';
}

interface ArrayDependencyFieldOption {
    pathStr: string;
    label: string;
}

interface ArrayDependencyFieldGroup {
    label: string;
    items: ArrayDependencyFieldOption[];
}

interface EntityOption {
    label: string;
    value: SchemaEntity;
}

const ENTITY_OPTIONS: EntityOption[] = [
    { label: 'Default',                        value: SchemaEntity.NONE },
    { label: 'Verifiable Credential',          value: SchemaEntity.VC   },
    { label: 'Encrypted Verifiable Credential', value: SchemaEntity.EVC },
];

// The system schema routes accept only these two entities
const SYSTEM_ENTITY_OPTIONS: EntityOption[] = [
    { label: 'Standard Registry', value: SchemaEntity.STANDARD_REGISTRY },
    { label: 'User',              value: SchemaEntity.USER },
];

@Component({
    selector: 'app-schemas-configuration',
    templateUrl: './schemas-configuration.component.html',
    styleUrls: ['./schemas-configuration.component.scss'],
    providers: [SchemaFormRailState],
    standalone: false
})
export class SchemasConfigurationComponent implements OnInit, DoCheck, OnDestroy {
    @Output() public sync = new EventEmitter<void>();
    public type: string = '';
    public topic: string = '';
    public templateId: string = '';
    public schemaTemplate: ISchemaTemplate | null = null;
    public templateLoading: boolean = false;
    public schemaLoading: boolean = false;
    /**
     * Id of the schema whose full document has finished loading.
     *
     * switchSchema() sets selectedSchema optimistically from the sidebar item so
     * the header renders immediately, and that placeholder does not carry the
     * whole record. Anything that decides whether a mutating action is offered
     * must wait for the real document, or it flickers on and off during load.
     */
    private loadedSchemaId: string | null = null;

    public activeTab: 'builder' | 'preview' = 'builder';
    public activeSideTab: 'fields' | 'schemas' = 'fields';
    public activeRpTab: 'settings' | 'logic' = 'settings';
    public activeCanvasTab: 'fields' | 'conditions' | 'links' | 'propertyAi' = 'fields';
    public activeDrillTab: 'fields' | 'conditions' = 'fields';

    private readonly canvasTabStorageKey = 'sc-active-canvas-tab';

    public setCanvasTab(tab: 'fields' | 'conditions' | 'links' | 'propertyAi'): void {
        this.activeCanvasTab = tab;
        try {
            sessionStorage.setItem(this.canvasTabStorageKey, tab);
        } catch {
        }
        this.autoLoadSuggestionsFor(tab);
    }

    private autoLoadSuggestionsFor(tab: string): void {
        if (tab !== 'propertyAi' || this.suggestionsLoading) { return; }
        const key = this.getContextSchemaCacheKey(this.currentContextSchema);
        if (key && this.suggestionsCacheByContextKey.has(key)) { return; } // already checked this schema/sub-schema
        this.loadSuggestions();
    }

    private forgetCanvasTab(): void {
        try {
            sessionStorage.removeItem(this.canvasTabStorageKey);
        } catch {
        }
    }

    private restorePlace: EditorPlace | null = null;

    public get restoringPlace(): boolean {
        return !!this.restorePlace;
    }

    private placeWhere(schemaId: string | null): string {
        return `${this.router.url.split('?')[0]}|${schemaId || ''}`;
    }

    @HostListener('window:pagehide')
    public rememberPlace(): void {
        const owned = this.drillStack.every(e => [this.selectedSchemaId, this.selectedSchema?.uuid].includes(e.rootKey));
        const place: EditorPlace = this.restorePlace ?? {
            where: this.placeWhere(this.selectedSchemaId),
            path: owned ? this.drillStack.map(e => e.fieldName) : [],
            field: owned ? this.selectedField?.name || '' : '',
            tab: this.activeTab,
            drillTab: this.activeDrillTab,
        };
        if (!place.path.length && !place.field && place.tab === 'builder') { return; }
        try {
            sessionStorage.setItem(PLACE_STORAGE_KEY, JSON.stringify(place));
        } catch {
        }
    }

    public keepPlace(): void {
        this.rememberPlace();
        try {
            sessionStorage.setItem(this.canvasTabStorageKey, this.activeCanvasTab);
        } catch {
        }
    }

    private takePlace(): EditorPlace | null {
        try {
            const raw = sessionStorage.getItem(PLACE_STORAGE_KEY);
            sessionStorage.removeItem(PLACE_STORAGE_KEY);
            const stored = JSON.parse(raw || 'null');
            const valid = typeof stored.where === 'string' && Array.isArray(stored.path)
                && stored.path.every((name: unknown) => typeof name === 'string') && typeof stored.field === 'string'
                && ['builder', 'preview'].includes(stored.tab) && ['fields', 'conditions'].includes(stored.drillTab);
            const place: EditorPlace = {
                where: stored.where,
                path: stored.path,
                field: stored.field,
                tab: stored.tab === 'preview' ? 'preview' : 'builder',
                drillTab: stored.drillTab === 'conditions' ? 'conditions' : 'fields',
            };
            const schemaId = this.route.snapshot.queryParamMap.get('schemaId');
            return valid && !!schemaId && place.where === this.placeWhere(schemaId) ? place : null;
        } catch {
            return null;
        }
    }

    private reloadPage(): void {
        window.location.reload();
    }

    @HostListener('window:pageshow')
    public forgetPlace(): void {
        try {
            sessionStorage.removeItem(PLACE_STORAGE_KEY);
        } catch {
        }
    }

    public ngDoCheck(): void {
        const place = this.restorePlace;
        if (!place) { return; }
        const busy = () => this.isSchemaDataLoading || this.schemasLoading || this.templateLoading;
        if (place.where !== this.placeWhere(this.route.snapshot.queryParamMap.get('schemaId'))) {
            this.showNewSchemaDialog = false;
            this.reloadPage();
            return;
        }
        if (busy()) { return; }
        if (place.where !== this.placeWhere(this.selectedSchemaId)) {
            this.restorePlace = null;
            return;
        }
        const scope = () => {
            const conditions = this.currentContextSchema?.conditions ?? [];
            return [...this.currentFieldScope, ...conditions.flatMap(c => [...(c.thenFields ?? []), ...(c.elseFields ?? [])])];
        };
        const next = () => scope().find(f => f.name === place.path[this.drillStack.length]);
        let field = next();
        while (!busy() && field && this.canEnterSubSchema(field)) {
            this.enterSubSchema(field, new Event('click'));
            field = next();
        }
        if (busy()) { return; }
        this.restorePlace = null;
        const reached = this.drillStack.length === place.path.length;
        this.selectedField = (reached ? scope() : []).find(f => f.name === place.field) ?? null;
        if (!reached) { return; }
        this.activeDrillTab = place.drillTab;
        this.setActiveTab(place.tab);
    }

    private restoreCanvasTab(): void {
        let stored: string | null = null;
        try {
            stored = sessionStorage.getItem(this.canvasTabStorageKey);
        } catch {
            return;
        }
        if (stored === 'fields' || stored === 'conditions' || stored === 'links' || stored === 'propertyAi') {
            this.activeCanvasTab = stored;
            this.autoLoadSuggestionsFor(stored);
        }
    }

    public schemas: Schema[] = [];
    public schemasLoading: boolean = false;
    public schemaSearch: string = '';
    public readonly schemaSearch$ = new Subject<string>();
    private readonly _cancelLoadSchemas$ = new Subject<void>();
    private loadedTemplateId: string = '';
    private readonly appliedTemplateListByTopic = new Map<string, Observable<ISchemaTemplate[]>>();
    private pendingTemplateSchemaId: string = '';
    public schemasPage: number = 0;
    public schemasPageSize: number = 50;
    public schemasTotal: number = 0;
    public schemasLoadingMore: boolean = false;

    public selectedSchema: Schema | null = null;
    private _selectedField: SchemaField | null = null;
    public get selectedField(): SchemaField | null { return this._selectedField; }
    public set selectedField(field: SchemaField | null) {
        this._selectedField = field;
        this.advisoryTextEnabled = !!field?.advisoryText?.trim();
        this.rightPanelSuggestionExpanded = false;
        this.rightPanelSuggestLoading = false;
        this.rightPanelSuggestUnavailable = false;
        this._rebuildRefPreset();
    }

    public advisoryTextEnabled = false;

    public get selectedFieldSupportsAdvisoryText(): boolean {
        return !!this.selectedField && SchemaHelper.supportsAdvisoryText(this.selectedField);
    }

    public toggleAdvisoryText(enabled: boolean): void {
        if (!this.selectedField || !this.selectedFieldSupportsAdvisoryText) { return; }
        this.advisoryTextEnabled = enabled;
        if (!enabled) { delete this.selectedField.advisoryText; }
        this.markDirty();
    }

    public refPresetFormFields: SchemaField[] | null = null;
    public refPresetValues: any = null;
    private _refPresetFormSub: Subscription | null = null;

    public previewPill: 'submitter' | 'readonly' = 'submitter';
    public previewPreset: any = null;
    /** The generated example, as the document the Read-only view shows. */
    public previewDocument: any = null;
    public previewFormulas: FormulasTree | null = null;
    /** where the links of the previewed sub-schema's fields are stored (root schema + drill path) */
    public previewFormulaLinkScope: IFormulaLinkScope | null = null;
    public previewMounted = false;
    public previewKey = 0;
    public previewSchemaRef: Schema | null = null;

    /** Only the schema itself gets the section rail; a drilled-in sub-schema is shown as one page. */
    public get previewLayout(): 'sections' | 'single' {
        return this.isDrilling ? 'single' : 'sections';
    }
    private previewBuiltFor: { schema: Schema | null; version: number; path: string } = { schema: null, version: -1, path: '' };
    public richTextPresetTarget: 'default' | 'suggest' | 'test' | null = null;
    @ViewChild('richTextPresetEditor') public richTextPresetEditor?: RichTextEditorComponent;
    @ViewChild('sidebarResize') public sidebarResize?: SchemaListResizeDirective;
    @ViewChild('identityMenu') public identityMenu?: Popover;

    public drillStack: DrillEntry[] = [];
    public drillEntering = false;
    public get isDrilling(): boolean { return this.drillStack.length > 0; }
    public get drillCurrentFields(): SchemaField[] { return this.drillStack[this.drillStack.length - 1]?.fields ?? []; }
    public get currentDrilledSchemaIri(): string { return this.drillStack[this.drillStack.length - 1]?.schemaIri || ''; }

    private dirtySchemaIds = new Set<string>();
    // last-saved signature per schema, so a reverted edit can clear the dirty flag
    private savedSignatures = new Map<string, string>();
    public isSaving: boolean = false;
    public isValidatingReferences = false;
    public isExporting = false;
    public isUpgradingIwa = false;
    public isDeletingSchema = false;

    public get hasOpenDialog(): boolean {
        return (this.dialogService.dialogComponentRefMap?.size ?? 0) > 0;
    }
    private referenceInspection?: Subscription;
    private pendingSubSchemaLoads = 0;
    private _subSchemasByIri = new Map<string, Schema>();
    @ViewChild('arrayLinkEditor')
    public arrayDependencyEditor?: ElementRef<HTMLElement>;

    public newArrayDependencyField: string | null = null;
    public newArrayDependencyOn: string | null = null;
    public newArrayDependencyTitle: string | null = null;
    public newArrayDependencyMappingSource: string | null = null;
    public newArrayDependencyMappingTarget: string | null = null;
    public newArrayDependencyValueMappings: ISchemaArrayDependencyMapping[] = [];
    public editingArrayDependency: ISchemaArrayDependency | null = null;
    private arrayDependencyDataVersion = 0;
    private arrayDependencyErrorCache: { key: unknown[]; result: string | null } | null = null;
    public templateConfigSaving: boolean = false;
    private templateConfigDirty: boolean = false;

    public isDragOverCanvas: boolean = false;
    private _dragEnterCount: number = 0;
    private _dragFieldType: FieldTypeUI | null = null;
    private _dragSchema: Schema | null = null;

    public reorderField: SchemaField | null = null;
    public reorderOverIndex: number = -1;
    public reorderAtEnd: boolean = false;
    public isDragActive: boolean = false;
    public dragFloatX: number = 0;
    public dragFloatY: number = 0;
    public dragFloatWidth: number = 0;

    public sidebarDropIndex: number = -1;
    public sidebarDropPos: 'top' | 'bot' = 'bot';

    private _dragFields: SchemaField[] | null = null;
    private _dragOffsetX: number = 0;
    private _dragOffsetY: number = 0;
    private _dragStartX: number = 0;
    private _dragStartY: number = 0;
    private _mouseMoveListener: ((e: MouseEvent) => void) | null = null;
    private _mouseUpListener: ((e: MouseEvent) => void) | null = null;

    public get hasUnsavedChanges(): boolean {
        if (this.isTemplateConfigMode) {
            return this.templateConfigDirty;
        }
        return this.dirtySchemaIds.size > 0 || !!this.fieldFormulas?.hasPending;
    }

    public get showTopSaveActions(): boolean {
        return !!this.selectedSchema || this.isTemplateConfigMode || this.isTemplatePreviewMode;
    }

    public get selectedSchemaId(): string | null {
        return this.selectedSchema?.id || (this.selectedSchema as any)?._id || null;
    }

    public get isNewVersionMode(): boolean {
        if (this.isTemplateConfigMode) { return false; }
        const id = this.selectedSchemaId;
        return !!this.selectedSchema &&
            this.selectedSchema.status === SchemaStatus.PUBLISHED &&
            !!(id && this.dirtySchemaIds.has(id));
    }

    public get canPublish(): boolean {
        if (!this.selectedSchemaId || this.isSaving || this.isValidatingReferences) { return false; }
        if (this.isTemplateMode || this.type === 'system') { return false; }
        const s = this.selectedSchema?.status;
        return s === SchemaStatus.DRAFT || s === SchemaStatus.UNPUBLISHED;
    }

    public get showPublish(): boolean {
        return !this.isTemplateMode &&
            this.type !== 'system' &&
            this.selectedSchema?.status !== SchemaStatus.PUBLISHED;
    }

    /** Publish is offered for a draft template; it is enabled only once edits are saved. */
    public get showTemplatePublish(): boolean {
        if (!this.isTemplateConfigMode || !this.schemaTemplate?.id) { return false; }
        const status = this.schemaTemplate.status;
        return status === ModuleStatus.DRAFT || status === ModuleStatus.PUBLISH_ERROR;
    }

    public get canPublishTemplate(): boolean {
        return this.showTemplatePublish && !this.hasUnsavedChanges;
    }

    public get canExportTemplate(): boolean {
        return this.isTemplateConfigMode && !!this.schemaTemplate?.id;
    }

    public get isTemplateReadonly(): boolean {
        return this.isTemplateMode && !this.isTemplatePreviewMode && this.schemaTemplate?.status === ModuleStatus.PUBLISHED;
    }

    public get canCreateTemplateNewVersion(): boolean {
        return this.isTemplateConfigMode &&
            !!this.schemaTemplate?.id &&
            this.schemaTemplate.status === ModuleStatus.PUBLISHED;
    }

    public get isTemplateMode(): boolean {
        return this.type === 'template' || this.isTemplateConfigMode || this.isTemplatePreviewMode;
    }

    public get isTemplateConfigMode(): boolean {
        return this.templateRoute === 'configuration';
    }

    public get isTemplatePreviewMode(): boolean {
        return this.templateRoute === 'preview';
    }

    private templateRouteValue?: 'configuration' | 'preview' | '';

    private get templateRoute(): 'configuration' | 'preview' | '' {
        if (this.templateRouteValue === undefined) {
            const url = this.router.url;
            this.templateRouteValue = url.startsWith('/schema-template-configuration')
                ? 'configuration'
                : url.startsWith('/schema-template-preview') ? 'preview' : '';
        }
        return this.templateRouteValue;
    }

    public get breadcrumbRootLabel(): string {
        return this.isTemplateMode ? 'Templates' : 'Schemas';
    }

    public get breadcrumbRootTitle(): string {
        return this.isTemplateMode ? 'Back to schema templates' : 'Back to schemas';
    }

    public get breadcrumbTemplateLabel(): string {
        return this.schemaTemplate?.name || 'Schema Template';
    }

    public get isTemplateBreadcrumbLink(): boolean {
        return this.isTemplateMode && !this.isTemplateConfigMode;
    }

    private get configurationRoute(): string {
        if (this.isTemplateConfigMode) { return '/schema-template-configuration'; }
        if (this.isTemplatePreviewMode) { return '/schema-template-preview'; }
        return '/schema-configuration';
    }

    private getSchemaConfigKey(schema: Schema | null | undefined): string {
        return (schema as any)?.templateSchemaId || schema?.id || (schema as any)?._id || '';
    }

    private getFieldConfigKey(field: SchemaField | null | undefined): string {
        return (field as any)?.templateFieldId || field?.name || '';
    }

    /** Same joined-signature string `SchemaHelper.findConditionIndexBySignature` matches on -
     * null (wholly policy-authored trigger, unmatchable) becomes '', same convention as a
     * field with no templateFieldId. */
    private getConditionConfigKey(condition: SchemaCondition | null | undefined): string {
        return SchemaHelper.getConditionTriggerSignature(condition as any)?.join(',') ?? '';
    }

    public get selectedSchemaConfig(): any {
        const key = this.getSchemaConfigKey(this.selectedSchema);
        if (!key) {
            return null;
        }
        const configs = this.schemaTemplate?.config?.schemas;
        return configs?.[key] || (this.selectedSchemaId ? configs?.[this.selectedSchemaId] : null) || null;
    }

    public get selectedFieldConfig(): any {
        const fieldKey = this.selectedFieldPath;
        if (!fieldKey) {
            return null;
        }
        const fields = this.selectedSchemaConfig?.fields;
        return fields?.[fieldKey] || (this.selectedField?.name ? fields?.[this.selectedField.name] : null) || null;
    }

    public get selectedFieldPath(): string {
        return this.getFieldConfigKey(this.selectedField);
    }

    public get selectedSchemaGuidelines(): string {
        return this.selectedSchemaConfig?.guidelines || '';
    }

    public get selectedFieldGuidelines(): string {
        return this.selectedFieldConfig?.guidelines || '';
    }

    public get selectedSchemaCustomFieldsConfigLocked(): boolean {
        return !!this.selectedSchemaConfig?.customFieldsLocked;
    }

    public get isSelectedSchemaFeatured(): boolean {
        return !!this.selectedSchemaConfig?.featured;
    }

    public get selectedSchemaSettingsConfigLocked(): boolean {
        return !!this.selectedSchemaConfig?.schemaSettingsLocked;
    }

    public get selectedSchemaConditionsConfigLocked(): boolean {
        return !!this.selectedSchemaConfig?.conditionsLocked;
    }

    public get selectedSchemaRepeatableLinksConfigLocked(): boolean {
        return !!this.selectedSchemaConfig?.repeatableLinksLocked;
    }

    public get canAddFieldToSelectedSchema(): boolean {
        const schema = this.currentContextSchema;
        return !!schema &&
            !this.isTemplateReadonly &&
            !this.isTemplateConfigMode &&
            !this.isTemplateConfigPendingForSchema(schema) &&
            !this.isTemplateSchemaCustomFieldsLocked(schema);
    }

    /** Add-only, mirroring canAddFieldToSelectedSchema: gates only `addNewCondition`. Editing
     * or removing an existing condition is governed solely by the per-condition lock. */
    public get canAddConditionToSelectedSchema(): boolean {
        const schema = this.currentContextSchema;
        return !!schema &&
            !this.isTemplateReadonly &&
            !this.isTemplateConfigMode &&
            !this.isTemplateConfigPendingForSchema(schema) &&
            !this.isTemplateSchemaConditionsLocked(schema);
    }

    /** Add-only, mirroring canAddConditionToSelectedSchema: gates only genuinely-new
     * repeatable links. Editing or removing an existing link is governed solely by the
     * per-link lock. */
    public get canAddLinkToSelectedSchema(): boolean {
        const schema = this.currentContextSchema;
        return !!schema &&
            !this.isTemplateReadonly &&
            !this.isTemplateConfigMode &&
            !this.isTemplateConfigPendingForSchema(schema) &&
            !this.isTemplateSchemaRepeatableLinksLocked(schema);
    }

    public get selectedFieldConfigLocked(): boolean {
        return this.selectedFieldConfig?.locked !== false;
    }

    public get selectedFieldLocked(): boolean {
        return this.isTemplateReadonly || (!!this.selectedField && this.isTemplateFieldLocked(this.selectedField));
    }

    public get selectedSchemaSettingsLocked(): boolean {
        return this.isTemplateReadonly || (!!this.selectedSchema && this.isTemplateSchemaSettingsLocked(this.selectedSchema));
    }

    public get hasAppliedTemplate(): boolean {
        return !this.isTemplateMode && !!this.schemaTemplate;
    }

    public get appliedTemplateLabel(): string {
        return this.schemaTemplate?.name || 'Schema template';
    }

    public get appliedTemplateVersion(): string {
        return this.schemaTemplate?.version || '';
    }

    public isTemplateFieldLocked(field: SchemaField): boolean {
        if (this.isTemplateReadonly) {
            return true;
        }
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        const schema = this.getSchemaForFieldLocks();
        const schemaConfig = this.getSchemaTemplateConfig(schema);
        const fieldKey = this.getFieldConfigKey(field);
        const legacyFieldKey = field.name || '';
        const isAppliedTemplateField = !this.isTemplateConfigMode && !!(field as any)?.templateFieldId;

        if (!fieldKey) {
            return true;
        }
        if (!schemaConfig) {
            return false;
        }
        const fieldConfig = schemaConfig?.fields?.[fieldKey]
            || (legacyFieldKey ? schemaConfig?.fields?.[legacyFieldKey] : null);
        if (!this.isTemplateConfigMode && isAppliedTemplateField && fieldConfig?.locked === false) {
            return false;
        }
        if (!this.isTemplateConfigMode && isAppliedTemplateField) {
            return true;
        }
        if (!this.isTemplateConfigMode && !fieldConfig) {
            return false;
        }
        return fieldConfig?.locked !== false;
    }

    public conditionHasLockedField(condition?: SchemaCondition): boolean {
        return [...(condition?.thenFields ?? []), ...(condition?.elseFields ?? [])]
            .some((field) => this.isTemplateFieldLocked(field));
    }

    /** Per-individual-condition lock - independent of `conditionsLocked` (the whole-tab,
     * add-only toggle). Unlike a field, a condition with no config entry defaults to
     * *unlocked*: this is an opt-in extra restriction, not a default-safe state every
     * condition starts in. Scope is structure only (trigger/operator/rows/existence) - it
     * does not reach the condition's then/else branch fields, which keep using their own
     * independent per-field lock. */
    public isConditionLocked(condition?: SchemaCondition): boolean {
        if (this.isTemplateReadonly) {
            return true;
        }
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        const key = this.getConditionConfigKey(condition);
        if (!key) {
            return false;
        }
        const schema = this.getSchemaForFieldLocks();
        const schemaConfig = this.getSchemaTemplateConfig(schema);
        return schemaConfig?.conditions?.[key]?.locked === true;
    }

    public getRemoveConditionTitle(condition: SchemaCondition): string {
        if (this.isConditionLocked(condition)) {
            return 'Cannot remove a condition locked by the applied template';
        }
        if (this.conditionHasLockedField(condition)) {
            return 'Cannot remove condition with locked template fields';
        }
        return 'Remove condition';
    }

    /** Resolves a repeatable link's dependent field (the terminal segment of
     * `dependency.field`) so it can be keyed by `templateFieldId`, same identity space as a
     * regular field's own lock. */
    private resolveLinkDependentField(dependency: ISchemaArrayDependency | null | undefined): SchemaField | null {
        const path = dependency?.field;
        if (!path?.length) {
            return null;
        }
        const containerFields = path.length > 1
            ? this.resolveArrayDependencyItemFields(path.slice(0, -1))
            : (this.selectedSchema?.fields ?? []);
        return containerFields.find(f => f.name === path[path.length - 1]) ?? null;
    }

    private getLinkConfigKey(dependency: ISchemaArrayDependency | null | undefined): string {
        return this.getFieldConfigKey(this.resolveLinkDependentField(dependency));
    }

    /** Per-individual-repeatable-link lock, same opt-in-only semantics as `isConditionLocked`. */
    public isLinkLocked(dependency?: ISchemaArrayDependency | null): boolean {
        if (this.isTemplateReadonly) {
            return true;
        }
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        const key = this.getLinkConfigKey(dependency);
        if (!key) {
            return false;
        }
        const schema = this.getSchemaForFieldLocks();
        const schemaConfig = this.getSchemaTemplateConfig(schema);
        return schemaConfig?.repeatableLinks?.[key]?.locked === true;
    }

    /** The add/edit link form is shared between creating a new link and editing an existing
     * one - which gate applies depends on which mode it's currently in. */
    public get isArrayDependencyFormLocked(): boolean {
        return this.editingArrayDependency
            ? this.isLinkLocked(this.editingArrayDependency)
            : !this.canAddLinkToSelectedSchema;
    }

    public isTemplateSchemaCustomFieldsLocked(schema: Schema): boolean {
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        return this.getSchemaTemplateConfig(schema)?.customFieldsLocked === true;
    }

    public isTemplateSchemaConditionsLocked(schema: Schema): boolean {
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        return this.getSchemaTemplateConfig(schema)?.conditionsLocked === true;
    }

    public isTemplateSchemaRepeatableLinksLocked(schema: Schema): boolean {
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        return this.getSchemaTemplateConfig(schema)?.repeatableLinksLocked === true;
    }

    public isSchemaFeatured(schema: Schema): boolean {
        if (this.isTemplateConfigMode) {
            return !!this.getSchemaTemplateConfig(schema)?.featured;
        }
        return !!(schema as any)?.templateFeatured;
    }

    public isTemplateSchemaDeleteLocked(schema: Schema): boolean {
        if (this.isTemplateReadonly) {
            return true;
        }
        if (this.isTemplatePreviewMode) {
            return true;
        }
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        if (!this.isTemplateMode && !!schema.templateId) {
            return true;
        }
        return false;
    }

    public isTemplateSchemaSettingsLocked(schema: Schema): boolean {
        if (this.isTemplateReadonly) {
            return true;
        }
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        const config = this.getSchemaTemplateConfig(schema);
        return !!config?.schemaSettingsLocked;
    }

    public isTemplateSchemaLocked(schema: Schema): boolean {
        if (this.isTemplateReadonly) {
            return true;
        }
        if (!this.isTemplateConfigMode && !this.hasAppliedTemplateConfig) {
            return false;
        }
        if (!this.isTemplateMode && !!schema.templateId) {
            return true;
        }
        const config = this.getSchemaTemplateConfig(schema);
        return !!(
            config?.schemaSettingsLocked ||
            config?.customFieldsLocked ||
            config?.conditionsLocked ||
            config?.repeatableLinksLocked
        );
    }

    public getTemplateSchemaLockTooltip(schema: Schema): string {
        if (!this.isTemplateMode && !!schema.templateId) {
            return 'Detach template before deleting this schema';
        }
        const config = this.getSchemaTemplateConfig(schema);
        if (config?.schemaSettingsLocked) {
            return 'Schema settings are locked';
        }
        if (config?.customFieldsLocked) {
            return 'Custom fields are locked';
        }
        if (config?.conditionsLocked) {
            return 'Conditions are locked';
        }
        if (config?.repeatableLinksLocked) {
            return 'Repeatable links are locked';
        }
        return 'Schema is locked';
    }

    public get hasAppliedTemplateConfig(): boolean {
        return (!this.isTemplateMode || this.isTemplatePreviewMode) && !!this.schemaTemplate?.config;
    }

    private isTemplateConfigPendingForSchema(schema: Schema | null | undefined): boolean {
        const loadedTemplateId = this.schemaTemplate?.id || (this.schemaTemplate as any)?._id;
        return !this.isTemplateMode &&
            !!schema?.templateId &&
            (!this.schemaTemplate || loadedTemplateId !== schema.templateId);
    }

    private getSchemaForFieldLocks(): Schema | null {
        if (this.isDrilling && this.currentDrilledSchemaIri) {
            return this.schemas.find(s => s.iri === this.currentDrilledSchemaIri) ?? this.selectedSchema;
        }
        return this.selectedSchema;
    }

    private getSchemaTemplateConfig(schema: Schema | null | undefined): any | null {
        const schemaKey = this.getSchemaConfigKey(schema);
        const legacySchemaKey = schema?.id || (schema as any)?._id;
        if (!schemaKey) {
            return null;
        }
        const schemas = this.schemaTemplate?.config?.schemas;
        const config = schemas?.[schemaKey]
            || (legacySchemaKey ? this.schemaTemplate?.config?.schemas?.[legacySchemaKey] : null)
            || null;
        if (config) {
            return config;
        }
        if (
            (this.isTemplateConfigMode && this.schemaTemplate) ||
            (!this.isTemplateMode && schema?.templateId && this.schemaTemplate) ||
            (this.isTemplatePreviewMode && schema?.templateId && this.schemaTemplate)
        ) {
            return {};
        }
        return null;
    }

    public hoveredSchemaId: string | null = null;
    public showNewSchemaDialog: boolean = false;
    public newSchemaName: string = '';
    public newSchemaSaving: boolean = false;
    private newSchemaKeys = new Set<string>();
    public systemFieldsCollapsed: boolean = true;
    public schemaPropsCollapsed: boolean = false;
    public drillPropsCollapsed: boolean = false;

    private drilledSchemaCache: { iri: string; schemas: Schema[]; schema: Schema } | null = null;

    public get drilledSchema(): Schema | null {
        const iri = this.currentDrilledSchemaIri;
        if (!iri) { return null; }
        const cache = this.drilledSchemaCache;
        if (cache && cache.iri === iri && cache.schemas === this.schemas) {
            return cache.schema;
        }
        const listed = this.schemas.find(s => s.iri === iri);
        if (listed) {
            this.drilledSchemaCache = { iri, schemas: this.schemas, schema: listed };
            return listed;
        }
        return this._subSchemasByIri.get(iri) ?? null;
    }

    public get currentContextSchema(): Schema | null {
        return this.drilledSchema ?? this.selectedSchema;
    }

    public contextSchemaParents: Schema[] = [];
    private _parentLoadId: string | null = null;

    public loadParentSchemas(): void {
        const s = this.currentContextSchema;
        const id: string | null = (s as any)?._id || s?.id || null;
        if (!id || id === this._parentLoadId) { return; }
        this._parentLoadId = id;
        this.contextSchemaParents = [];
        this.schemaService.getSchemaParents(id)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (parents) => {
                    if (this._parentLoadId !== id) { return; }
                    this.contextSchemaParents = (parents || []).map(p => new Schema(p));
                },
                error: () => { if (this._parentLoadId === id) { this.contextSchemaParents = []; } },
            });
    }

    public readonly entityOptions = ENTITY_OPTIONS;

    public get schemaEntityOptions(): EntityOption[] {
        return this.type === 'system' ? SYSTEM_ENTITY_OPTIONS : ENTITY_OPTIONS;
    }

    public copiedField: 'iri' | 'uuid' | 'id' | null = null;
    public showTemplateSettings: boolean = false;

    public get systemFields(): any[] {
        return DefaultFieldDictionary.getDefaultFields(this.selectedSchema?.entity as SchemaEntity);
    }

    public readonly fieldTypes: FieldTypeUI[] = FIELD_TYPES_UI;

    private static readonly NON_UPDATABLE_TYPES = new Set(['helptext', 'prefix', 'postfix', 'sub-schema']);
    private static readonly NON_ARRAY_TYPES = new Set(['helptext']);
    private static readonly NON_AUTOCALC_TYPES = new Set([
        'enum', 'table', 'helptext', 'prefix', 'postfix', 'sub-schema', 'continent', 'country', 'state',
        'image', 'file', 'hederaAccount'
    ]);

    public readonly geoJsonOptions = ['Point', 'Polygon', 'LineString', 'MultiPoint', 'MultiPolygon', 'MultiLineString'];

    public get fieldTypeGroups(): { group: string; types: FieldTypeUI[] }[] {
        const groups: { group: string; types: FieldTypeUI[] }[] = [];
        for (const ft of this.fieldTypes) {
            let g = groups.find(grp => grp.group === ft.group);
            if (!g) { g = { group: ft.group, types: [] }; groups.push(g); }
            g.types.push(ft);
        }
        return groups;
    }

    public get defaultFieldType(): FieldTypeUI {
        return this.fieldTypes.find(ft => ft.key === 'string')!;
    }

    private destroy$ = new Subject<void>();
    private schemaLoad$ = new Subject<string>();
    private schemasFetched: boolean = false;

    public properties: any[] = [];
    /** Property lists are per IWA version; cache so switching schemas is cheap. */
    private propertiesByVersion = new Map<string, any[]>();
    private propertyOptionsMemo: { source: any[]; current: string; result: any[] } | null = null;

    /** Whether Glossary AI is turned on for this deployment - fetched once in ngOnInit(). */
    public glossaryAiEnabled: boolean = false;
    public suggestionsLoading: boolean = false;
    public suggestionsAvailable: boolean = true;
    public suggestionResults: IPropertySuggestionResult[] = [];
    /** Suggestion for the selected field, shared with the Glossary AI tab. */
    public get rightPanelSuggestion(): IPropertySuggestionResult | null {
        if (!this.selectedField) { return null; }
        return this.suggestionResults.find((result) => result.fieldName === this.selectedField!.name) || null;
    }
    public rightPanelSuggestionExpanded: boolean = false;
    public rightPanelSuggestLoading: boolean = false;
    public rightPanelSuggestUnavailable: boolean = false;
    public highlightedFieldName: string | null = null;
    /** Fields whose "See more" candidates are expanded in the Glossary AI tab. */
    public expandedGlossaryFields = new Set<string>();

    /** Glossary AI results per schema/sub-schema, so switching away and back doesn't re-spend AI tokens. */
    private suggestionsCacheByContextKey = new Map<string, { results: IPropertySuggestionResult[]; available: boolean }>();

    private getContextSchemaCacheKey(schema: Schema | null): string | null {
        if (!schema) { return null; }
        const id = schema.id || (schema as any)._id;
        if (id) { return id; }
        const uuid = (schema as any).uuid;
        return uuid ? `new:${uuid}` : null;
    }

    private persistSuggestionsForContext(previousContext: Schema | null): void {
        const key = this.getContextSchemaCacheKey(previousContext);
        if (!key || !this.suggestionsCacheByContextKey.has(key)) { return; }
        this.suggestionsCacheByContextKey.set(key, { results: this.suggestionResults, available: this.suggestionsAvailable });
    }

    private persistCurrentContextSuggestions(): void {
        const key = this.getContextSchemaCacheKey(this.currentContextSchema);
        if (!key) { return; }
        this.suggestionsCacheByContextKey.set(key, { results: this.suggestionResults, available: this.suggestionsAvailable });
    }

    private upsertSuggestionResults(results: IPropertySuggestionResult[]): void {
        if (!results.length) { return; }
        const merged = [...this.suggestionResults];
        for (const result of results) {
            const idx = merged.findIndex((r) => r.fieldName === result.fieldName);
            if (idx >= 0) { merged[idx] = result; } else { merged.push(result); }
        }
        this.suggestionResults = merged;
        this.suggestionsAvailable = true;
        this.persistCurrentContextSuggestions();
    }

    /** Drop a stale suggestion after its field changes. */
    private invalidateFieldSuggestion(fieldName: string | null | undefined): void {
        if (!fieldName) { return; }
        const before = this.suggestionResults.length;
        this.suggestionResults = this.suggestionResults.filter((result) => result.fieldName !== fieldName);
        if (this.suggestionResults.length === before) { return; }
        this.persistCurrentContextSuggestions();
    }

    public invalidateSelectedFieldSuggestion(): void {
        this.invalidateFieldSuggestion(this.selectedField?.name);
    }

    private restoreOrClearSuggestionsForContext(): void {
        const key = this.getContextSchemaCacheKey(this.currentContextSchema);
        const cached = key ? this.suggestionsCacheByContextKey.get(key) : undefined;
        if (cached) {
            this.suggestionResults = cached.results;
            this.suggestionsAvailable = cached.available;
        } else {
            this.suggestionResults = [];
            this.suggestionsAvailable = true;
        }
        this.highlightedFieldName = null;
    }

    public static readonly HIGH_CONFIDENCE_THRESHOLD = 0.75;

    public get pendingSuggestionCount(): number {
        return this.suggestionResults.filter((result) => {
            const topCandidate = result.candidates[0];
            return topCandidate && (this.getFieldByName(result.fieldName) as any)?.property !== topCandidate.title;
        }).length;
    }

    public get highConfidenceSuggestionCount(): number {
        return this.suggestionResults.filter((result) => {
            const topCandidate = result.candidates[0];
            return topCandidate
                && topCandidate.confidence >= SchemasConfigurationComponent.HIGH_CONFIDENCE_THRESHOLD
                && (this.getFieldByName(result.fieldName) as any)?.property !== topCandidate.title;
        }).length;
    }

    public readonly requiredModeOptions: { label: string; value: string }[] = [
        { label: 'None',          value: 'none'          },
        { label: 'Hidden',        value: 'hidden'        },
        { label: 'Required',      value: 'required'      },
        { label: 'Auto Calculate', value: 'autocalculate' },
    ];

    constructor(
        private route: ActivatedRoute,
        private router: Router,
        private schemaService: SchemaService,
        private tagsService: TagsService,
        private schemaTemplatesService: SchemaTemplatesService,
        private projectComparisonService: ProjectComparisonService,
        private aiSearchService: AISearchService,
        private dialogService: DialogService,
        private _elRef: ElementRef,
        private _zone: NgZone,
        private _cdr: ChangeDetectorRef,
        private toastService: ToastService,
        private ipfs: IPFSService,
        formulasService: FormulasService,
        policyEngineService: PolicyEngineService,
        profileService: ProfileService,
        public formPreferences: SchemaFormPreferencesService,
    ) {
        this.fieldFormulas = new SchemaFieldFormulas(
            formulasService,
            policyEngineService,
            profileService,
            (action, error) => this.reportError(action, error),
            (link) => this.describeFormulaLink(link),
            () => this.loadPreviewFormulas(),
            this.destroy$
        );
    }

    /** Formula items shown on the fields, kept on the formula side. */
    public fieldFormulas: SchemaFieldFormulas;

    public uploadRichTextImage = async (file: File): Promise<string> => {
        const cid = await firstValueFrom(this.ipfs.addFile(file));
        return `ipfs://${cid}`;
    };

    public resolveRichTextImage = async (reference: string): Promise<string> => {
        return await this.ipfs.getImageByLink(reference);
    };

    /**
     * Surface a backend failure. Every error path in this component used to be a silent
     * no-op, which makes a failed operation indistinguishable from a dead button.
     */
    private reportError(action: string, error: any): void {
        const detail = error?.error?.message || error?.message || 'Unknown error';
        this.toastService.error(detail, action, { sticky: true });
    }

    /**
     * Whether the open schema can be switched to the IWA v3 property namespace.
     *
     * Only drafts qualify: a published schema's field properties are frozen on
     * IPFS, so it must get a new version first.
     */
    public get canUpgradeToIwaV3(): boolean {
        const schema = this.selectedSchema;
        if (!schema || this.isTemplateMode) { return false; }
        // Only decide once the full document is loaded - the optimistic
        // placeholder would otherwise flash the button on and straight off again.
        if (!this.loadedSchemaId || this.loadedSchemaId !== this.selectedSchemaId) {
            return false;
        }
        if (resolveIwaVersion(schema) === IwaVersion.V3) { return false; }
        return schema.status === SchemaStatus.DRAFT || schema.status === SchemaStatus.ERROR;
    }

    public iwaVersionLabel(schema: Schema | null): string {
        return resolveIwaVersion(schema) === IwaVersion.V3 ? 'V3' : 'V1';
    }

    /**
     * Remap every field property on the open draft schema from IWA v1 to v3.
     *
     * Shows what would change first — renames are applied, and properties v3
     * removed are cleared, so the author confirms before anything is written.
     */
    public onUpgradeToIwaV3(): void {
        if (this.isTemplatePreviewMode || this.isUpgradingIwa) { return; }
        const schema = this.selectedSchema;
        const id = schema?.id || (schema as any)?._id;
        if (!id) { return; }

        this.isUpgradingIwa = true;
        this.schemaService.iwaUpgradePreview(id)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (report) => {
                    const dialogRef = this.dialogService.open(IwaUpgradeDialogComponent, {
                        showHeader: false,
                        width: '840px',
                        styleClass: 'guardian-dialog',
                        data: {
                            header: 'Upgrade to IWA v3',
                            report
                        },
                    });
                    if (!dialogRef) {
                        this.isUpgradingIwa = false;
                        return;
                    }
                    dialogRef.onClose.pipe(takeUntil(this.destroy$)).subscribe((result: string) => {
                        if (result !== 'Upgrade') {
                            this.isUpgradingIwa = false;
                            return;
                        }
                        this.schemaService.upgradeToIwaV3(id)
                            .pipe(takeUntil(this.destroy$), finalize(() => this.isUpgradingIwa = false))
                            .subscribe({
                                next: () => this.schemaLoad$.next(id),
                                error: (error) => this.reportError('Upgrade to IWA v3', error)
                            });
                    });
                },
                error: (error) => {
                    this.isUpgradingIwa = false;
                    this.reportError('Upgrade preview', error);
                }
            });
    }

    /**
     * Load the IWA property list for a specific specification version.
     */
    private loadProperties(iwaVersion: string): void {
        const cached = this.propertiesByVersion.get(iwaVersion);
        if (cached) {
            this.properties = cached;
            return;
        }
        this.projectComparisonService.getProperties(iwaVersion)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (list) => {
                    const properties = list || [];
                    this.propertiesByVersion.set(iwaVersion, properties);
                    this.properties = properties;
                    this._cdr.markForCheck();
                },
                error: () => {}
            });
    }

    /**
     * Load Glossary AI suggestions for every field on the current schema.
     */
    public loadSuggestions(): void {
        if (!this.glossaryAiEnabled) { return; }
        const schema = this.currentContextSchema;
        const fields = schema?.fields ?? [];
        // Captured now, not read from `this.currentContextSchema` in the callbacks below - the user
        // may switch schemas again before the response arrives, and the result must not be cached
        // (or applied) under the wrong schema.
        const key = this.getContextSchemaCacheKey(schema);
        this.suggestionsLoading = true;
        const request = this.buildSuggestionRequest(schema, fields.map((field) => field.name));
        this.aiSearchService.suggestSchemaProperties(request)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (response) => {
                    const results = response.results || [];
                    if (key) { this.suggestionsCacheByContextKey.set(key, { results, available: response.available }); }
                    this.suggestionsLoading = false;
                    if (this.getContextSchemaCacheKey(this.currentContextSchema) !== key) { return; }
                    this.suggestionsAvailable = response.available;
                    this.suggestionResults = results;
                    this._cdr.markForCheck();
                },
                error: () => {
                    if (key) { this.suggestionsCacheByContextKey.set(key, { results: [], available: false }); }
                    this.suggestionsLoading = false;
                    if (this.getContextSchemaCacheKey(this.currentContextSchema) !== key) { return; }
                    this._cdr.markForCheck();
                }
            });
    }

    public getFieldByName(fieldName: string): SchemaField | undefined {
        return (this.currentContextSchema?.fields ?? []).find((f) => f.name === fieldName);
    }

    /** Uses the current editor state, so unsaved changes are included. */
    private buildSuggestionRequest(schema: Schema | null, fieldNames: string[]): IPropertySuggestionRequest {
        const fields = (schema?.fields ?? []).map((field) => ({
            name: field.name,
            title: field.title || undefined,
            description: field.description || undefined,
            type: field.type || undefined,
            currentProperty: field.property || undefined,
        }));
        return {
            schemaId: schema?.id || (schema as any)?._id || undefined,
            schema: {
                name: schema?.name || undefined,
                description: schema?.description || undefined,
                iwaVersion: schema?.iwaVersion || undefined,
                fields,
            },
            fieldNames,
        };
    }

    public acceptSuggestion(fieldName: string, title: string): void {
        const field = this.getFieldByName(fieldName);
        if (!field) { return; }
        (field as any).property = title;
        this.markDirty();
    }

    public dismissSuggestion(fieldName: string): void {
        this.suggestionResults = this.suggestionResults.filter((result) => result.fieldName !== fieldName);
        this.persistCurrentContextSuggestions();
    }

    public toggleGlossaryCandidates(fieldName: string): void {
        if (this.expandedGlossaryFields.has(fieldName)) {
            this.expandedGlossaryFields.delete(fieldName);
        } else {
            this.expandedGlossaryFields.add(fieldName);
        }
    }

    public applyAllHighConfidence(threshold: number = SchemasConfigurationComponent.HIGH_CONFIDENCE_THRESHOLD): void {
        for (const result of this.suggestionResults) {
            const topCandidate = result.candidates[0];
            if (topCandidate && topCandidate.confidence >= threshold) {
                this.acceptSuggestion(result.fieldName, topCandidate.title);
            }
        }
    }

    public goEditField(fieldName: string): void {
        const field = this.getFieldByName(fieldName);
        if (!field) { return; }
        this.setCanvasTab('fields');
        this.selectedField = field;
    }

    public suggestPropertyForSelectedField(force: boolean = false): void {
        if (!this.glossaryAiEnabled) { return; }
        const field = this.selectedField;
        if (!field) { return; }
        // Reuse an existing result unless a refresh was requested
        if (!force && this.suggestionResults.some((result) => result.fieldName === field.name)) {
            this.rightPanelSuggestUnavailable = false;
            return;
        }
        this.rightPanelSuggestLoading = true;
        this.rightPanelSuggestUnavailable = false;
        const contextSchema = this.currentContextSchema;
        const request = this.buildSuggestionRequest(contextSchema, [field.name]);
        this.aiSearchService.suggestSchemaProperties(request)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (response) => {
                    if (this.selectedField !== field) { return; }
                    this.rightPanelSuggestLoading = false;
                    this.rightPanelSuggestUnavailable = !response.available;
                    if (!response.available) {
                        this.invalidateFieldSuggestion(field.name);
                    }
                    this.upsertSuggestionResults(response.results || []);
                    this.rightPanelSuggestionExpanded = false;
                    this._cdr.markForCheck();
                },
                error: () => {
                    if (this.selectedField !== field) { return; }
                    this.rightPanelSuggestLoading = false;
                    this.rightPanelSuggestUnavailable = true;
                    this._cdr.markForCheck();
                }
            });
    }

    public openInPropertyAiTab(fieldName: string): void {
        this.setCanvasTab('propertyAi');
        this.highlightedFieldName = fieldName;
        setTimeout(() => {
            if (this.highlightedFieldName === fieldName) {
                this.highlightedFieldName = null;
            }
        }, 2000);
    }

    /**
     * Options for the Property dropdown.
     *
     * A field may already carry a property that is not in the current version's
     * list — e.g. a v1 path on a schema being viewed, or one the spec dropped.
     * p-select renders an unlisted value as blank, which would silently wipe it
     * on the next save, so the existing value is appended as its own option.
     */
    public get propertyOptions(): any[] {
        const current = (this.selectedField as any)?.property || '';
        if (!current || this.properties.some((item) => item?.title === current)) {
            return this.properties;
        }
        const memo = this.propertyOptionsMemo;
        if (memo && memo.source === this.properties && memo.current === current) {
            return memo.result;
        }
        const result = [...this.properties, { title: current, value: current }];
        this.propertyOptionsMemo = { source: this.properties, current, result };
        return result;
    }

    public ngOnInit(): void {
        this.restoreCanvasTab();
        this.restorePlace = this.takePlace();

        this.aiSearchService.isGlossaryAiEnabled()
            .pipe(takeUntil(this.destroy$))
            .subscribe((enabled) => { this.glossaryAiEnabled = enabled; });

        // A brand-new schema is authored against the current IWA version; an
        // existing one keeps whatever version it was authored against.
        this.loadProperties(DEFAULT_IWA_VERSION);

        this.schemaLoad$.pipe(
            switchMap(id => {
                this.schemaLoading = true;
                const category = this.getCategory();
                const topicId = this.topic;
                return this.schemaService.getSchemaWithSubSchemas(category, id, topicId).pipe(
                    map((data: any) => {
                        // Spread $defs into throw-away copies so parseFields resolves $ref links
                        // without mutating the originals — updateRefs() during save needs clean docs.
                        const defs = this.collectDefs(data.subSchemas);
                        const withDefs = (raw: any) => this.withDefs(raw, defs);
                        const schema = data.schema ? new Schema(withDefs(data.schema)) : null;
                        return {
                            schema,
                            subSchemas: (data.subSchemas || []).map((s: any) => new Schema(withDefs(s))),
                            // Raw sub-schemas (no withDefs) preserve the API's hierarchical $defs
                            // so updateRefs/uniqueRefs can correctly recurse into nested sub-schemas.
                            rawSubSchemas: (data.subSchemas || []).map((s: any) => new Schema(s)),
                        };
                    }),
                    switchMap((data) => {
                        const templateId = data.schema?.templateId || '';
                        if (!templateId || this.isTemplateMode) {
                            return of({ ...data, appliedTemplate: null });
                        }
                        return this.loadAppliedSchemaTemplateByPolicyTopic(templateId, data.schema?.topicId || this.topic)
                            .pipe(map((appliedTemplate) => ({ ...data, appliedTemplate })));
                    }),
                    catchError(() => {
                        this.schemaLoading = false;
                        return EMPTY;
                    })
                );
            }),
            takeUntil(this.destroy$)
        ).subscribe(({ schema, subSchemas, rawSubSchemas, appliedTemplate }) => {
            if (!schema) {
                this.schemaLoading = false;
                return;
            }
            if (!this.isTemplateMode) {
                this.schemaTemplate = appliedTemplate;
            }
            this.normalizeLegacyConditionFieldOrder(schema);
            if (this.selectedField && !this.isDrilling) {
                const name = this.selectedField.name;
                this.selectedField = schema.fields?.find(f => f.name === name) ?? null;
            }
            this.selectedSchema = schema;
            this.loadProperties(resolveIwaVersion(schema));
            this.resetArrayDependencyEditor();
            this.schemaLoading = false;
            const schemaId = schema.id || (schema as any)._id;
            this.loadedSchemaId = schemaId || null;
            if (schemaId) {
                this.dirtySchemaIds.delete(schemaId);
                // freshly loaded from the server, so this is the saved baseline
                this.snapshotSchema(schema, schemaId);
                this.fieldFormulas?.discard(schemaId);
            }
            if (!this.topic && schema.topicId) {
                this.topic = schema.topicId;
            }
            if (!this.isTemplateMode && this.type !== 'system' && this.type !== 'tag') {
                this.fieldFormulas?.load(schema.topicId || this.topic);
            }
            // Raw sub-schemas preserve the API's hierarchical $defs; filtered to exclude
            // the current schema so it never appears in its own $defs (mirrors old editor).
            this._subSchemasByIri = new Map(
                (rawSubSchemas as Schema[])
                    .filter((s: Schema) => s.iri && s.iri !== schema.iri)
                    .map((s: Schema) => [s.iri, s] as [string, Schema])
            );
            this.mergeSchemaNames(subSchemas);
            if (!this.schemasFetched && this.topic) {
                this.loadSchemas(this.topic);
            }
            this.upsertInSidebar(schema);
            this.rebuildPreview();
            this.loadPreviewFormulas();
            this.loadParentSchemas();
        });

        this.route.queryParamMap.pipe(
            takeUntil(this.destroy$)
        ).subscribe(params => {
            if (params.get('schemaId') !== this.selectedSchemaId) {
                this.referenceInspection?.unsubscribe();
            }
            this.type = params.get('type') || (this.router.url.startsWith('/schema-template-configuration') ? 'template' : '');
            this.topic = params.get('topic') || '';
            this.templateId = params.get('templateId') || '';
            const schemaId = params.get('schemaId') || '';
            const mode = params.get('mode') || '';
            if (this.isTemplateConfigMode) {
                this.activeSideTab = 'schemas';
                this.activeCanvasTab = 'fields';
                this.activeDrillTab = 'fields';
                this.activeTab = 'builder';
            }
            this.loadSchemaTemplate();
            if (schemaId) {
                if (this.isTemplateMode && this.templateId && !this.topic) {
                    this.pendingTemplateSchemaId = schemaId;
                    return;
                }
                this.schemaLoad$.next(schemaId);
            } else {
                if (this.topic && !this.schemasFetched) {
                    this.loadSchemas(this.topic);
                }
                if (mode === 'new') {
                    this.showNewSchemaDialog = true;
                } else {
                    const selectedUuid = (this.selectedSchema as any)?.uuid;
                    const isUnsaved = selectedUuid && this.newSchemaKeys.has(`new:${selectedUuid}`);
                    if (!isUnsaved) {
                        this.selectedSchema = null;
                        this.schemaLoading = false;
                    }
                }
            }
        });

        this.schemaSearch$.pipe(
            debounceTime(300),
            distinctUntilChanged(),
            takeUntil(this.destroy$)
        ).subscribe(search => {
            this.schemaSearch = search;
            this.schemasPage = 0;
            this.schemas = [];
            this.loadSchemas(this.topic);
        });
    }

    public get filteredSchemas(): Schema[] {
        return this.schemas;
    }

    public getStatusBadge(schema: Schema): { variant: string; icon: string | null; label: string } {
        switch (schema.status) {
            case SchemaStatus.DRAFT:
                return { variant: 'draft', icon: 'pi-pencil', label: 'Draft' };
            case SchemaStatus.PUBLISHED:
                return { variant: 'published', icon: 'pi-globe', label: 'Published' };
            case SchemaStatus.UNPUBLISHED:
                return { variant: 'muted', icon: null, label: 'Unpublished' };
            case SchemaStatus.ERROR:
                return { variant: 'error', icon: 'pi-exclamation-triangle', label: 'Error' };
            case SchemaStatus.DEMO:
                return { variant: 'muted', icon: null, label: 'Demo' };
            case SchemaStatus.VIEW:
                return { variant: 'muted', icon: 'pi-eye', label: 'View' };
            default:
                return { variant: 'muted', icon: null, label: String(schema.status ?? '') };
        }
    }

    @HostListener('document:keydown.escape')
    public onEscapeKey(): void {
        if (this.showTemplateSettings) {
            this.showTemplateSettings = false;
        }
    }

    public getTemplateStatusBadge(): { variant: string; icon: string | null; label: string } {
        const status = this.schemaTemplate?.status;
        switch (status) {
            case ModuleStatus.DRAFT:
                return { variant: 'draft', icon: 'pi-pencil', label: 'Draft' };
            case ModuleStatus.PUBLISHED:
                return { variant: 'published', icon: 'pi-globe', label: 'Published' };
            case ModuleStatus.PUBLISH_ERROR:
                return { variant: 'error', icon: 'pi-exclamation-triangle', label: 'Publish error' };
            default:
                return { variant: 'muted', icon: null, label: String(status ?? '') };
        }
    }

    public isDraft(schema: Schema): boolean {
        return schema.status === SchemaStatus.DRAFT || schema.status === SchemaStatus.ERROR;
    }

    private static readonly SYSTEM_KEYS = new Set([
        '@context', 'type', 'policyId', 'ref', 'guardianVersion',
    ]);

    private getGeoDependencyError(field: SchemaField, allFields: SchemaField[]): string | null {
        const dependency = field.dependency;
        if (!dependency) {
            return null;
        }
        const parent = allFields.find(candidate => candidate.name === dependency.on);
        if (!parent) {
            return 'The dependency target does not exist.';
        }
        if (parent === field) {
            return 'A field cannot depend on itself.';
        }
        if (
            dependency.kind !== 'geo' ||
            !isGeoCustomType(field.customType || '') ||
            !isAncestorType('geo', parent.customType || '', field.customType || '')
        ) {
            return 'The selected field is not a compatible geographic ancestor.';
        }
        const visited = new Set<SchemaField>([field]);
        let current: SchemaField | undefined = parent;
        while (current) {
            if (visited.has(current)) {
                return 'Circular geographic dependencies are not allowed.';
            }
            visited.add(current);
            const next: string | undefined = current.dependency?.on;
            current = next
                ? allFields.find(candidate => candidate.name === next)
                : undefined;
        }
        return null;
    }

    private getFieldErrors(field: SchemaField, allFields: SchemaField[]): string[] {
        const errors: string[] = [];

        if (!field.description?.trim()) {
            errors.push('Description is required');
        }

        if (!field.title?.trim()) {
            errors.push('Title is required');
        }

        const key = field.name?.trim();
        if (!key) {
            errors.push('Key is required');
        } else if (/\s/.test(field.name)) {
            errors.push('Key must not contain spaces');
        } else {
            const reservedCharacter = ['.', ':'].find((character) => field.name.includes(character));
            if (reservedCharacter) {
                errors.push(`Key must not contain "${reservedCharacter}" because it is reserved`);
            } else if (SchemasConfigurationComponent.SYSTEM_KEYS.has(field.name)) {
                errors.push('Key is a reserved system name');
            } else if (allFields.filter(f => f !== field && f.name === field.name).length > 0) {
                errors.push('Key must be unique within the schema');
            }
        }

        if (field.autocalculate && field.isArray) {
            errors.push('Auto Calculate cannot allow multiple answers');
        }

        if (field.required && this.getFieldCurrentType(field) === 'helptext') {
            errors.push('Help Text cannot be required');
        }

        const autocalcBlocked = field.autocalculate ? this.autocalcBlockReason(field) : null;
        if (field.autocalculate && autocalcBlocked) {
            errors.push(autocalcBlocked);
        } else if (field.autocalculate && !field.expression?.trim()) {
            errors.push('Auto Calculate requires an expression');
        }

        if ((field as any).customType === 'enum' && (!Array.isArray(field.enum) || field.enum.length === 0)) {
            errors.push('Enum must have at least one value');
        }

        if (Array.isArray(field.tableColumns)) {
            if (!field.tableColumns.length) {
                errors.push('Table must have at least one column');
            }
            const columnKeys = field.tableColumns.map((column) => (column?.key || '').trim());
            if (field.tableColumns.some((column) => !(column?.name || '').trim())) {
                errors.push('Every column needs a display name');
            }
            if (columnKeys.some((columnKey) => !columnKey)) {
                errors.push('Every column needs a key');
            } else if (columnKeys.some((columnKey) => /\s/.test(columnKey))) {
                errors.push('Column key must not contain spaces');
            } else if (new Set(columnKeys).size !== columnKeys.length) {
                errors.push('Column keys must be unique within the field');
            }
        }

        const geoDependencyError = this.getGeoDependencyError(field, allFields);
        if (geoDependencyError) {
            errors.push(geoDependencyError);
        }

        return errors;
    }

    public fieldHasErrors(field: SchemaField): boolean {
        const allFields = this.isDrilling && this.drillCurrentFields.includes(field)
            ? this.drillCurrentFields
            : (this.selectedSchema?.fields ?? []);
        return this.getFieldErrors(field, allFields).length > 0;
    }

    public get selectedFieldErrors(): string[] {
        if (!this.selectedField) { return []; }
        const allFields = this.isDrilling ? this.drillCurrentFields : (this.selectedSchema?.fields ?? []);
        return this.getFieldErrors(this.selectedField, allFields);
    }

    public get currentSchemaErrorCount(): number {
        // Counts errors across all dirty schemas, not just the visible one.
        const selId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
        const selUuid = (this.selectedSchema as any)?.uuid;
        let count = 0;
        for (const dirtyId of this.dirtySchemaIds) {
            let schema: Schema | null = null;
            if (selId && dirtyId === selId && this.selectedSchema) {
                schema = this.selectedSchema;
            } else if (selUuid && dirtyId === `new:${selUuid}` && this.selectedSchema) {
                schema = this.selectedSchema;
            } else {
                schema = this.schemas.find(s => (s.id || (s as any)._id) === dirtyId) ?? null;
            }
            if (schema) {
                const fields = schema.fields ?? [];
                count += fields.filter(f => this.getFieldErrors(f, fields).length > 0).length;
            }
        }
        return count;
    }

    private schemaIsValid(schema: Schema): boolean {
        const fields = schema.fields ?? [];
        return fields.every(f => this.getFieldErrors(f, fields).length === 0);
    }

    private get allDirtySchemasValid(): boolean {
        const selId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
        const selUuid = (this.selectedSchema as any)?.uuid;
        for (const dirtyId of this.dirtySchemaIds) {
            let schema: Schema | null = null;
            if (selId && dirtyId === selId && this.selectedSchema) {
                schema = this.selectedSchema;
            } else if (selUuid && dirtyId === `new:${selUuid}` && this.selectedSchema) {
                schema = this.selectedSchema;
            } else {
                schema = this.schemas.find(s => (s.id || (s as any)._id) === dirtyId) ?? null;
            }
            if (schema && !this.schemaIsValid(schema)) { return false; }
        }
        return true;
    }

    /** Set right before a navigation that follows a successful save, so it is not asked about again. */
    private skipLeaveGuard = false;

    private get needsLeaveConfirmation(): boolean {
        return this.hasUnsavedChanges && !this.isTemplateReadonly && !this.isTemplatePreviewMode;
    }

    /**
     * Switching schema only puts schema edits at risk. On the template settings screen the
     * unsaved part is the template config, which stays in memory across a schema switch, so
     * it is only asked about when the page is left.
     */
    private get needsSwitchConfirmation(): boolean {
        return this.needsLeaveConfirmation && !this.isTemplateConfigMode;
    }

    public switchSchema(schema: Schema): void {
        const targetId = schema.id || (schema as any)._id;
        const isSame = !!targetId && targetId === this.selectedSchemaId;
        if (isSame || !this.needsSwitchConfirmation) {
            if (!isSame) { this.referenceInspection?.unsubscribe(); }
            this.doSwitchSchema(schema);
            return;
        }
        if (this.isSaving) { return; }
        this.askUnsavedAction('switch').subscribe((action) => {
            if (action === 'discard') {
                this.referenceInspection?.unsubscribe();
                this.discardUnsavedChanges(true);
                this.doSwitchSchema(schema);
            } else if (action === 'save') {
                this.saveAll(() => {
                    this.referenceInspection?.unsubscribe();
                    this.doSwitchSchema(schema);
                });
            }
        });
    }

    /** Route guard hook: asks before the page is left with unsaved changes. */
    public canLeave(): Observable<boolean> | boolean {
        if (this.skipLeaveGuard || !this.needsLeaveConfirmation) { return true; }
        if (this.isSaving) { return false; }
        return this.askUnsavedAction('leave').pipe(
            switchMap((action) => {
                if (action === 'discard') {
                    this.referenceInspection?.unsubscribe();
                    this.discardUnsavedChanges(false);
                    return of(true);
                }
                if (action === 'save') {
                    return new Observable<boolean>((subscriber) => {
                        this.saveAll(
                            () => {
                                if (subscriber.closed) { return; }
                                this.referenceInspection?.unsubscribe();
                                subscriber.next(true);
                                subscriber.complete();
                            },
                            () => { subscriber.next(false); subscriber.complete(); }
                        );
                    });
                }
                return of(false);
            })
        );
    }

    /**
     * Saving a published schema creates a new version in a background task and moves to the
     * task page, so a save that something is waiting on cannot be used for it.
     */
    private get dirtySchemasNeedNewVersion(): boolean {
        const selId = this.selectedSchemaId;
        for (const dirtyId of this.dirtySchemaIds) {
            if (this.newSchemaKeys.has(dirtyId)) { continue; }
            const schema = selId && dirtyId === selId && this.selectedSchema
                ? this.selectedSchema
                : this.schemas.find(s => (s.id || (s as any)._id) === dirtyId);
            if (schema?.status === SchemaStatus.PUBLISHED) { return true; }
        }
        return false;
    }

    /**
     * Asks what to do with unsaved changes. The wording follows what the user is about to do,
     * and the answer is read by button position, so a label can change without breaking it.
     * Closing the dialog with the X counts as staying.
     */
    private askUnsavedAction(purpose: 'switch' | 'leave'): Observable<'save' | 'discard' | 'cancel'> {
        const needsNewVersion = this.dirtySchemasNeedNewVersion;
        const canSave = this.allDirtySchemasValid && !needsNewVersion;
        const wording = purpose === 'switch'
            ? { target: 'opening another schema', verb: 'open' }
            : { target: 'leaving this page', verb: 'leave' };
        const buttons: { name: string, class: string, action: 'save' | 'discard' }[] = [
            { name: `Discard and ${wording.verb}`, class: 'delete', action: 'discard' },
            ...(canSave ? [{ name: `Save and ${wording.verb}`, class: 'primary', action: 'save' as const }] : []),
        ];
        const dialogRef = this.dialogService.open(CustomConfirmDialogComponent, {
            showHeader: false,
            width: '640px',
            styleClass: 'guardian-dialog',
            data: {
                header: 'Unsaved changes',
                text: canSave
                    ? `You have unsaved changes. Do you want to save them before ${wording.target}?`
                    : needsNewVersion && this.allDirtySchemasValid
                        ? `Your changes are to a published schema and are saved as a new version, which can\'t be done from here. Discard them and ${wording.verb}?`
                        : `Your changes have errors and can\'t be saved. Discard them and ${wording.verb}?`,
                buttons,
            },
        })!;
        return dialogRef.onClose.pipe(
            take(1),
            map((result: string): 'save' | 'discard' | 'cancel' =>
                buttons[buttons.findIndex(b => b.name === result)]?.action ?? 'cancel')
        );
    }

    /** Drops every unsaved edit; reloads the sidebar list so edited copies show the saved state. */
    private discardUnsavedChanges(reloadList: boolean): void {
        for (const key of Array.from(this.dirtySchemaIds)) {
            if (this.newSchemaKeys.has(key)) {
                const uuid = key.slice(4);
                this.schemas = this.schemas.filter(s => (s as any).uuid !== uuid);
                this.newSchemaKeys.delete(key);
            } else {
                this.fieldFormulas?.discard(key);
            }
        }
        this.fieldFormulas?.discard(this.selectedSchemaId);
        this.dirtySchemaIds.clear();
        this.templateConfigDirty = false;
        this.pinnedSubSchemas.clear();
        if (reloadList) {
            this.schemasPage = 0;
            this.loadSchemas(this.topic);
        }
    }

    private doSwitchSchema(schema: Schema): void {
        const previousContext = this.currentContextSchema;
        const id = schema.id || (schema as any)._id;
        if (!id) {
            if (this.newSchemaKeys.has(`new:${(schema as any).uuid}`)) {
                this.selectedField = null;
                this.selectedSchema = schema;
                this.drillStack = [];
                this.persistSuggestionsForContext(previousContext);
                this.restoreOrClearSuggestionsForContext();
                this.setCanvasTab('fields');
                this.resetArrayDependencyEditor();
                this.schemaPropsCollapsed = false;
            }
            return;
        }
        if (id === this.selectedSchemaId) {
            this.drillBack();
            return;
        }
        this.selectedField = null;
        this.selectedSchema = schema; // optimistic: show header before fields load
        this.loadedSchemaId = null;
        this.drillStack = [];
        this.persistSuggestionsForContext(previousContext);
        this.restoreOrClearSuggestionsForContext();
        this.setCanvasTab('fields');
        this.resetArrayDependencyEditor();
        this.schemaPropsCollapsed = false;
        void this.router.navigate([this.configurationRoute], {
            queryParams: {
                schemaId: id,
                type: this.type || undefined,
                topic: this.topic || undefined,
                templateId: this.templateId || undefined,
            },
            replaceUrl: false
        });
    }

    public goBack(): void {
        if (this.isTemplateConfigMode) {
            void this.router.navigate(['/schema-templates']);
            return;
        }
        if (this.isTemplateMode) {
            this.navigateToTemplateConfiguration();
            return;
        }
        const queryParams: Record<string, string> = {};
        if (this.type) { queryParams.type = this.type; }
        if (this.topic) { queryParams.topic = this.topic; }
        void this.router.navigate(['/schemas'], { queryParams });
    }

    public schemaEditVersion = 0;

    public goToBreadcrumbRoot(): void {
        if (this.isTemplateMode) {
            void this.router.navigate(['/schema-templates']);
            return;
        }
        this.goBack();
    }

    public goToTemplateConfiguration(): void {
        if (!this.isTemplateMode || this.isTemplateConfigMode) {
            return;
        }
        this.navigateToTemplateConfiguration();
    }

    private navigateToTemplateConfiguration(): void {
        void this.router.navigate(['/schema-template-configuration'], {
            queryParams: {
                type: 'template',
                topic: this.topic || undefined,
                templateId: this.templateId || undefined,
                schemaId: this.selectedSchemaId || undefined,
            },
        });
    }

    public onPreviewTemplate(): void {
        if (!this.isTemplateConfigMode || !this.schemaTemplate?.id) {
            return;
        }
        void this.router.navigate(['/schema-template-preview'], {
            queryParams: {
                type: 'template',
                topic: this.topic || undefined,
                templateId: this.templateId || undefined,
                schemaId: this.selectedSchemaId || undefined,
            },
        });
    }

    private loadSchemaTemplate(): void {
        if (!this.isTemplateMode || !this.templateId || this.templateId === this.loadedTemplateId) {
            return;
        }
        this.loadedTemplateId = this.templateId;
        this.templateLoading = true;
        this.schemaTemplatesService.getById(this.templateId)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (template) => {
                    this.schemaTemplate = template;
                    this.templateLoading = false;
                    if (!this.topic && template.topicId) {
                        this.topic = template.topicId;
                        if (!this.schemasFetched) {
                            this.loadSchemas(this.topic);
                        }
                        if (this.pendingTemplateSchemaId) {
                            const schemaId = this.pendingTemplateSchemaId;
                            this.pendingTemplateSchemaId = '';
                            this.schemaLoad$.next(schemaId);
                        }
                    }
                },
                error: () => {
                    this.schemaTemplate = null;
                    this.templateLoading = false;
                },
            });
    }

    private loadAppliedSchemaTemplate(): void {
        if (this.isTemplateMode) {
            return;
        }
        const templateId = this.selectedSchema?.templateId || '';
        if (!templateId) {
            this.schemaTemplate = null;
            return;
        }
        this.loadAppliedSchemaTemplateByPolicyTopic(templateId, this.selectedSchema?.topicId || this.topic)
            .pipe(takeUntil(this.destroy$))
            .subscribe((template) => {
                this.schemaTemplate = template;
            });
    }

    private loadAppliedSchemaTemplateByPolicyTopic(
        templateId: string,
        topicId: string
    ): Observable<ISchemaTemplate | null> {
        if (!topicId) {
            return of(null);
        }
        // The policy can have several templates applied; the locks that apply to
        // this schema are the ones from the template the schema itself names.
        return this.getAppliedTemplatesForTopic(topicId).pipe(
            map((applied) => (applied || []).find((item) => item.id === templateId) || null),
            map((template) => template
                ? ({
                    ...template,
                    config: template.config || { schemas: {} }
                } as ISchemaTemplate)
                : null
            )
        );
    }

    // One request per topic, shared and cached across every distinct templateId a
    // policy's schemas name, so switching the selection between schemas owned by
    // different applied templates no longer re-fetches the same topic's binding list.
    private getAppliedTemplatesForTopic(topicId: string): Observable<ISchemaTemplate[]> {
        let cached = this.appliedTemplateListByTopic.get(topicId);
        if (!cached) {
            cached = this.schemaTemplatesService.getAppliedByPolicyTopic(topicId).pipe(
                takeUntil(this.destroy$),
                shareReplay({ bufferSize: 1, refCount: false }),
                catchError(() => {
                    this.appliedTemplateListByTopic.delete(topicId);
                    return of([]);
                })
            );
            this.appliedTemplateListByTopic.set(topicId, cached);
        }
        return cached;
    }

    public toggleCanAddCustomFieldsToSelectedSchema(): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureSelectedSchemaConfig();
        if (!config) {
            return;
        }
        config.customFieldsLocked = !config.customFieldsLocked;
        this.templateConfigDirty = true;
    }

    public toggleFeaturedForSelectedSchema(): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureSelectedSchemaConfig();
        if (!config) {
            return;
        }
        config.featured = !config.featured;
        this.templateConfigDirty = true;
    }

    public toggleCanChangeSelectedSchemaSettings(): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureSelectedSchemaConfig();
        if (!config) {
            return;
        }
        config.schemaSettingsLocked = !config.schemaSettingsLocked;
        this.templateConfigDirty = true;
    }

    public toggleCanChangeSelectedSchemaConditions(): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureSelectedSchemaConfig();
        if (!config) {
            return;
        }
        config.conditionsLocked = !config.conditionsLocked;
        this.templateConfigDirty = true;
    }

    public toggleCanChangeSelectedSchemaRepeatableLinks(): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureSelectedSchemaConfig();
        if (!config) {
            return;
        }
        config.repeatableLinksLocked = !config.repeatableLinksLocked;
        this.templateConfigDirty = true;
    }

    public toggleCanEditSelectedFieldInTemplate(): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureSelectedFieldConfig();
        if (!config) {
            return;
        }
        config.locked = !this.selectedFieldConfigLocked;
        this.templateConfigDirty = true;
    }

    /** Toggles directly from the condition block's own header - unlike the per-field lock,
     * there is no select-then-toggle-in-side-panel step. */
    public toggleConditionLocked(condition: SchemaCondition): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureConditionConfig(condition);
        if (!config) {
            return;
        }
        config.locked = !this.isConditionLocked(condition);
        this.templateConfigDirty = true;
    }

    public toggleLinkLocked(dependency: ISchemaArrayDependency): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureLinkConfig(dependency);
        if (!config) {
            return;
        }
        config.locked = !this.isLinkLocked(dependency);
        this.templateConfigDirty = true;
    }

    public setSelectedSchemaGuidelines(guidelines: string): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureSelectedSchemaConfig();
        if (!config) {
            return;
        }
        if (guidelines) {
            config.guidelines = guidelines;
        } else {
            delete config.guidelines;
        }
        this.templateConfigDirty = true;
    }

    public setSelectedFieldGuidelines(guidelines: string): void {
        if (this.isTemplateReadonly) {
            return;
        }
        const config = this.ensureSelectedFieldConfig();
        if (!config) {
            return;
        }
        if (guidelines) {
            config.guidelines = guidelines;
        } else {
            delete config.guidelines;
        }
        this.templateConfigDirty = true;
    }

    public markTemplateDirty(): void {
        if (this.isTemplateReadonly) {
            return;
        }
        this.templateConfigDirty = true;
    }

    public setTemplateName(name: string): void {
        if (this.isTemplateReadonly || !this.schemaTemplate) {
            return;
        }
        this.schemaTemplate.name = name;
        this.markTemplateDirty();
    }

    public setTemplateDescription(description: string): void {
        if (this.isTemplateReadonly || !this.schemaTemplate) {
            return;
        }
        this.schemaTemplate.description = description;
        this.markTemplateDirty();
    }

    public saveTemplateConfig(onSaved?: () => void, onFailed?: () => void): void {
        if (!this.templateConfigDirty && !this.templateConfigSaving) {
            onSaved?.();
            return;
        }
        if (this.isTemplateReadonly || !this.schemaTemplate?.id || this.templateConfigSaving) {
            onFailed?.();
            return;
        }
        this.templateConfigSaving = true;
        if (this.isTemplateConfigMode) {
            this.isSaving = true;
        }
        const currentTemplate = this.schemaTemplate;
        this.schemaTemplatesService.update(this.schemaTemplate.id, {
            name: this.schemaTemplate.name,
            description: this.schemaTemplate.description,
            config: this.schemaTemplate.config || {}
        })
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (template) => {
                    this.schemaTemplate = {
                        ...currentTemplate,
                        ...template,
                        config: template?.config || currentTemplate.config || {}
                    };
                    this.templateConfigDirty = false;
                    this.templateConfigSaving = false;
                    if (this.isTemplateConfigMode) {
                        this.isSaving = false;
                    }
                    onSaved?.();
                },
                error: () => {
                    this.templateConfigSaving = false;
                    if (this.isTemplateConfigMode) {
                        this.isSaving = false;
                    }
                    onFailed?.();
                },
            });
    }

    private ensureSelectedSchemaConfig(): any | null {
        const schemaKey = this.getSchemaConfigKey(this.selectedSchema);
        if (!this.schemaTemplate || !schemaKey) {
            return null;
        }
        this.schemaTemplate.config = this.schemaTemplate.config || {};
        this.schemaTemplate.config.schemas = this.schemaTemplate.config.schemas || {};
        const legacySchemaKey = this.selectedSchemaId;
        if (!this.schemaTemplate.config.schemas[schemaKey] && legacySchemaKey) {
            this.schemaTemplate.config.schemas[schemaKey] = this.schemaTemplate.config.schemas[legacySchemaKey] || {};
            if (legacySchemaKey !== schemaKey) {
                delete this.schemaTemplate.config.schemas[legacySchemaKey];
            }
        }
        this.schemaTemplate.config.schemas[schemaKey] = this.schemaTemplate.config.schemas[schemaKey] || {};
        return this.schemaTemplate.config.schemas[schemaKey];
    }

    private ensureSelectedFieldConfig(): any | null {
        const schemaConfig = this.ensureSelectedSchemaConfig();
        if (!schemaConfig || !this.selectedFieldPath) {
            return null;
        }
        schemaConfig.fields = schemaConfig.fields || {};
        const fieldKey = this.selectedFieldPath;
        const legacyFieldKey = this.selectedField?.name || '';
        if (!schemaConfig.fields[fieldKey] && legacyFieldKey) {
            schemaConfig.fields[fieldKey] = schemaConfig.fields[legacyFieldKey] || {};
            if (legacyFieldKey !== fieldKey) {
                delete schemaConfig.fields[legacyFieldKey];
            }
        }
        schemaConfig.fields[fieldKey] = schemaConfig.fields[fieldKey] || {};
        return schemaConfig.fields[fieldKey];
    }

    private ensureConditionConfig(condition: SchemaCondition | null | undefined): any | null {
        const schemaConfig = this.ensureSelectedSchemaConfig();
        const key = this.getConditionConfigKey(condition);
        if (!schemaConfig || !key) {
            return null;
        }
        schemaConfig.conditions = schemaConfig.conditions || {};
        schemaConfig.conditions[key] = schemaConfig.conditions[key] || {};
        return schemaConfig.conditions[key];
    }

    private ensureLinkConfig(dependency: ISchemaArrayDependency | null | undefined): any | null {
        const schemaConfig = this.ensureSelectedSchemaConfig();
        const key = this.getLinkConfigKey(dependency);
        if (!schemaConfig || !key) {
            return null;
        }
        schemaConfig.repeatableLinks = schemaConfig.repeatableLinks || {};
        schemaConfig.repeatableLinks[key] = schemaConfig.repeatableLinks[key] || {};
        return schemaConfig.repeatableLinks[key];
    }

    /*
     * Counts every object and array level, not just field nesting. A field one level
     * deeper costs two (its parent's `fields` array, then the field object), so this is
     * double the ~12 levels of field nesting actually intended. Scalars return before
     * the check and cost nothing. Too low is not harmless: the throw means "cannot
     * prove clean", so a legitimately deep schema would latch "Unsaved changes" forever
     * - the exact failure this fix exists to remove.
     */
    private static readonly SIGNATURE_MAX_DEPTH = 24;

    /* Recomputed by the editor rather than edited by the user; everything else is hashed. */
    private static readonly SIGNATURE_IGNORED_KEYS = new Set([
        'errors', 'path', 'fullPath', 'parent', 'controlKey', '_id',
    ]);

    /**
     * A stable signature of everything the editor can change.
     *
     * This walks the schema generically instead of hashing a hand-picked list of
     * properties. An allow-list fails in the dangerous direction: any editable
     * property nobody remembered to add is invisible to the check, the dirty flag
     * clears, `saveAll()` early-returns on `!hasUnsavedChanges`, and the edit is lost
     * on navigation with no toast and no guard dialog. Ignoring only what is provably
     * derived inverts that - an unrecognised property makes the schema look dirty,
     * which merely costs a redundant save.
     *
     * It also removes two whole classes of blind spot for free: a condition built with
     * AND/OR has no `ifCondition.field`, so every predicate edit used to hash to the
     * same null; and `then`/`else` targets are now reached like anything else.
     *
     * Returns null on anything it cannot model (cycle, depth blow-out, throw). Callers
     * treat null as "cannot prove clean" and leave the schema dirty: a false clean would
     * hide Save all and silently discard the user's work, which is far worse than the
     * stale "Unsaved changes" this fixes.
     */
    private schemaSignature(schema: Schema | null | undefined): string | null {
        if (!schema) {
            return null;
        }
        try {
            /*
             * Path-local rather than one set for the whole traversal. A global set
             * rejects any object reached twice, not just cycles - and two ref fields
             * pointing at the same sub-schema IRI share their field objects, so the
             * signature would return null and leave that schema permanently dirty.
             */
            const ancestors = new Set<object>();
            const walk = (value: any, depth: number): any => {
                if (value === undefined || typeof value === 'function') {
                    return null;
                }
                if (value === null || typeof value !== 'object') {
                    return value;
                }
                if (depth > SchemasConfigurationComponent.SIGNATURE_MAX_DEPTH || ancestors.has(value)) {
                    throw new Error('unbounded');
                }
                ancestors.add(value);
                try {
                    if (Array.isArray(value)) {
                        return value.map((item) => walk(item, depth + 1));
                    }
                    const out: any = {};
                    for (const key of Object.keys(value).sort()) {
                        if (SchemasConfigurationComponent.SIGNATURE_IGNORED_KEYS.has(key)) {
                            continue;
                        }
                        const item = value[key];
                        /*
                         * JSON.stringify drops undefined- and function-valued keys, so the
                         * saved schema cannot tell those from absent ones. Clearing a
                         * property back to unset has to read as clean, or it leaves a
                         * dirty flag nothing can ever clear.
                         */
                        if (item === undefined || typeof item === 'function') {
                            continue;
                        }
                        out[key] = walk(item, depth + 1);
                    }
                    return out;
                } finally {
                    ancestors.delete(value);
                }
            };
            /*
             * The walk is generic, but it can only reach what this root names, so the
             * root is the one remaining allow-list and needs the same scrutiny.
             * `arrayDependencies` is user-editable (addArrayDependency /
             * removeArrayDependency, both of which call markDirty) and is persisted on
             * the model, so editing only an array dependency used to recompute a
             * signature identical to the baseline and lose the edit.
             */
            return JSON.stringify(walk({
                name: schema.name ?? null,
                description: schema.description ?? null,
                entity: schema.entity ?? null,
                fields: schema.fields ?? [],
                conditions: schema.conditions ?? [],
                arrayDependencies: schema.arrayDependencies ?? [],
            }, 0));
        } catch {
            return null;
        }
    }

    private snapshotSchema(schema: Schema | null | undefined, key?: string): void {
        const id = key || schema?.id || (schema as any)?._id;
        if (!id) {
            return;
        }
        if (schema && schema.fields === undefined) {
            return;
        }
        const signature = this.schemaSignature(schema);
        if (signature === null) {
            this.savedSignatures.delete(id);
        } else {
            this.savedSignatures.set(id, signature);
        }
    }

    /**
     * Drop the dirty mark when the schema matches what was last saved. An unknown
     * signature or a missing baseline leaves it dirty.
     */
    private reconcileDirty(key: string, schema: Schema | null | undefined): void {
        const baseline = this.savedSignatures.get(key);
        if (baseline === undefined) {
            this.dirtySchemaIds.add(key);
            return;
        }
        const current = this.schemaSignature(schema);
        if (current !== null && current === baseline) {
            this.dirtySchemaIds.delete(key);
        } else {
            this.dirtySchemaIds.add(key);
        }
    }

    public markDirty(): void {
        if (this.isTemplateReadonly) {
            return;
        }

        this.schemaEditVersion++;
        // Mark both root and drilled sub-schema dirty: root needs $defs rebuilt on save.

        if (this.isDrilling) {
            const contextIri = this.currentDrilledSchemaIri;
            const subSchema = contextIri ? this.schemas.find(s => s.iri === contextIri) : null;
            const subId = subSchema?.id || (subSchema as any)?._id;
            const subUuid = (subSchema as any)?.uuid;
            if (subId) {
                this.reconcileDirty(subId, subSchema);
            } else if (subUuid) {
                // a schema that has never been saved has no baseline: always dirty
                this.dirtySchemaIds.add(`new:${subUuid}`);
            }
            return;
        }
        const rootId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
        if (rootId) {
            this.reconcileDirty(rootId, this.selectedSchema);
        } else if (this.selectedSchema?.uuid) {
            this.dirtySchemaIds.add(`new:${this.selectedSchema.uuid}`);
        }
    }

    public saveAll(onSaved?: () => void, onFailed?: () => void): void {
        if (this.isTemplatePreviewMode || this.isTemplateReadonly) {
            onFailed?.();
            return;
        }
        if (this.isTemplateConfigMode) {
            this.saveTemplateConfig(onSaved, onFailed);
            return;
        }
        if (this.hasUnsavedChanges && !this.isSaving && this.isSchemaDataLoading) {
            this.reportError('Save all', { message: 'Wait for loading to finish before saving.' });
            onFailed?.();
            return;
        }
        if (!this.hasUnsavedChanges || this.isSaving || (this.isValidatingReferences && !onSaved) || !this.allDirtySchemasValid) { onFailed?.(); return; }
        const { toSave, toCreate } = this.getSchemasToSave();
        if (onSaved && toSave.some(s => s.status === SchemaStatus.PUBLISHED)) {
            onFailed?.();
            return;
        }
        const hasFormulaChanges = !!this.fieldFormulas?.hasPending;
        if (!toSave.length && !toCreate.length) {
            if (hasFormulaChanges) {
                this.saveFieldFormulas(onSaved, onFailed);
            } else {
                onSaved?.();
            }
            return;
        }
        if (hasFormulaChanges && toSave.some(s => s.status === SchemaStatus.PUBLISHED)) {
            // A new version is created by a background task with a new iri that is not
            // known here, so the formula links can't be pointed at it in the same save.
            this.reportError('Save all', {
                message: 'Formula assignments can\'t be saved together with a new schema version. ' +
                    'Remove the unsaved assignments, save the new version, then assign the formulas.'
            });
            onFailed?.();
            return;
        }
        const changedSchemas = [...toCreate, ...toSave];
        const relationshipError = this.getSaveRelationshipError(changedSchemas);
        if (relationshipError) {
            this.reportError('Save all', { message: relationshipError });
            onFailed?.();
            return;
        }
        this.isSaving = true;
        if (this._mouseMoveListener) { this.clearReorder(); }
        if (this._tableColumnMouseMove) { this.clearTableColumnDrag(); }
        // Sync any in-flight drill edits to the schema object in case this.schemas was refreshed
        // after enterSubSchema stored its fields reference in drillStack.
        if (this.isDrilling && this.currentDrilledSchemaIri) {
            const drillS = this.schemas.find(s => s.iri === this.currentDrilledSchemaIri);
            if (drillS && drillS.fields !== this.drillCurrentFields) {
                drillS.fields = this.drillCurrentFields;
            }
        }
        this.buildSaveDocuments(changedSchemas, true);
        this.schemaService.checkReferences(this.referenceBatch(toCreate, toSave), 'Save all')
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => this.saveCheckedSchemas(toCreate, toSave, changedSchemas, hasFormulaChanges, onSaved, onFailed));
    }

    private getSaveRelationshipError(changedSchemas: Schema[]): string | undefined {
        const affectedSchemas = [...changedSchemas, ...this.schemas.filter(schema =>
            !changedSchemas.some(changed => schema === changed || (schema.iri && schema.iri === changed.iri))
            && changedSchemas.some(changed => this.arrayDependencySchemaPaths(schema, changed).length > 0))];
        for (const schema of affectedSchemas) {
            const missing = this.arrayDependencyMissingSchema(schema);
            if (missing) {
                return `Relationships for schema "${missing.name}" have not loaded. Wait for loading to finish before saving.`;
            }
            if (this.arrayDependencyConflict(this.arrayDependencyTree(schema))) {
                return `Schema "${schema.name}" has different relationships for the same dependent array. Remove the conflicting relationship before saving.`;
            }
        }
        return undefined;
    }

    private getSchemasToSave(): { toSave: Schema[]; toCreate: Schema[] } {
        const selId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
        const toSave: Schema[] = [];
        const toCreate: Schema[] = [];
        for (const dirtyId of this.dirtySchemaIds) {
            if (this.newSchemaKeys.has(dirtyId)) {
                const uuid = dirtyId.slice(4);
                const s = this.selectedSchema && (this.selectedSchema as any).uuid === uuid
                    ? this.selectedSchema
                    : this.schemas.find(s => s.uuid === uuid);
                if (s) { toCreate.push(s); }
            } else if (selId && dirtyId === selId && this.selectedSchema) {
                toSave.push(this.selectedSchema);
            } else {
                const s = this.schemas.find(s => (s.id || (s as any)._id) === dirtyId);
                if (s) { toSave.push(s); }
            }
        }
        return { toSave, toCreate };
    }

    private buildSaveDocuments(schemas: Schema[], saving: boolean): void {
        for (const schema of schemas) {
            if (saving) { this._resetStaleComparators(schema); }
            const fields = !saving && this.isDrilling && schema.iri === this.currentDrilledSchemaIri
                ? this.drillCurrentFields : schema.fields;
            const userFields = Array.isArray(fields) ? fields : [];
            const defaultFields = DefaultFieldDictionary.getDefaultFields(schema.entity as SchemaEntity);
            schema.update([...userFields, ...defaultFields], schema.conditions, true);
            schema.fields = userFields;
        }
        for (const schema of schemas) {
            if (schema.document) { schema.document.$defs = this._buildRefs(schema); }
        }
    }

    private referenceBatch(toCreate: Schema[], toSave: Schema[]): SchemaReferenceValidationRequest {
        const version = toSave.find(schema => schema.status === SchemaStatus.PUBLISHED);
        return {
            schemas: [...toCreate, ...(version ? [version] : toSave)].flatMap(schema => schema.document ? [{
                id: schema.id || schema._id,
                iri: schema.iri,
                name: schema.name,
                document: schema.document
            }] : [])
        };
    }

    public validateReferences(): void {
        const selected = this.selectedSchema;
        if (!selected || this.isValidatingReferences || this.isExporting || this.isSaving || this.isSchemaDataLoading
            || this.isTemplatePreviewMode || this.isTemplateReadonly || this.isTemplateConfigMode
            || !this.allDirtySchemasValid) {
            return;
        }
        const { toSave, toCreate } = this.getSchemasToSave();
        const schemas = [...toCreate, ...toSave];
        const selectedId = this.selectedSchemaId;
        let request: SchemaReferenceValidationRequest | undefined = selectedId ? { schemaId: selectedId } : undefined;
        if (schemas.length) {
            const relationshipError = this.getSaveRelationshipError(schemas);
            if (relationshipError) {
                this.reportError('Validate schema', { message: relationshipError });
                return;
            }
            const current = schemas.map(schema => ({ schema, document: schema.document, fields: schema.fields }));
            try {
                this.buildSaveDocuments(schemas, false);
                request = this.referenceBatch(toCreate, toSave);
            } finally {
                for (const { schema, document, fields } of current) {
                    schema.document = document;
                    schema.fields = fields;
                }
            }
        }
        if (!request) { return; }
        const editVersion = this.schemaEditVersion;
        this.sidebarResize?.cancel();
        this.identityMenu?.hide();
        this.isValidatingReferences = true;
        this.referenceInspection = this.schemaService.checkReferences(request, 'Validate schema')
            .pipe(takeUntil(this.destroy$), finalize(() => this.isValidatingReferences = false))
            .subscribe(result => {
                if (editVersion !== this.schemaEditVersion) {
                    this.toastService.warn('The schema changed while Validate was running. Run Validate again.', 'Validate schema');
                } else if (result && !result.warnings.length) {
                    this.toastService.success('No stale schema references found.', 'Validate schema');
                }
            });
    }

    private saveCheckedSchemas(
        toCreate: Schema[],
        toSave: Schema[],
        allSchemas: Schema[],
        hasFormulaChanges: boolean,
        onSaved?: () => void,
        onFailed?: () => void
    ): void {
        const createObs = toCreate.map(s =>
            this.createSchema(s).pipe(
                map((schemas: ISchema[]) => {
                    const matches = schemas.filter(r => r.uuid === s.uuid);
                    const saved = matches.find(r => r.topicId === this.topic) ?? matches[0];
                    const savedId = saved?.id || (saved as any)?._id;
                    if (savedId) {
                        s.id = savedId;
                        (s as any)._id = savedId;
                        if (saved?.iri) { s.iri = saved.iri; }
                        const dirtyKey = `new:${s.uuid}`;
                        this.newSchemaKeys.delete(dirtyKey);
                        this.dirtySchemaIds.delete(dirtyKey);
                        if (this.selectedSchema === s) {
                            void this.router.navigate([], {
                                relativeTo: this.route,
                                queryParams: {
                                    schemaId: savedId,
                                    type: this.type || undefined,
                                    topic: this.topic || undefined,
                                    templateId: this.templateId || undefined,
                                },
                                replaceUrl: true,
                            });
                        }
                    }
                })
            )
        );
        const toUpdate = toSave.filter(s => s.status !== SchemaStatus.PUBLISHED);
        const toNewVersion = toSave.filter(s => s.status === SchemaStatus.PUBLISHED);

        if (toNewVersion.length > 0) {
            const s = toNewVersion[0];
            const triggerNewVersion = () => {
                this.schemaService.newVersion(s.category ?? this.getCategory(), s)
                    .pipe(takeUntil(this.destroy$))
                    .subscribe({
                        next: result => {
                            this.isSaving = false;
                            this.skipLeaveGuard = true;
                            const returnUrl = location.origin + this.configurationRoute +
                                '?type=' + (this.type || '') +
                                (this.topic ? '&topic=' + this.topic : '');
                            void this.router.navigate(['task', result.taskId], {
                                queryParams: { last: btoa(returnUrl) },
                            });
                        },
                        error: (error) => { this.isSaving = false; this.reportError('Save all', error); onFailed?.(); },
                    });
            };
            if (createObs.length) {
                forkJoin(createObs).pipe(takeUntil(this.destroy$)).subscribe({
                    next: triggerNewVersion,
                    error: (error) => { this.isSaving = false; this.reportError('Save all', error); onFailed?.(); },
                });
            } else {
                triggerNewVersion();
            }
            return;
        }

        const updateObs = toUpdate.map(s => {
            const id = s.id || s._id;
            if (this.type === 'tag') { return this.tagsService.updateSchema(s, id); }
            if (this.type === 'system') { return this.schemaService.updateSystemSchema(s, id); }
            return this.schemaService.update(s);
        });
        forkJoin([...createObs, ...updateObs])
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => {
                    this.isSaving = false;
                    this.dirtySchemaIds.clear();
                    this.newSchemaKeys.clear();
                    // what was just saved becomes the new baseline
                    allSchemas.forEach(schema => this.snapshotSchema(schema));
                    if (hasFormulaChanges) {
                        this.saveFieldFormulas(onSaved, onFailed);
                    } else {
                        onSaved?.();
                    }
                },
                error: (error) => { this.isSaving = false; this.reportError('Save all', error); onFailed?.(); }
            });
    }

    /**
     * Writes the formula assignments made in the field panel. Runs after the schemas are
     * saved, so the links use the saved schema iri. Failed changes stay pending for a retry.
     */
    private saveFieldFormulas(onSaved?: () => void, onFailed?: () => void): void {
        this.isSaving = true;
        this.fieldFormulas.save()
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => { this.isSaving = false; onSaved?.(); },
                error: (error) => { this.isSaving = false; this.reportError('Save formula assignments', error); onFailed?.(); }
            });
    }

    /** names of the sub-schema fields drilled into, the path prefix of the fields shown */
    private get fieldFormulaPrefix(): string[] {
        return this.isDrilling ? this.drillStack.map(e => e.fieldName) : [];
    }

    private get fieldFormulaAncestors(): SchemaField[] | undefined {
        return this.drillStack.every(e => e.field) ? this.drillStack.map(e => e.field!) : undefined;
    }

    /**
     * The selected field as formulas see it: the open (root) schema and the path from it.
     * When drilling, the drilled-into field names prefix the path. Null when there is no
     * field or it is not in the fields shown.
     */
    private get selectedFieldScope(): IFieldScope | null {
        const schema = this.selectedSchema;
        const field = this.selectedField;
        if (!schema || !field) {
            return null;
        }
        const fields = this.isDrilling ? this.drillCurrentFields : schema.fields;
        if (!Array.isArray(fields) || !fields.includes(field)) {
            return null;
        }
        return { schema, field, prefix: this.fieldFormulaPrefix, ancestors: this.fieldFormulaAncestors, fields };
    }

    private formulaScopeOf(field: SchemaField): IFieldScope | null {
        const schema = this.selectedSchema;
        if (!this.fieldFormulas || !schema || this.isTemplateMode || schema.entity === SchemaEntity.NONE) {
            return null;
        }
        const fields = this.isDrilling ? this.drillCurrentFields : schema.fields;
        return { schema, field, prefix: this.fieldFormulaPrefix, ancestors: this.fieldFormulaAncestors, fields };
    }

    private releaseFieldFormulas(field: SchemaField): void {
        const scope = this.formulaScopeOf(field);
        if (scope) {
            this.fieldFormulas.release(scope);
        }
    }

    /** the selected field scope when its formulas can be changed, else null */
    private get editableFieldScope(): IFieldScope | null {
        const scope = this.selectedFieldScope;
        return scope && !this.selectedFieldLocked && scope.schema.entity !== SchemaEntity.NONE ? scope : null;
    }

    /**
     * State of the Formulas section of the selected field. Help text has no section; a
     * sub-schema (entity NONE) opened directly only gets a hint, because formulas link to
     * a document schema and the path from it.
     */
    public get selectedFieldFormulasView(): IFieldFormulasView | null {
        if (!this.fieldFormulas) {
            return null;
        }
        const scope = this.selectedFieldScope;
        const eligible = !!scope && !this.isTemplateMode && !this.selectedFieldIsHelpText;
        return this.fieldFormulas.view(scope, eligible, this.selectedSchema?.entity === SchemaEntity.NONE);
    }

    public assignFieldFormula(value: string | null): void {
        const scope = this.editableFieldScope;
        if (scope) {
            this.fieldFormulas.assign(scope, value);
        }
    }

    public unbindFieldFormula(row: IFieldFormulaRow): void {
        const scope = this.editableFieldScope;
        if (scope) {
            this.fieldFormulas.unbind(scope, row);
        }
    }

    /**
     * Number of formula items on a field card of the schema shown. Sub-schemas opened
     * directly and templates have none, because formulas link to a document schema.
     */
    public getFieldFormulaCount(field: SchemaField): number {
        const schema = this.selectedSchema;
        if (!this.fieldFormulas || !schema || this.isTemplateMode || schema.entity === SchemaEntity.NONE) {
            return 0;
        }
        return this.fieldFormulas.count(schema, this.fieldFormulaPrefix, field.name);
    }

    public createFieldFormula(): void {
        const scope = this.editableFieldScope;
        if (scope) {
            this.fieldFormulas.create(scope);
        }
    }

    /**
     * "Schema: field" label of a formula link, for the move confirmation.
     */
    private describeFormulaLink(link: IFormulaLink): string {
        if (link.type !== 'schema') {
            return 'another formula item';
        }
        const schema = (this.selectedSchema?.iri === link.entityId ? this.selectedSchema : null)
            || this.schemas.find(s => s.iri === link.entityId)
            || this._subSchemasByIri.get(link.entityId)
            || null;
        let field: SchemaField | null = null;
        try {
            field = schema?.getField?.(link.item) || null;
        } catch {
            field = null;
        }
        const fieldName = field?.description || field?.title || field?.name || link.item;
        return `${schema?.name || link.entityId}: ${fieldName}`;
    }

    public addField(ft: FieldTypeUI): void {
        if (this.isTemplateConfigMode) {
            return;
        }
        if (!this.selectedSchema) { return; }
        if (!this.canAddFieldToSelectedSchema) { return; }
        if (this.isDrilling) { this.addDrillField(ft); return; }
        const newField = this.buildNewField(ft);
        if (this.sidebarDropIndex !== -1) {
            const at = this.sidebarDropPos === 'bot' ? this.sidebarDropIndex + 1 : this.sidebarDropIndex;
            this.selectedSchema.fields.splice(at, 0, newField);
        } else {
            this.selectedSchema.fields.push(newField);
        }
        this.selectedField = newField;
        this.markDirty();
    }

    private richTextPresetInitial: any = undefined;
    private richTextDefaultReadOnlyInitial: boolean | undefined;

    public openRichTextPresetDialog(target: 'default' | 'suggest' | 'test'): void {
        this.richTextPresetTarget = target;
        this.richTextDefaultReadOnlyInitial = this.selectedField?.defaultReadOnly;
        this.richTextPresetInitial = target === 'test'
            ? (this.selectedField as any)?.examples
            : (this.selectedField as any)?.[target];
    }

    public cancelRichTextPresetDialog(): void {
        const target = this.richTextPresetTarget;
        if (target === null || this.isRichTextPresetBusy()) {
            return;
        }
        if (this.selectedField) {
            if (target === 'test') {
                (this.selectedField as any).examples = this.richTextPresetInitial;
            } else {
                (this.selectedField as any)[target] = this.richTextPresetInitial;
                if (target === 'default' && this.richTextDefaultReadOnlyInitial === true) {
                    this.selectedField.defaultReadOnly = true;
                }
            }
        }
        this.closeRichTextPresetDialog();
    }

    public isFormattedPresetField(): boolean {
        const type = this.selectedField ? this.getFieldValueInputType(this.selectedField) : '';
        return type === 'richText';
    }

    public getPresetPreviewHtml(value: any): string {
        if (typeof value !== 'string' || !value) {
            return '';
        }
        return markdownToHtml(value);
    }

    public isRichTextPresetLinkOpen(): boolean {
        return !!this.richTextPresetEditor?.showLinkDialog;
    }

    public isRichTextPresetBusy(): boolean {
        return this.isRichTextPresetLinkOpen() || !!this.richTextPresetEditor?.imageLoading;
    }

    public closeRichTextPresetDialog(): void {
        if (this.isRichTextPresetBusy()) {
            return;
        }
        this.richTextPresetEditor?.cancelLink();
        this.richTextPresetTarget = null;
    }

    public getRichTextPresetDialogTitle(): string {
        if (this.richTextPresetTarget === 'default') { return 'Default value'; }
        if (this.richTextPresetTarget === 'suggest') { return 'Suggested value'; }
        return 'Test value';
    }

    public getRichTextPresetValue(): string {
        if (this.richTextPresetTarget === 'default') {
            return typeof this.selectedField?.default === 'string' ? this.selectedField.default : '';
        }
        if (this.richTextPresetTarget === 'suggest') {
            return typeof this.selectedField?.suggest === 'string' ? this.selectedField.suggest : '';
        }
        const value = this.getFieldTestValue();
        return typeof value === 'string' ? value : '';
    }

    public setRichTextPresetValue(value: string): void {
        if (this.richTextPresetTarget === 'default' || this.richTextPresetTarget === 'suggest') {
            this.setFieldPresetValue(this.richTextPresetTarget, value);
        } else if (this.richTextPresetTarget === 'test') {
            this.setFieldTestValue(value);
        }
    }

    private removeGeoDependenciesByField(field: SchemaField, fields: SchemaField[]): void {
        for (const candidate of fields) {
            if (candidate.dependency?.kind === 'geo' && candidate.dependency.on === field.name) {
                delete candidate.dependency;
            }
        }
    }

    public deleteField(field: SchemaField, event: Event): void {
        event.stopPropagation();
        if (this.isTemplateFieldLocked(field)) { return; }
        if (!this.selectedSchema?.fields) { return; }
        const idx = this.selectedSchema.fields.indexOf(field);
        if (idx !== -1) {
            this.removeGeoDependenciesByField(field, this.selectedSchema.fields);
            this.releaseFieldFormulas(field);
            this.selectedSchema.fields.splice(idx, 1);
            if (this.selectedField === field) {
                this.selectedField = null;
            }
            this.markDirty();
        }
    }

    public duplicateField(field: SchemaField, event: Event): void {
        event.stopPropagation();
        if (this.isTemplateFieldLocked(field)) { return; }
        if (!this.canAddFieldToSelectedSchema) { return; }
        const targetFields = this.isDrilling ? this.drillCurrentFields : this.selectedSchema?.fields;
        if (!targetFields) { return; }
        const existingNames = new Set(targetFields.map(f => f.name));
        const baseName = field.name.replace(/_\d+$/, '');
        let idx = 2;
        while (existingNames.has(`${baseName}_${idx}`)) { idx++; }
        const f = field as any;
        const clone: any = { ...f, name: `${baseName}_${idx}` };
        // Deep-copy array properties to avoid shared mutations between original and clone.
        if (Array.isArray(f.enum)) { clone.enum = [...f.enum]; }
        if (Array.isArray(f.fields)) { clone.fields = [...f.fields]; }
        if (Array.isArray(f.availableOptions)) { clone.availableOptions = [...f.availableOptions]; }
        if (Array.isArray(f.tableColumns)) {
            clone.tableColumns = f.tableColumns.map((column: any) => ({ ...column }));
        }
        this.clearTemplateFieldMetadata(clone);
        const srcIdx = targetFields.indexOf(field);
        if (srcIdx !== -1) {
            targetFields.splice(srcIdx + 1, 0, clone as SchemaField);
        } else {
            targetFields.push(clone as SchemaField);
        }
        this.selectedField = clone as SchemaField;
        this.markDirty();
    }

    private clearTemplateFieldMetadata(field: any): void {
        delete field.templateFieldId;
        if (Array.isArray(field.fields)) {
            field.fields.forEach((child: any) => this.clearTemplateFieldMetadata(child));
        }
    }

    public selectField(field: SchemaField): void {
        this.selectedField = this.selectedField === field ? null : field;
    }

    public copyIri(value: string | null | undefined, event?: Event): void {
        this.copyIdentity('iri', value, event);
    }

    public copyIdentity(field: 'iri' | 'uuid' | 'id', value: string | null | undefined, event?: Event): void {
        event?.stopPropagation();
        if (!value || this.isValidatingReferences) { return; }
        navigator.clipboard.writeText(value).then(() => {
            this.copiedField = field;
            setTimeout(() => {
                if (this.copiedField === field) { this.copiedField = null; }
            }, 1500);
        }).catch(() => { this.copiedField = null; });
    }

    private static readonly HIDE_VALUES_TYPES = new Set(['helptext', 'file', 'table']);

    public get selectedFieldShowValues(): boolean {
        if (!this.selectedField) { return false; }
        return !SchemasConfigurationComponent.HIDE_VALUES_TYPES.has(this.getFieldCurrentType(this.selectedField));
    }

    public get selectedFieldAllowsDefaultReadOnly(): boolean {
        return !!this.selectedField && SchemaHelper.supportsDefaultReadOnly(this.selectedField)
            && SchemaHelper.allowsDefaultReadOnly(this.selectedSchema?.category ?? this.getCategory());
    }

    public get selectedFieldSupportsDefaultReadOnly(): boolean {
        const field = this.selectedField;
        return !!field && this.selectedFieldAllowsDefaultReadOnly && SchemaHelper.hasVisibleDefault(field);
    }

    public toggleDefaultReadOnly(value: boolean): void {
        if (!this.selectedField) { return; }
        if (value && this.selectedFieldSupportsDefaultReadOnly) {
            this.selectedField.defaultReadOnly = true;
        } else {
            delete this.selectedField.defaultReadOnly;
        }
        this.markDirty();
    }

    private resetDefaultReadOnly(): void {
        if (this.selectedField && !this.selectedFieldSupportsDefaultReadOnly) {
            delete this.selectedField.defaultReadOnly;
        }
    }

    private _rebuildRefPreset(): void {
        this._refPresetFormSub?.unsubscribe();
        this._refPresetFormSub = null;
        const f = this._selectedField;
        if (!f?.isRef) {
            this.refPresetFormFields = null;
            this.refPresetValues = null;
            return;
        }
        this.refPresetFormFields = [
            { ...f, name: 'default', description: 'Default Value', required: false, hidden: false, default: null, suggest: null, examples: undefined, advisoryText: undefined },
            { ...f, name: 'suggest', description: 'Suggested Value', required: false, hidden: false, default: null, suggest: null, examples: undefined, advisoryText: undefined },
            { ...f, name: 'example', description: 'Test Value',      required: false, hidden: false, default: null, suggest: null, examples: undefined, advisoryText: undefined },
        ] as SchemaField[];
        this.refPresetValues = {
            default: f.default ?? null,
            suggest: f.suggest ?? null,
            example: Array.isArray(f.examples) ? (f.examples[0] ?? null) : null,
        };
    }

    public onRefPresetFormChange(formGroup: any): void {
        this._refPresetFormSub?.unsubscribe();
        this._refPresetFormSub = formGroup.valueChanges
            .pipe(takeUntil(this.destroy$))
            .subscribe((value: any) => {
                if (!this._selectedField) { return; }
                const f = this._selectedField as any;
                f.default = value.default ?? null;
                f.suggest = value.suggest ?? null;
                const ex = value.example;
                f.examples = (ex !== null && ex !== undefined) ? [ex] : undefined;
                this.markDirty();
            });
    }

    public getFieldValueInputType(field: SchemaField): string {
        const key = this.getFieldCurrentType(field);
        if (key === 'boolean') { return 'boolean'; }
        if (key === 'enum') { return 'enum'; }
        if (key === 'number' || key === 'integer' || key === 'prefix' || key === 'postfix') { return 'number'; }
        if (key === 'date') { return 'date'; }
        if (key === 'time') { return 'time'; }
        if (key === 'dateTime') { return 'datetime-local'; }
        if (key === 'richText') { return 'richText'; }

        return 'text';
    }

    public getFieldTestValue(): any {
        return Array.isArray(this.selectedField?.examples) ? (this.selectedField!.examples[0] ?? null) : null;
    }

    public setFieldTestValue(val: any): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any).examples = (val !== null && val !== undefined && val !== '') ? [val] : undefined;
        this.markDirty();
    }

    public setFieldBooleanValue(key: 'default' | 'suggest', val: boolean | null): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any)[key] = val;
        this.resetDefaultReadOnly();
        this.markDirty();
    }

    public setFieldTestBooleanValue(val: boolean | null): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any).examples = val !== null ? [val] : undefined;
        this.markDirty();
    }

    public setFieldPresetValue(key: 'default' | 'suggest', val: any): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any)[key] = (val === '' || val === undefined) ? null : val;
        this.resetDefaultReadOnly();
        this.markDirty();
    }

    public clearFieldValue(key: 'default' | 'suggest'): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any)[key] = null;
        this.resetDefaultReadOnly();
        this.markDirty();
    }

    public clearFieldTestValue(): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any).examples = undefined;
        this.markDirty();
    }

    public toggleBehaviour(key: 'isArray' | 'isUpdatable' | 'isPrivate' | 'readOnly'): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any)[key] = !(this.selectedField as any)[key];
        this.markDirty();
    }

    public getFieldRequiredMode(field: SchemaField): string {
        const f = field as any;
        if (f.autocalculate) { return 'autocalculate'; }
        if (f.required)      { return 'required'; }
        if (f.hidden)        { return 'hidden'; }
        return 'none';
    }

    private autocalcBlockReason(field: SchemaField): string | null {
        if (SchemasConfigurationComponent.NON_AUTOCALC_TYPES.has(this.getFieldCurrentType(field))) {
            return 'Auto Calculate is not available for this type';
        }
        if (field.pattern) {
            return 'Auto Calculate cannot be used with a pattern';
        }
        return null;
    }

    private fieldSupportsAutocalc(field: SchemaField): boolean {
        return !this.autocalcBlockReason(field);
    }

    /** Help Text is display only: it has no Required / Visibility choice unless it was saved with a wrong one. */
    public get selectedFieldShowsRequiredModes(): boolean {
        const field = this.selectedField as any;
        return !!field && (!this.selectedFieldIsHelpText || !!field.required || !!field.autocalculate);
    }

    /** Required / Visibility options of the selected field, without Auto Calculate where it is not supported. */
    public get selectedFieldRequiredModes(): { label: string; value: string }[] {
        const supported = !this.selectedField || this.fieldSupportsAutocalc(this.selectedField);
        return this.requiredModeOptions.filter(opt =>
            (supported || opt.value !== 'autocalculate')
            && !(this.selectedFieldIsHelpText && opt.value === 'required'));
    }

    public setFieldRequiredMode(mode: string): void {
        if (!this.selectedField) { return; }
        const f = this.selectedField as any;
        f.required      = mode === 'required';
        f.hidden        = mode === 'hidden';
        f.autocalculate = mode === 'autocalculate';
        if (mode !== 'autocalculate') { f.expression = ''; } else { f.isArray = false; }
        if (mode === 'autocalculate') {
            delete f.advisoryText;
            this.advisoryTextEnabled = false;
        }
        this.markDirty();
    }

    public openExpressionEditor(): void {
        if (!this.selectedField) { return; }
        const f = this.selectedField as any;
        const siblingFields = (this.isDrilling ? this.drillCurrentFields : (this.selectedSchema?.fields ?? []))
            .filter(sf => sf !== this.selectedField)
            .map(sf => sf.name);
        const dialogRef = this.dialogService.open(CodeEditorDialogComponent, {
            showHeader: false,
            width: '90%',
            styleClass: 'guardian-dialog',
            data: {
                mode: 'formula-lang',
                variables: siblingFields,
                expression: f.expression || '',
                placeholder: 'e.g., fieldA + fieldB\nMath.round(fieldA / fieldB * 100) / 100',
                helpContext: {
                    availableFields: siblingFields,
                    operators: [
                        { label: 'Add', symbol: '+' }, { label: 'Subtract', symbol: '-' },
                        { label: 'Multiply', symbol: '*' }, { label: 'Divide', symbol: '/' },
                        { label: 'Equals', symbol: '==' }, { label: 'Not equals', symbol: '!=' },
                        { label: 'Less than', symbol: '<' }, { label: 'Greater than', symbol: '>' },
                        { label: 'And', symbol: '&&' }, { label: 'Or', symbol: '||' },
                        { label: 'Ternary', symbol: '? :' },
                    ],
                    functions: [
                        { category: 'Math', items: [
                            { name: 'Math.abs', description: 'Absolute value' },
                            { name: 'Math.round', description: 'Round to nearest integer' },
                            { name: 'Math.floor', description: 'Round down' },
                            { name: 'Math.ceil', description: 'Round up' },
                            { name: 'Math.min', description: 'Minimum of values' },
                            { name: 'Math.max', description: 'Maximum of values' },
                            { name: 'Math.sqrt', description: 'Square root' },
                            { name: 'Math.pow', description: 'Raise to power' },
                        ]},
                    ],
                    scopeNote: 'Reference sibling fields by their key name. Evaluated as JavaScript on form submit.',
                },
                validate: true,
            },
        });
        if (!dialogRef) { return; }
        dialogRef.onClose.pipe(takeUntil(this.destroy$)).subscribe(result => {
            if (result && this.selectedField) {
                (this.selectedField as any).expression = result.expression;
                this.markDirty();
            }
        });
    }

    /** Private exists only on Encrypted VC schemas, so leaving that type clears the flag of its top-level fields. */
    public onSchemaEntityChange(schema: Schema | null): void {
        if (schema && schema.entity !== SchemaEntity.EVC) {
            this.clearPrivateFlags(schema.fields);
            for (const condition of schema.conditions ?? []) {
                this.clearPrivateFlags(condition.thenFields);
                this.clearPrivateFlags(condition.elseFields);
            }
        }
        this.markDirty();
    }

    private clearPrivateFlags(fields?: SchemaField[]): void {
        for (const field of fields ?? []) {
            field.isPrivate = undefined;
        }
    }

    /** Private applies to top-level fields of an Encrypted VC schema, not to sub-schema fields. */
    public get selectedFieldCanBePrivate(): boolean {
        return !!this.selectedField && !this.isDrilling && this.selectedSchema?.entity === SchemaEntity.EVC;
    }

    /** Explains why Private is missing for a field of a drilled sub-schema under an Encrypted VC. */
    public get showNestedPrivateHint(): boolean {
        return !!this.selectedField && this.isDrilling
            && [this.selectedSchema, this.drilledSchema].some(s => s?.entity === SchemaEntity.EVC);
    }

    /**
     * True when the field type has no Parameter value at all. Otherwise the control that edits it
     * carries the label "Parameter: <name>".
     */
    public get selectedFieldParameterUnused(): boolean {
        const field = this.selectedField as any;
        if (!field) { return false; }
        return !(this.selectedFieldIsString
            || this.selectedFieldIsEnum
            || this.selectedFieldIsUnit
            || this.selectedFieldIsTable
            || this.selectedFieldIsHelpText
            || field.autocalculate
            || field.dependency
            || this.selectedFieldHasGeoAncestors
            || this.getFieldCurrentType(field) === 'sub-schema');
    }

    public get selectedFieldIsEnum(): boolean {
        return (this.selectedField as any)?.customType === 'enum' || Array.isArray(this.selectedField?.enum);
    }

    public get selectedFieldIsUnit(): boolean {
        const key = this.selectedField ? this.getFieldCurrentType(this.selectedField) : '';
        return key === 'prefix' || key === 'postfix';
    }

    public get selectedFieldIsString(): boolean {
        return this.selectedField ? this.getFieldCurrentType(this.selectedField) === 'string' : false;
    }

    public get selectedFieldIsHelpText(): boolean {
        return this.selectedField ? this.getFieldCurrentType(this.selectedField) === 'helptext' : false;
    }

    public get selectedFieldIsGeoJson(): boolean {
        return this.selectedField ? this.getFieldCurrentType(this.selectedField) === 'geo' : false;
    }

    private readonly tableColumnKeyUnlocked = new WeakSet<object>();

    public get selectedFieldIsTable(): boolean {
        return this.selectedField ? this.getFieldCurrentType(this.selectedField) === 'table' : false;
    }

    public get selectedFieldTableColumnsEnabled(): boolean {
        return Array.isArray(this.selectedField?.tableColumns);
    }

    public get selectedFieldTableColumns(): { name: string; key: string }[] {
        return this.selectedField?.tableColumns ?? [];
    }

    public toggleTableColumns(): void {
        if (!this.selectedField) { return; }
        if (Array.isArray(this.selectedField.tableColumns)) {
            delete this.selectedField.tableColumns;
        } else {
            this.selectedField.tableColumns = [{ name: '', key: '' }];
        }
        this.markDirty();
    }

    public addTableColumn(): void {
        if (!Array.isArray(this.selectedField?.tableColumns)) { return; }
        this.selectedField.tableColumns.push({ name: '', key: '' });
        this.markDirty();
    }

    public removeTableColumn(index: number): void {
        const columns = this.selectedField?.tableColumns;
        if (!Array.isArray(columns) || columns.length <= 1) { return; }
        if (index < 0 || index >= columns.length) { return; }
        columns.splice(index, 1);
        this.markDirty();
    }

    public moveTableColumn(index: number, offset: number): void {
        const columns = this.selectedField?.tableColumns;
        if (!Array.isArray(columns)) { return; }
        const target = index + offset;
        if (index < 0 || index >= columns.length) { return; }
        if (target < 0 || target >= columns.length) { return; }
        const [moved] = columns.splice(index, 1);
        columns.splice(target, 0, moved);
        this.markDirty();
    }

    public setTableColumnValue(index: number, key: 'name' | 'key', value: string): void {
        const columns = this.selectedField?.tableColumns;
        if (!Array.isArray(columns) || index < 0 || index >= columns.length) { return; }
        const column = columns[index];
        const derivedKey = key === 'name' && !this.isTableColumnKeyUnlocked(column);
        column[key] = value;
        if (derivedKey) {
            column.key = SchemasConfigurationComponent.toColumnKey(value);
        }
        this.markDirty();
    }

    public isTableColumnKeyUnlocked(column: { name: string; key: string }): boolean {
        if (this.tableColumnKeyUnlocked.has(column)) { return true; }
        return !!column.key && column.key !== SchemasConfigurationComponent.toColumnKey(column.name);
    }

    public tableColumnDragIndex = -1;
    public tableColumnDragOverIndex = -1;
    public isTableColumnDragActive = false;
    private _tableColumnMouseMove: ((event: MouseEvent) => void) | null = null;
    private _tableColumnMouseUp: ((event: MouseEvent) => void) | null = null;
    private _tableColumnStartX = 0;
    private _tableColumnStartY = 0;
    public tableColumnFloatX = 0;
    public tableColumnFloatY = 0;
    public tableColumnFloatWidth = 0;
    private _tableColumnOffsetX = 0;
    private _tableColumnOffsetY = 0;

    public get tableColumnDragged(): { name: string; key: string } | null {
        const columns = this.selectedField?.tableColumns;
        if (!Array.isArray(columns)) { return null; }
        return columns[this.tableColumnDragIndex] ?? null;
    }

    public get selectedFieldTableColumnsDraggable(): boolean {
        return this.selectedFieldTableColumns.length > 1;
    }

    public onTableColumnMouseDown(event: MouseEvent, index: number): void {
        if (!this.selectedFieldTableColumnsDraggable) { return; }
        event.preventDefault();
        if (this._tableColumnMouseMove) { this.clearTableColumnDrag(); }
        const row = (event.currentTarget as HTMLElement).closest('.sc-table-column');
        if (row) {
            const rect = row.getBoundingClientRect();
            this.tableColumnFloatWidth = rect.width;
            this._tableColumnOffsetX = event.clientX - rect.left;
            this._tableColumnOffsetY = event.clientY - rect.top;
        }
        this.tableColumnDragIndex = index;
        this.tableColumnDragOverIndex = -1;
        this.isTableColumnDragActive = false;
        this._tableColumnStartX = event.clientX;
        this._tableColumnStartY = event.clientY;
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';
        this._tableColumnMouseMove = (e: MouseEvent) => this.onTableColumnMouseMove(e);
        this._tableColumnMouseUp = () => this._zone.run(() => this.onTableColumnMouseUp());
        document.addEventListener('mousemove', this._tableColumnMouseMove);
        document.addEventListener('mouseup', this._tableColumnMouseUp);
    }

    private onTableColumnMouseMove(event: MouseEvent): void {
        if (this.tableColumnDragIndex === -1) { return; }
        const dx = event.clientX - this._tableColumnStartX;
        const dy = event.clientY - this._tableColumnStartY;
        if (!this.isTableColumnDragActive && Math.hypot(dx, dy) > 4) {
            this.isTableColumnDragActive = true;
        }
        if (!this.isTableColumnDragActive) { return; }
        this.tableColumnFloatX = event.clientX - this._tableColumnOffsetX;
        this.tableColumnFloatY = event.clientY - this._tableColumnOffsetY;
        this.updateTableColumnDropIndicator(event.clientY);
        this._cdr.detectChanges();
    }

    private onTableColumnMouseUp(): void {
        if (!this.isSaving && !this.isValidatingReferences) {
            this.applyTableColumnDrag();
        }
        this.clearTableColumnDrag();
    }

    private updateTableColumnDropIndicator(clientY: number): void {
        const root = this._elRef.nativeElement as HTMLElement;
        const rows = Array.from(root.querySelectorAll<HTMLElement>('.sc-table-column'));
        this.tableColumnDragOverIndex = -1;
        for (let i = 0; i < rows.length; i++) {
            if (i === this.tableColumnDragIndex) { continue; }
            const rect = rows[i].getBoundingClientRect();
            if (clientY >= rect.top && clientY <= rect.bottom) {
                this.tableColumnDragOverIndex = i;
                return;
            }
        }
    }

    public applyTableColumnDrag(): void {
        if (!this.isTableColumnDragActive) { return; }
        const from = this.tableColumnDragIndex;
        const to = this.tableColumnDragOverIndex;
        if (from === -1 || to === -1 || from === to) { return; }
        this.moveTableColumn(from, to - from);
    }

    public clearTableColumnDrag(): void {
        if (this._tableColumnMouseMove) {
            document.removeEventListener('mousemove', this._tableColumnMouseMove);
            this._tableColumnMouseMove = null;
        }
        if (this._tableColumnMouseUp) {
            document.removeEventListener('mouseup', this._tableColumnMouseUp);
            this._tableColumnMouseUp = null;
        }
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
        this.tableColumnDragIndex = -1;
        this.tableColumnDragOverIndex = -1;
        this.isTableColumnDragActive = false;
    }

    public toggleTableColumnKeyLock(index: number): void {
        const columns = this.selectedField?.tableColumns;
        if (!Array.isArray(columns) || index < 0 || index >= columns.length) { return; }
        const column = columns[index];
        if (this.isTableColumnKeyUnlocked(column)) {
            this.tableColumnKeyUnlocked.delete(column);
            column.key = SchemasConfigurationComponent.toColumnKey(column.name);
        } else {
            this.tableColumnKeyUnlocked.add(column);
        }
        this.markDirty();
    }

    private static toColumnKey(name: string): string {
        return (name || '')
            .trim()
            .toLowerCase()
            .replace(/\s+/g, '_')
            .replace(/[^a-z0-9_]/g, '');
    }

    public get selectedFieldCanBeArray(): boolean {
        if (!this.selectedField) { return false; }
        const type = this.getFieldCurrentType(this.selectedField);
        return !this.selectedField.autocalculate && !SchemasConfigurationComponent.NON_ARRAY_TYPES.has(type);
    }

    public get selectedFieldEnumChips(): string[] {
        const vals: string[] = (this.selectedField as any)?.enum ?? [];
        return Array.isArray(vals) ? vals.slice(0, 5) : [];
    }

    public get selectedFieldEnumOverflow(): number {
        const vals: string[] = (this.selectedField as any)?.enum ?? [];
        return Array.isArray(vals) ? Math.max(0, vals.length - 5) : 0;
    }

    public openEnumEditor(): void {
        if (!this.selectedField) { return; }
        const currentValues: string[] = Array.isArray((this.selectedField as any).enum)
            ? (this.selectedField as any).enum
            : [];
        const dialogRef = this.dialogService.open(EnumEditorDialog, {
            showHeader: false,
            width: '540px',
            styleClass: 'guardian-dialog',
            data: {
                enumValue: currentValues,
                errorHandler: () => {},
            },
        });
        if (!dialogRef) { return; }
        dialogRef.onClose.pipe(takeUntil(this.destroy$)).subscribe(res => {
            if (!res || !this.selectedField) { return; }
            if (res.enumValue !== undefined) {
                const values: string[] = String(res.enumValue)
                    .split('\n')
                    .map((v: string) => v.trim())
                    .filter((v: string) => v.length > 0);
                (this.selectedField as any).enum = [...new Set(values)];
                this.markDirty();
            }
        });
    }

    public setTextAlign(align: 'left' | 'center' | 'right'): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any).textAlign = align;
        this.markDirty();
    }

    public onSubSchemaRefChange(iri: string): void {
        const schema = this.resolveRefSchema(iri);
        if (schema) { this.changeSubSchemaRef(schema); }
    }

    public get selectedSubSchemaIri(): string {
        return (this.selectedField as any)?.type || '';
    }

    public get selectedFieldCanBeUpdatable(): boolean {
        if (!this.selectedField) { return false; }
        const type = this.getFieldCurrentType(this.selectedField);
        return !SchemasConfigurationComponent.NON_UPDATABLE_TYPES.has(type);
    }

    public isGeoJsonTypeSelected(type: string): boolean {
        const opts = (this.selectedField as any)?.availableOptions;
        return Array.isArray(opts) ? opts.includes(type) : false;
    }

    public toggleGeoJsonType(type: string): void {
        if (!this.selectedField) { return; }
        const f = this.selectedField as any;
        if (!Array.isArray(f.availableOptions)) { f.availableOptions = []; }
        const idx = f.availableOptions.indexOf(type);
        if (idx === -1) { f.availableOptions.push(type); } else { f.availableOptions.splice(idx, 1); }
        this.markDirty();
    }

    public getEnumText(): string {
        return ((this.selectedField as any)?.enum as string[] | undefined)?.join('\n') ?? '';
    }

    public onEnumChange(text: string): void {
        if (!this.selectedField) { return; }
        (this.selectedField as any).enum = text.split('\n').map((v: string) => v.trim()).filter((v: string) => v.length > 0);
        this.markDirty();
    }

    public resetHelpText(): void {
        if (!this.selectedField) { return; }
        const f = this.selectedField as any;
        f.textColor = '#000000';
        f.textSize = '18px';
        f.textBold = false;
        f.textItalic = false;
        this.markDirty();
    }

    public getHelpTextSize(): number | null {
        const raw = (this.selectedField as any)?.textSize;
        if (raw === null || raw === undefined || raw === '') { return null; }
        const num = parseFloat(String(raw).replace('px', ''));
        return isNaN(num) ? null : num;
    }

    public setHelpTextSize(value: number | string | null): void {
        if (!this.selectedField) { return; }
        const f = this.selectedField as any;
        if (value === null || value === undefined || value === '') {
            f.textSize = '';
        } else {
            const num = parseFloat(String(value).replace('px', ''));
            f.textSize = isNaN(num) ? '' : num + 'px';
        }
        this.markDirty();
    }

    public getFieldCurrentType(field: SchemaField): string {
        if (!field) { return 'string'; }
        const us = (field as any).unitSystem;
        if (us === 'prefix') { return 'prefix'; }
        if (us === 'postfix') { return 'postfix'; }
        if (field.isRef) {
            if (field.type === '#GeoJSON') { return 'geo'; }
            if (field.type === '#SentinelHUB') { return 'sentinel'; }
            return 'sub-schema';
        }
        const ft = this.fieldTypes.find(f =>
            !f.isRef &&
            // tslint:disable-next-line:triple-equals
            field.type == f.schemaType &&
            // tslint:disable-next-line:triple-equals
            (field.format || undefined) == f.format &&
            // tslint:disable-next-line:triple-equals
            (field.pattern || undefined) == f.pattern &&
            // tslint:disable-next-line:triple-equals
            (field.customType || undefined) == f.customType
        );
        return ft?.key || 'string';
    }

    public canEnterSubSchema(field: SchemaField): boolean {
        if (!field || this.getFieldCurrentType(field) !== 'sub-schema') {
            return false;
        }
        return !!this.resolveRefSchema(field.type);
    }

    private get currentFieldScope(): SchemaField[] {
        return this.isDrilling
            ? this.drillCurrentFields
            : (this.selectedSchema?.fields ?? []);
    }

    public get selectedFieldHasGeoAncestors(): boolean {
        return relationAncestors('geo', this.selectedField?.customType || '').length > 0;
    }

    public get geoDependencyOptions(): SchemaField[] {
        const field = this.selectedField;
        if (!field) {
            return [];
        }
        return this.currentFieldScope.filter(candidate =>
            candidate !== field &&
            isAncestorType('geo', candidate.customType || '', field.customType || '')
        );
    }

    public geoDependencyLabel(field: SchemaField | null): string {
        return field?.description || field?.title || field?.name || '';
    }

    public setGeoDependency(parentName: string | null): void {
        if (!this.selectedField) {
            return;
        }
        this.selectedField.dependency = parentName
            ? { on: parentName, kind: 'geo' }
            : undefined;
        this.markDirty();
    }

    public onFieldNameChange(name: string): void {
        if (!this.selectedField) {
            return;
        }
        const oldName = this.selectedField.name;
        this.invalidateFieldSuggestion(oldName);
        const scope = this.formulaScopeOf(this.selectedField);
        if (scope) {
            this.fieldFormulas.rename(scope);
        }
        this.selectedField.name = name;
        for (const candidate of this.currentFieldScope) {
            if (candidate.dependency?.kind === 'geo' && candidate.dependency.on === oldName) {
                candidate.dependency = { ...candidate.dependency, on: name };
            }
        }
        this.markDirty();
    }

    public changeFieldType(ft: FieldTypeUI): void {
        if (!this.selectedField) { return; }
        this.invalidateSelectedFieldSuggestion();
        if (ft.key === 'sub-schema') {
            // Already a sub-schema: keep the current reference — the "Referenced schema"
            // dropdown is how it gets changed, so clicking the tile is a no-op.
            if (this.getFieldCurrentType(this.selectedField) === 'sub-schema') { return; }
            // Convert a plain field into a sub-schema: set up a bare reference and let the
            // "Referenced schema" dropdown pick the actual schema.
            const sub = this.selectedField as any;
            sub.isRef = true;
            sub.type = '';
            sub.fields = [];
            sub.format = '';
            sub.pattern = '';
            sub.customType = '';
            sub.unitSystem = '';
            delete sub.enum;
            sub.default = null;
            delete sub.defaultReadOnly;
            sub.suggest = null;
            sub.examples = undefined;
            this._rebuildRefPreset();
            this.markDirty();
            return;
        }
        const f = this.selectedField as any;
        f.isRef = ft.isRef || false;
        f.type = ft.schemaType || 'string';
        f.format = ft.format || '';
        f.pattern = ft.pattern || '';
        f.customType = ft.customType || '';
        f.unitSystem = ft.unitSystem || '';
        delete f.fields;
        delete f.enum;
        delete f.tableColumns;
        if (ft.key === 'enum') { f.enum = []; }
        if (ft.key === 'table') { f.tableColumns = [{ name: '', key: '' }]; }
        if (SchemasConfigurationComponent.NON_UPDATABLE_TYPES.has(ft.key)) { f.isUpdatable = false; }
        if (SchemasConfigurationComponent.NON_AUTOCALC_TYPES.has(ft.key)) {
            f.autocalculate = false;
            f.expression = '';
        }
        if (ft.key === 'helptext') {
            delete f.advisoryText;
            this.advisoryTextEnabled = false;
            f.required = false;
            f.hidden = false;
        }
        f.default = null;
        delete f.defaultReadOnly;
        f.suggest = null;
        f.examples = undefined;
        this._rebuildRefPreset();
        this.markDirty();
    }

    public changeSubSchemaRef(schema: Schema): void {
        if (!this.selectedField) { return; }
        const oldIri = (this.selectedField as any).type;
        const f = this.selectedField as any;
        f.isRef = true;
        f.type = schema.iri || '';
        f.customType = 'subSchema';
        delete f.defaultReadOnly;
        f.format = '';
        f.pattern = '';
        f.unitSystem = '';
        f.fields = schema.fields ? [...schema.fields] : [];
        // If the changed field's old IRI appears in the drill stack, those entries are stale — close.
        if (oldIri && this.drillStack.some(e => e.schemaIri === oldIri)) {
            this.drillStack = [];
        }
        this.markDirty();
        if (!schema.document) { this.hydrateSubSchemaFields(schema); }
    }

    private resetArrayDependencyEditor(): void {
        this.editingArrayDependency = null;
        this.newArrayDependencyField = null;
        this.newArrayDependencyOn = null;
        this.newArrayDependencyTitle = null;
        this.resetArrayDependencyMappings();
    }

    private resetArrayDependencyMappings(): void {
        this.newArrayDependencyMappingSource = null;
        this.newArrayDependencyMappingTarget = null;
        this.newArrayDependencyValueMappings = [];
    }

    private arrayDependencyFieldLabel(field: SchemaField): string {
        const label = field.description || field.title || field.name;
        return label === field.name ? field.name : `${label} (${field.name})`;
    }

    public get arrayDependencyFieldGroups(): ArrayDependencyFieldGroup[] {
        const schema = this.selectedSchema;
        if (!schema?.fields?.length) { return []; }
        return collectArrayDependencyFieldGroups(
            schema.fields,
            iri => this.resolveRefSchema(iri)?.fields,
            field => this.arrayDependencyFieldLabel(field),
            [],
            schema.name || 'This Schema',
        );
    }

    private resolveArrayDependencyItemFields(path: string[]): SchemaField[] {
        return resolveArrayDependencyItemFields(
            this.selectedSchema?.fields ?? [],
            path,
            iri => this.resolveRefSchema(iri)?.fields
        ).fields;
    }

    private arrayDependencyValueOptions(path: string | null): ArrayDependencyFieldOption[] {
        if (!path) { return []; }
        return this.resolveArrayDependencyItemFields(path.split('.'))
            .filter(isArrayDependencyValueField)
            .map(field => ({
                pathStr: field.name,
                label: this.arrayDependencyFieldLabel(field),
            }));
    }

    public get arrayDependencyTitleOptions(): ArrayDependencyFieldOption[] {
        return this.arrayDependencyValueOptions(this.newArrayDependencyOn);
    }

    public get arrayDependencyMappingSourceOptions(): ArrayDependencyFieldOption[] {
        return this.arrayDependencyValueOptions(this.newArrayDependencyOn);
    }

    public get arrayDependencyMappingTargetOptions(): ArrayDependencyFieldOption[] {
        return this.arrayDependencyValueOptions(this.newArrayDependencyField);
    }

    public arrayDependencyMappingLabel(path: string[], scope: string | null): string {
        const pathStr = path.join('.');
        const option = this.arrayDependencyValueOptions(scope)
            .find(item => item.pathStr === pathStr);
        return option ? option.label : this.arrayDependencyLabel(path);
    }

    public arrayDependencyDisplayLabel(path: string[]): string {
        const pathStr = path.join('.');
        for (const group of this.arrayDependencyFieldGroups) {
            const option = group.items.find(item => item.pathStr === pathStr);
            if (option) { return option.label; }
        }
        return this.arrayDependencyLabel(path);
    }

    public arrayDependencyTitleDisplayLabel(dependency: ISchemaArrayDependency): string {
        let fields = this.resolveArrayDependencyItemFields(dependency.on);
        let field: SchemaField | undefined;
        for (const name of dependency.title ?? []) {
            field = fields.find(item => item.name === name);
            if (!field) { return this.arrayDependencyLabel(dependency.title ?? []); }
            fields = field.isRef
                ? this.resolveRefSchema(field.type)?.fields ?? field.fields ?? []
                : [];
        }
        return field
            ? this.arrayDependencyFieldLabel(field)
            : this.arrayDependencyLabel(dependency.title ?? []);
    }

    public updateOverflowTitle(event: MouseEvent, text: string): void {
        updateOverflowTitle(event, text);
    }

    public updateArrayLinkPanelWidth(event: MouseEvent): void {
        const element = event.currentTarget;
        if (!(element instanceof HTMLElement)) { return; }
        document.documentElement.style.setProperty(
            '--sc-array-link-panel-width',
            `${element.getBoundingClientRect().width}px`,
        );
    }

    public get arrayDependencies(): ISchemaArrayDependency[] {
        return this.selectedSchema?.arrayDependencies ?? [];
    }

    public get arrayDependencyCount(): number {
        return this.arrayDependencies.length;
    }

    private createsArrayDependencyCycle(
        field: string,
        on: string,
        ignore: ISchemaArrayDependency | null,
    ): boolean {
        const graph = new Map<string, string[]>();
        for (const dependency of this.arrayDependencies) {
            if (dependency === ignore) { continue; }
            const source = dependency.on.join('.');
            const targets = graph.get(source) ?? [];
            targets.push(dependency.field.join('.'));
            graph.set(source, targets);
        }
        const visited = new Set<string>();
        const pending = [field];
        while (pending.length) {
            const current = pending.pop();
            if (!current) { continue; }
            if (current === on) { return true; }
            if (visited.has(current)) { continue; }
            visited.add(current);
            pending.push(...(graph.get(current) ?? []));
        }
        return false;
    }

    private arrayDependencyTree(
        schema: Schema,
        replacement?: ISchemaArrayDependency[],
        path: string[] = [],
        ancestors: Set<string> = new Set()
    ): ISchemaArrayDependency[] {
        const own = (schema === this.selectedSchema || schema.iri === this.selectedSchema?.iri) && replacement
            ? replacement : schema.arrayDependencies || [];
        const result = own.map(item => ({
            ...item, on: [...path, ...item.on], field: [...path, ...item.field]
        }));
        for (const field of schema.fields || []) {
            if (!field.isRef || field.isArray || ancestors.has(field.type)) { continue; }
            const child = this.resolveArrayDependencySchema(field.type);
            if (child) {
                result.push(...this.arrayDependencyTree(child, replacement, [...path, field.name],
                    new Set([...ancestors, field.type])));
            } else {
                const definitions = schema.document?.$defs;
                const document = definitions?.[field.type];
                if (document) {
                    result.push(...SchemaHelper.collectArrayDependencies({
                        ...document, $defs: definitions
                    }).map(item => ({
                        ...item, on: [...path, field.name, ...item.on],
                        field: [...path, field.name, ...item.field]
                    })));
                }
            }
        }
        return result;
    }

    private arrayDependencySchemaPaths(
        schema: Schema,
        target: Schema,
        path: string[] = [],
        ancestors: Set<Schema> = new Set()
    ): string[][] {
        if (ancestors.has(schema)) { return []; }
        const paths = schema === target || (schema.iri && schema.iri === target.iri) ? [path] : [];
        for (const field of schema.fields || []) {
            if (!field.isRef || field.isArray) { continue; }
            const child = this.resolveArrayDependencySchema(field.type);
            if (child) {
                paths.push(...this.arrayDependencySchemaPaths(child, target, [...path, field.name],
                    new Set([...ancestors, schema])));
            }
        }
        return paths;
    }

    private arrayDependencyMissingSchema(schema: Schema, ancestors: Set<Schema> = new Set()): Schema | undefined {
        if (ancestors.has(schema)) { return undefined; }
        for (const field of schema.fields || []) {
            if (!field.isRef || field.isArray) { continue; }
            const child = this.resolveArrayDependencySchema(field.type);
            if (!child) { continue; }
            if (child.id && !child.document) { return child; }
            const missing = this.arrayDependencyMissingSchema(child, new Set([...ancestors, schema]));
            if (missing) { return missing; }
        }
        return undefined;
    }

    private resolveArrayDependencySchema(iri: string): Schema | undefined {
        const schema = this.resolveRefSchema(iri);
        const full = this._subSchemasByIri.get(iri);
        return schema?.document ? schema : full?.document ? full : schema;
    }

    private arrayDependencyConflict(links: ISchemaArrayDependency[]): ISchemaArrayDependency | undefined {
        return links.find((link, index) => links.some((other, otherIndex) =>
            index !== otherIndex && link.field.join('.') === other.field.join('.')
            && !SchemaHelper.equalArrayDependencies(link, other)));
    }

    public get arrayDependencyError(): string | null {
        const key = [
            this.selectedSchema, this.schemas, this._subSchemasByIri, this.drillStack,
            this.newArrayDependencyField, this.newArrayDependencyOn,
            this.newArrayDependencyTitle, this.newArrayDependencyValueMappings, this.editingArrayDependency,
            this.schemaEditVersion, this.arrayDependencyDataVersion
        ];
        const cache = this.arrayDependencyErrorCache;
        if (cache && cache.key.every((value, index) => value === key[index])) {
            return cache.result;
        }
        const result = this.computeArrayDependencyError();
        this.arrayDependencyErrorCache = { key, result };
        return result;
    }

    private computeArrayDependencyError(): string | null {
        const schema = this.selectedSchema;
        const field = this.newArrayDependencyField;
        const on = this.newArrayDependencyOn;
        if (!schema) { return null; }
        const missing = this.arrayDependencyMissingSchema(schema);
        if (missing) {
            return `Relationships for schema "${missing.name}" have not loaded. Wait for loading to finish before adding a relationship or saving.`;
        }
        if (!field || !on) {
            const conflict = this.arrayDependencyConflict(this.arrayDependencyTree(schema));
            return conflict
                ? `Array "${conflict.field.join('.')}" has different relationships. Remove the conflicting relationship before saving.`
                : null;
        }
        const candidate: ISchemaArrayDependency = {
            on: on.split('.'), field: field.split('.'), kind: 'array',
            title: this.newArrayDependencyTitle?.split('.') || [],
            valueMappings: this.newArrayDependencyValueMappings || []
        };
        const own = (schema.arrayDependencies || []).filter(item => item !== this.editingArrayDependency);
        const links = this.arrayDependencyTree(schema, own);
        const existing = links.find(item => item.field.join('.') === field
            && (!this.editingArrayDependency || !SchemaHelper.equalArrayDependencies(item, candidate)));
        if (existing) {
            return `Array "${field}" is already linked to "${existing.on.join('.')}". Remove that relationship before adding another one.`;
        }
        for (const parent of this.schemas) {
            const paths = this.arrayDependencySchemaPaths(parent, schema);
            if (!paths.length) { continue; }
            const declarations = this.arrayDependencyTree(parent, [...own, candidate]);
            for (const path of paths) {
                const prefixed = { ...candidate, on: [...path, ...candidate.on], field: [...path, ...candidate.field] };
                const conflict = declarations.find(item => item.field.join('.') === prefixed.field.join('.')
                    && !SchemaHelper.equalArrayDependencies(item, prefixed));
                if (conflict) {
                    return `Array "${conflict.field.join('.')}" already has a different relationship in "${parent.name}". Remove it before adding another one.`;
                }
            }
        }
        return null;
    }

    public canApplyArrayDependency(): boolean {
        const field = this.newArrayDependencyField;
        const on = this.newArrayDependencyOn;
        const ignore = this.editingArrayDependency;
        if (!field || !on || field === on || this.arrayDependencyError) { return false; }
        const availablePaths = new Set(
            this.arrayDependencyFieldGroups.flatMap(group => group.items.map(item => item.pathStr))
        );
        if (!availablePaths.has(field) || !availablePaths.has(on)) { return false; }
        const others = this.arrayDependencies.filter(item => item !== ignore);
        if (others.some(item => item.field.join('.') === field)) { return false; }
        if (!ignore && others.some(item => item.on.join('.') === field)) { return false; }
        return !this.createsArrayDependencyCycle(field, on, ignore);
    }

    public isEditingArrayDependency(dependency: ISchemaArrayDependency): boolean {
        return this.editingArrayDependency === dependency;
    }

    public startEditArrayDependency(dependency: ISchemaArrayDependency): void {
        if (this.isLinkLocked(dependency)) { return; }
        this.editingArrayDependency = dependency;
        this.newArrayDependencyOn = dependency.on.join('.');
        this.newArrayDependencyField = dependency.field.join('.');
        this.newArrayDependencyTitle = dependency.title?.length
            ? dependency.title.join('.')
            : null;
        this.newArrayDependencyMappingSource = null;
        this.newArrayDependencyMappingTarget = null;
        this.newArrayDependencyValueMappings = (dependency.valueMappings ?? [])
            .map(item => ({ source: [...item.source], target: [...item.target] }));
        this.scrollArrayDependencyEditorIntoView();
    }

    public cancelEditArrayDependency(): void {
        this.resetArrayDependencyEditor();
    }

    private scrollArrayDependencyEditorIntoView(): void {
        setTimeout(() => {
            this.arrayDependencyEditor?.nativeElement
                ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
    }

    public applyArrayDependency(): void {
        const schema = this.selectedSchema;
        const field = this.newArrayDependencyField;
        const on = this.newArrayDependencyOn;
        const editing = this.editingArrayDependency;
        if (this.isArrayDependencyFormLocked) { return; }
        if (!schema || !field || !on || !this.canApplyArrayDependency()) { return; }
        const dependency: ISchemaArrayDependency = {
            field: field.split('.'),
            on: on.split('.'),
            kind: 'array',
        };
        if (this.newArrayDependencyTitle) {
            dependency.title = this.newArrayDependencyTitle.split('.');
        }
        if (this.newArrayDependencyValueMappings.length) {
            dependency.valueMappings = this.newArrayDependencyValueMappings
                .map(item => ({ source: [...item.source], target: [...item.target] }));
        }
        const current = schema.arrayDependencies ?? [];
        const index = editing ? current.indexOf(editing) : -1;
        if (editing && index < 0) {
            this.resetArrayDependencyEditor();
            return;
        }
        schema.arrayDependencies = index < 0
            ? [...current, dependency]
            : current.map((item, position) => position === index ? dependency : item);
        this.resetArrayDependencyEditor();
        this.markDirty();
    }

    public removeArrayDependency(dependency: ISchemaArrayDependency): void {
        if (this.isLinkLocked(dependency)) { return; }
        const schema = this.selectedSchema;
        if (!schema) { return; }
        if (this.editingArrayDependency === dependency) {
            this.resetArrayDependencyEditor();
        }
        schema.arrayDependencies = (schema.arrayDependencies ?? [])
            .filter(item => item !== dependency);
        this.markDirty();
    }

    public onArrayDependencySourceChange(): void {
        this.newArrayDependencyTitle = null;
        this.resetArrayDependencyMappings();
    }

    public onArrayDependencyTargetChange(): void {
        this.resetArrayDependencyMappings();
    }

    public canAddArrayDependencyMapping(): boolean {
        const source = this.newArrayDependencyMappingSource;
        const target = this.newArrayDependencyMappingTarget;
        if (!source || !target) { return false; }
        return !this.newArrayDependencyValueMappings
            .some(item => item.target.join('.') === target);
    }

    public addArrayDependencyMapping(): void {
        if (this.isArrayDependencyFormLocked) { return; }
        const source = this.newArrayDependencyMappingSource;
        const target = this.newArrayDependencyMappingTarget;
        if (!source || !target || !this.canAddArrayDependencyMapping()) { return; }
        this.newArrayDependencyValueMappings = [
            ...this.newArrayDependencyValueMappings,
            { source: source.split('.'), target: target.split('.') },
        ];
        this.newArrayDependencyMappingSource = null;
        this.newArrayDependencyMappingTarget = null;
    }

    public removeArrayDependencyMapping(mapping: ISchemaArrayDependencyMapping): void {
        if (this.isArrayDependencyFormLocked) { return; }
        this.newArrayDependencyValueMappings = this.newArrayDependencyValueMappings
            .filter(item => item !== mapping);
    }

    public arrayDependencyLabel(path: string[]): string {
        return path.join(' › ');
    }

    // Referenced sub-schemas may live only in _subSchemasByIri (the API's $defs for the
    // loaded schema), not in the paginated sidebar list, so resolve from both.
    private resolveRefSchema(iri: string): Schema | undefined {
        if (!iri) { return undefined; }
        return this.schemas.find(s => s.iri === iri) ?? this._subSchemasByIri.get(iri);
    }

    private availableRefSchemasCache: {
        schemas: Schema[];
        subSchemas: Map<string, Schema>;
        topic: string;
        selectedSchema: Schema | null;
        drillStack: DrillEntry[];
        currentIri: string;
        editVersion: number;
        canAdd: boolean;
        result: Schema[];
    } | null = null;

    public get availableRefSchemas(): Schema[] {
        const currentIri = this.selectedSubSchemaIri;
        const canAdd = this.canAddFieldToSelectedSchema;
        const cache = this.availableRefSchemasCache;
        if (cache
            && cache.schemas === this.schemas
            && cache.subSchemas === this._subSchemasByIri
            && cache.topic === this.topic
            && cache.selectedSchema === this.selectedSchema
            && cache.drillStack === this.drillStack
            && cache.currentIri === currentIri
            && cache.editVersion === this.schemaEditVersion
            && cache.canAdd === canAdd) {
            return cache.result;
        }

        const schemaMap = this.buildRefSchemaMap();
        const list = [...schemaMap.values()]
            .filter(s => this.canDragSchema(s, schemaMap))
            .sort((a, b) => this.compareRefSchemas(a, b));
        // Keep the currently-referenced schema selectable even when it isn't in the
        // draggable list, otherwise the dropdown value matches no option and shows blank.
        let result = list;
        if (currentIri && !list.some(s => s.iri === currentIri)) {
            const current = this.resolveRefSchema(currentIri);
            if (current) { result = [current, ...list]; }
        }
        this.availableRefSchemasCache = {
            schemas: this.schemas,
            subSchemas: this._subSchemasByIri,
            topic: this.topic,
            selectedSchema: this.selectedSchema,
            drillStack: this.drillStack,
            currentIri,
            editVersion: this.schemaEditVersion,
            canAdd,
            result,
        };
        return result;
    }

    private buildRefSchemaMap(): Map<string, Schema> {
        const schemaMap = new Map<string, Schema>(this._subSchemasByIri);
        for (const schema of this.schemas) {
            if (schema.iri) { schemaMap.set(schema.iri, schema); }
        }
        return schemaMap;
    }

    private compareRefSchemas(a: Schema, b: Schema): number {
        const featured = Number(!!b.templateFeatured) - Number(!!a.templateFeatured);
        if (featured) { return featured; }
        const aId = a.id || a._id || '';
        const bId = b.id || b._id || '';
        if (!aId || !bId) { return Number(!bId) - Number(!aId); }
        if (aId === bId) { return 0; }
        return aId < bId ? 1 : -1;
    }

    private collectDefs(subSchemas: any[] | undefined): Record<string, any> {
        const defs: Record<string, any> = {};
        for (const sub of (subSchemas || [])) {
            if (sub.iri && sub.document) {
                defs[sub.iri] = typeof sub.document === 'string' ? JSON.parse(sub.document) : sub.document;
            }
        }
        return defs;
    }

    private withDefs(raw: any, defs: Record<string, any>): any {
        if (!Object.keys(defs).length || !raw?.document) { return raw; }
        const doc = typeof raw.document === 'string' ? JSON.parse(raw.document) : raw.document;
        return { ...raw, document: { ...doc, $defs: defs } };
    }

    private rebaselineLazyLoadedSchema(schema: Schema, replaceExisting: boolean = false): void {
        const id = schema.id || (schema as any)._id;
        if (id && !this.dirtySchemaIds.has(id) && (replaceExisting || !this.savedSignatures.has(id))) {
            this.snapshotSchema(schema, id);
        }
    }

    public get isSchemaDataLoading(): boolean {
        return this.schemaLoading || this.pendingSubSchemaLoads > 0;
    }

    private hydrateSubSchemaFields(subSchema: Schema): void {
        const id = subSchema.id || (subSchema as any)._id;
        if (!id) { return; }
        this.pendingSubSchemaLoads++;
        this.schemaService.getSchemaWithSubSchemas(this.getCategory(), id, this.topic)
            .pipe(takeUntil(this.destroy$), finalize(() => this.pendingSubSchemaLoads--))
            .subscribe({
                next: (data: any) => {
                    if (!data?.schema) { return; }
                    const defs = this.collectDefs(data.subSchemas);
                    const loaded = new Schema(this.withDefs(data.schema, defs));
                    if (!subSchema.document) {
                        subSchema.document = typeof data.schema.document === 'string'
                            ? JSON.parse(data.schema.document) : data.schema.document;
                        subSchema.arrayDependencies = loaded.arrayDependencies;
                    }
                    const seededWithoutConditions = !subSchema.conditions?.length && !!loaded.conditions?.length
                        && !this.dirtySchemaIds.has(id);
                    if (!subSchema.fields?.length || seededWithoutConditions) {
                        const previousFields = subSchema.fields;
                        subSchema.fields = loaded.fields;
                        subSchema.conditions = loaded.conditions;
                        const selected = this.selectedField;
                        if (selected && previousFields?.includes(selected)) {
                            this.selectedField = subSchema.fields.find(f => f.name === selected.name) ?? null;
                        }
                    }
                    if (subSchema.iri) { this._subSchemasByIri.set(subSchema.iri, subSchema); }
                    const referencedSchemas = new Set(Object.keys(subSchema.document?.$defs || {}));
                    for (const raw of data.subSchemas || []) {
                        if (!referencedSchemas.has(raw.iri)) { continue; }
                        const child = new Schema(this.withDefs(raw, defs));
                        child.document = typeof raw.document === 'string' ? JSON.parse(raw.document) : raw.document;
                        if (child.iri && !this._subSchemasByIri.has(child.iri)) {
                            this._subSchemasByIri.set(child.iri, child);
                        }
                    }
                    this.arrayDependencyDataVersion++;
                    const selectedField = this.selectedField;
                    if (selectedField && selectedField.type === subSchema.iri) {
                        selectedField.fields = subSchema.fields;
                    }
                    this.rebaselineLazyLoadedSchema(subSchema, true);
                    const entry = this.drillStack.find(e => e.schemaIri === subSchema.iri);
                    if (entry) { entry.fields = subSchema.fields; }
                    if (this.previewSchemaRef === subSchema) { this.rebuildPreview(); }
                },
                error: (error) => {
                    if (this.restorePlace) {
                        this.restorePlace = { ...this.restorePlace, field: '', tab: 'builder', drillTab: 'fields' };
                    }
                    this.reportError('Failed to load sub-schema fields', error);
                },
            });
    }

    public enterSubSchema(field: SchemaField, event: Event): void {
        event.stopPropagation();
        if (!this.canEnterSubSchema(field)) { return; }
        const previousContext = this.currentContextSchema;
        this.selectedField = null;
        // Use Schema.fields from this.schemas so edits are tracked on the sub-schema entity.
        // Fall back to field.fields (parseFields clone) for built-in refs (GeoJSON, Sentinel).
        let subSchema = this.schemas.find(s => s.iri === field.type);
        if (!subSchema && field.type) {
            const resolved = this._subSchemasByIri.get(field.type);
            if (resolved && (resolved.id || (resolved as any)._id)) {
                this.schemas = [...this.schemas, resolved];
                // an empty parse is not a baseline; the fill-from-clone step below takes it
                if (resolved.fields?.length) { this.rebaselineLazyLoadedSchema(resolved); }
                subSchema = resolved;
            }
        }
        if (subSchema) { this.pinSubSchema(subSchema); }
        // If the sidebar schema has no fields but the withDefs-parsed root resolved them via
        // $defs, initialise the sidebar schema's fields from the clone so that drillCurrentFields
        // and subSchema.fields remain the same reference and saveAll can find the edits.
        if (subSchema && !subSchema.fields?.length && field.fields?.length) {
            subSchema.fields = [...field.fields];
            this.rebaselineLazyLoadedSchema(subSchema);
        }
        const fields = subSchema?.fields ?? field.fields ?? [];
        if (subSchema && (!fields.length || !subSchema.document)) { this.hydrateSubSchemaFields(subSchema); }
        this.drillEntering = true;
        this.resetCanvasScroll();
        this.activeDrillTab = 'fields';
        this.drillStack = [
            ...this.drillStack,
            { fieldLabel: field.title || field.name, fieldName: field.name, field, fields, schemaIri: field.type || '', rootKey: this.selectedSchemaId || this.selectedSchema?.uuid }
        ];
        this.persistSuggestionsForContext(previousContext);
        this.restoreOrClearSuggestionsForContext();
        this.autoLoadSuggestionsFor(this.activeCanvasTab);
        this.resetArrayDependencyEditor();
        this._parentLoadId = null;
        this.loadParentSchemas();
    }

    public enterTemplateSubSchema(field: SchemaField, event: Event): void {
        event.stopPropagation();
        if (!this.canEnterSubSchema(field)) { return; }
        const subSchema = this.resolveRefSchema(field.type);
        if (subSchema) {
            this.switchSchema(subSchema);
        }
    }

    private resetCanvasScroll(): void {
        const body = this._elRef.nativeElement.querySelector('.sc-canvas-body');
        if (body) { body.scrollTop = 0; }
    }

    public drillTo(index: number): void {
        const previousContext = this.currentContextSchema;
        this.drillStack = this.drillStack.slice(0, index + 1);
        this.persistSuggestionsForContext(previousContext);
        this.restoreOrClearSuggestionsForContext();
        this.autoLoadSuggestionsFor(this.activeCanvasTab);
        this.selectedField = null;
        this.resetArrayDependencyEditor();
        this._parentLoadId = null;
        this.loadParentSchemas();
    }

    public drillBack(): void {
        this.resetCanvasScroll();
        const previousContext = this.currentContextSchema;
        this.drillStack = this.drillStack.slice(0, -1);
        this.persistSuggestionsForContext(previousContext);
        this.restoreOrClearSuggestionsForContext();
        this.autoLoadSuggestionsFor(this.activeCanvasTab);
        this.selectedField = null;
        this.activeDrillTab = 'fields';
        this.resetArrayDependencyEditor();
        this._parentLoadId = null;
        this.loadParentSchemas();
    }

    public drillClose(): void {
        this.resetCanvasScroll();
        const previousContext = this.currentContextSchema;
        this.drillStack = [];
        this.persistSuggestionsForContext(previousContext);
        this.restoreOrClearSuggestionsForContext();
        this.autoLoadSuggestionsFor(this.activeCanvasTab);
        this.selectedField = null;
        this.activeDrillTab = 'fields';
        this.resetArrayDependencyEditor();
        this._parentLoadId = null;
        this.loadParentSchemas();
    }

    public addDrillField(ft: FieldTypeUI): void {
        if (!this.canAddFieldToSelectedSchema) { return; }
        const newField = this.buildNewField(ft, this.drillCurrentFields);
        if (this.sidebarDropIndex !== -1) {
            const at = this.sidebarDropPos === 'bot' ? this.sidebarDropIndex + 1 : this.sidebarDropIndex;
            this.drillCurrentFields.splice(at, 0, newField);
        } else {
            this.drillCurrentFields.push(newField);
        }
        this.selectedField = newField;
        this.markDirty();
    }

    public deleteDrillField(field: SchemaField, event: Event): void {
        event.stopPropagation();
        if (this.isTemplateFieldLocked(field)) { return; }
        const idx = this.drillCurrentFields.indexOf(field);
        if (idx !== -1) {
            this.removeGeoDependenciesByField(field, this.drillCurrentFields);
            this.releaseFieldFormulas(field);
            this.drillCurrentFields.splice(idx, 1);
            if (this.selectedField === field) { this.selectedField = null; }
            this.markDirty();
        }
    }

    public onFieldTypeDragStart(event: DragEvent, ft: FieldTypeUI): void {
        if (!this.canAddFieldToSelectedSchema) {
            event.preventDefault();
            return;
        }
        this._dragFieldType = ft;
        this._dragSchema = null;
        event.dataTransfer!.effectAllowed = 'copy';
        event.dataTransfer!.setData('text/plain', 'ft:' + ft.key);
        this.setDragGhost(event);
    }

    private schemaCycleCache: {
        schemas: Schema[];
        selectedSchema: Schema | null;
        drillStack: DrillEntry[];
        editVersion: number;
        dataVersion: number;
        schemaMap: Map<string, Schema>;
        results: Map<Schema, boolean>;
    } | null = null;

    private isCircularDependencyCached(schema: Schema): boolean {
        let cache = this.schemaCycleCache;
        if (!cache
            || cache.schemas !== this.schemas
            || cache.selectedSchema !== this.selectedSchema
            || cache.drillStack !== this.drillStack
            || cache.editVersion !== this.schemaEditVersion
            || cache.dataVersion !== this.arrayDependencyDataVersion) {
            const schemaMap = new Map<string, Schema>();
            for (const candidate of this.schemas) {
                if (candidate.iri) { schemaMap.set(candidate.iri, candidate); }
            }
            cache = {
                schemas: this.schemas,
                selectedSchema: this.selectedSchema,
                drillStack: this.drillStack,
                editVersion: this.schemaEditVersion,
                dataVersion: this.arrayDependencyDataVersion,
                schemaMap,
                results: new Map<Schema, boolean>(),
            };
            this.schemaCycleCache = cache;
        }
        let result = cache.results.get(schema);
        if (result === undefined) {
            result = this.isCircularDependency(schema, cache.schemaMap);
            cache.results.set(schema, result);
        }
        return result;
    }

    public isCircularDependency(schema: Schema, schemaMap?: Map<string, Schema>): boolean {
        const refs = schemaMap ?? new Map<string, Schema>();
        if (!schemaMap) {
            for (const candidate of this.schemas) {
                if (candidate.iri) { refs.set(candidate.iri, candidate); }
            }
        }

        const ancestors = new Set<string>();
        if (this.selectedSchema?.iri) { ancestors.add(this.selectedSchema.iri); }
        for (const entry of this.drillStack) {
            if (entry.schemaIri) { ancestors.add(entry.schemaIri); }
        }
        if (!ancestors.size) { return false; }

        const visited = new Set<string>();
        // defs is computed server-side from real $ref chains (SchemaHelper.collectReachableRefs),
        // not raw $defs keys, so it's safe to use here for rows whose fields aren't loaded yet.
        const getSchemaReferences = (s: Schema): string[] => {
            if (Array.isArray(s.fields) && s.fields.length) {
                return s.fields
                    .filter(f => f.isRef && f.type)
                    .map(f => f.type);
            }
            const defs = (s as any).defs;
            return Array.isArray(defs) ? defs : [];
        };
        const visit = (s: Schema): boolean => {
            if (!s.iri || visited.has(s.iri)) { return false; }
            visited.add(s.iri);
            for (const refIri of getSchemaReferences(s)) {
                if (ancestors.has(refIri)) { return true; }
                const ref = refs.get(refIri);
                if (ref && visit(ref)) { return true; }
            }
            return false;
        };
        return visit(schema);
    }

    public canDragSchema(schema: Schema, schemaMap?: Map<string, Schema>): boolean {
        if (!this.canAddFieldToSelectedSchema) { return false; }
        const selId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
        const schId = schema.id || (schema as any)._id;
        if (selId && selId === schId) { return false; }
        if (this.selectedSchema?.iri && schema.iri === this.selectedSchema.iri) { return false; }
        const contextIri = this.currentDrilledSchemaIri;
        if (contextIri && schema.iri === contextIri) { return false; }
        const circular = schemaMap ? this.isCircularDependency(schema, schemaMap) : this.isCircularDependencyCached(schema);
        if (circular) { return false; }
        return true;
    }

    public getSchemaRowTooltip(schema: Schema): string {
        const selId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
        const schId = schema.id || (schema as any)._id;
        if (selId && selId === schId) {
            return this.isDrilling
                ? 'Would create a circular dependency'
                : 'Cannot use the current schema as a sub-schema';
        }
        const contextIri = this.currentDrilledSchemaIri;
        if (contextIri && schema.iri === contextIri) { return 'Cannot add the currently viewed sub-schema to itself'; }
        if (this.isCircularDependencyCached(schema)) { return 'Would create a circular dependency'; }
        return '';
    }

    public onSchemaDragStart(event: DragEvent, schema: Schema): void {
        if (!this.canDragSchema(schema)) { event.preventDefault(); return; }
        this._dragSchema = schema;
        this._dragFieldType = null;
        event.dataTransfer!.effectAllowed = 'copy';
        event.dataTransfer!.setData('text/plain', 'schema:' + (schema.id || (schema as any)._id));
        this.setDragGhost(event);
    }

    private setDragGhost(event: DragEvent): void {
        const src = event.currentTarget as HTMLElement;
        const ghost = src.cloneNode(true) as HTMLElement;
        ghost.style.cssText = `position:fixed;top:-1000px;left:-1000px;margin:0;pointer-events:none;`;
        document.body.appendChild(ghost);
        event.dataTransfer!.setDragImage(ghost, src.offsetWidth / 2, src.offsetHeight / 2);
        // Remove after the browser has captured the ghost frame
        setTimeout(() => { if (ghost.parentNode) { ghost.parentNode.removeChild(ghost); } }, 0);
    }

    public onDragEnd(): void {
        this._dragFieldType = null;
        this._dragSchema = null;
        this._dragEnterCount = 0;
        this.sidebarDropIndex = -1;
    }

    public onCardMouseDown(event: MouseEvent, field: SchemaField, fields: SchemaField[]): void {
        if ((event.target as HTMLElement).closest('button')) { return; }
        event.preventDefault();
        if (this.isTemplateFieldLocked(field)) { return; }
        if (this._mouseMoveListener) { this.clearReorder(); }
        const card = event.currentTarget as HTMLElement;
        const rect = card.getBoundingClientRect();
        this.reorderField = field;
        this._dragFields = fields;
        this._dragStartX = event.clientX;
        this._dragStartY = event.clientY;
        this._dragOffsetX = event.clientX - rect.left;
        this._dragOffsetY = event.clientY - rect.top;
        this.dragFloatWidth = rect.width;
        this.isDragActive = false;
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';
        this._mouseMoveListener = (e: MouseEvent) => this.onDocMouseMove(e);
        this._mouseUpListener = (e: MouseEvent) => this._zone.run(() => this.onDocMouseUp(e));
        document.addEventListener('mousemove', this._mouseMoveListener);
        document.addEventListener('mouseup', this._mouseUpListener);
    }

    private onDocMouseMove(event: MouseEvent): void {
        if (!this.reorderField || !this._dragFields) { return; }
        const dx = event.clientX - this._dragStartX;
        const dy = event.clientY - this._dragStartY;
        if (!this.isDragActive && Math.hypot(dx, dy) > 4) {
            this.isDragActive = true;
        }
        if (!this.isDragActive) { return; }
        this.dragFloatX = event.clientX - this._dragOffsetX;
        this.dragFloatY = event.clientY - this._dragOffsetY;
        this.updateDropIndicator(event.clientX, event.clientY);
        this._cdr.detectChanges();
    }

    private onDocMouseUp(event: MouseEvent): void {
        if (this.isSaving || this.isValidatingReferences
            || (this.reorderField && this.isTemplateFieldLocked(this.reorderField))) {
            this.clearReorder();
            return;
        }
        if (this.isDragActive && this.reorderField && this._dragFields) {
            const fields = this._dragFields;
            const srcIdx = fields.indexOf(this.reorderField);
            if (srcIdx !== -1) {
                if (this.reorderAtEnd) {
                    if (srcIdx !== fields.length - 1) {
                        const [f] = fields.splice(srcIdx, 1);
                        fields.push(f);
                        this.markDirty();
                    }
                } else if (this.reorderOverIndex !== -1 && this.reorderOverIndex !== srcIdx) {
                    // No index adjustment needed: splice target is valid in both directions.
                    const [f] = fields.splice(srcIdx, 1);
                    fields.splice(this.reorderOverIndex, 0, f);
                    this.markDirty();
                }
            }
        }
        this.clearReorder();
    }

    private updateDropIndicator(clientX: number, clientY: number): void {
        if (!this._dragFields || !this.reorderField) { return; }
        const isDrill = this._dragFields === this.drillCurrentFields;
        const root = this._elRef.nativeElement as HTMLElement;
        const scope = isDrill ? root.querySelector<HTMLElement>('.sc-drill-content') : root;
        const cards = Array.from(scope?.querySelectorAll<HTMLElement>('.sc-field-card:not(.sc-field-card--system)') ?? []);
        const srcIdx = this._dragFields.indexOf(this.reorderField);

        this.reorderOverIndex = -1;
        this.reorderAtEnd = false;

        for (let i = 0; i < cards.length && i < this._dragFields.length; i++) {
            if (i === srcIdx) { continue; }
            const rect = cards[i].getBoundingClientRect();
            if (clientY >= rect.top && clientY <= rect.bottom) {
                this.reorderOverIndex = i;
                return;
            }
        }

        // Checking full canvas rect would fire over the system-fields section — use last card bottom instead.
        if (cards.length > 0) {
            const lastRect = cards[cards.length - 1].getBoundingClientRect();
            if (clientY > lastRect.bottom) {
                this.reorderAtEnd = true;
            }
        } else {
            const canvasSelector = isDrill ? '.sc-drill-content' : '.sc-editor-body';
            const canvas = root.querySelector<HTMLElement>(canvasSelector);
            if (canvas) {
                const cr = canvas.getBoundingClientRect();
                if (clientY >= cr.top && clientY <= cr.bottom && clientX >= cr.left && clientX <= cr.right) {
                    this.reorderAtEnd = true;
                }
            }
        }
    }

    private clearReorder(): void {
        if (this._mouseMoveListener) {
            document.removeEventListener('mousemove', this._mouseMoveListener);
            this._mouseMoveListener = null;
        }
        if (this._mouseUpListener) {
            document.removeEventListener('mouseup', this._mouseUpListener);
            this._mouseUpListener = null;
        }
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
        this.reorderField = null;
        this._dragFields = null;
        this.reorderOverIndex = -1;
        this.reorderAtEnd = false;
        this.isDragActive = false;
    }

    public onCanvasDragEnter(event: DragEvent): void {
        if (this.isTemplateConfigMode) { return; }
        if (!this._dragFieldType && !this._dragSchema) { return; }
        if (!this.canAddFieldToSelectedSchema) {
            this.isDragOverCanvas = false;
            this.sidebarDropIndex = -1;
            return;
        }
        this._dragEnterCount++;
        this.isDragOverCanvas = true;
    }

    public onCanvasDragOver(event: DragEvent): void {
        if (this.isTemplateConfigMode) { return; }
        if (!this._dragFieldType && !this._dragSchema) { return; }
        if (!this.canAddFieldToSelectedSchema) {
            this.isDragOverCanvas = false;
            this.sidebarDropIndex = -1;
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = 'none';
            }
            return;
        }
        event.preventDefault();
        event.dataTransfer!.dropEffect = 'copy';
        this.updateSidebarDropIndicator(event.clientY);
    }

    private updateSidebarDropIndicator(clientY: number): void {
        // Midpoint boundaries so gaps between cards map unambiguously to an insertion slot.
        const root = this._elRef.nativeElement as HTMLElement;
        const scope = this.isDrilling ? root.querySelector<HTMLElement>('.sc-drill-content') : root;
        const cards = Array.from(
            scope?.querySelectorAll<HTMLElement>('.sc-field-card:not(.sc-field-card--system)') ?? []
        );
        if (cards.length === 0) { this.sidebarDropIndex = -1; return; }

        for (let i = 0; i < cards.length; i++) {
            const rect = cards[i].getBoundingClientRect();
            if (clientY <= rect.top + rect.height / 2) {
                this.sidebarDropIndex = i;
                this.sidebarDropPos = 'top';
                return;
            }
        }
        this.sidebarDropIndex = cards.length - 1;
        this.sidebarDropPos = 'bot';
    }

    public onCanvasDragLeave(event: DragEvent): void {
        this._dragEnterCount--;
        if (this._dragEnterCount <= 0) {
            this._dragEnterCount = 0;
            this.isDragOverCanvas = false;
            this.sidebarDropIndex = -1;
        }
    }

    public onCanvasDrop(event: DragEvent): void {
        event.preventDefault();
        if (this.isTemplateConfigMode) { return; }
        this._dragEnterCount = 0;
        this.isDragOverCanvas = false;
        if (!this.selectedSchema) { return; }
        if (!this.canAddFieldToSelectedSchema) {
            this._dragFieldType = null;
            this._dragSchema = null;
            this.sidebarDropIndex = -1;
            return;
        }
        if (this._dragFieldType) {
            if (this.isDrilling) { this.addDrillField(this._dragFieldType); }
            else { this.addField(this._dragFieldType); }
        } else if (this._dragSchema) {
            if (this.isDrilling) { this.addDrillSchemaField(this._dragSchema); }
            else { this.addSchemaField(this._dragSchema); }
        }
        this._dragFieldType = null;
        this._dragSchema = null;
        this.sidebarDropIndex = -1;
    }

    private addDrillSchemaField(schema: Schema): void {
        if (!this.canAddFieldToSelectedSchema) { return; }
        const existingNames = new Set((this.drillCurrentFields ?? []).map((f: SchemaField) => f.name));
        let idx = 1;
        while (existingNames.has(`field_${idx}`)) { idx++; }
        const field = {
            name: `field_${idx}`,
            title: schema.name || 'Sub-schema',
            description: schema.name || '',
            required: false,
            isArray: false,
            isRef: true,
            readOnly: false,
            type: schema.iri || '',
            format: '',
            pattern: '',
            unit: '',
            unitSystem: '',
            property: null,
            customType: 'subSchema',
            availableOptions: [],
            isUpdatable: false,
            hidden: false,
            autocalculate: false,
            expression: '',
            fields: schema.fields ? [...schema.fields] : [],
        } as unknown as SchemaField;
        if (this.sidebarDropIndex !== -1) {
            const at = this.sidebarDropPos === 'bot' ? this.sidebarDropIndex + 1 : this.sidebarDropIndex;
            this.drillCurrentFields.splice(at, 0, field);
        } else {
            this.drillCurrentFields.push(field);
        }
        this.selectedField = field;
        this.markDirty();
        if (!schema.document) { this.hydrateSubSchemaFields(schema); }
    }

    private addSchemaField(schema: Schema): void {
        if (!this.selectedSchema) { return; }
        if (!this.canAddFieldToSelectedSchema) { return; }
        const existingNames = new Set((this.selectedSchema.fields ?? []).map((f: SchemaField) => f.name));
        let idx = 1;
        while (existingNames.has(`field_${idx}`)) { idx++; }
        const field = {
            name: `field_${idx}`,
            title: schema.name || 'Sub-schema',
            description: schema.name || '',
            required: false,
            isArray: false,
            isRef: true,
            readOnly: false,
            type: schema.iri || '',
            format: '',
            pattern: '',
            unit: '',
            unitSystem: '',
            property: null,
            customType: 'subSchema',
            availableOptions: [],
            isUpdatable: false,
            hidden: false,
            autocalculate: false,
            expression: '',
            fields: schema.fields ? [...schema.fields] : [],
        } as unknown as SchemaField;
        if (this.sidebarDropIndex !== -1) {
            const at = this.sidebarDropPos === 'bot' ? this.sidebarDropIndex + 1 : this.sidebarDropIndex;
            this.selectedSchema.fields.splice(at, 0, field);
        } else {
            this.selectedSchema.fields.push(field);
        }
        this.selectedField = field;
        this.markDirty();
        if (!schema.document) { this.hydrateSubSchemaFields(schema); }
    }

    public onNewSchema(): void {
        if (this.isTemplatePreviewMode) {
            return;
        }
        if (this.isTemplateReadonly) {
            return;
        }
        if (this.isTemplateConfigMode) {
            this.openTemplateSchemaEditor({ mode: 'new' });
            return;
        }
        this.newSchemaName = '';
        this.showNewSchemaDialog = true;
    }

    public openTemplateSchemaEditor(options: { schema?: Schema; mode?: 'new' }): void {
        void this.router.navigate(['/schema-configuration'], {
            queryParams: {
                schemaId: options.schema ? (options.schema.id || (options.schema as any)._id) : undefined,
                mode: options.mode,
                type: 'template',
                topic: this.topic || undefined,
                templateId: this.templateId || undefined,
            },
        });
    }

    public saveNewSchema(): void {
        const name = this.newSchemaName.trim();
        if (!name || this.isSchemaDataLoading) { return; }
        this.referenceInspection?.unsubscribe();
        const schema = new Schema();
        schema.name = name;
        schema.entity = this.type === 'system' ? SchemaEntity.STANDARD_REGISTRY : SchemaEntity.NONE;
        schema.category = this.getCategory();
        schema.topicId = this.topic || '';
        if (this.templateId) {
            schema.templateId = this.templateId;
        }
        schema.status = SchemaStatus.DRAFT;
        schema.fields = [];
        schema.conditions = [];
        const dirtyKey = `new:${schema.uuid}`;
        this.newSchemaKeys.add(dirtyKey);
        this.schemas = [...this.schemas, schema];
        this.selectedSchema = schema;
        this.drillStack = [];
        this.selectedField = null;
        this.dirtySchemaIds.add(dirtyKey);
        this.showNewSchemaDialog = false;
        this.newSchemaName = '';
        // Clear schemaId from URL — queryParamMap skips the selectedSchema reset for in-memory entries.
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {
                type: this.type || undefined,
                topic: this.topic || undefined,
                templateId: this.templateId || undefined,
            },
            replaceUrl: true,
        });
    }

    public getFieldIcon(field: SchemaField): string {
        const key = this.getFieldCurrentType(field);
        return this.fieldTypes.find(ft => ft.key === key)?.icon || 'pi-pencil';
    }

    public getFieldTypeBadge(field: SchemaField): string {
        const key = this.getFieldCurrentType(field);
        return this.fieldTypes.find(ft => ft.key === key)?.label || 'String';
    }

    public getRefSchemaName(field: SchemaField): string {
        if (!field.isRef) { return ''; }
        return this.resolveRefSchema((field as any).type)?.name || '';
    }

    // ── Conditions ─────────────────────────────────────────────────────────────

    private get _contextFields(): SchemaField[] {
        return this.isDrilling ? this.drillCurrentFields : (this.currentContextSchema?.fields ?? []);
    }

    public get conditionOwnedFieldNames(): Set<string> {
        const names = new Set<string>();
        for (const cond of this.currentContextSchema?.conditions ?? []) {
            for (const f of cond.thenFields ?? []) { names.add(f.name); }
            for (const f of cond.elseFields ?? []) { names.add(f.name); }
        }
        return names;
    }

    public get canvasFields(): SchemaField[] {
        return this.isDrilling ? this.drillCurrentFields : (this.selectedSchema?.fields ?? []);
    }

    public isFieldConditionOwned(field: SchemaField): boolean {
        return this.conditionOwnedFieldNames.has(field.name);
    }

    // Rebuilt only when the schema list itself changes; these getters run on every
    // change-detection pass, so the map must not be reconstructed each time.
    private _schemaByIriSource: Schema[] | null = null;
    private _schemaByIriSubSource: Map<string, Schema> | null = null;
    private _schemaByIriCache = new Map<string, Schema>();

    // Includes sub-schemas that exist only in _subSchemasByIri; top-level schemas win.
    private get _schemaByIri(): Map<string, Schema> {
        if (this._schemaByIriSource !== this.schemas || this._schemaByIriSubSource !== this._subSchemasByIri) {
            this._schemaByIriSource = this.schemas;
            this._schemaByIriSubSource = this._subSchemasByIri;
            this._schemaByIriCache = new Map(this._subSchemasByIri);
            for (const s of this.schemas ?? []) {
                if (s.iri) { this._schemaByIriCache.set(s.iri, s); }
            }
        }
        return this._schemaByIriCache;
    }

    public getConditionFieldGroups(): {
        groupLabel: string;
        isRoot: boolean;
        fields: { pathStr: string; label: string; field: SchemaField }[];
    }[] {
        const schema = this.currentContextSchema;
        if (!schema) { return []; }
        const schemaByIri = this._schemaByIri;
        const rootGroup = { groupLabel: '', isRoot: true, fields: [] as { pathStr: string; label: string; field: SchemaField }[] };
        const nested: { groupLabel: string; isRoot: false; fields: { pathStr: string; label: string; field: SchemaField }[] }[] = [];

        for (const f of schema.fields ?? []) {
            if (f.readOnly) { continue; }
            if (f.isRef && f.type) {
                const ref = schemaByIri.get(f.type);
                const refFields = ref?.fields ?? (Array.isArray((f as any).fields) && (f as any).fields.length ? (f as any).fields : []);
                if (refFields.length) {
                    const group = { groupLabel: f.title || f.name, isRoot: false as const, fields: [] as { pathStr: string; label: string; field: SchemaField }[] };
                    group.fields.push(...collectConditionFields(refFields, iri => schemaByIri.get(iri)?.fields, [f.name])
                        .map(({ path, field }) => ({ pathStr: path.join('.'), label: field.title || field.name, field })));
                    if (group.fields.length) { nested.push(group); }
                }
            } else {
                rootGroup.fields.push({ pathStr: f.name, label: f.title || f.name, field: f });
            }
        }

        const result: { groupLabel: string; isRoot: boolean; fields: { pathStr: string; label: string; field: SchemaField }[] }[] = [];
        if (rootGroup.fields.length) { result.push(rootGroup); }
        result.push(...nested);
        return result;
    }

    // Reconstructs the dot-path for the field stored in a condition row.
    // Needed because the stored object may be a field from a nested sub-schema.
    public getIfRowFieldPath(row: any): string {
        const storedPath = row?.fieldPath;
        if (Array.isArray(storedPath) && storedPath.length) { return storedPath.join('.'); }
        const field = row?.field;
        if (!field) { return ''; }
        const schema = this.currentContextSchema;
        if (!schema) { return field.name ?? ''; }
        const schemaByIri = this._schemaByIri;

        // Direct field match
        if (schema.fields?.some(f => f.name === field.name && !f.isRef)) { return field.name; }

        // Search inside sub-schemas
        for (const f of schema.fields ?? []) {
            if (f.isRef && f.type) {
                const ref = schemaByIri.get(f.type);
                const refFields = ref?.fields ?? (Array.isArray((f as any).fields) ? (f as any).fields : []);
                const found = this._findConditionFieldPath(field, refFields, [f.name], schemaByIri);
                if (found) { return found; }
            }
        }
        return field.name ?? '';
    }

    private _findConditionFieldPath(
        target: SchemaField,
        fields: SchemaField[],
        pathParts: string[],
        schemaByIri: Map<string, Schema>
    ): string | null {
        for (const f of fields) {
            if (!f.isRef && f.name === target.name) { return [...pathParts, f.name].join('.'); }
            if (f.isRef && f.type) {
                const ref = schemaByIri.get(f.type);
                const refFields = ref?.fields ?? (Array.isArray((f as any).fields) ? (f as any).fields : []);
                const found = this._findConditionFieldPath(target, refFields, [...pathParts, f.name], schemaByIri);
                if (found) { return found; }
            }
        }
        return null;
    }

    private _resolveConditionField(pathStr: string): SchemaField | null {
        const parts = pathStr.split('.');
        const schema = this.currentContextSchema;
        if (!schema) { return null; }
        const schemaByIri = this._schemaByIri;

        if (parts.length === 1) { return schema.fields?.find(f => f.name === parts[0]) ?? null; }

        let fields = schema.fields ?? [];
        for (let i = 0; i < parts.length - 1; i++) {
            const refField = fields.find(f => f.name === parts[i] && f.isRef);
            if (!refField) { return null; }
            const ref = schemaByIri.get(refField.type);
            fields = ref?.fields ?? (Array.isArray((refField as any).fields) ? (refField as any).fields : []);
        }
        return fields.find(f => f.name === parts[parts.length - 1]) ?? null;
    }

    // Callbacks handed to the shared IF-condition editor.
    public readonly condResolveField = (pathStr: string): SchemaField | null => this._resolveConditionField(pathStr);
    public readonly condResolveFieldPath = (row: any): string => this.getIfRowFieldPath(row);
    public readonly condFirstEntry = (): { field: SchemaField; fieldPath: string[] } | null => this._firstConditionEntry;

    private get _firstConditionEntry(): { field: SchemaField; fieldPath: string[] } | null {
        for (const group of this.getConditionFieldGroups()) {
            for (const opt of group.fields) {
                // Re-resolve against the current schemas so a field left over from a removed
                // sub-schema is never embedded into a condition.
                const field = this._resolveConditionField(opt.pathStr);
                if (field) { return { field, fieldPath: opt.pathStr.split('.') }; }
            }
        }
        return null;
    }

    public get schemaConditionCount(): number {
        return this.currentContextSchema?.conditions?.length ?? 0;
    }

    public isFieldConditional(field: SchemaField): boolean {
        const schema = this.currentContextSchema;
        if (!schema?.conditions?.length) { return false; }
        return schema.conditions.some(c => {
            const ic = c.ifCondition as any;
            if (!ic) { return false; }
            if ('AND' in ic) { return (ic.AND as any[])?.some((r: any) => r.field?.name === field.name); }
            if ('OR' in ic) { return (ic.OR as any[])?.some((r: any) => r.field?.name === field.name); }
            return ic.field?.name === field.name;
        });
    }

    public get canAddCondition(): boolean {
        return this.getConditionFieldGroups().some(g => g.fields.length > 0);
    }

    // ── IF operator / rows ───────────────────────────────────────────────────

    /**
     * `contains` only means anything against an array (the field itself, or a repeatable field
     * on its path); the backend/eval/compile layers already self-correct a stale `contains` to
     * plain equals rather than staying permanently unsatisfiable - see
     * SchemaHelper.testPredicateValue. This does the same cleanup at the data level, on save,
     * so the stored condition doesn't keep carrying a comparator that no longer matches its
     * field's current type (and so it doesn't silently reactivate if the field is ever toggled
     * back to an array with a value nobody re-checked).
     * A comparator on a path whose repeatable fields a link decides entry by entry is dropped
     * too: that condition always reads one entry at a time.
     */
    private _resetStaleComparators(schema: Schema): void {
        for (const cond of schema.conditions ?? []) {
            const ic = cond.ifCondition as any;
            if (!ic) { continue; }
            const predicates: any[] = 'AND' in ic ? ic.AND : ('OR' in ic ? ic.OR : [ic]);
            for (const p of predicates ?? []) {
                if (!p || p.comparator === undefined) { continue; }
                const { crossesArray, linked } = this._rowArrayContext(schema, cond, p);
                const isArrayField = !!(p.field?.isArray && !p.field?.isRef);
                if (linked) {
                    delete p.comparator;
                } else if (p.comparator === 'contains' && !isArrayField && !crossesArray) {
                    delete p.comparator;
                } else if (p.comparator === 'equals' && !crossesArray) {
                    // Stored 'each' only has a meaning on a path through repeatable fields.
                    delete p.comparator;
                }
            }
        }
    }

    private _rowArrayContext(schema: Schema | null, cond: SchemaCondition, row: any): { crossesArray: boolean; linked: boolean } {
        const path: string[] = row?.fieldPath?.length > 1 ? row.fieldPath : [row?.field?.name];
        const resolveFields = (hop: SchemaField) => this._schemaByIri.get(hop.type)?.fields;
        const triggerArrays = SchemaHelper.getConditionPathArrays(schema?.fields ?? [], path, resolveFields);
        if (!triggerArrays.length) { return { crossesArray: false, linked: false }; }
        const targetArrays = [...(cond.thenTargets ?? []), ...(cond.elseTargets ?? [])]
            .flatMap(target => SchemaHelper.getConditionPathArrays(schema?.fields ?? [], target.fieldPath ?? [], resolveFields));
        return {
            crossesArray: true,
            linked: SchemaHelper.isLinkedArrayPair(schema?.arrayDependencies ?? [], triggerArrays, targetArrays),
        };
    }

    private readonly _arrayContexts = new WeakMap<SchemaCondition, (row: any) => { crossesArray: boolean; linked: boolean }>();

    /** Array context of a condition's rows for the IF editor; one stable function per condition. */
    public arrayContextFor(cond: SchemaCondition): (row: any) => { crossesArray: boolean; linked: boolean } {
        let context = this._arrayContexts.get(cond);
        if (!context) {
            context = (row: any) => this._rowArrayContext(this.currentContextSchema, cond, row);
            this._arrayContexts.set(cond, context);
        }
        return context;
    }

    // ── THEN / ELSE fields ───────────────────────────────────────────────────

    // Repositions legacy (unflagged) condition fields next to their trigger and flags them.
    private normalizeLegacyConditionFieldOrder(schema: Schema | null | undefined): void {
        const fields = schema?.fields;
        if (!fields?.length || !schema?.conditions?.length) { return; }

        for (const cond of schema.conditions) {
            const triggerNames = this._conditionTriggerRootNames(cond);
            if (!triggerNames.length) { continue; }
            let triggerIdx = -1;
            for (const name of triggerNames) {
                const idx = fields.findIndex(f => f.name === name);
                if (idx > triggerIdx) { triggerIdx = idx; }
            }
            if (triggerIdx === -1) { continue; }

            const legacy = [...(cond.thenFields ?? []), ...(cond.elseFields ?? [])]
                .filter((f, i, arr) => arr.indexOf(f) === i && !f.conditionUserOrdered);
            if (!legacy.length) { continue; }

            let insertAt = triggerIdx + 1;
            for (const field of legacy) {
                const curIdx = fields.findIndex(f => f.name === field.name);
                if (curIdx === -1) { continue; }
                fields.splice(curIdx, 1);
                if (curIdx < insertAt) { insertAt--; }
                fields.splice(insertAt, 0, field);
                field.conditionUserOrdered = true;
                insertAt++;
            }
        }
    }

    // Unlike _triggerFieldPaths, doesn't rely on this.currentContextSchema - needed since
    // this runs on schemas that aren't necessarily the open one.
    private _conditionTriggerRootNames(cond: SchemaCondition): string[] {
        const ic = cond.ifCondition as any;
        if (!ic) { return []; }
        const rows = 'AND' in ic ? (ic.AND || []) : ('OR' in ic ? (ic.OR || []) : [ic]);
        const names: string[] = [];
        for (const row of rows) {
            const path = row?.fieldPath;
            if (Array.isArray(path) && path.length > 1) { continue; }
            const name = (Array.isArray(path) && path.length === 1) ? path[0] : row?.field?.name;
            if (name) { names.push(name); }
        }
        return names;
    }

    // Trigger field names/paths for a condition's own IF rows - excluded from its then/else
    // picker so a field can't be made conditional on itself.
    private _triggerFieldPaths(cond: SchemaCondition): Set<string> {
        const paths = new Set<string>();
        const ic = cond.ifCondition as any;
        const rows: any[] = !ic ? [] : ('AND' in ic ? ic.AND : ('OR' in ic ? ic.OR : [ic])) ?? [];
        for (const row of rows) {
            const path = this.getIfRowFieldPath(row);
            if (path) { paths.add(path); }
        }
        return paths;
    }

    // Root-level fields selectable as a then/else member of this condition: not
    // read-only, not the condition's own trigger, not already a member of this condition.
    // A field already owned by a DIFFERENT condition is still listed, but disabled with a
    // tooltip - a field can only belong to one condition's then/else at a time.
    public getSelectableThenElseFields(cond: SchemaCondition): { pathStr: string; label: string; disabled: boolean }[] {
        const schema = this.currentContextSchema;
        if (!schema?.fields) { return []; }
        const ownedByThis = new Set([...(cond.thenFields || []), ...(cond.elseFields || [])].map(f => f.name));
        const owned = this.conditionOwnedFieldNames;
        const triggers = this._triggerFieldPaths(cond);
        return schema.fields
            .filter(f => !f.readOnly && !ownedByThis.has(f.name) && !triggers.has(f.name))
            .map(f => ({
                pathStr: f.name,
                label: f.description || f.title || f.name,
                disabled: owned.has(f.name),
            }));
    }

    public selectThenField(cond: SchemaCondition, ci: number, fieldName: string): void {
        if (!fieldName || this.isConditionLocked(cond)) { return; }
        const field = this.currentContextSchema?.fields?.find(f => f.name === fieldName);
        if (!field || this.conditionOwnedFieldNames.has(field.name)) { return; }
        field.conditionUserOrdered = true;
        (cond.thenFields ??= []).push(field);
        this.markDirty();
        setTimeout(() => { this.condThenRefVal[ci] = null; });
    }

    public selectElseField(cond: SchemaCondition, ci: number, fieldName: string): void {
        if (!fieldName || this.isConditionLocked(cond)) { return; }
        const field = this.currentContextSchema?.fields?.find(f => f.name === fieldName);
        if (!field || this.conditionOwnedFieldNames.has(field.name)) { return; }
        field.conditionUserOrdered = true;
        (cond.elseFields ??= []).push(field);
        this.markDirty();
        setTimeout(() => { this.condElseRefVal[ci] = null; });
    }

    public removeThenField(cond: SchemaCondition, field: SchemaField): void {
        if (this.isTemplateFieldLocked(field)) { return; }
        cond.thenFields = (cond.thenFields || []).filter(f => f !== field);
        if (!this.conditionOwnedFieldNames.has(field.name)) { field.conditionUserOrdered = false; }
        this.markDirty();
    }

    public removeElseField(cond: SchemaCondition, field: SchemaField): void {
        if (this.isTemplateFieldLocked(field)) { return; }
        cond.elseFields = (cond.elseFields || []).filter(f => f !== field);
        if (!this.conditionOwnedFieldNames.has(field.name)) { field.conditionUserOrdered = false; }
        this.markDirty();
    }

    // ── Cross-schema targets ─────────────────────────────────────────────────

    private _resolveFieldByPath(path: string[]): SchemaField | null {
        let fields = this.currentContextSchema?.fields ?? [];
        let field: SchemaField | null = null;
        for (let i = 0; i < path.length; i++) {
            field = fields.find(f => f.name === path[i]) ?? null;
            if (!field) { return null; }
            if (i < path.length - 1) {
                const ref = this.resolveRefSchema(field.type);
                fields = ref?.fields
                    ?? (Array.isArray((field as any).fields) && (field as any).fields.length ? (field as any).fields : []);
            }
        }
        return field;
    }

    public getCrossTargetPaths(): { pathStr: string; label: string }[] {
        const schema = this.currentContextSchema;
        if (!schema?.fields) { return []; }
        const result: { pathStr: string; label: string }[] = [];

        const traverse = (fields: SchemaField[], pathParts: string[], labelParts: string[]) => {
            for (const f of fields) {
                if (f.isRef && f.type) {
                    const ref = this.resolveRefSchema(f.type);
                    const refFields = ref?.fields ?? (Array.isArray((f as any).fields) && (f as any).fields.length ? (f as any).fields : []);
                    if (refFields.length) {
                        traverse(refFields, [...pathParts, f.name], [...labelParts, this.refGroupName(ref, f)]);
                    }
                } else if (!f.readOnly) {
                    result.push({
                        pathStr: [...pathParts, f.name].join('.'),
                        label: [...labelParts, f.name].join(' › '),
                    });
                }
            }
        };

        for (const f of schema.fields) {
            if (f.isRef && f.type) {
                const ref = this.resolveRefSchema(f.type);
                const refFields = ref?.fields ?? (Array.isArray((f as any).fields) && (f as any).fields.length ? (f as any).fields : []);
                if (refFields.length) {
                    traverse(refFields, [f.name], [this.refGroupName(ref, f)]);
                }
            }
        }
        return result;
    }

    private conditionFieldGroupsCache: { label: string; name: string; parents: string; items: { pathStr: string; label: string; fullLabel: string }[] }[] | null = null;
    private conditionFieldGroupsCacheSchema: Schema | null = null;
    private conditionFieldGroupsCacheSchemas: Schema[] | null = null;
    private conditionFieldGroupsCacheSubSchemas: Map<string, Schema> | null = null;
    private conditionFieldGroupsCacheVersion = -1;

    public getConditionFieldPSelectGroups(): { label: string; name: string; parents: string; items: { pathStr: string; label: string; fullLabel: string }[] }[] {
        const schema = this.currentContextSchema;
        if (this.conditionFieldGroupsCache
            && this.conditionFieldGroupsCacheSchema === schema
            && this.conditionFieldGroupsCacheSchemas === this.schemas
            && this.conditionFieldGroupsCacheSubSchemas === this._subSchemasByIri
            && this.conditionFieldGroupsCacheVersion === this.schemaEditVersion) {
            return this.conditionFieldGroupsCache;
        }
        const groups = this.buildConditionFieldPSelectGroups();
        this.conditionFieldGroupsCache = groups;
        this.conditionFieldGroupsCacheSchema = schema;
        this.conditionFieldGroupsCacheSchemas = this.schemas;
        this.conditionFieldGroupsCacheSubSchemas = this._subSchemasByIri;
        this.conditionFieldGroupsCacheVersion = this.schemaEditVersion;
        return groups;
    }

    private buildConditionFieldPSelectGroups(): { label: string; name: string; parents: string; items: { pathStr: string; label: string; fullLabel: string }[] }[] {
        const schema = this.currentContextSchema;
        if (!schema) { return []; }
        const result: { label: string; name: string; parents: string; items: { pathStr: string; label: string; fullLabel: string }[] }[] = [];


        const addGroups = (fields: SchemaField[], pathParts: string[], trail: string[]) => {
            const items: { pathStr: string; label: string; fullLabel: string }[] = [];
            for (const f of fields) {
                if (f.readOnly || (f.isRef && f.type)) { continue; }
                items.push({ pathStr: [...pathParts, f.name].join('.'), label: this.selectorFieldLabel(f), fullLabel: this.fieldPathLabel(trail, this.selectorFieldLabel(f)) });
            }
            if (items.length) {
                result.push({ label: this.groupPathLabel(trail, 'This schema'), name: trail[trail.length - 1] ?? 'This schema', parents: this.groupParentsHint(trail), items });
            }
            for (const f of fields) {
                if (f.readOnly || !f.isRef || !f.type) { continue; }
                const ref = this.resolveRefSchema(f.type);
                const refFields = ref?.fields
                    ?? (Array.isArray((f as any).fields) && (f as any).fields.length ? (f as any).fields : []);
                if (refFields.length) {
                    addGroups(refFields, [...pathParts, f.name], [...trail, this.refGroupName(ref, f)]);
                }
            }
        };

        addGroups(schema.fields ?? [], [], []);
        return result;
    }

    private selectorFieldLabel(field: SchemaField): string {
        return field.description || field.name;
    }

    // Schema name for a group header; unresolved refs fall back to the field's own label.
    private refGroupName(ref: Schema | undefined, field: SchemaField): string {
        return ref?.name || this.selectorFieldLabel(field);
    }

    private groupPathLabel(trail: string[], rootLabel: string): string {
        return trail.length ? trail.join(' › ') : rootLabel;
    }

    private fieldPathLabel(trail: string[], label: string): string {
        return trail.length ? `${trail.join(' › ')} › ${label}` : label;
    }

    // Parent chain of a group, shown as a muted hint next to the group name. Built from the trail
    // itself so a schema name containing the separator cannot corrupt it.
    private groupParentsHint(trail: string[]): string {
        const parents = trail.slice(0, -1);
        return parents.length > 2 ? `${parents[0]} › … › ${parents[parents.length - 1]}` : parents.join(' › ');
    }

    public condThenRefVal: Record<number, string | null> = {};
    public condElseRefVal: Record<number, string | null> = {};

    private crossTargetGroupsCache: { label: string; name: string; parents: string; items: { pathStr: string; label: string; fullLabel: string; isBlock?: boolean }[] }[] | null = null;
    private crossTargetGroupsCacheSchema: Schema | null = null;
    private crossTargetGroupsCacheSchemas: Schema[] | null = null;
    private crossTargetGroupsCacheSubSchemas: Map<string, Schema> | null = null;
    private crossTargetGroupsCacheVersion = -1;

    public getCrossTargetPSelectGroups(): { label: string; name: string; parents: string; items: { pathStr: string; label: string; fullLabel: string; isBlock?: boolean }[] }[] {
        const schema = this.currentContextSchema;
        if (this.crossTargetGroupsCache
            && this.crossTargetGroupsCacheSchema === schema
            && this.crossTargetGroupsCacheSchemas === this.schemas
            && this.crossTargetGroupsCacheSubSchemas === this._subSchemasByIri
            && this.crossTargetGroupsCacheVersion === this.schemaEditVersion) {
            return this.crossTargetGroupsCache;
        }
        const groups = this.buildCrossTargetPSelectGroups();
        this.crossTargetGroupsCache = groups;
        this.crossTargetGroupsCacheSchema = schema;
        this.crossTargetGroupsCacheSchemas = this.schemas;
        this.crossTargetGroupsCacheSubSchemas = this._subSchemasByIri;
        this.crossTargetGroupsCacheVersion = this.schemaEditVersion;
        return groups;
    }

    private buildCrossTargetPSelectGroups(): { label: string; name: string; parents: string; items: { pathStr: string; label: string; fullLabel: string; isBlock?: boolean }[] }[] {
        const schema = this.currentContextSchema;
        if (!schema?.fields) { return []; }
        return collectConditionTargetGroups(schema.fields, iri => this.resolveRefSchema(iri)?.fields).map(({ hops, items }) => {
            const trail = hops.map(hop => this.refGroupName(this.resolveRefSchema(hop.type), hop));
            return {
                label: this.groupPathLabel(trail, ''),
                name: trail[trail.length - 1],
                parents: this.groupParentsHint(trail),
                items: items.map(({ path, field, isBlock }) => ({
                    pathStr: path.join('.'),
                    label: this.selectorFieldLabel(field),
                    fullLabel: this.fieldPathLabel(trail, this.selectorFieldLabel(field)),
                    ...(isBlock ? { isBlock } : {})
                }))
            };
        });
    }

    // Cached per condition: the template reads the picker several times per change-detection pass.
    private condPickerCache = new WeakMap<SchemaCondition, {
        schema: Schema | null;
        schemas: Schema[];
        fields: SchemaField[] | undefined;
        fieldCount: number;
        version: number;
        cross: unknown;
        result: { label: string; name: string; items: { pathStr: string; label: string; isBlock?: boolean; disabled?: boolean }[] }[];
    }>();

    // Combined picker: root-level fields of this schema (selected as plain then/else members)
    // plus the existing nested sub-schema field groups (selected as cross-schema targets).
    public getCondFieldPickerOptions(cond: SchemaCondition): { label: string; name: string; items: { pathStr: string; label: string; isBlock?: boolean; disabled?: boolean }[] }[] {
        const schema = this.currentContextSchema;
        const cross = this.getCrossTargetPSelectGroups();
        const hit = this.condPickerCache.get(cond);
        if (hit
            && hit.schema === schema
            && hit.schemas === this.schemas
            && hit.fields === schema?.fields
            && hit.fieldCount === (schema?.fields?.length ?? 0)
            && hit.version === this.schemaEditVersion
            && hit.cross === cross) {
            return hit.result;
        }
        const rootItems = this.getSelectableThenElseFields(cond);
        const groups = rootItems.length ? [{ label: 'This schema', name: 'This schema', items: rootItems }] : [];
        const result = [...groups, ...cross];
        this.condPickerCache.set(cond, {
            schema, schemas: this.schemas, fields: schema?.fields, fieldCount: schema?.fields?.length ?? 0,
            version: this.schemaEditVersion, cross, result,
        });
        return result;
    }

    public onCondThenRefChange(cond: SchemaCondition, ci: number, pathStr: string): void {
        if (!pathStr) { return; }
        if (pathStr.includes('.')) {
            this.addThenTarget(cond, pathStr);
            setTimeout(() => { this.condThenRefVal[ci] = null; });
        } else {
            this.selectThenField(cond, ci, pathStr);
        }
    }

    public onCondElseRefChange(cond: SchemaCondition, ci: number, pathStr: string): void {
        if (!pathStr) { return; }
        if (pathStr.includes('.')) {
            this.addElseTarget(cond, pathStr);
            setTimeout(() => { this.condElseRefVal[ci] = null; });
        } else {
            this.selectElseField(cond, ci, pathStr);
        }
    }

    public addThenTarget(cond: SchemaCondition, pathStr: string): void {
        if (this.isConditionLocked(cond)) { return; }
        if (!pathStr) { return; }
        const path = pathStr.split('.');
        if (cond.thenTargets?.some(t => t.fieldPath.join('.') === pathStr)) { return; }
        const field = this._resolveFieldByPath(path);
        if (!field) { return; }
        cond.thenTargets = [...(cond.thenTargets ?? []), { field, fieldPath: path }];
        this.markDirty();
    }

    public addElseTarget(cond: SchemaCondition, pathStr: string): void {
        if (this.isConditionLocked(cond)) { return; }
        if (!pathStr) { return; }
        const path = pathStr.split('.');
        if (cond.elseTargets?.some(t => t.fieldPath.join('.') === pathStr)) { return; }
        const field = this._resolveFieldByPath(path);
        if (!field) { return; }
        cond.elseTargets = [...(cond.elseTargets ?? []), { field, fieldPath: path }];
        this.markDirty();
    }

    public removeThenTarget(cond: SchemaCondition, target: SchemaConditionTarget): void {
        if (this.isConditionLocked(cond)) { return; }
        cond.thenTargets = (cond.thenTargets || []).filter(t => t !== target);
        this.markDirty();
    }

    public removeElseTarget(cond: SchemaCondition, target: SchemaConditionTarget): void {
        if (this.isConditionLocked(cond)) { return; }
        cond.elseTargets = (cond.elseTargets || []).filter(t => t !== target);
        this.markDirty();
    }

    public openTargetSchema(target: SchemaConditionTarget): void {
        const refFieldName = target.fieldPath[0];
        if (!refFieldName) { return; }
        const refField = this.currentContextSchema?.fields.find(f => f.name === refFieldName);
        if (!refField?.type) { return; }
        const schema = this.schemas.find(s => s.iri === refField.type);
        if (schema) { this.switchSchema(schema); }
    }

    // ── Top-level condition management ────────────────────────────────────────

    public addNewCondition(): void {
        if (!this.canAddConditionToSelectedSchema) { return; }
        const schema = this.currentContextSchema;
        const firstEntry = this._firstConditionEntry;
        if (!schema || !firstEntry) { return; }
        const predicate: any = {
            field: firstEntry.field,
            fieldValue: '',
            ...(firstEntry.fieldPath.length > 1 ? { fieldPath: firstEntry.fieldPath } : {}),
        };
        // A new condition has no targets yet, so a path through repeatable fields starts as 'each'.
        if (this._rowArrayContext(schema, { thenFields: [], elseFields: [] } as any, predicate).crossesArray) {
            predicate.comparator = 'equals';
        }
        const newCond: SchemaCondition = {
            ifCondition: predicate,
            thenFields: [],
            elseFields: [],
        };
        schema.conditions = [...(schema.conditions ?? []), newCond];
        this.markDirty();
    }

    public removeConditionAt(index: number): void {
        const schema = this.currentContextSchema;
        if (!schema) { return; }
        const condToCheck = schema.conditions?.[index];
        if (this.conditionHasLockedField(condToCheck) || this.isConditionLocked(condToCheck)) { return; }
        // H1: rekey index-keyed dropdown state before the conditions array shrinks
        const rekey = (rec: Record<number, string | null>) => {
            const out: Record<number, string | null> = {};
            for (const [k, v] of Object.entries(rec)) {
                const ki = Number(k);
                if (ki < index) { out[ki] = v; }
                else if (ki > index) { out[ki - 1] = v; }
            }
            return out;
        };
        this.condThenRefVal = rekey(this.condThenRefVal);
        this.condElseRefVal = rekey(this.condElseRefVal);
        const cond = schema.conditions?.[index];
        schema.conditions = (schema.conditions ?? []).filter((_, i) => i !== index);
        const owned = this.conditionOwnedFieldNames;
        for (const f of [...(cond?.thenFields ?? []), ...(cond?.elseFields ?? [])]) {
            if (!owned.has(f.name)) { f.conditionUserOrdered = false; }
        }
        this.markDirty();
    }

    // Drilled sub-schemas stay in the sidebar list across reloads (search, topic change) while
    // they are open or dirty; otherwise the reload drops them and their edits are pruned.
    private pinnedSubSchemas = new Map<string, Schema>();

    private pinSubSchema(schema: Schema): void {
        const id = schema.id || (schema as any)._id;
        if (id) { this.pinnedSubSchemas.set(id, schema); }
    }

    private applyPinnedSubSchemas(): void {
        const open = new Set(this.drillStack.map(e => e.schemaIri));
        for (const [id, schema] of Array.from(this.pinnedSubSchemas)) {
            if (!this.dirtySchemaIds.has(id) && !(schema.iri && open.has(schema.iri))) {
                this.pinnedSubSchemas.delete(id);
                continue;
            }
            this.upsertInSidebar(schema);
        }
    }

    /** Opens the drilled sub-schema as the root schema of a new browser tab (saved state). */
    public openDrilledSchemaInNewTab(): void {
        const schema = this.drilledSchema;
        const id = schema?.id || (schema as any)?._id;
        if (!id) { return; }
        const tree = this.router.createUrlTree([this.configurationRoute], {
            queryParams: {
                schemaId: id,
                type: this.type || undefined,
                topic: this.topic || undefined,
                templateId: this.templateId || undefined,
            },
        });
        window.open(this.router.serializeUrl(tree), '_blank');
    }

    private upsertInSidebar(schema: Schema): void {
        const schemaId = schema.id || (schema as any)._id;
        const schemaUuid = (schema as any).uuid;
        if (!schemaId && !schemaUuid) { return; }
        const idx = this.schemas.findIndex(s => {
            const sId = s.id || (s as any)._id;
            if (schemaId && sId) { return sId === schemaId; }
            return (s as any).uuid === schemaUuid;
        });
        if (idx === -1) {
            this.schemas = [...this.schemas, schema];
        } else {
            const updated = [...this.schemas];
            updated[idx] = schema;
            this.schemas = updated;
        }
    }

    /**
     * Drop dirty marks and saved baselines for schemas that have left the list.
     *
     * `dirtySchemaIds` and `savedSignatures` are a matched pair - one records that a
     * schema changed, the other what it looked like when saved - so they are pruned
     * together. `savedSignatures` used to only ever grow, holding a full serialised
     * field tree per schema for as long as the page lived.
     *
     * Dropping a baseline can only fail safe: `reconcileDirty` treats a missing
     * baseline as "cannot prove clean" and leaves the schema dirty, and any schema
     * still reachable is re-snapshotted by the next list load.
     */
    private pruneDirtySchemaIds(): void {
        // Both maps gate entry here - a signature can outlive the last dirty mark.
        if (!this.dirtySchemaIds.size && !this.savedSignatures.size) { return; }
        const liveKeys = new Set<string>();
        for (const schema of this.schemas) {
            const id = schema.id || (schema as any)._id;
            if (id) { liveKeys.add(id); }
            const uuid = (schema as any).uuid;
            if (uuid) { liveKeys.add(`new:${uuid}`); }
        }
        const selectedId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
        if (selectedId) { liveKeys.add(selectedId); }
        const selectedUuid = (this.selectedSchema as any)?.uuid;
        if (selectedUuid) { liveKeys.add(`new:${selectedUuid}`); }
        for (const dirtyId of Array.from(this.dirtySchemaIds)) {
            if (!liveKeys.has(dirtyId)) {
                this.dirtySchemaIds.delete(dirtyId);
                this.newSchemaKeys.delete(dirtyId);
            }
        }
        for (const key of Array.from(this.savedSignatures.keys())) {
            if (!liveKeys.has(key)) {
                this.savedSignatures.delete(key);
            }
        }
    }

    private loadSchemas(topicId: string, append: boolean = false): void {
        if (append) {
            this.schemasLoadingMore = true;
        } else {
            this.schemasLoading = true;
            this.schemasLoadingMore = false;
        }
        const search = this.schemaSearch.trim() || undefined;
        this._cancelLoadSchemas$.next();
        this.listSchemas(topicId, search)
            .pipe(
                map((response: HttpResponse<ISchema[]>) => {
                    const items = (response.body || [])
                        .map(s => { try { return new Schema(s); } catch { return null; } })
                        .filter((s): s is Schema => s !== null);
                    return {
                        response,
                        items,
                        templateId: this.selectedSchema?.templateId ||
                            items.find(schema => !!schema.templateId)?.templateId ||
                            ''
                    };
                }),
                switchMap((data) => {
                    if (!data.templateId || this.isTemplateMode) {
                        return of({ ...data, appliedTemplate: null });
                    }
                    return this.loadAppliedSchemaTemplateByPolicyTopic(data.templateId, this.topic)
                        .pipe(map((appliedTemplate) => ({ ...data, appliedTemplate })));
                }),
                takeUntil(this._cancelLoadSchemas$),
                takeUntil(this.destroy$)
            )
            .subscribe({
                next: ({ response, items, appliedTemplate }) => {
                    if (!this.isTemplateMode) {
                        this.schemaTemplate = appliedTemplate;
                    }
                    const total = Number(response.headers?.get('X-Total-Count') || 0);
                    this.schemasTotal = total;
                    if (search) {
                        items.sort((a, b) => this.rankMatch(b.name || '', search) - this.rankMatch(a.name || '', search));
                    }
                    if (append) {
                        const selectedId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
                        const existing = new Set(this.schemas.map(s => s.id || (s as any)._id));
                        const fresh = items.filter(s => {
                            const id = s.id || (s as any)._id;
                            return !id || id === selectedId || !existing.has(id);
                        });
                        this.schemas = [...this.schemas, ...fresh];
                        this.schemasLoadingMore = false;
                    } else {
                        this.schemas = items;
                        this.schemasLoading = false;
                    }
                    this.schemasFetched = true;
                    // server copies are the saved baseline; a locally edited
                    // selectedSchema still differs from its signature and stays dirty
                    items.forEach(schema => this.normalizeLegacyConditionFieldOrder(schema));
                    items.forEach(schema => {
                        const id = schema.id || (schema as any)._id;
                        if (id && id === this.loadedSchemaId && this.savedSignatures.has(id)) {
                            return;
                        }
                        this.snapshotSchema(schema);
                    });
                    this.loadAppliedSchemaTemplate();
                    if (this.selectedSchema) { this.upsertInSidebar(this.selectedSchema); }
                    this.applyPinnedSubSchemas();
                    this.pruneDirtySchemaIds();
                },
                error: () => {
                    if (append) {
                        this.schemasLoadingMore = false;
                    } else {
                        this.schemas = [];
                        this.schemasLoading = false;
                    }
                    this.pruneDirtySchemaIds();
                }
            });
    }

    private buildNewField(ft: FieldTypeUI, contextFields?: SchemaField[]): SchemaField {
        const existingNames = new Set((contextFields ?? this.selectedSchema?.fields ?? []).map(f => f.name));
        let idx = 1;
        while (existingNames.has(`field_${idx}`)) { idx++; }
        const name = `field_${idx}`;
        const field: any = {
            name,
            title: name,
            description: '',
            required: false,
            isArray: false,
            isRef: ft.isRef || false,
            readOnly: false,
            type: ft.schemaType || 'string',
            format: ft.format || '',
            pattern: ft.pattern || '',
            unit: '',
            unitSystem: ft.unitSystem || '',
            property: null,
            customType: ft.customType || '',
            isUpdatable: false,
            hidden: false,
            autocalculate: false,
            expression: '',
        };
        if (ft.key === 'enum') {
            field.enum = [];
        }
        if (ft.key === 'geo' || ft.key === 'sentinel') {
            field.availableOptions = [];
        }
        return field as SchemaField;
    }

    private createSchema(schema: Schema): Observable<ISchema[]> {
        if (this.type === 'system') {
            return this.schemaService.createSystemSchemas(schema).pipe(map(created => [created]));
        }
        return this.schemaService.create(schema.category ?? this.getCategory(), schema, this.topic);
    }

    private listSchemas(topicId: string, search: string | undefined): Observable<HttpResponse<ISchema[]>> {
        if (this.type === 'system') {
            return this.schemaService.getSystemSchemas({ pageIndex: this.schemasPage, pageSize: this.schemasPageSize });
        }
        return this.schemaService.getSchemasByPage({
            category: this.getCategory(),
            topicId,
            templateId: this.templateId || undefined,
            pageIndex: this.schemasPage,
            pageSize: this.schemasPageSize,
            search,
        });
    }

    private getCategory(): SchemaCategory {
        switch (this.type) {
            case 'tool':    return SchemaCategory.TOOL;
            case 'module':  return SchemaCategory.MODULE;
            case 'tag':     return SchemaCategory.TAG;
            case 'system':  return SchemaCategory.SYSTEM;
            case 'template': return SchemaCategory.TEMPLATE;
            case 'policy':
            default:        return SchemaCategory.POLICY;
        }
    }

    public onDeleteSchema(schema: Schema): void {
        if (this.isTemplateReadonly) {
            return;
        }
        if (this.isTemplateSchemaDeleteLocked(schema)) {
            return;
        }
        const dirtyKey = `new:${(schema as any).uuid}`;
        if (this.newSchemaKeys.has(dirtyKey)) {
            this.referenceInspection?.unsubscribe();
            const wasSelected = this.selectedSchema === schema;
            this.schemas = this.schemas.filter(s => s !== schema);
            this.newSchemaKeys.delete(dirtyKey);
            this.dirtySchemaIds.delete(dirtyKey);
            if (wasSelected) {
                this.selectedSchema = this.schemas[0] ?? null;
                this.drillStack = [];
                this.selectedField = null;
                const nextId = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
                void this.router.navigate([], {
                    relativeTo: this.route,
                    queryParams: {
                        schemaId: nextId || undefined,
                        type: this.type || undefined,
                        topic: this.topic || undefined,
                        templateId: this.templateId || undefined,
                    },
                    replaceUrl: true,
                });
            }
            return;
        }
        const id = schema.id || (schema as any)._id;
        if (!id || this.isDeletingSchema) { return; }
        this.isDeletingSchema = true;
        this.schemaService.getSchemaDeletionPreview([id])
            .pipe(takeUntil(this.destroy$))
            .subscribe(result => {
                const dialogRef = this.dialogService.open(SchemaDeleteDialogComponent, {
                    showHeader: false,
                    width: '640px',
                    styleClass: 'guardian-dialog',
                    data: {
                        header: 'Delete Schema',
                        itemNames: [schema.name],
                        deletableChildren: result.deletableChildren,
                        blockedChildren: result.blockedChildren,
                    },
                });
                if (!dialogRef) {
                    this.isDeletingSchema = false;
                    return;
                }
                dialogRef.onClose.pipe(takeUntil(this.destroy$)).subscribe((res: any) => {
                    if (res?.action !== 'Delete') {
                        this.isDeletingSchema = false;
                    } else {
                        const wasSelected = this.selectedSchema?.id === id || (this.selectedSchema as any)?._id === id;
                        let returnUrl = location.href;
                        if (wasSelected) {
                            const deletedIndex = this.schemas.findIndex(s => s.id === id || (s as any)._id === id);
                            const remaining = this.schemas.filter(s => s.id !== id && (s as any)._id !== id);
                            const next = remaining[Math.min(deletedIndex, remaining.length - 1)] ?? null;
                            const nextId = next?.id || (next as any)?._id;
                            const urlTree = this.router.createUrlTree([], {
                                relativeTo: this.route,
                                queryParams: {
                                    schemaId: nextId || undefined,
                                    type: this.type || undefined,
                                    topic: this.topic || undefined,
                                    templateId: this.templateId || undefined,
                                },
                            });
                            returnUrl = location.origin + this.router.serializeUrl(urlTree);
                        }
                        const deletion = this.type === 'system'
                            ? this.schemaService.deleteSystemSchema(id)
                            : this.schemaService.delete(id, res.includeChildren);
                        deletion
                            .pipe(takeUntil(this.destroy$), finalize(() => this.isDeletingSchema = false))
                            .subscribe((result: any) => {
                                void this.router.navigate(['task', result.taskId], {
                                    queryParams: { last: btoa(returnUrl) },
                                });
                            }, (error) => this.reportError('Delete schema', error));
                    }
                });
            }, (error) => {
                this.isDeletingSchema = false;
                this.reportError('Delete schema', error);
            });
    }

    // Build $defs the same way as the old editor (SchemaHelper.findRefs + uniqueRefs),
    // then post-process to strip nested $defs from every entry and exclude the root schema
    // so it never appears in its own $defs (prevents circular dependency errors).
    private _buildRefs(schema: Schema): Record<string, any> {
        const subSchemasList = [...this._subSchemasByIri.values()];
        const rawDefs = SchemaHelper.findRefs(schema, subSchemasList);
        const result: Record<string, any> = {};
        for (const [iri, doc] of Object.entries(rawDefs)) {
            if (iri === schema.iri) { continue; }   // never put root schema in its own $defs
            const clean = { ...(doc as any) };
            delete clean.$defs;                     // strip nested $defs from each entry
            result[iri] = clean;
        }
        return result;
    }

    public onPublish(): void {
        if (this.isTemplatePreviewMode) { return; }
        if (this.type === 'tag') { this.onPublishTag(); return; }
        const id = this.selectedSchemaId;
        if (!id || !this.canPublish) { return; }
        const dialogRef = this.dialogService.open(SetVersionDialog, {
            width: '350px',
            modal: true,
            closable: false,
            data: { schema: this.selectedSchema },
        });
        if (!dialogRef) { return; }
        dialogRef.onClose.pipe(takeUntil(this.destroy$)).subscribe((version: string) => {
            if (!version) { return; }
            this.schemaService.pushPublish(id, version)
                .pipe(takeUntil(this.destroy$))
                .subscribe(result => {
                    void this.router.navigate(['task', result.taskId], {
                        queryParams: { last: btoa(location.href) },
                    });
                });
        });
    }

    public onPublishTag(): void {
        const id = this.selectedSchemaId;
        if (!id || !this.canPublish) { return; }
        this.tagsService.publishSchema(id)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => { this.schemaLoad$.next(id); },
                error: () => {},
            });
    }

    public onPublishTemplate(): void {
        if (this.isTemplatePreviewMode) { return; }
        const id = this.schemaTemplate?.id;
        if (!id || !this.canPublishTemplate) { return; }
        const dialogRef = this.dialogService.open(PublishSchemaTemplateDialog, {
            showHeader: false,
            header: 'Publish Schema Template',
            width: '640px',
            styleClass: 'guardian-dialog',
            data: {
                template: this.schemaTemplate
            },
        });
        if (!dialogRef) { return; }
        dialogRef.onClose.pipe(takeUntil(this.destroy$)).subscribe((options: { templateVersion: string } | null) => {
            if (!options) { return; }
            this.schemaTemplatesService.pushPublish(id, options)
                .pipe(takeUntil(this.destroy$))
                .subscribe(result => {
                    void this.router.navigate(['task', result.taskId], {
                        queryParams: { last: btoa(location.href) },
                    });
                });
        });
    }

    public onCreateTemplateNewVersion(): void {
        if (this.isTemplatePreviewMode) { return; }
        const id = this.schemaTemplate?.id;
        if (!id || !this.canCreateTemplateNewVersion) { return; }
        this.schemaTemplatesService.pushNewVersion(id)
            .pipe(takeUntil(this.destroy$))
            .subscribe(result => {
                void this.router.navigate(['task', result.taskId], {
                    queryParams: { last: btoa(location.href) },
                });
            });
    }

    public setPreviewPill(pill: 'submitter' | 'readonly'): void {
        this.previewPill = pill;
        this.rebuildPreview();
    }

    public setActiveTab(tab: 'builder' | 'preview'): void {
        if (this.isValidatingReferences) { return; }
        this.activeTab = tab;
        if (tab === 'preview') {
            this.previewMounted = true;
            if (this.isPreviewStale()) {
                this.rebuildPreview();
            }
            this.loadPreviewFormulas();
        }
    }

    private isPreviewStale(): boolean {
        return this.previewBuiltFor.schema !== this.currentContextSchema
            || this.previewBuiltFor.version !== this.schemaEditVersion
            || this.previewBuiltFor.path !== this.fieldFormulaPrefix.join('.');
    }

    /** the formulas of the policy, so the preview shows them like the request form */
    private loadPreviewFormulas(): void {
        if (this.activeTab !== 'preview' || !this.fieldFormulas || this.isTemplateMode) {
            return;
        }
        this.previewFormulas = this.fieldFormulas.previewTree(this.schemas);
    }

    private rebuildPreview(): void {
        const schema = this.currentContextSchema;
        this.previewBuiltFor = { schema, version: this.schemaEditVersion, path: this.fieldFormulaPrefix.join('.') };
        this.previewSchemaRef = schema;
        this.previewFormulaLinkScope = this.isDrilling && this.selectedSchema?.iri
            ? { schema: this.selectedSchema.iri, prefix: this.fieldFormulaPrefix }
            : null;
        this.previewKey++;
        if (schema) {
            this.refreshFieldPaths(schema.fields, '', `${schema.iri}/`);
        }
        if (!schema || this.previewPill === 'submitter') {
            this.previewPreset = null;
            this.previewDocument = null;
            return;
        }
        this.previewPreset = DocumentGenerator.generateDocument(schema);
        this.previewDocument = {
            type: ['VerifiableCredential'],
            credentialSubject: [{ ...this.previewPreset, type: (schema.iri || '').replace(/^#/, '') }],
        };
    }

    private refreshFieldPaths(fields: SchemaField[] | undefined, path: string, fullPath: string): void {
        for (const field of fields ?? []) {
            field.path = path + field.name;
            field.fullPath = fullPath + field.name;
            if (Array.isArray(field.fields)) {
                this.refreshFieldPaths(field.fields, `${field.path}.`, `${field.fullPath}.`);
            }
        }
    }

    public onExport(): void {
        if (this.isTemplatePreviewMode || this.isValidatingReferences || this.isExporting) { return; }
        const id = this.selectedSchema?.id || (this.selectedSchema as any)?._id;
        if (!id) { return; }
        this.isExporting = true;
        this.schemaService.exportInMessage(id)
            .pipe(takeUntil(this.destroy$), finalize(() => this.isExporting = false))
            .subscribe(schema => {
                this.dialogService.open(ExportSchemaDialog, {
                    header: 'Export Schema',
                    width: '700px',
                    styleClass: 'custom-dialog',
                    data: { schema },
                });
            }, (error) => this.reportError('Export', error));
    }

    public onExportTemplate(): void {
        if (this.isTemplatePreviewMode) { return; }
        const id = this.schemaTemplate?.id;
        if (!id || !this.canExportTemplate) { return; }
        this.schemaTemplatesService.exportInMessage(id)
            .pipe(takeUntil(this.destroy$))
            .subscribe(schemaTemplate => {
                this.dialogService.open(ExportPolicyDialog, {
                    showHeader: false,
                    header: 'Export Schema Template',
                    width: '700px',
                    styleClass: 'guardian-dialog',
                    data: {
                        schemaTemplate
                    },
                });
            }, (error) => this.reportError('Export', error));
    }

    public onSidebarScroll(event: Event): void {
        const el = event.target as HTMLElement;
        const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        if (!nearBottom || this.schemasLoadingMore || this.schemasLoading) { return; }
        if (this.schemas.length >= this.schemasTotal) { return; }
        this.schemasPage++;
        this.loadSchemas(this.topic, true);
    }

    private rankMatch(name: string, search: string): number {
        const n = name.toLowerCase();
        const s = search.toLowerCase();
        if (n === s) { return 3; }
        if (n.startsWith(s)) { return 2; }
        if (n.includes(s)) { return 1; }
        return 0;
    }

    private mergeSchemaNames(subSchemas: Schema[]): void {
        if (!subSchemas.length || !this.schemas.length) { return; }
        const nameMap = new Map<string, string>();
        for (const s of subSchemas) {
            const id = s.id || (s as any)._id;
            if (id && s.name) { nameMap.set(id, s.name); }
        }
        this.schemas = this.schemas.map(s => {
            const id = s.id || (s as any)._id;
            if (id && !s.name && nameMap.has(id)) {
                return Object.assign(Object.create(Object.getPrototypeOf(s)), s, { name: nameMap.get(id) });
            }
            return s;
        });
    }

    public ngOnDestroy(): void {
        this.clearReorder();
        this.forgetCanvasTab();
        this.forgetPlace();
        this.destroy$.next();
        this.destroy$.complete();
    }
}
