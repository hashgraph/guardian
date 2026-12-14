import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule, UntypedFormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { Schema, SchemaDataTypes } from '@guardian/interfaces';
import { DialogService } from 'primeng/dynamicdialog';
import { IPFSService } from 'src/app/services/ipfs.service';
import { CsvService } from 'src/app/services/csv.service';
import { ArtifactService } from 'src/app/services/artifact.service';
import { IndexedDbRegistryService } from 'src/app/services/indexed-db-registry.service';
import { GzipService } from 'src/app/services/gzip.service';
import { FieldForm } from '../schema-form-model/field-form';
import { TableFieldComponent } from '../table-field/table-field.component';
import { SchemaFormComponent } from './schema-form.component';

const SCHEMA = '#lockedTable&1.0.0';

function configure(): void {
    TestBed.configureTestingModule({
        declarations: [SchemaFormComponent, TableFieldComponent],
        imports: [CommonModule, ReactiveFormsModule],
        providers: [
            { provide: DialogService, useValue: {} },
            { provide: IPFSService, useValue: {} },
            { provide: CsvService, useValue: {} },
            { provide: ArtifactService, useValue: {} },
            { provide: IndexedDbRegistryService, useValue: { registerStores: () => Promise.resolve() } },
            { provide: GzipService, useValue: {} },
        ],
        schemas: [NO_ERRORS_SCHEMA],
    });
}

function render(model: FieldForm) {
    const fixture = TestBed.createComponent(SchemaFormComponent);
    fixture.componentRef.setInput('form-model', model);
    fixture.componentRef.setInput('showButtons', false);
    fixture.detectChanges();
    return fixture;
}

const TABLE = JSON.stringify({ type: 'table', columnKeys: ['co2'], columnNames: ['CO2'], rows: [{ co2: '1' }], idbKey: 'p__b__k' });
const tableProperty = (): any => ({
    type: SchemaDataTypes.string, title: 'T', description: 'T',
    $comment: JSON.stringify({ customType: 'table', tableColumns: [{ key: 'co2', name: 'CO2' }] })
});

function renderTable(disabled: boolean, isArray: boolean = false) {
    configure();
    const schema = new Schema({ iri: SCHEMA, document: {
        $id: SCHEMA, type: SchemaDataTypes.object, properties: {
            results: {
                ...(isArray ? { type: SchemaDataTypes.array, items: { type: SchemaDataTypes.string } } : { type: SchemaDataTypes.string }),
                title: 'Results', description: 'Results',
                $comment: JSON.stringify({ customType: 'table', tableColumns: [{ key: 'co2', name: 'CO2' }] })
            }
        }
    } });
    const model = new FieldForm(new UntypedFormGroup({}));
    model.setData({ schema, preset: isArray ? { results: ['', ''] } : {} });
    model.build();
    if (disabled) {
        model.controls![0].control.disable({ emitEvent: false });
    }
    return { fixture: render(model), model };
}

describe('SchemaFormComponent table locked by the form itself', () => {
    it('locks a table that a preset marks read-only', async () => {
        configure();
        const schema = new Schema({ iri: SCHEMA, document: {
            $id: SCHEMA, type: SchemaDataTypes.object, properties: { results: tableProperty() }
        } });
        const model = new FieldForm(new UntypedFormGroup({}));
        model.setData({ schema, preset: { results: TABLE }, readonlyFields: [{ name: 'results' }] });
        model.build();
        await new Promise((resolve) => setTimeout(resolve));

        const fixture = render(model);
        const table = fixture.debugElement.query(By.directive(TableFieldComponent));

        expect(model.controls![0].control.disabled).toBe(true);
        expect(table.componentInstance.readonly).toBe(true);
    });

    it('locks every table of a list that a preset marks read-only', async () => {
        configure();
        const schema = new Schema({ iri: SCHEMA, document: {
            $id: SCHEMA, type: SchemaDataTypes.object, properties: {
                results: { ...tableProperty(), type: SchemaDataTypes.array, items: { type: SchemaDataTypes.string } }
            }
        } });
        const model = new FieldForm(new UntypedFormGroup({}));
        model.setData({ schema, preset: { results: [TABLE, TABLE] }, readonlyFields: [{ name: 'results' }] });
        model.build();
        await new Promise((resolve) => setTimeout(resolve));

        const fixture = render(model);
        const tables = fixture.debugElement.queryAll(By.directive(TableFieldComponent));

        expect(model.controls![0].control.disabled).toBe(true);
        expect(tables.length).toBe(2);
        for (const table of tables) {
            expect(table.componentInstance.readonly).toBe(true);
        }
    });

    it('locks the copy of a Repeatable Link with the rows of its source and keeps the source editable', () => {
        configure();
        const root = '#linkedTables&1.0.0';
        const entry = (id: string, property: string): any => ({
            $id: id, title: id, description: id, type: 'object', properties: { [property]: tableProperty() }, required: []
        });
        const document: any = {
            $id: root, title: 'Root', description: 'Root', type: 'object', required: [],
            $comment: JSON.stringify({
                '@id': `ctx:${root}`, term: 'linkedTables&1.0.0',
                arrayDependencies: [{
                    field: ['copies'], on: ['sources'], kind: 'array', title: ['sourceTable'],
                    valueMappings: [{ source: ['sourceTable'], target: ['copyTable'] }],
                }],
            }),
            properties: {
                sources: { type: 'array', items: { $ref: '#src' } },
                copies: { type: 'array', items: { $ref: '#copy' } },
            },
            $defs: { '#src': entry('#src', 'sourceTable'), '#copy': entry('#copy', 'copyTable') },
        };
        const model = new FieldForm(new UntypedFormGroup({}));
        model.setData({
            schema: new Schema({ iri: root, document }),
            preset: { sources: [{ sourceTable: TABLE }], copies: [{}] },
        });
        model.build();

        const fixture = render(model);
        fixture.detectChanges();
        const value = model.form.getRawValue();
        const tables = fixture.debugElement.queryAll(By.directive(TableFieldComponent));

        expect(value.copies[0].copyTable).toBe(TABLE);
        expect(tables.length).toBe(2);
        expect(tables[0].componentInstance.readonly).toBe(false);
        expect(tables[1].componentInstance.readonly).toBe(true);
    });
});

describe('SchemaFormComponent table with a disabled control', () => {
    it('shows the table read-only when its control is disabled', () => {
        const { fixture } = renderTable(true);
        const table = fixture.debugElement.query(By.directive(TableFieldComponent));

        expect(table.componentInstance.readonly).toBe(true);
        const input: HTMLInputElement = table.nativeElement.querySelector('input[type="file"]');
        expect(input.disabled).toBe(true);
    });

    it('keeps the table editable when its control is enabled', () => {
        const { fixture } = renderTable(false);
        const table = fixture.debugElement.query(By.directive(TableFieldComponent));

        expect(table.componentInstance.readonly).toBe(false);
        const input: HTMLInputElement = table.nativeElement.querySelector('input[type="file"]');
        expect(input.disabled).toBe(false);
    });

    it('locks the table once a link disables its control after the form is shown', () => {
        const { fixture, model } = renderTable(false);
        model.controls![0].control.disable({ emitEvent: false });
        fixture.detectChanges();
        const table = fixture.debugElement.query(By.directive(TableFieldComponent));

        expect(table.componentInstance.readonly).toBe(true);
    });

    it('shows every table of a list read-only when the list control is disabled', () => {
        const { fixture } = renderTable(true, true);
        const tables = fixture.debugElement.queryAll(By.directive(TableFieldComponent));

        expect(tables.length).toBe(2);
        for (const table of tables) {
            expect(table.componentInstance.readonly).toBe(true);
            const input: HTMLInputElement = table.nativeElement.querySelector('input[type="file"]');
            expect(input.disabled).toBe(true);
        }
    });

    it('keeps every table of a list editable when the list control is enabled', () => {
        const { fixture } = renderTable(false, true);
        const tables = fixture.debugElement.queryAll(By.directive(TableFieldComponent));

        expect(tables.length).toBe(2);
        for (const table of tables) {
            expect(table.componentInstance.readonly).toBe(false);
            const input: HTMLInputElement = table.nativeElement.querySelector('input[type="file"]');
            expect(input.disabled).toBe(false);
        }
    });

    it('locks every table of a list once a read-only preset disables the list after the form is shown', () => {
        const { fixture, model } = renderTable(false, true);
        model.controls![0].control.disable({ emitEvent: false });
        fixture.detectChanges();
        const tables = fixture.debugElement.queryAll(By.directive(TableFieldComponent));

        expect(tables.length).toBe(2);
        for (const table of tables) {
            expect(table.componentInstance.readonly).toBe(true);
        }
    });
});

describe('SchemaFormComponent table shown by a condition', () => {
    const tablesAfterBranchOpens = (editPresets: boolean): number => {
        configure();
        const schema = new Schema({ iri: SCHEMA, document: {
            $id: SCHEMA, type: SchemaDataTypes.object,
            properties: { label: { type: SchemaDataTypes.string, title: 'Label', description: 'Label' } },
            allOf: [{
                if: { properties: { label: { const: 'x' } }, required: ['label'] },
                then: { properties: { thenTbl: tableProperty() } },
            }],
        } });
        const group = new UntypedFormGroup({});
        const model = new FieldForm(group);
        model.setData({ schema, preset: { label: 'y' }, editPresets });
        model.build();
        const fixture = render(model);

        group.get('label')?.setValue('x');
        fixture.detectChanges();

        return fixture.debugElement.queryAll(By.directive(TableFieldComponent)).length;
    };

    it('does not render the table when its branch opens in the form that edits schema values', () => {
        expect(tablesAfterBranchOpens(true)).toBe(0);
    });

    it('renders the table when its branch opens in a normal form', () => {
        expect(tablesAfterBranchOpens(false)).toBe(1);
    });
});
