import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule, UntypedFormGroup } from '@angular/forms';
import { DialogService } from 'primeng/dynamicdialog';
import { SelectModule } from 'primeng/select';
import { IPFSService } from 'src/app/services/ipfs.service';
import { FieldForm } from '../schema-form-model/field-form';
import { SchemaFormComponent } from './schema-form.component';
import { FormTextareaComponent } from './form-textarea/form-textarea.component';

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
        declarations: [SchemaFormComponent, FormTextareaComponent],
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

    it('shows row and group actions for containers whose answers are all locked', () => {
        const child = field({ name: 'child', description: 'Section', isRef: true, required: false,
            type: '#Child', customType: 'subSchema', fields: [field()], conditions: [] });
        const rows = { ...child, name: 'rows', description: 'Rows', isArray: true };
        const model = build([child, rows], { child: { country: 'ABC' }, rows: [{ country: 'ABC' }] });
        const fixture = view(model);
        const element: HTMLElement = fixture.nativeElement;
        expect(element.querySelector('.sf-record-head .sf-remove')).not.toBeNull();
        const add = element.querySelector<HTMLButtonElement>('.add-btn')!;
        expect(add).not.toBeNull();
        add.click();
        fixture.detectChanges();
        expect(model.form.getRawValue().rows).toEqual([{ country: 'Verra' }, { country: 'Verra' }]);
        element.querySelector<HTMLButtonElement>('.sf-record-head .sf-remove')!.click();
        fixture.detectChanges();
        expect(model.form.getRawValue().rows).toEqual([{ country: 'Verra' }]);
        element.querySelector<HTMLButtonElement>('[aria-label="Remove Section"]')!.click();
        expect(model.form.get('child')).toBeNull();
    });

    it('keeps image links and hides upload buttons for a locked list', () => {
        const model = build([field({ name: 'pictures', isArray: true, customType: 'image', pattern: '^ipfs:\\/\\/.+',
            default: ['ipfs://example'] })]);
        const fixture = view(model);
        expect(fixture.nativeElement.querySelector('.upload-btn')).toBeNull();
        expect(fixture.nativeElement.querySelector('ipfs-link')).not.toBeNull();
    });

    it('uses the Default label for a schema lock and the preset label for a block preset', () => {
        const model = build([field(), field({ name: 'preset', defaultReadOnly: false })]);
        const [locked, preset] = model.controls!;
        preset.readonly = true;
        const fixture = view(model);
        expect(fixture.componentInstance.metaTags(locked).map(tag => tag.text)).toContain('read-only Default');
        expect(fixture.componentInstance.metaTags(locked).map(tag => tag.text)).not.toContain('read-only preset');
        expect(fixture.componentInstance.metaTags(preset).map(tag => tag.text)).toContain('read-only preset');
    });

    for (const [type, value] of [['number', 0], ['boolean', false]] as const) {
        it(`shows a locked ${type} Default of ${value}`, () => {
            const model = build([field({ type, default: value })], { country: 'replaced' });
            const control = model.form.get('country')!;
            expect(control.value).toBe(value);
            expect(control.disabled).toBe(true);
        });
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
        expect(model.form.get('country')!.disabled).toBe(true);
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
        for (const value of [undefined, null, '', []]) {
            const model = build([field({ default: value })], { country: 'kept' });
            expect(model.controls![0].control.value).toBe('kept');
            expect(model.controls![0].control.enabled).toBe(true);
        }
    });
});
