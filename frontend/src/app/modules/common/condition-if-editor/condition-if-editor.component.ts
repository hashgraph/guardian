import { Component, DoCheck, EventEmitter, Input, Output } from '@angular/core';
import { SchemaField } from '@guardian/interfaces';
import { updateOverflowTitle } from 'src/app/utils/overflow-title';

export interface ConditionFieldOption {
    pathStr: string;
    label: string;
    /** Full path label (parent schemas › field); shown as tooltip and searched by the filter. */
    fullLabel?: string;
}

/**
 * How a condition row relates to repeatable fields, supplied by the host that knows the
 * schema: whether the row's path runs through repeatable fields, and whether a repeatable
 * link ties them to the condition's targets (then it is decided entry by entry).
 */
export interface ConditionRowArrayContext {
    crossesArray: boolean;
    linked: boolean;
}

export interface ConditionFieldGroup {
    label: string;
    /** Schema name of the group header; `label` is used when absent. */
    name?: string;
    parents?: string;
    items: ConditionFieldOption[];
}

/**
 * Editor of an IF condition (single predicate, IF ALL or IF ANY).
 * Shared by the schema designer and the formulas editor. The condition object is edited
 * in place and `ifConditionChange` is emitted after every change.
 */
@Component({
    selector: 'app-condition-if-editor',
    templateUrl: './condition-if-editor.component.html',
    styleUrls: ['./condition-if-editor.component.scss'],
    standalone: false
})
export class ConditionIfEditorComponent implements DoCheck {
    @Input() ifCondition: any;
    @Input() fieldGroups: ConditionFieldGroup[] = [];
    @Input() resolveField!: (pathStr: string) => SchemaField | null;
    @Input() resolveFieldPath?: (row: any) => string;
    @Input() firstEntry?: () => { field: SchemaField; fieldPath: string[] } | null;
    @Input() arrayContext?: (row: any) => ConditionRowArrayContext;
    @Input() disabled = false;
    @Input() fieldPanelStyleClass = 'guardian-dropdown-panel width-825 sc-cond-panel';

    @Output() ifConditionChange = new EventEmitter<any>();

    public updateOverflowTitle(event: MouseEvent, text: string): void {
        updateOverflowTitle(event, text);
    }

    private emitChange(): void {
        this.ifConditionChange.emit(this.ifCondition);
    }

    public getRowFieldPath(row: any): string {
        if (this.resolveFieldPath) {
            return this.resolveFieldPath(row);
        }
        return row?.fieldPath?.length ? row.fieldPath.join('.') : (row?.field?.name ?? '');
    }

    public getIfOperator(): 'SINGLE' | 'AND' | 'OR' {
        const ic = this.ifCondition as any;
        if (!ic) { return 'SINGLE'; }
        if ('AND' in ic) { return 'AND'; }
        if ('OR' in ic) { return 'OR'; }
        return 'SINGLE';
    }

    public getIfRows(): any[] {
        const ic = this.ifCondition as any;
        if (!ic) { return [{ field: null, fieldValue: '' }]; }
        if ('AND' in ic) { return ic.AND || []; }
        if ('OR' in ic) { return ic.OR || []; }
        return [ic];
    }

    public setConditionOperator(op: 'SINGLE' | 'AND' | 'OR'): void {
        if (this.disabled) { return; }
        const rows = this.getIfRows();
        const firstEntry = this.firstEntry?.() ?? null;
        // getIfRows returns a placeholder row for a null ifCondition, so an existing row is
        // only usable when it actually carries a field; otherwise fall back to the first entry.
        const existing = rows[0]?.field ? rows[0] : null;
        const first = existing ?? this.withDefaultComparator({
            field: firstEntry?.field,
            fieldValue: '',
            ...(firstEntry && firstEntry.fieldPath.length > 1 ? { fieldPath: firstEntry.fieldPath } : {}),
        } as any);
        const predicate = {
            field: first.field,
            fieldValue: first.fieldValue,
            ...(Array.isArray(first.fieldPath) && first.fieldPath.length > 1 ? { fieldPath: first.fieldPath } : {}),
            ...(first.comparator ? { comparator: first.comparator } : {}),
        };
        if (op === 'SINGLE') {
            this.ifCondition = predicate;
        } else if (op === 'AND') {
            this.ifCondition = { AND: [predicate] };
        } else {
            this.ifCondition = { OR: [predicate] };
        }
        this.emitChange();
    }

    public getIfRowValue(row: any): any { return row?.fieldValue ?? ''; }
    public isIfRowEnum(row: any): boolean { return !!(row?.field?.enum?.length); }
    public getIfRowOptions(row: any): string[] { return row?.field?.enum ?? []; }

    /** Value of the option that keeps a comparator-less condition on a path through repeatable fields. */
    private static readonly INACTIVE = 'inactive';

    private arrayContextCache = new WeakMap<object, ConditionRowArrayContext>();

    public ngDoCheck(): void {
        this.arrayContextCache = new WeakMap();
    }

    private rowArrayContext(row: any): ConditionRowArrayContext {
        if (!this.arrayContext) { return { crossesArray: false, linked: false }; }
        if (!row || typeof row !== 'object') { return this.arrayContext(row); }
        let context = this.arrayContextCache.get(row);
        if (!context) {
            context = this.arrayContext(row);
            this.arrayContextCache.set(row, context);
        }
        return context;
    }

    /**
     * A row the user just created or re-pointed on a path through repeatable fields starts as
     * 'each', so it is evaluated from the start; only conditions saved before stay inactive.
     */
    private withDefaultComparator<T extends { comparator?: string }>(row: T): T {
        const context = this.rowArrayContext(row);
        if (context.crossesArray && !context.linked && row.comparator === undefined) {
            row.comparator = 'equals';
        }
        return row;
    }

    public isIfRowLinked(row: any): boolean {
        return this.rowArrayContext(row).linked;
    }

    /**
     * A path through repeatable fields that no link decides entry by entry needs a stored
     * comparator: one without it is not evaluated.
     */
    public isIfRowInactive(row: any): boolean {
        const context = this.rowArrayContext(row);
        return context.crossesArray && !context.linked && row?.comparator === undefined;
    }

    // 'equals' (including absent, its default) is one universal comparator for every field -
    // array or scalar alike. No legacy carve-out: an array-field '=' predicate saved before
    // this feature existed means exactly the same "each element equals" as one authored today.
    // The exception is a path through repeatable fields, where absent means "not evaluated".
    public getIfRowComparator(row: any): string {
        if (this.isIfRowInactive(row)) {
            return ConditionIfEditorComponent.INACTIVE;
        }
        return row?.comparator || 'equals';
    }

    public getIfRowComparatorOptions(row: any): { label: string; value: string }[] {
        const context = this.rowArrayContext(row);
        if (context.linked) {
            return [{ label: '= (linked entry)', value: 'equals' }];
        }
        const isArrayField = !!(row?.field?.isArray && !row?.field?.isRef) || context.crossesArray;
        if (!isArrayField) {
            return [{ label: '=', value: 'equals' }];
        }
        const options = [
            { label: 'each', value: 'equals' },
            { label: 'contains', value: 'contains' },
        ];
        return this.isIfRowInactive(row)
            ? [{ label: '= (inactive)', value: ConditionIfEditorComponent.INACTIVE }, ...options]
            : options;
    }

    public setIfRowComparator(rowIdx: number, comparator: string): void {
        if (this.disabled) { return; }
        const ic = this.ifCondition as any;
        if (!ic) { return; }
        const apply = (row: any) => {
            if (!row) { return; }
            const context = this.rowArrayContext(row);
            if (comparator === ConditionIfEditorComponent.INACTIVE) { delete row.comparator; }
            // Through repeatable fields 'each' is stored, because a missing comparator means "not evaluated".
            else if (comparator === 'equals' && !(context.crossesArray && !context.linked)) { delete row.comparator; }
            else { row.comparator = comparator; }
        };
        if ('AND' in ic) { apply(ic.AND[rowIdx]); }
        else if ('OR' in ic) { apply(ic.OR[rowIdx]); }
        else { apply(ic); }
        this.emitChange();
    }

    public setIfRowField(rowIdx: number, pathStr: string): void {
        if (this.disabled) { return; }
        const field = this.resolveField(pathStr);
        if (!field) { return; }
        const fieldPath = pathStr.split('.');
        const predicate = this.withDefaultComparator({
            field,
            fieldValue: '',
            ...(fieldPath.length > 1 ? { fieldPath } : {}),
        } as any);
        const ic = this.ifCondition as any;
        if (ic && 'AND' in ic) { ic.AND[rowIdx] = predicate; }
        else if (ic && 'OR' in ic) { ic.OR[rowIdx] = predicate; }
        else { this.ifCondition = predicate; }
        this.emitChange();
    }

    public setIfRowValue(rowIdx: number, value: any): void {
        if (this.disabled) { return; }
        const ic = this.ifCondition as any;
        if (!ic) { return; }
        if ('AND' in ic) { ic.AND[rowIdx].fieldValue = value; }
        else if ('OR' in ic) { ic.OR[rowIdx].fieldValue = value; }
        else { ic.fieldValue = value; }
        this.emitChange();
    }

    public addIfRow(): void {
        if (this.disabled) { return; }
        const ic = this.ifCondition as any;
        if (!ic) { return; }
        const firstEntry = this.firstEntry?.() ?? null;
        const newRow = this.withDefaultComparator({
            field: firstEntry?.field ?? null,
            fieldValue: '',
            ...(firstEntry && firstEntry.fieldPath.length > 1 ? { fieldPath: firstEntry.fieldPath } : {}),
        } as any);
        if ('AND' in ic) { ic.AND.push(newRow); }
        else if ('OR' in ic) { ic.OR.push(newRow); }
        this.emitChange();
    }

    public removeIfRow(rowIdx: number): void {
        if (this.disabled) { return; }
        const ic = this.ifCondition as any;
        if (!ic) { return; }
        if ('AND' in ic && ic.AND.length > 1) { ic.AND.splice(rowIdx, 1); }
        else if ('OR' in ic && ic.OR.length > 1) { ic.OR.splice(rowIdx, 1); }
        this.emitChange();
    }
}
