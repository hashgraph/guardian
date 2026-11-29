import { CommonModule } from '@angular/common';
import { Component, Input, NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule, UntypedFormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { DialogService } from 'primeng/dynamicdialog';
import { SelectModule } from 'primeng/select';
import { IPFSService } from 'src/app/services/ipfs.service';
import { FieldForm } from '../schema-form-model/field-form';
import { SchemaFormComponent } from './schema-form.component';
import { FormTextareaComponent } from './form-textarea/form-textarea.component';

@Component({ selector: 'app-geojson-type', template: '', standalone: false })
class GeoWidgetStub {
    @Input('form-model') model: any;
    @Input('disabled') disabled = false;
}

@Component({ selector: 'app-sentinel-hub-type', template: '', standalone: false })
class SentinelWidgetStub {
    @Input('form-model') model: any;
    @Input('disabled') disabled = false;
}

const field = (extra: any = {}): any => ({ name: 'country', description: 'Country', type: 'string',
    required: true, isArray: false, isRef: false, default: 'Verra', defaultReadOnly: true, ...extra });

function build(fields: any[], preset?: any) {
    const model = new FieldForm(new UntypedFormGroup({}));
    model.setData({ fields, preset });
    model.build();
    return model;
}

function view(model: FieldForm) {
    TestBed.configureTestingModule({
        declarations: [SchemaFormComponent, FormTextareaComponent, GeoWidgetStub, SentinelWidgetStub],
        imports: [CommonModule, ReactiveFormsModule, SelectModule],
        providers: [{ provide: IPFSService, useValue: {} }, { provide: DialogService, useValue: {} }],
        schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(SchemaFormComponent);
    fixture.componentRef.setInput('form-model', model);
    fixture.componentRef.setInput('showButtons', false);
    fixture.detectChanges();
    return fixture;
}

describe('Schema form read-only defaults', () => {
    it('shows the Default, ignores a document preset and does not fail required validation', () => {
        const model = build([field(), field({ name: 'other', defaultReadOnly: false })], { country: 'ABC', other: 'kept' });
        const item = model.controls![0];
        expect(item.control.value).toBe('Verra');
        expect(item.control.disabled).toBe(true);
        expect(item.readonly).toBe(true);
        expect(model.form.invalid).toBe(false);
        expect(model.form.get('other')!.value).toBe('kept');
        expect(model.form.get('other')!.enabled).toBe(true);
        const fixture = view(model);
        expect(fixture.nativeElement.querySelector('.sf-lock code').textContent).toBe('Verra');
    });

    for (const value of ['Verra', ['A', 'B']]) {
        it(`locks all array answers and hides add/remove actions for ${JSON.stringify(value)}`, () => {
            const model = build([field({ isArray: true, default: value })], { country: ['ABC', 'DEF'] });
            const item = model.controls![0];
            const expected = Array.isArray(value) ? value : [value];
            expect(item.control.value).toEqual(expected);
            expect(item.control.disabled).toBe(true);
            expect(item.list!.every(entry => entry.control.disabled)).toBe(true);
            const fixture = view(model);
            expect(fixture.nativeElement.querySelector('.add-btn')).toBeNull();
            expect(fixture.nativeElement.querySelector('.fields-remove')).toBeNull();
            model.addItem(item);
            model.removeItem(item, item.list![0]);
            expect(item.control.value).toEqual(expected);
        });
    }

    it('locks fields inside a sub-schema and each sub-schema array item', () => {
        const child = field({ name: 'child', isRef: true, type: '#Child', customType: 'subSchema', default: undefined,
            fields: [field()], conditions: [], defaultReadOnly: false });
        const model = build([child, { ...child, name: 'rows', isArray: true }],
            { child: { country: 'ABC' }, rows: [{ country: 'ABC' }, {}] });
        const nested = model.controls![0].model;
        expect(nested.form.get('country').value).toBe('Verra');
        expect(nested.form.get('country').disabled).toBe(true);
        for (const item of model.controls![1].list!) {
            expect(item.model.form.get('country').value).toBe('Verra');
            expect(item.model.form.get('country').disabled).toBe(true);
        }
    });

    for (const customType of ['geo', 'sentinel']) {
        for (const isArray of [false, true]) {
            it(`shows the ${customType} Default and disables its ${isArray ? 'array' : 'single'} widget`, () => {
                const value = customType === 'geo' ? { type: 'Point', coordinates: [1, 2] }
                    : { layers: 'NATURAL-COLOR', format: 'image/jpeg', maxcc: 30, width: 100, height: 100,
                        bbox: '1,2,3,4', time: '2026-01-01/2026-02-01' };
                const model = build([field({ isRef: true, isArray, type: customType === 'geo' ? '#GeoJSON' : '#SentinelHUB',
                    customType, fields: [], conditions: [], default: value })], { country: { changed: true } });
                const item = model.controls![0];
                expect(item.control.disabled).toBe(true);
                const control = isArray ? item.list![0].control : item.control;
                expect(control.value.type || control.value.layers).toBe(value.type || value.layers);
                const fixture = view(model);
                const widget = fixture.debugElement.query(By.directive(customType === 'geo' ? GeoWidgetStub : SentinelWidgetStub));
                expect(widget.componentInstance.disabled).toBe(true);
                expect(fixture.nativeElement.querySelector('.add-btn')).toBeNull();
                expect(fixture.nativeElement.querySelector('.sf-remove')).toBeNull();
            });
        }
    }

    it('does not replace a locked geographic Default when its parent changes', () => {
        const model = build([
            field({ name: 'continent', customType: 'continent', default: 'NA', defaultReadOnly: false }),
            field({ customType: 'country', default: 'CA', dependency: { on: 'continent', kind: 'geo' } }),
        ]);
        const fixture = view(model);
        model.form.get('continent')!.setValue('SA');
        fixture.detectChanges();
        expect(model.form.get('country')!.value).toBe('CA');
        expect(fixture.nativeElement.querySelector('.sf-lock code').textContent).toBe('CA');
    });

    it('does not copy linked values over a locked Default', () => {
        const row = (name: string, child: any) => field({ name, isRef: true, isArray: true,
            type: '#Row', customType: 'subSchema', fields: [child], conditions: [], default: undefined, defaultReadOnly: false });
        const fields = [row('sources', field({ defaultReadOnly: false })), row('targets', field())];
        const model = new FieldForm(new UntypedFormGroup({}));
        model.setData({ schema: { fields, conditions: [], document: {}, arrayDependencies: [{
            field: ['targets'], on: ['sources'], kind: 'array',
            valueMappings: [{ source: ['country'], target: ['country'] }],
        }] } as any, preset: { sources: [{ country: 'ABC' }], targets: [{ country: 'ABC' }] } });
        model.build();
        const source = model.controls![0].list![0].control.get('country')!;
        const target = model.controls![1].list![0].control.get('country')!;
        expect(target.value).toBe('Verra');
        source.setValue('changed');
        expect(target.value).toBe('Verra');
    });

    it('keeps a locked array length when a repeatable link grows its source', () => {
        const fields = [field({ name: 'sources', isArray: true, default: ['A', 'B'], defaultReadOnly: false }),
            field({ name: 'targets', isArray: true, default: ['Verra'] })];
        const model = new FieldForm(new UntypedFormGroup({}));
        model.setData({ schema: { fields, conditions: [], document: {}, arrayDependencies: [{
            field: ['targets'], on: ['sources'], kind: 'array',
        }] } as any });
        model.build();
        const target = model.controls![1];
        expect(target.list!.length).toBe(1);
        model.addItem(model.controls![0]);
        expect(target.control.value).toEqual(['Verra']);
        expect(target.list!.length).toBe(1);
    });

    it('does not lock stale flags without a saved Default', () => {
        for (const value of [undefined, null, '', false, 0]) {
            const model = build([field({ default: value })], { country: 'kept' });
            expect(model.controls![0].control.value).toBe('kept');
            expect(model.controls![0].control.enabled).toBe(true);
        }
    });
});
