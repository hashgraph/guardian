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

function renderTable(disabled: boolean) {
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
    const schema = new Schema({ iri: SCHEMA, document: {
        $id: SCHEMA, type: SchemaDataTypes.object, properties: {
            results: {
                type: SchemaDataTypes.string,
                title: 'Results', description: 'Results',
                $comment: JSON.stringify({ customType: 'table', tableColumns: [{ key: 'co2', name: 'CO2' }] })
            }
        }
    } });
    const model = new FieldForm(new UntypedFormGroup({}));
    model.setData({ schema, preset: {} });
    model.build();
    if (disabled) {
        model.controls![0].control.disable({ emitEvent: false });
    }
    const fixture = TestBed.createComponent(SchemaFormComponent);
    fixture.componentRef.setInput('form-model', model);
    fixture.componentRef.setInput('showButtons', false);
    fixture.detectChanges();
    return { fixture, model };
}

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
});
