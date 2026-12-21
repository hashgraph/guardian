import { AbstractControl, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { getErrorMessage, showError } from './schema-form-errors';

describe('schema form errors', () => {
    const item = (props: any, control: AbstractControl): any => ({ id: 'f1', control, ...props });
    const required = () => new UntypedFormControl(null, Validators.required);

    it('names the missing action by field kind', () => {
        expect(getErrorMessage(item({ type: 'string' }, required()))).toBe('Enter a value');
        expect(getErrorMessage(item({ type: 'string', enum: ['a'] }, required()))).toBe('Select a value');
        expect(getErrorMessage(item({ type: 'boolean' }, required()))).toBe('Select a value');
        expect(getErrorMessage(item({ type: 'string', customType: 'file' }, required()))).toBe('Add a value');
        expect(getErrorMessage(item({ type: 'string', pattern: '^ipfs:\/\/.+' }, required()))).toBe('Add a value');
    });

    it('returns the IPFS validator string as is', () => {
        const control = new UntypedFormControl('x', () => ({ f1: 'Invalid IPFS CID/URL' }));
        expect(getErrorMessage(item({ type: 'string' }, control))).toBe('Invalid IPFS CID/URL');
    });

    it('describes pattern and number errors by format', () => {
        const pattern = new UntypedFormControl('x', Validators.pattern(/^a$/));
        expect(getErrorMessage(item({ type: 'string', format: 'email' }, pattern))).toBe('Enter a valid email address');
        expect(getErrorMessage(item({ type: 'string', format: 'url' }, pattern)))
            .toBe('Enter a valid URL, for example https://example.com');
        expect(getErrorMessage(item({ type: 'string', format: 'duration' }, pattern)))
            .toBe('Enter a duration, for example P1D');
        expect(getErrorMessage(item({ type: 'string' }, pattern))).toBe('Doesn\'t match the required format');
        const number = new UntypedFormControl('x', () => ({ isNotNumber: true }));
        expect(getErrorMessage(item({ type: 'number' }, number))).toBe('Enter a number');
        expect(getErrorMessage(item({ type: 'integer' }, number))).toBe('Enter a whole number');
    });

    it('describes arrays and sub-schemas', () => {
        const control = new UntypedFormControl('x', () => ({ any: true }));
        expect(getErrorMessage(item({ isArray: true }, control))).toBe('Fix the highlighted entries');
        expect(getErrorMessage(item({ isRef: true }, control))).toBe('Fix the fields in this group');
    });

    it('tells which format a custom pattern expects', () => {
        const pattern = '^BCT-[0-9]{3}$';
        const control = new UntypedFormControl('x', Validators.pattern(new RegExp(pattern)));
        expect(getErrorMessage(item({ type: 'string', pattern, examples: ['BCT-001'] }, control)))
            .toBe('Doesn\'t match the required format, for example BCT-001');
        expect(getErrorMessage(item({ type: 'string', pattern }, control)))
            .toBe('Doesn\'t match the required format: ^BCT-[0-9]{3}$');
        expect(getErrorMessage(item({ type: 'string', pattern, examples: [] }, control)))
            .toBe('Doesn\'t match the required format: ^BCT-[0-9]{3}$');
        expect(getErrorMessage(item({ type: 'string', pattern, examples: [''] }, control)))
            .toBe('Doesn\'t match the required format: ^BCT-[0-9]{3}$');
        expect(getErrorMessage(item({ type: 'string', isArray: true, pattern, examples: [['BCT-001', 'BCT-002']] }, control), item({}, control)))
            .toBe('Doesn\'t match the required format, for example BCT-001');
        expect(getErrorMessage(item({ type: 'string', isArray: true, pattern, examples: [[]] }, control), item({}, control)))
            .toBe('Doesn\'t match the required format: ^BCT-[0-9]{3}$');
        const ipfs = '^ipfs:\/\/.+';
        expect(getErrorMessage(item({ type: 'string', pattern: ipfs }, new UntypedFormControl('x', Validators.pattern(new RegExp(ipfs))))))
            .toBe('Doesn\'t match the required format');
        expect(getErrorMessage(item({ type: 'string', format: 'email', pattern, examples: ['a@b.c'] }, control)))
            .toBe('Enter a valid email address');
    });

    it('shows an error after blur or once revealed', () => {
        const control = required();
        const field = item({}, control);
        expect(showError(field, false)).toBe(false);
        control.markAsTouched();
        expect(showError(field, false)).toBe(true);
        const untouched = item({}, required());
        expect(showError(untouched, true)).toBe(true);
    });

    it('keeps a group or array quiet when only a child was touched', () => {
        const group = new UntypedFormGroup({ a: new UntypedFormControl(''), b: new UntypedFormControl('') });
        group.setErrors({ required: true });
        group.markAsTouched();
        const sub = item({ isRef: true }, group);
        expect(showError(sub, false)).toBe(false);
        expect(showError(item({ isArray: true }, group), false)).toBe(false);
        expect(showError(sub, true)).toBe(true);
        expect(showError(sub, false, item({}, group))).toBe(true);
    });

    it('never shows an error for a valid or disabled control', () => {
        const valid = new UntypedFormControl('x', Validators.required);
        valid.markAsTouched();
        expect(showError(item({}, valid), true)).toBe(false);
        const disabled = required();
        disabled.disable();
        expect(showError(item({}, disabled), true)).toBe(false);
    });
});
