import { UntypedFormGroup, UntypedFormControl, UntypedFormArray, ValidatorFn, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { IPresetCondition, PresetPath, Schema, SchemaCondition, SchemaConditionTarget, SchemaField, SchemaHelper, SchemaPredicateComparator, SchemaRuleValidateResult, GenerateUUIDv4, formatSchemaFieldValue, isGeoCustomType, withoutSchemaTableValues } from '@guardian/interfaces';
import { fullFormats } from 'ajv-formats/dist/formats';
import moment from 'moment';
import { Subject, Subscription, takeUntil } from 'rxjs';
import { uriValidator } from 'src/app/validators/uri.validator';
import { GeoForm } from './geo-form';
import { SentinelHubForm } from './sentinel-hub-form';
import { isIndexSegment } from '../schema-form/schema-form-walk';

/**
 * Loose equality used by condition predicates: numbers, dates and trimmed strings.
 */
export function equalsLoosely(a: any, b: any): boolean {
    const an = (typeof a === 'number') ? a : (typeof a === 'string' && a.trim() !== '' && !isNaN(+a) ? +a : NaN);
    const bn = (typeof b === 'number') ? b : (typeof b === 'string' && b.trim() !== '' && !isNaN(+b) ? +b : NaN);
    if (!Number.isNaN(an) && !Number.isNaN(bn)) return an === bn;

    const ad = moment(a); const bd = moment(b);
    if (ad.isValid() && bd.isValid()) return ad.toISOString() === bd.toISOString();

    const as = (a ?? '').toString().trim();
    const bs = (b ?? '').toString().trim();
    return as === bs;
}

function isEmptyValue(value: any): boolean {
    if (value === null || value === undefined || value === '') {
        return true;
    }
    if (Array.isArray(value)) {
        return value.length === 0;
    }
    if (typeof value === 'object') {
        return Object.keys(value).length === 0;
    }
    return false;
}

export interface IFieldControl<T extends UntypedFormControl | UntypedFormGroup | UntypedFormArray> extends SchemaField {
    id: string;
    hide: boolean;
    valuesHidden?: boolean;
    field: SchemaField;
    path: string;
    fullPath: string;
    control: T;
    preset?: any;
    isPreset?: boolean;
    fileUploading?: boolean;
    enumValues?: any;
    displayRequired?: boolean;
    previewNamed?: boolean;
    readonly?: boolean;
    /** A tag shown next to the label of a field that a preset made read-only, naming where its value came from */
    readonlyTag?: string;
    list?: IFieldIndexControl<any>[];
    open: boolean;
    autocalculate: boolean;
    model: any;
    subject: Subject<void>;
    visibility: boolean;
}

export interface IArrayGroupEntry {
    owner: FieldForm;
    control: IFieldControl<any>;
}

export interface IFieldIndexControl<T extends UntypedFormControl | UntypedFormGroup> {
    id: string;
    name: string;
    preset: any,
    index: string;
    index2: string;
    control: T;
    fileUploading?: boolean;
    model: any;
    open: boolean
}

export interface IConditionControl<T extends UntypedFormControl | UntypedFormGroup | UntypedFormArray> extends IFieldControl<T> {
    conditionExpr: IConditionExpr;
    sourceCondition: SchemaCondition;
    conditionInvert: boolean;
    dependsOn: string[];
}
type IfOp = 'SINGLE' | 'AND' | 'OR';
interface IConditionPair {
    name: string;
    value: any;
    path?: string;
    comparator?: SchemaPredicateComparator;
}
interface IConditionExpr {
    op: IfOp;
    pairs: IConditionPair[];
}

interface ICrossSchemaConditionItem {
    expr: IConditionExpr;
    sourceCondition: SchemaCondition;
    conditionInvert: boolean;
    field: SchemaField;
    fieldPath: string[];
    visibilityByEntry: Map<number | null, boolean>;
}

export class FieldForm {
    public readonly form: UntypedFormGroup;
    public readonly lvl: number;

    private schema: Schema | null;
    private fields: SchemaField[] | null;
    private conditions: SchemaCondition[] | null;

    private privateFields: { [x: string]: boolean; };
    private readonlyFields: { name: string; tag?: string }[];
    private presetConditions: IPresetCondition[] | null = null;
    private presetSource: any = null;
    private readonly defaultReadOnlyControls = new WeakSet<AbstractControl>();
    private hasReadOnlyDefaultControl = false;
    private readonly presetReadOnlyControls = new WeakSet<AbstractControl>();
    private readOnlyLinkSources?: WeakMap<AbstractControl, AbstractControl>;
    private linkedControls?: WeakSet<AbstractControl>;
    private preset: any = null;
    private requiredFields: Set<string> | null = null;
    private previewPath: () => string = () => '';

    public controls: IFieldControl<any>[] | null;
    private fieldControls: IFieldControl<any>[] | null;
    private conditionControls: IConditionControl<any>[] | null;
    private crossSchemaItems: ICrossSchemaConditionItem[];
    private conditionExprBySource: Map<SchemaCondition, IConditionExpr>;
    private conditionRevealMap: Map<string, { condition: SchemaCondition, branch: 'then' | 'else' }[]>;

    private readonly conditionFields: Set<string>;
    /** Every then/else field name, including user-ordered ones that conditionFields skips. */
    private readonly conditionalNames: Set<string>;
    private readonly conditionRequiredNames = new Set<string>();
    private ownParentControlledFields: Set<string>;
    private readonly childControlledFields: Map<string, Set<string>>;
    private readonly ancestorChildPaths: Map<string, Set<string>>;
    public rootForm: FieldForm;
    public keepDefaultLabels: boolean = false;
    private editPresets: boolean = false;
    private arrayDependencies: ReturnType<typeof SchemaHelper.collectArrayDependencies> = [];
    public errorsRevealed = false;
    public showMetadata = false;
    /** Dot path of the field with the row index of every array it sits in. */
    public metadataPath(item: IFieldControl<any>): string {
        const scope = (this.previewPath() || '').split('.').filter(Boolean);
        const own = (item.path || item.name).split('.');
        const depth = scope.filter((part) => !isIndexSegment(part)).length + 1;
        const lead = own.slice(0, Math.max(0, own.length - depth));
        return [...lead, ...scope, item.name].join('.');
    }

    /** True when the field is shown or hidden by a condition of this schema. */
    public isConditional(item: IFieldControl<any>): boolean {
        return this.conditionalNames.has(item.name);
    }

    private arrayGroupCache: Map<IFieldControl<any>, IArrayGroupEntry[]> | null = null;
    /** Every array control that is a dependent in some group; built together with `arrayGroupCache`. */
    private managedSet: Set<IFieldControl<any>> | null = null;
    private fieldOrder: Map<string, number> | null = null;
    private readonly arrayDependencySources = new Map<UntypedFormArray, Subscription>();

    private readonly destroy$: Subject<boolean>;

    /**
     * Emits (on the root form) when conditions toggled and the set of rendered controls changed.
     */
    public readonly controlsChanged$ = new Subject<void>();

    /**
     * Emits (on the root form) when a Preview server answer updated the required fields in place.
     */
    public readonly requirementsChanged$ = new Subject<void>();

    private readonly validateLikeDryRun?: boolean;

    constructor(form: UntypedFormGroup, lvl: number = 0, validateLikeDryRun = false) {
        this.form = form;
        this.lvl = lvl;
        this.validateLikeDryRun = validateLikeDryRun;
        this.privateFields = {};
        this.conditionFields = new Set<string>();
        this.conditionalNames = new Set<string>();
        this.ownParentControlledFields = new Set<string>();
        this.childControlledFields = new Map<string, Set<string>>();
        this.ancestorChildPaths = new Map<string, Set<string>>();
        this.destroy$ = new Subject<boolean>();
        this.fieldControls = null;
        this.conditionControls = null;
        this.crossSchemaItems = [];
        this.conditionExprBySource = new Map<SchemaCondition, IConditionExpr>();
        this.conditionRevealMap = new Map<string, { condition: SchemaCondition, branch: 'then' | 'else' }[]>();
        this.controls = null;
        this.rootForm = this;
    }

    public destroy() {
        this.destroy$.next(true);
        this.arrayDependencySources.clear();
        this.destroy$.unsubscribe();
        this.controlsChanged$.complete();
        this.requirementsChanged$.complete();
    }

    private normalizeIfCondition(raw: any): IConditionExpr {
        const toPair = (r: any): IConditionPair => ({
            name: r?.field?.name || r?.field?.key || r?.field,
            value: r?.fieldValue,
            path: r?.fieldPath?.length > 1 ? (r.fieldPath as string[]).join('.') : undefined,
            comparator: r?.comparator,
        });
        if (raw?.OR) {
            return { op: 'OR', pairs: (raw.OR || []).map(toPair) };
        }
        if (raw?.AND) {
            return { op: 'AND', pairs: (raw.AND || []).map(toPair) };
        }
        return { op: 'SINGLE', pairs: [toPair(raw)] };
    }

    public setData(data: {
        schema?: Schema;
        fields?: SchemaField[];
        conditions?: any;
        preset?: any;
        privateFields?: { [x: string]: boolean; };
        readonlyFields?: any;
        presetConditions?: IPresetCondition[] | null;
        presetSource?: any;
        ownParentControlledFields?: Set<string>;
        requiredFields?: string[] | null;
        keepDefaultLabels?: boolean;
        editPresets?: boolean;
    }) {
        this.editPresets = data.editPresets ?? false;
        if (data.keepDefaultLabels !== undefined) {
            this.keepDefaultLabels = data.keepDefaultLabels;
        }
        if (data.privateFields) {
            this.privateFields = data.privateFields;
        }
        if (data.readonlyFields) {
            this.readonlyFields = data.readonlyFields;
        }
        if (data.presetConditions !== undefined) {
            this.presetConditions = data.presetConditions;
        }
        if (data.presetSource !== undefined) {
            this.presetSource = data.presetSource;
        }
        if (data.schema) {
            this.schema = data.schema;
            this.arrayDependencies = SchemaHelper.collectArrayDependencies(
                data.schema.document, data.schema.arrayDependencies
            );
        }
        if (data.fields) {
            this.fields = data.fields;
        }
        if (data.conditions) {
            this.conditions = data.conditions;
        }
        if (data.preset) {
            this.preset = data.preset;
        }
        if (data.requiredFields !== undefined) {
            this.requiredFields = data.requiredFields ? new Set<string>(data.requiredFields) : null;
        }
        if (data.ownParentControlledFields) {
            this.ownParentControlledFields = new Set<string>();
            this.ancestorChildPaths.clear();
            for (const path of data.ownParentControlledFields) {
                const dotIdx = path.indexOf('.');
                if (dotIdx < 0) {
                    this.ownParentControlledFields.add(path);
                } else {
                    const containerName = path.substring(0, dotIdx);
                    const remaining = path.substring(dotIdx + 1);
                    if (!this.ancestorChildPaths.has(containerName)) {
                        this.ancestorChildPaths.set(containerName, new Set<string>());
                    }
                    this.ancestorChildPaths.get(containerName)!.add(remaining);
                }
            }
        }
    }

    public build() {
        const { fields, conditions } = this.updateData();
        this.arrayGroupCache = null;
        this.managedSet = null;
        this.crossSchemaItems = [];
        this.conditionExprBySource = new Map<SchemaCondition, IConditionExpr>();
        this.conditionRevealMap = SchemaHelper.buildRevealMap(conditions || []);
        this.fieldOrder = fields ? new Map(fields.map((f, index) => [f.name, index])) : null;
        this.fieldControls = this.buildFields(fields);
        this.conditionControls = this.buildConditions(conditions);
        if (this.arrayDependencies?.length) {
            this.arrayGroupCache = null;
            this.managedSet = null;
            this.alignArrayGroups();
            this.syncArrayDependencyValues();
            this.subscribeArrayDependencyValues();
        }
        this.controls = this.rebuildControls();
        this.subscribeConditions();
    }

    private updateData(): {
        fields: SchemaField[] | undefined,
        conditions: SchemaCondition[] | undefined
    } {
        let fields: SchemaField[] | undefined = undefined;
        let conditions: SchemaCondition[] | undefined = undefined;

        if (this.schema) {
            fields = this.schema.fields;
            conditions = this.schema.conditions;
        }
        if (this.fields) {
            fields = this.fields;
        }
        if (this.conditions) {
            conditions = this.conditions;
        }

        this.conditionFields.clear();
        this.conditionalNames.clear();
        this.conditionRequiredNames.clear();
        this.childControlledFields.clear();
        if (conditions) {
            for (const condition of conditions) {
                for (const field of [...(condition.thenFields || []), ...(condition.elseFields || [])]) {
                    this.conditionalNames.add(field.name);
                    if (field.required && field.conditionUserOrdered) {
                        this.conditionRequiredNames.add(field.name);
                    }
                    if (!field.conditionUserOrdered) { this.conditionFields.add(field.name); }
                }
                const allTargets: SchemaConditionTarget[] = [
                    ...(condition.thenTargets || []),
                    ...(condition.elseTargets || []),
                ];
                for (const target of allTargets) {
                    if (!target.fieldPath || target.fieldPath.length < 2) { continue; }
                    const containerName = target.fieldPath[0];
                    const remainingPath = target.fieldPath.slice(1).join('.');
                    if (!this.childControlledFields.has(containerName)) {
                        this.childControlledFields.set(containerName, new Set<string>());
                    }
                    this.childControlledFields.get(containerName)!.add(remainingPath);
                }
            }
        }
        for (const [containerName, paths] of this.ancestorChildPaths) {
            if (!this.childControlledFields.has(containerName)) {
                this.childControlledFields.set(containerName, new Set<string>());
            }
            for (const path of paths) {
                this.childControlledFields.get(containerName)!.add(path);
            }
        }

        return { fields, conditions }
    }

    private findControl(name: string): IFieldControl<any> | undefined {
        const base = this.fieldControls?.find(control => control.name === name);
        if (base) { return base; }
        // A container may itself be condition-controlled, in which case it lives in
        // conditionControls rather than fieldControls. Cross-schema conditions that target a
        // path inside such a container must still be able to resolve it.
        return this.conditionControls?.find(control => control.name === name);
    }

    private evaluateIf(expr: IConditionExpr, entryIndex: number | null = null): boolean {
        if (!expr || !expr.pairs?.length) return false;

        const test = (p: IConditionPair) => {
            const path = p.path && entryIndex !== null
                ? this.injectEntryIndex(p.path, entryIndex)
                : p.path;
            // A comparator on a path through repeatable fields tests every entry together.
            if (p.path && p.comparator !== undefined) {
                const aggregated = SchemaHelper.resolveAggregatedConditionValues(
                    this.form.getRawValue(), p.path.split('.')
                );
                if (aggregated.crossed) {
                    return SchemaHelper.testAggregatedValues(p.comparator, aggregated, p.value, equalsLoosely);
                }
            }
            const c = path ? this.form.get(path) : this.form.controls[p.name];
            if (!c) return false;
            return SchemaHelper.testPredicateValue(p.comparator, c.value, p.value, equalsLoosely);
        };

        if (expr.op === 'SINGLE') return test(expr.pairs[0]);
        if (expr.op === 'AND') return expr.pairs.every(test);
        return expr.pairs.some(test);
    }

    /**
     * A condition is unreachable when the fields its `if` reads are not being asked: the
     * condition branch that reveals them is not the active one, so neither its `then` nor
     * its `else` fields belong in the form.
     *
     * Reachability is a property of the condition graph, not of the form: a control may be
     * missing for reasons the schema knows nothing about — a private field, a field supplied
     * by the parent, an optional sub-schema that was never instantiated — and hiding a
     * branch for those would produce a form that cannot satisfy its own schema. The
     * traversal is shared with `SchemaHelper.validateConditionFields` so the form and
     * document validation cannot disagree.
     */
    private isConditionReachable(condition: SchemaCondition, entryIndex: number | null = null): boolean {
        if (!condition) {
            return false;
        }
        return SchemaHelper.isConditionReachable(
            condition,
            this.conditionRevealMap,
            (owner: SchemaCondition) => {
                const expr = this.conditionExprBySource.get(owner);
                return expr ? this.evaluateIf(expr, entryIndex) : false;
            }
        );
    }

    private injectEntryIndex(path: string, entryIndex: number): string {
        const segments = path.split('.');
        const result: string[] = [];
        let model: FieldForm | null = this;
        for (const segment of segments) {
            result.push(segment);
            const ctrl: IFieldControl<any> | undefined = model?.findControl(segment);
            if (ctrl?.isArray && ctrl.isRef) {
                result.push(String(entryIndex));
                model = (ctrl.list?.[entryIndex]?.model as FieldForm) || null;
            } else {
                model = (ctrl?.model as FieldForm) || null;
            }
        }
        return result.join('.');
    }

    private getGroupSize(fieldPath: string[]): number | null {
        if (!fieldPath?.length) { return null; }
        let model: FieldForm = this;
        for (let i = 0; i < fieldPath.length - 1; i++) {
            const ctrl = model.findControl(fieldPath[i]);
            if (!ctrl) { return null; }
            if (ctrl.isArray && ctrl.isRef) {
                return ctrl.list?.length || 0;
            }
            const next = ctrl.model as FieldForm | null;
            if (!next) { return null; }
            model = next;
        }
        return null;
    }

    private getEntryIndexes(item: ICrossSchemaConditionItem): (number | null)[] {
        const targetSize = this.getGroupSize(item.fieldPath);
        // A row with a comparator tests the whole list of entries together, so it does not pair
        // an entry of its array with an entry of the target.
        const ifSizes = item.expr.pairs
            .filter(p => p.comparator === undefined)
            .map(p => this.getGroupSize(p.path ? p.path.split('.') : []))
            .filter((size): size is number => size !== null);
        // A condition that reads no repeatable entry (a plain field of this form) governs every
        // entry of a repeatable target alike, so it is evaluated once for all of them.
        if (!ifSizes.length) {
            return [null];
        }
        if (targetSize === null) {
            return [];
        }
        const size = Math.min(targetSize, ...ifSizes);
        return Array.from({ length: size }, (_, index) => index);
    }

    /**
     * A field the block hides by its own condition on the preset document is not built at
     * all, so it is neither shown nor required nor part of the submitted document.
     */
    private isHiddenByPreset(field: SchemaField): boolean {
        const root = this.rootForm;
        if (!root?.presetConditions?.length) {
            return false;
        }
        const path = [this.previewPath(), field.name].filter(Boolean).join('.');
        return !!PresetPath.hiddenBy(root.presetSource, root.presetConditions, path);
    }

    private buildFields(fields: SchemaField[] | undefined): IFieldControl<any>[] | null {
        if (!fields) {
            return null;
        }

        const controls: IFieldControl<any>[] = [];
        for (const field of fields) {
            if (this.privateFields[field.name] || this.conditionFields.has(field.name) || this.ownParentControlledFields.has(field.name)) {
                continue;
            }
            if (this.isHiddenByPreset(field)) {
                continue;
            }
            const item = this.createFieldControl(field, this.preset);
            controls.push(item);
        }

        for (const item of controls) {
            if (item.control) {
                // this.form.removeControl(item.name);
                this.form.addControl(item.name, item.control, { emitEvent: false });
            }
        }

        // this.form.updateValueAndValidity();
        return controls;
    }

    // A conditionUserOrdered field already has a base IFieldControl built by buildFields
    // (it's not in conditionFields, so it isn't excluded) - reuse that same object instead
    // of creating a second wrapper, so condition-driven show/hide applies in place at its
    // real position rather than via a separate control that rebuildControls would need to
    // anchor-group next to the trigger.
    private makeConditionControl(
        field: SchemaField,
        expr: IConditionExpr,
        condition: SchemaCondition,
        conditionInvert: boolean,
        deps: string[]
    ): IConditionControl<any> {
        const base = field.conditionUserOrdered
            ? this.fieldControls?.find(c => c.name === field.name)
            : null;
        const fieldControl = base ?? this.createFieldControl(field, this.preset);
        return Object.assign(fieldControl, {
            conditionExpr: expr,
            sourceCondition: condition,
            conditionInvert,
            dependsOn: deps,
            visibility: base ? fieldControl.visibility : false,
        });
    }

    private buildConditions(conditions: SchemaCondition[] | undefined): IConditionControl<any>[] | null {
        if (!conditions) return null;

        const controls: IConditionControl<any>[] = [];

        for (const condition of conditions) {
            const expr = this.normalizeIfCondition((condition as any).ifCondition);
            this.conditionExprBySource.set(condition, expr);
            const deps = Array.from(new Set(expr.pairs.map(p => p.path ? p.path.split('.')[0] : p.name).filter(Boolean)));
            for (const thenField of condition.thenFields) {
                const item = this.makeConditionControl(thenField, expr, condition, false, deps);
                controls.push(item);
            }

            for (const elseField of (condition.elseFields || [])) {
                const item = this.makeConditionControl(elseField, expr, condition, true, deps);
                controls.push(item);
            }

            const buildCrossItems = (targets: SchemaConditionTarget[] | undefined, invert: boolean) => {
                for (const target of (targets || [])) {
                    if (!target.fieldPath || target.fieldPath.length < 2) { continue; }
                    this.crossSchemaItems.push({
                        expr,
                        sourceCondition: condition,
                        conditionInvert: invert,
                        field: target.field,
                        fieldPath: target.fieldPath,
                        visibilityByEntry: new Map<number | null, boolean>(),
                    });
                }
            };
            buildCrossItems(condition.thenTargets, false);
            buildCrossItems(condition.elseTargets, true);
        }

        for (const item of controls) {
            item.visibility = this.checkConditionValue(item);
            if (!item.control) { continue; }
            if (item.visibility) {
                // No-op for a control buildFields already added, which keeps its schema position.
                this.form.addControl(item.name, item.control, { emitEvent: false });
            } else if (this.form.get(item.name) === item.control) {
                // A hidden conditionUserOrdered field reuses the control buildFields added, so it
                // must be taken out here or its validators and value would still apply.
                this.form.removeControl(item.name, { emitEvent: false });
            }
        }

        // Must be set before this loop: findControl (used by resolveChildModels below) falls back to it.
        this.conditionControls = controls;

        this.applyCrossSchemaConditions(false);

        return controls;
    }

    /**
     * A cross-schema condition may read a field that another cross-schema condition (or a
     * condition of the sub-schema it lands in) reveals. Those fields are added silently, so
     * the conditions are re-checked until no visibility changes.
     *
     * Each target takes its value from the preset of the sub-form it is added to, which is
     * the matching entry when the path runs through a list of sub-schemas.
     */
    private applyCrossSchemaConditions(force: boolean): void {
        const maxPasses = this.crossSchemaItems.length || 1;
        for (let pass = 0; pass < maxPasses; pass++) {
            const reapply = force && pass === 0;
            let changed = false;
            for (const item of this.crossSchemaItems) {
                for (const entryIndex of this.getEntryIndexes(item)) {
                    const childModels = this.resolveChildModels(item.fieldPath, entryIndex);
                    if (!childModels.length) { continue; }
                    const visible = this.checkCrossConditionValue(item, entryIndex);
                    const wasVisible = item.visibilityByEntry.get(entryIndex);
                    if (!reapply && visible === wasVisible) { continue; }
                    item.visibilityByEntry.set(entryIndex, visible);
                    changed = changed || visible !== !!wasVisible;
                    for (const childModel of childModels) {
                        if (visible) {
                            childModel.addParentControlledField(item.field, childModel.preset);
                        } else {
                            childModel.removeParentControlledField(item.field.name);
                        }
                    }
                }
            }
            if (!changed) { break; }
        }
    }

    private checkCrossConditionValue(
        item: ICrossSchemaConditionItem,
        entryIndex: number | null = null
    ): boolean {
        if (!this.isConditionReachable(item.sourceCondition, entryIndex)) {
            return false;
        }
        const ok = this.evaluateIf(item.expr, entryIndex);
        return item.conditionInvert ? !ok : ok;
    }

    public addParentControlledField(field: SchemaField, containerPreset?: any): void {
        if (!this.fieldControls) { this.fieldControls = []; }
        if (this.fieldControls.find(c => c.name === field.name)) { return; }
        const item = this.createFieldControl(field, containerPreset);
        this.insertFieldControlInOrder(item);
        if (item.control) {
            this.form.addControl(item.name, item.control, { emitEvent: false });
        }

        this.rebuildConditions(false);
        this.controls = this.rebuildControls();
        this.rootForm.controlsChanged$.next();
    }

    private insertFieldControlInOrder(item: IFieldControl<any>): void {
        this.fieldControls = this.fieldControls || [];
        const targetIdx = this.fieldOrder?.get(item.name);
        if (targetIdx === undefined) {
            this.fieldControls.push(item);
            return;
        }
        const insertBefore = this.fieldControls.findIndex(c => {
            const idx = this.fieldOrder!.get(c.name);
            return idx !== undefined && idx > targetIdx;
        });
        if (insertBefore < 0) {
            this.fieldControls.push(item);
        } else {
            this.fieldControls.splice(insertBefore, 0, item);
        }
    }

    public removeParentControlledField(fieldName: string): void {
        if (!this.fieldControls) { return; }
        const idx = this.fieldControls.findIndex(c => c.name === fieldName);
        if (idx < 0) { return; }
        const item = this.fieldControls[idx];
        this.fieldControls.splice(idx, 1);
        this.form.removeControl(item.name, { emitEvent: false });
        this.rebuildConditions(false);
        this.controls = this.rebuildControls();
        this.rootForm.controlsChanged$.next();
    }

    private rebuildCrossSchemaConditions(force: boolean = true): void {
        if (!this.crossSchemaItems.length) {
            if (force && this.rootForm.hasReadOnlyDefaultControl && this.rootForm.arrayDependencies.length) {
                this.rootForm.syncArrayDependencyValues(true);
            }
            return;
        }
        this.applyCrossSchemaConditions(force);
        if (this.rootForm.arrayDependencies?.length) {
            this.rootForm.syncArrayDependencyValues();
        }
    }

    private resolveArrayEntry(fieldPath: string[]): IArrayGroupEntry | null {
        if (!fieldPath?.length) { return null; }
        let model: FieldForm = this;
        for (let i = 0; i < fieldPath.length - 1; i++) {
            const ctrl = model.findControl(fieldPath[i]);
            const next = ctrl?.model as FieldForm | null;
            if (!next) { return null; }
            model = next;
        }
        const name = fieldPath[fieldPath.length - 1];
        const control = model.findControl(name);
        return control?.isArray ? { owner: model, control } : null;
    }

    private buildArrayGroups(): Map<IFieldControl<any>, IArrayGroupEntry[]> {
        const map = new Map<IFieldControl<any>, IArrayGroupEntry[]>();
        for (const dependency of (this.arrayDependencies || [])) {
            const source = this.resolveArrayEntry(dependency.on);
            const target = this.resolveArrayEntry(dependency.field);
            if (!source || !target || source.control === target.control) { continue; }
            const list = map.get(source.control) || [];
            if (!list.some(entry => entry.control === target.control)) { list.push(target); }
            map.set(source.control, list);
        }
        return map;
    }

    public getArrayGroups(): Map<IFieldControl<any>, IArrayGroupEntry[]> {
        if (!this.arrayGroupCache) {
            this.arrayGroupCache = this.buildArrayGroups();
            this.managedSet = new Set<IFieldControl<any>>();
            for (const dependents of this.arrayGroupCache.values()) {
                for (const entry of dependents) { this.managedSet.add(entry.control); }
            }
        }
        return this.arrayGroupCache;
    }

    public getDependentArrays(item: IFieldControl<any>): IArrayGroupEntry[] {
        return this.getArrayGroups().get(item) || [];
    }

    public isManagedArray(item: IFieldControl<any>): boolean {
        this.getArrayGroups();
        return this.managedSet!.has(item) || this.isPresetLockedArray(item);
    }

    /**
     * The entries of a list of sub-schemas come from the preset document when a readonly
     * mapping writes into them, so the user can neither add nor remove an entry.
     */
    private isPresetLockedArray(item: IFieldControl<any>): boolean {
        return !!item?.isArray && this.hasPresetReadonlyInside(item);
    }

    /**
     * A single sub-schema object can not be removed while a readonly mapping writes into it
     * (at any depth), because the removal would drop the value the preset gave.
     */
    public isPresetLockedGroup(item: IFieldControl<any>): boolean {
        return !item?.isArray && this.hasPresetReadonlyInside(item);
    }

    private hasPresetReadonlyInside(item: IFieldControl<any>): boolean {
        if (!item?.isRef || !item.path) {
            return false;
        }
        const prefix = `${item.path}.`;
        return !!this.readonlyFields?.some((mapping: any) =>
            typeof mapping.name === 'string'
            && mapping.name.startsWith(prefix)
            && PresetPath.isCompatible(mapping)
        );
    }

    /**
     * A condition whose preset field sits inside a list decides entry by entry, by the entry index.
     * Removing an entry would move the indexes of the entries after it, so such a list can only grow:
     * a new entry gets the next index and keeps its own answer.
     */
    public isRemoveLockedArray(item: IFieldControl<any>): boolean {
        if (!item?.isArray || !item.isRef || !item.path) {
            return false;
        }
        const prefix = `${item.path}.`;
        return !!this.presetConditions?.some((condition) =>
            PresetPath.isCondition(condition)
            && condition.target.startsWith(prefix)
            && PresetPath.sourceDepth(this.presetSource, condition.source) > 0
        );
    }

    private alignArrayGroups(): void {
        const groups = this.getArrayGroups();
        if (!groups.size) { return; }
        const visited = new Set<IFieldControl<any>>();
        for (const source of groups.keys()) {
            this.alignFromSource(source, visited);
        }
    }

    private alignFromSource(source: IFieldControl<any>, visited: Set<IFieldControl<any>>): void {
        if (visited.has(source)) { return; }
        visited.add(source);
        const expected = source.list?.length || 0;
        for (const entry of this.getDependentArrays(source)) {
            if (entry.control.defaultReadOnly) { continue; }
            while ((entry.control.list?.length || 0) < expected) {
                entry.owner.appendListItem(entry.control);
            }
            this.alignFromSource(entry.control, visited);
        }
    }

    private syncArrayDependencyValues(readOnlySourcesOnly = false): void {
        const pending = (this.arrayDependencies || []).filter(dependency => dependency.valueMappings?.length);
        const ordered: typeof pending = [];
        while (pending.length) {
            const next = pending.findIndex(dependency => !pending.some(other =>
                other !== dependency && other.field.join('.') === dependency.on.join('.')));
            ordered.push(...pending.splice(Math.max(next, 0), 1));
        }
        let changed = false;
        const copiedInto = new Set<FieldForm>();
        let readOnlyLinkSources: WeakMap<AbstractControl, AbstractControl> | undefined;
        const linkedControls = new WeakSet<AbstractControl>();
        for (const dependency of ordered) {
            if (!dependency.valueMappings?.length) { continue; }
            const source = this.resolveArrayEntry(dependency.on);
            const target = this.resolveArrayEntry(dependency.field);
            if (!source || !target) { continue; }
            const count = Math.min(source.control.list?.length || 0, target.control.list?.length || 0);
            for (let index = 0; index < count; index++) {
                for (const mapping of dependency.valueMappings) {
                    const sourceControl = source.control.list?.[index]?.control?.get(mapping.source.join('.'));
                    const targetControl = target.control.list?.[index]?.control?.get(mapping.target.join('.'));
                    if (!sourceControl || !targetControl || this.rootForm.defaultReadOnlyControls.has(targetControl)) { continue; }
                    linkedControls.add(targetControl);
                    const lockedSource = this.defaultReadOnlyControls.has(sourceControl)
                        ? sourceControl : readOnlyLinkSources?.get(sourceControl);
                    if (lockedSource) {
                        (readOnlyLinkSources ??= new WeakMap()).set(targetControl, lockedSource);
                    } else {
                        if (readOnlySourcesOnly) { continue; }
                        readOnlyLinkSources?.delete(targetControl);
                    }
                    const value = sourceControl.value ?? null;
                    if (targetControl.disabled && targetControl.value === value) { continue; }
                    targetControl.setValue(value, { emitEvent: false });
                    targetControl.disable({ emitEvent: false });
                    changed = true;
                    const entryModel = target.control.list?.[index]?.model;
                    if (entryModel instanceof FieldForm) { copiedInto.add(entryModel); }
                }
            }
        }
        this.readOnlyLinkSources = readOnlyLinkSources;
        this.linkedControls = linkedControls;
        // The writes above are silent, so the conditions that read a copied value are re-checked here.
        for (const model of copiedInto) { model.refreshConditions(); }
        // They are silent too, so tell the views that cache required counts.
        if (changed) { this.rootForm.controlsChanged$.next(); }
    }

    private refreshConditions(): void {
        this.rebuildConditions(false);
        for (const item of this.controls || []) {
            if (item.model instanceof FieldForm) { item.model.refreshConditions(); }
            for (const entry of item.list || []) {
                if (entry.model instanceof FieldForm) { entry.model.refreshConditions(); }
            }
        }
    }

    private subscribeArrayDependencyValues(): void {
        const sources = new Set<UntypedFormArray>();
        for (const dependency of (this.arrayDependencies || [])) {
            if (!dependency.valueMappings?.length) { continue; }
            const source = this.resolveArrayEntry(dependency.on)?.control.control;
            if (!(source instanceof UntypedFormArray)) { continue; }
            sources.add(source);
            if (this.arrayDependencySources.has(source)) { continue; }
            this.arrayDependencySources.set(source, source.valueChanges.pipe(takeUntil(this.destroy$))
                .subscribe(() => this.syncArrayDependencyValues()));
        }
        for (const [source, subscription] of this.arrayDependencySources) {
            if (!sources.has(source)) {
                subscription.unsubscribe();
                this.arrayDependencySources.delete(source);
            }
        }
    }

    private readSourceEntryValue(sourcePath: string[], titlePath: string, index: number): string | null {
        const source = this.resolveArrayEntry(sourcePath);
        const value = source?.control.list?.[index]?.control?.get(titlePath)?.value;
        return value ? String(value) : null;
    }

    public getEntryTitle(item: IFieldControl<any>, listItem: IFieldIndexControl<any>): string {
        const fallback = `${item.description} #${listItem.index2}`;
        const index = Number(listItem.index);
        for (const dependency of (this.rootForm.arrayDependencies || [])) {
            if (!dependency.title?.length) { continue; }
            const titlePath = dependency.title.join('.');
            const source = this.rootForm.resolveArrayEntry(dependency.on);
            const dependent = this.rootForm.resolveArrayEntry(dependency.field);
            if (source?.control === item) {
                const value = listItem.control?.get(titlePath)?.value;
                if (value) { return String(value); }
            }
            if (dependent?.control === item) {
                const value = this.rootForm.readSourceEntryValue(dependency.on, titlePath, index);
                if (value) { return value; }
            }
        }
        return fallback;
    }

    public getEntryTitleLabel(item: IFieldControl<any>): string | null {
        for (const dependency of (this.rootForm.arrayDependencies || [])) {
            if (!dependency.title?.length) { continue; }
            const source = this.rootForm.resolveArrayEntry(dependency.on);
            const dependent = this.rootForm.resolveArrayEntry(dependency.field);
            if (source?.control !== item && dependent?.control !== item) { continue; }
            const titlePath = dependency.title.join('.');
            const field = source?.control.fields?.find(entry => entry.name === titlePath);
            if (field?.description) { return field.description; }
        }
        return null;
    }

    private isGroupArray(item: IFieldControl<any>): boolean {
        const groups = this.rootForm.getArrayGroups();
        if (groups.has(item)) { return true; }
        for (const dependents of groups.values()) {
            if (dependents.some(entry => entry.control === item)) { return true; }
        }
        return false;
    }

    private resolveChildModels(fieldPath: string[], entryIndex: number | null = null): FieldForm[] {
        if (!fieldPath || fieldPath.length < 2) { return []; }
        let models: FieldForm[] = [this];
        for (let i = 0; i < fieldPath.length - 1; i++) {
            const name = fieldPath[i];
            const next: FieldForm[] = [];
            for (const model of models) {
                const ctrl = model.findControl(name);
                if (ctrl?.isArray && ctrl.isRef) {
                    if (entryIndex !== null && model.isGroupArray(ctrl)) {
                        const entry = ctrl.list?.[entryIndex]?.model as FieldForm | undefined;
                        if (entry) { next.push(entry); }
                    } else {
                        for (const listItem of (ctrl.list || [])) {
                            const entry = listItem.model as FieldForm | undefined;
                            if (entry) { next.push(entry); }
                        }
                    }
                } else {
                    const entry = ctrl?.model as FieldForm | undefined;
                    if (entry) { next.push(entry); }
                }
            }
            if (!next.length) { return []; }
            models = next;
        }
        return models;
    }

    private getMergedChildPaths(fieldName: string): Set<string> | undefined {
        const own = this.childControlledFields.get(fieldName);
        if (!own?.size) { return undefined; }
        return own;
    }

    private subscribeConditions() {
        this.form.valueChanges
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
                this.rebuildConditions(false);
            })
    }

    /**
     * The field a condition control is anchored to: its last-declared dependency, so a
     * condition reading several fields renders after all of them. Anchors on declaration
     * order rather than visibility — the template already filters on `visibility`, and an
     * `else` field is visible precisely when the field its condition reads is hidden.
     */
    private getAnchorName(cc: IConditionControl<any>, declOrder: Map<string, number>): string | null {
        if (!cc.dependsOn?.length) {
            return null;
        }
        let anchor: string | null = null;
        let anchorIdx = -1;
        for (const name of cc.dependsOn) {
            const idx = declOrder.get(name);
            if (idx !== undefined && idx > anchorIdx) {
                anchorIdx = idx;
                anchor = name;
            }
        }
        return anchor;
    }

    private rebuildControls(): IFieldControl<any>[] {
        const baseControls: IFieldControl<any>[] = [];

        if (this.fieldControls) {
            for (const base of this.fieldControls) {
                base.visibility = this.ifFieldVisible(base);
                if (!baseControls.includes(base)) {
                    baseControls.push(base);
                }
            }
        }

        if (!this.conditionControls?.length) {
            return baseControls;
        }

        for (const cc of this.conditionControls) {
            cc.visibility = this.checkConditionValue(cc);
        }

        const declOrder = new Map<string, number>();
        const declared: IFieldControl<any>[] = [...baseControls, ...this.conditionControls];
        for (let i = 0; i < declared.length; i++) {
            declOrder.set(declared[i].name, i);
        }

        // Group the revealed fields under the field their condition reads, keeping
        // the order in which the conditions (and the fields inside them) were declared.
        // A conditionUserOrdered field is skipped here: it's already in baseControls at
        // its real schema position, so anchor-grouping it too would render it twice.
        const childrenByAnchor = new Map<string, IConditionControl<any>[]>();
        for (const cc of this.conditionControls) {
            if (cc.conditionUserOrdered) { continue; }
            const anchor = this.getAnchorName(cc, declOrder);
            if (anchor === null) {
                continue;
            }
            const siblings = childrenByAnchor.get(anchor);
            if (siblings) {
                siblings.push(cc);
            } else {
                childrenByAnchor.set(anchor, [cc]);
            }
        }

        // Emit each field's own reveal-subtree breadth first, so the whole group of
        // fields one condition reveals stays together before descending into a condition
        // nested on one of them. The outer loop still visits roots in declaration order,
        // so unrelated fields are unaffected by a sibling's reveal chain.
        const result: IFieldControl<any>[] = [];
        const emitted = new Set<IConditionControl<any>>();
        for (const cc of this.conditionControls) {
            if (cc.conditionUserOrdered) { emitted.add(cc); }
        }
        const emitSubtree = (root: IFieldControl<any>) => {
            const queue: IFieldControl<any>[] = [root];
            while (queue.length) {
                const ctrl = queue.shift() as IFieldControl<any>;
                result.push(ctrl);
                const children = childrenByAnchor.get(ctrl.name);
                if (!children) {
                    continue;
                }
                for (const child of children) {
                    if (emitted.has(child)) {
                        continue;
                    }
                    emitted.add(child);
                    queue.push(child);
                }
            }
        };

        for (const base of baseControls) {
            emitSubtree(base);
        }

        // Anything still unplaced reads a field that is not part of this form (or forms
        // a cycle); keep it at the end rather than dropping it from the form.
        for (const cc of this.conditionControls) {
            if (!emitted.has(cc)) {
                emitted.add(cc);
                emitSubtree(cc);
            }
        }

        return result;
    }

    private rebuildConditions(force: boolean = true) {
        if (!this.conditionControls) return;

        let anyChanged = false;
        const MAX = this.conditionControls.length || 1;

        for (let pass = 0; pass < MAX; pass++) {
            let passChanged = false;

            for (const item of this.conditionControls) {
                const visibility = this.checkConditionValue(item);
                const wasVisible = !!item.visibility;

                if (force || visibility !== wasVisible) {
                    item.visibility = visibility;
                    this.form.removeControl(item.name, { emitEvent: false });
                    if (item.control && item.visibility) {
                        this.form.addControl(item.name, item.control, { emitEvent: false });
                    }
                    passChanged = true;
                }
            }

            anyChanged = anyChanged || passChanged;
            if (!passChanged) break;
        }

        this.rebuildCrossSchemaConditions(force);

        if (anyChanged) {
            this.controls = this.rebuildControls();
            this.form.updateValueAndValidity({ emitEvent: false });
            this.rootForm.controlsChanged$.next();
        }
    }

    private buildSubSchemas1() {
        if (this.controls) {
            for (const control of this.controls) {
                if (this.ifSubSchema(control) && control.control) {
                    control.model = this.createSubForm(
                        control.customType,
                        control.control,
                        control.preset,
                        control.fields,
                        control.conditions,
                        control.name,
                    )
                }
                if (this.ifSubSchemaArray(control) && control.list) {
                    for (const listItem of control.list) {
                        listItem.model = this.createSubForm(
                            control.customType,
                            listItem.control,
                            listItem.preset,
                            control.fields,
                            control.conditions,
                            control.name,
                            () => Number(listItem.index),
                        )
                    }
                }
            }
        }
    }

    private createSubForm(
        type: string,
        control: any,
        preset: any,
        fields: any,
        conditions: any,
        fieldName?: string,
        rowIndex?: () => number,
    ) {
        if (type === 'geo') {
            const form = new GeoForm(control);
            form.setData({
                preset,
            });
            form.build();
            return form;
        } else if (type === 'sentinel') {
            const form = new SentinelHubForm(control);
            form.setData({
                preset,
            });
            form.build();
            return form;
        } else {
            const ownParentControlledFields = fieldName
                ? this.getMergedChildPaths(fieldName)
                : undefined;
            const form = new FieldForm(control, this.lvl + 1, this.validateLikeDryRun);
            form.rootForm = this.rootForm;
            form.previewPath = () => [this.previewPath(), fieldName, rowIndex?.()]
                .filter((part) => part !== undefined && part !== '').join('.');
            form.setData({
                fields,
                conditions,
                preset,
                privateFields: this.privateFields,
                // Only nested (dotted) readonly paths go down: a plain name keeps matching root fields only
                readonlyFields: this.readonlyFields?.filter((item) => item.name?.includes('.')),
                ownParentControlledFields,
            });
            form.build();
            return form;
        }
    }

    private checkConditionValue(item: IConditionControl<any>): boolean {
        if (!this.isConditionReachable(item.sourceCondition)) {
            return false;
        }
        const ok = this.evaluateIf(item.conditionExpr);
        return item.conditionInvert ? !ok : ok;
    }

    private ifSubSchema(item: IFieldControl<any>): boolean {
        return !item.isArray && item.isRef;
    }

    private ifSubSchemaArray(item: IFieldControl<any>): boolean {
        return item.isArray && item.isRef;
    }

    private ifFieldVisible(item: IFieldControl<any>): boolean {
        return !item.hide && !item.hidden && !item.autocalculate;
    }

    private getComment(field: SchemaField) {
        try {
            if (typeof field.comment === 'string') {
                const comment = JSON.parse(field.comment);
                return comment;
            }
        } catch (error) {
            return null;
        }
        return null;
    }

    private createControl(item: IFieldControl<any>, preset: any): UntypedFormControl | UntypedFormGroup | UntypedFormArray {
        const validators = this.getValidators(item);
        const value = (preset === null || preset === undefined)
            ? (isGeoCustomType(item.customType || '') ? null : undefined)
            : preset;
        const control = new UntypedFormControl(value, validators);
        if (value !== undefined && value !== null) {
            control.markAsDirty();
        }
        return control;
    }

    private getValidators(item: any): ValidatorFn[] {
        const validators = [];

        if (item.required) {
            validators.push(Validators.required);
        }

        // dryRun
        validators.push(({ value }: any) => {
            const errors = this.validateMaybeIpfs(`${value}`, this.isIPFS(item.pattern));

            if (errors) {
                return {
                    [item.id]: errors,
                }
            }

            return null;
        })

        if (item.pattern) {
            validators.push(Validators.pattern(new RegExp(item.pattern)));
        }

        if (item.format === 'email') {
            validators.push(Validators.pattern(fullFormats.email as RegExp));
        }

        if (item.type === 'number') {
            validators.push(this.isNumberOrEmptyValidator());
        }

        if (item.format === 'duration') {
            validators.push(Validators.pattern(fullFormats.duration as RegExp));
        }

        if (item.type === 'integer') {
            validators.push(this.isNumberOrEmptyValidator());
        }

        if (item.format === 'url') {
            validators.push(Validators.pattern(fullFormats.url as RegExp));
        }

        if (item.format === 'uri') {
            validators.push(uriValidator());
        }

        return validators;
    }

    private isIPFS(pattern: string): boolean {
        return pattern === '^((https):\/\/)?ipfs.io\/ipfs\/.+'
            || pattern === '^ipfs:\/\/.+';
    }

    private validateMaybeIpfs(
        input: string,
        forceIpfs: boolean = false
    ): string | null {
        const value = (input ?? '').trim();
        if (!value) {
            return null;
        }

        const ipfsLike = forceIpfs || this.looksLikeIpfs(value);
        if (!ipfsLike) {
            return null;
        }

        const cid = this.extractCid(value);
        if (!cid) {
            return 'Invalid IPFS link: CID not found';
        }

        if (!this.validateLikeDryRun && !this.isLikelyCid(cid)) {
            return 'Invalid IPFS CID/URL';
        }

        return null;
    }

    private looksLikeIpfs(s: string): boolean {
        if (s.startsWith('ipfs://')) return true;
        if (/\/ipfs\/[^/?#]+/i.test(s)) return true;
        return this.isLikelyCid(s);
    }

    private extractCid(s: string): string | null {
        if (s.startsWith('ipfs://')) {
            const after = s.slice('ipfs://'.length);
            const cid = after.split(/[/?#]/, 1)[0];
            return cid || null;
        }
        const m = /\/ipfs\/([^/?#]+)/i.exec(s);
        if (m?.[1]) return m[1];

        return s;
    }

    private isLikelyCid(s: string): boolean {
        return this.isCidV0(s) || this.isCidV1Base32Lower(s) || this.isCidV1Base32Upper(s) || this.isCidV1Base36Lower(s);
    }

    /** CIDv0 */
    private isCidV0(s: string): boolean {
        const base58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
        return s.length === 46 && s.startsWith('Qm') && base58.test(s);
    }

    /** CIDv1 (base32 lower) */
    private isCidV1Base32Lower(s: string): boolean {
        return /^b[a-z2-7]{30,}$/.test(s);
    }

    /** CIDv1 (base32 upper) */
    private isCidV1Base32Upper(s: string): boolean {
        return /^B[A-Z2-7]{30,}$/.test(s);
    }

    /** CIDv1 (base36 lower) */
    private isCidV1Base36Lower(s: string): boolean {
        return /^k[0-9a-z]{30,}$/.test(s);
    }

    private isNumberOrEmptyValidator(): ValidatorFn {
        return (control: AbstractControl): ValidationErrors | null => {
            const value = control.value;
            if (!value || typeof (value) === 'number') {
                return null;
            }
            return {
                isNotNumber: {
                    valid: false
                }
            };
        };
    }

    /**
     * True if a preset condition that targets this field asks for it to be filled while it is shown.
     * A hidden field is not built at all, so this only matters for the shown ones.
     */
    private isRequiredByPreset(field: SchemaField, parentPath: string = this.previewPath()): boolean {
        const conditions = this.rootForm?.presetConditions;
        if (!conditions?.length) {
            return false;
        }
        const { name } = PresetPath.splitIndexes([parentPath, field.name].filter(Boolean).join('.'));
        return conditions.some((item) => item.required && item.target === name && PresetPath.isCondition(item));
    }

    private isSchemaRequired(field: SchemaField): boolean {
        return !!field.required || (!!field.conditionUserOrdered && this.conditionRequiredNames.has(field.name));
    }

    private isFieldRequired(field: SchemaField, parentPath: string = this.previewPath()): boolean {
        const requiredFields = this.rootForm.requiredFields;
        if (!requiredFields) {
            return this.isSchemaRequired(field) || this.isRequiredByPreset(field, parentPath);
        }
        if (field.hidden || field.autocalculate) {
            return false;
        }
        if (this.isRequiredByPreset(field, parentPath)) {
            return true;
        }
        const path = parentPath ? `${parentPath}.${field.name}` : field.name;
        if (requiredFields.has(path) || requiredFields.has(field.path || field.name)) {
            return true;
        }
        const prefix = `${path}.`;
        for (const requiredPath of requiredFields) {
            if (requiredPath.startsWith(prefix)) {
                if (!field.fields?.length) {
                    return true;
                }
                const tail = requiredPath.slice(prefix.length).split('.');
                let start = 0;
                while (isIndexSegment(tail[start] || '')) {
                    start++;
                }
                const childPrefix = [path, ...tail.slice(0, start)].join('.');
                if (field.fields.some(child => child.name === tail[start] && this.isFieldRequired(child, childPrefix))) {
                    return true;
                }
            }
        }
        return false;
    }

    private isPreviewNamed(field: SchemaField): boolean | undefined {
        const requiredFields = this.rootForm.requiredFields;
        if (!requiredFields) {
            return undefined;
        }
        const parentPath = this.previewPath();
        const path = parentPath ? `${parentPath}.${field.name}` : field.name;
        return requiredFields.has(path) || requiredFields.has(field.path || field.name);
    }

    public hasOnlyReadOnlyDefaults(control: AbstractControl, includeLinkedFields = false, anyLinkSource = false): boolean {
        if (!control.disabled) { return false; }
        const root = this.rootForm;
        const linkedFields = includeLinkedFields ? root.readOnlyLinkSources : undefined;
        const defaults = linkedFields ? new Set<AbstractControl>() : undefined;
        const sources = linkedFields ? new Set<AbstractControl>() : undefined;
        let found = false;
        const visit = (child: AbstractControl): boolean => {
            if (includeLinkedFields && root.presetReadOnlyControls.has(child)) {
                return false;
            }
            if (root.defaultReadOnlyControls.has(child)) {
                found = true;
                defaults?.add(child);
                return child.disabled;
            }
            if (anyLinkSource && root.linkedControls?.has(child)) {
                return child.disabled;
            }
            const source = linkedFields?.get(child);
            if (source) {
                sources?.add(source);
                return child.disabled;
            }
            if (child instanceof UntypedFormGroup || child instanceof UntypedFormArray) {
                return Object.values(child.controls).every(visit);
            }
            return false;
        };
        return visit(control) && found && (!sources || [...sources].every(source => defaults?.has(source)));
    }

    private createFieldControl(field: SchemaField, preset?: any): IFieldControl<any> {
        const comment = this.getComment(field);
        const defaultReadOnly = !this.rootForm.editPresets && SchemaHelper.isDefaultReadOnly(field);
        const item: IFieldControl<any> = {
            ...field,
            default: withoutSchemaTableValues(field, field.default),
            suggest: withoutSchemaTableValues(field, field.suggest),
            examples: field.examples?.map((example) => withoutSchemaTableValues(field, example)),
            defaultReadOnly,
            hide: false,
            autocalculate: !!comment?.autocalculate,
            advisoryText: SchemaHelper.supportsAdvisoryText(field) && !comment?.autocalculate
                ? field.advisoryText?.trim() || undefined : undefined,
            id: GenerateUUIDv4(),
            field,
            path: field.path || '',
            fullPath: field.fullPath || '',
            control: null,
            open: this.lvl === 0,
            subject: new Subject(),
            visibility: true,
            model: null
        };
        item.valuesHidden = this.rootForm.editPresets && field.customType === 'table';
        item.hidden = item.hidden || item.valuesHidden;
        item.visibility = !item.hide && !item.hidden && !item.autocalculate;
        item.required = this.isFieldRequired(field);
        if (field.isArray) {
            item.previewNamed = this.isPreviewNamed(field);
        }
        item.preset = defaultReadOnly
            ? structuredClone(field.isArray && !Array.isArray(field.default) ? [field.default] : field.default)
            : item.default;
        if (preset && !defaultReadOnly) {
            item.isPreset = !this.rootForm.keepDefaultLabels;
            item.preset = preset[field.name];
        }

        // ifSimpleField
        if (!field.isArray && !field.isRef) {
            item.fileUploading = false;
            item.control = this.createControl(item, item.preset);
            if (field.remoteLink) {
                item.fileUploading = true;
            }
            if (field.enum) {
                item.enumValues = field.enum;
            }
            if (item.required && field.enum?.length === 1 && isEmptyValue(item.control.value)) {
                item.control.setValue(field.enum[0]);
            }
            this.postFormat(item, item.control);
            item.model = null;
        }

        // ifSubSchema
        if (!field.isArray && field.isRef) {
            item.fields = field.fields;
            item.displayRequired = item.fields?.some((refField: any) => this.isFieldRequired(refField));
            if (this.isSchemaRequired(field) || this.isRequiredByPreset(field) || item.preset) {
                item.control = this.createSubSchemaControl(item);
                item.model = this.createSubForm(
                    item.customType,
                    item.control,
                    item.preset,
                    item.fields,
                    item.conditions,
                    field.name,
                )
            }
        }

        // ifSimpleArray
        if (field.isArray && !field.isRef) {
            item.control = this.createArrayControl();
            item.list = [];
            if (field.remoteLink) {
                item.fileUploading = true;
            }
            if (field.enum) {
                item.enumValues = field.enum;
            }
            if (item.preset && item.preset.length) {
                for (let index = 0; index < item.preset.length; index++) {
                    const preset = item.preset[index];
                    const listItem = this.createListControl(item, preset);
                    item.list.push(listItem);
                    item.control.push(listItem.control, { emitEvent: false, onlySelf: true });
                }
                // this.form.updateValueAndValidity();
            } else if (this.isSchemaRequired(field) || this.isRequiredByPreset(field)) {
                const listItem = this.createListControl(item);
                item.list.push(listItem);
                item.control.push(listItem.control, { emitEvent: false, onlySelf: true });

                // this.form.updateValueAndValidity();
            }
            item.model = null;
        }

        // ifSubSchemaArray
        if (field.isArray && field.isRef) {
            item.control = this.createArrayControl();
            item.list = [];
            item.fields = field.fields;
            if (item.preset && item.preset.length) {
                for (let index = 0; index < item.preset.length; index++) {
                    const preset = item.preset[index];
                    const listItem = this.createListControl(item, preset); //todo
                    item.list.push(listItem);
                    item.control.push(listItem.control, { emitEvent: false, onlySelf: true });
                }
                // this.form.updateValueAndValidity();
            } else if (this.isSchemaRequired(field) || this.isRequiredByPreset(field)) {
                const listItem = this.createListControl(item); //todo
                item.list.push(listItem);
                item.control.push(listItem.control, { emitEvent: false, onlySelf: true });

                // this.form.updateValueAndValidity();
            }
            item.model = null;
        }

        const readonlyPreset = this.readonlyFields?.find((readonlyItem) =>
            readonlyItem.name === field.name || (field.path && readonlyItem.name === field.path)
        );
        if (defaultReadOnly) {
            if (item.control) {
                this.rootForm.defaultReadOnlyControls.add(item.control);
                this.rootForm.hasReadOnlyDefaultControl = true;
            }
            item.readonly = true;
            item.control?.disable({ emitEvent: false });
        } else if (readonlyPreset) {
            item.readonly = true;
            item.readonlyTag = readonlyPreset.tag;
            if (item.control) { this.rootForm.presetReadOnlyControls.add(item.control); }
            setTimeout(() => {
                item.control?.disable();
                item.control?.disable();
            });
        }
        return item;
    }

    private createListControl(item: IFieldControl<any>, preset?: any): IFieldIndexControl<any> {
        const count = item.list?.length || 0;
        const listItem: IFieldIndexControl<any> = {
            id: GenerateUUIDv4(),
            name: item.name,
            preset: preset,
            index: String(count),
            index2: String(count + 1),
            control: null,
            open: this.lvl === 0,
            model: null,
        };
        if (item.isRef) {
            // ifSubSchemaArray
            listItem.control = this.createSubSchemaControl(item);
            listItem.model = this.createSubForm(
                item.customType,
                listItem.control,
                listItem.preset,
                item.fields,
                item.conditions,
                item.name,
                () => Number(listItem.index),
            )
        } else {
            // ifSimpleArray
            listItem.fileUploading = false;
            listItem.control = this.createControl(item, preset);
            listItem.model = null;
            this.postFormat(item, listItem.control);
        }

        return listItem;
    }

    private postFormat(item: SchemaField, control: UntypedFormControl): void {
        const { type, format, pattern, customType } = item;
        const field = { type, format, pattern, customType };
        control.valueChanges
            .pipe(takeUntil(this.destroy$))
            .subscribe((value: unknown) => {
                const formatted = formatSchemaFieldValue(field, value);
                if (!formatted) {
                    return;
                }
                control.setValue(formatted.value, {
                    emitEvent: false,
                    emitModelToViewChange: false
                });
            });
    }

    private createArrayControl(): UntypedFormArray {
        return new UntypedFormArray([]);
    }

    private createSubSchemaControl(item: IFieldControl<any>): UntypedFormControl | UntypedFormGroup | UntypedFormArray {
        if (item.customType === 'geo') {
            return new UntypedFormControl({});
        } else {
            return new UntypedFormGroup({});
        }
    }

    public updateValueAndValidity() {
        this.form.updateValueAndValidity();
    }

    public addGroup(item: IFieldControl<any>) {
        item.control = this.createSubSchemaControl(item);
        item.model = this.createSubForm(
            item.customType,
            item.control,
            item.preset,
            item.fields,
            item.conditions,
            item.name,
        )
        this.form.addControl(item.name, item.control);
        if (this.rootForm.arrayDependencies?.length) {
            this.rootForm.arrayGroupCache = null;
            this.rootForm.managedSet = null;
            this.rootForm.alignArrayGroups();
        }
        this.rebuildCrossSchemaConditions(true);
        if (this.rootForm !== this) {
            this.rootForm.rebuildCrossSchemaConditions(true);
        }
        if (this.rootForm.arrayDependencies?.length) {
            this.rootForm.subscribeArrayDependencyValues();
            this.rootForm.syncArrayDependencyValues();
        }
    }

    private appendListItem(item: IFieldControl<any>): void {
        const listItem = this.createListControl(item);
        if (item.list) {
            item.list.push(listItem);
            for (let index = 0; index < item.list.length; index++) {
                const element = item.list[index];
                element.index = String(index);
                element.index2 = String(index + 1);
            }
        }
        if (item.control) {
            item.control.push(listItem.control);
        }
    }

    public addItem(item: IFieldControl<UntypedFormArray>, visited?: Set<IFieldControl<any>>) {
        if (item.defaultReadOnly) { return; }
        this.appendListItem(item);
        const seen = visited || new Set<IFieldControl<any>>();
        seen.add(item);
        for (const entry of this.rootForm.getDependentArrays(item)) {
            if (seen.has(entry.control)) { continue; }
            entry.owner.addItem(entry.control, seen);
        }
        if (!visited) {
            this.rootForm.rebuildCrossSchemaConditions(true);
        }
    }

    public removeGroup(item: IFieldControl<any>) {
        if (item.defaultReadOnly) { return; }
        item.control = null;
        item.model?.destroy();
        this.form.removeControl(item.name);
        this.rootForm.arrayGroupCache = null;
        this.rootForm.subscribeArrayDependencyValues();
    }

    public hasSameRequiredFields(paths: string[] | null): boolean {
        const current = this.rootForm.requiredFields;
        if (!current || !paths) {
            return !current && !paths;
        }
        const next = new Set(paths);
        return current.size === next.size && [...next].every((path) => current.has(path));
    }

    public updatePreviewRequiredFields(paths: string[]): boolean {
        if (!this.rootForm.requiredFields) {
            return false;
        }
        this.rootForm.requiredFields = new Set(paths);
        this.rootForm.refreshPreviewRequirements();
        this.rootForm.requirementsChanged$.next();
        return true;
    }

    public previewRequiredPaths(): string[] | null {
        const requiredFields = this.rootForm.requiredFields;
        if (!requiredFields) {
            return null;
        }
        const prefix = this.previewPath();
        if (!prefix) {
            return [...requiredFields];
        }
        return [...requiredFields]
            .filter(path => path.startsWith(`${prefix}.`))
            .map(path => path.slice(prefix.length + 1));
    }

    private refreshPreviewRequirements(): void {
        if (!this.rootForm.requiredFields) {
            return;
        }
        for (const item of this.controls || []) {
            item.required = this.isFieldRequired(item.field);
            if (item.isRef && !item.isArray) {
                item.displayRequired = item.fields?.some(field => this.isFieldRequired(field));
            }
            if (!item.isRef && !item.isArray && item.control) {
                item.control.setValidators(this.getValidators(item));
                item.control.updateValueAndValidity({ emitEvent: false, onlySelf: true });
            }
            if (item.model instanceof FieldForm) {
                item.model.refreshPreviewRequirements();
            }
            for (const entry of item.list || []) {
                if (entry.model instanceof FieldForm) {
                    entry.model.refreshPreviewRequirements();
                } else if (!item.isRef) {
                    entry.control.setValidators(this.getValidators(item));
                    entry.control.updateValueAndValidity({ emitEvent: false, onlySelf: true });
                }
            }
            if (item.isArray) {
                item.previewNamed = this.isPreviewNamed(item.field);
                item.control?.updateValueAndValidity({ emitEvent: false, onlySelf: true });
            }
        }
        this.form.updateValueAndValidity({ emitEvent: false, onlySelf: true });
    }

    public removeItem(
        item: IFieldControl<any>,
        listItem: IFieldIndexControl<any>,
        visited?: Set<IFieldControl<any>>
    ) {
        if (item.defaultReadOnly) { return; }
        if (item.list) {
            listItem.model?.destroy?.();
            const index = item.list.indexOf(listItem);
            if (this.rootForm.requiredFields) {
                const prefix = [this.previewPath(), item.name].filter(Boolean).join('.') + '.';
                this.rootForm.requiredFields = new Set([...this.rootForm.requiredFields].flatMap((path) => {
                    if (!path.startsWith(prefix)) {
                        return [path];
                    }
                    const tail = path.slice(prefix.length).split('.');
                    if (!isIndexSegment(tail[0])) {
                        return [path];
                    }
                    const row = Number(tail[0]);
                    if (row === index) {
                        return [];
                    }
                    if (row > index) {
                        tail[0] = String(row - 1);
                    }
                    return [prefix + tail.join('.')];
                }));
            }
            item.control.removeAt(index);
            item.list.splice(index, 1);
            for (let index = 0; index < item.list.length; index++) {
                const element = item.list[index];
                element.index = String(index);
                element.index2 = String(index + 1);
            }
            const seen = visited || new Set<IFieldControl<any>>();
            seen.add(item);
            for (const entry of this.rootForm.getDependentArrays(item)) {
                if (seen.has(entry.control)) { continue; }
                const linked = entry.control.list?.[index];
                if (linked) {
                    entry.owner.removeItem(entry.control, linked, seen);
                }
            }
            if (!visited) {
                this.rootForm.rebuildCrossSchemaConditions(true);
                if (this.rootForm.requiredFields) {
                    this.rootForm.refreshPreviewRequirements();
                }
            }
        }
    }

    public patchSuggestValue(item: IFieldControl<any>) {
        if (item.defaultReadOnly) { return; }
        const suggest = item.suggest;
        if (item.isRef) {
            const newItem = this.createFieldControl(item.field, {
                [item.field.name]: suggest,
            });
            this.form.removeControl(item.field.name);
            this.form.addControl(item.field.name, newItem.control);
            if (this.fieldControls) {
                this.fieldControls = this.fieldControls.map(field => field === item ? newItem : field);
            }

            this.controls = this.rebuildControls();
            this.form.updateValueAndValidity({ emitEvent: true });

            newItem.control?.markAsDirty();
            return;
        }
        if (item.isArray) {
            (item.control as UntypedFormArray)?.clear();
            item.list = [];
            let count = suggest.length;
            while (count-- > 0) {
                const control = this.createListControl(item, Array.isArray(suggest) ? suggest[count] : undefined);
                item.list.push(control);
                (item.control as UntypedFormArray).push(control.control);
            }
        }
        item.control?.patchValue(suggest);
        item.control?.markAsDirty();
        item.subject.next();
    }
}
