import { UntypedFormGroup } from '@angular/forms';
import { of } from 'rxjs';
import { SentinelHubForm } from '../schema-form-model/sentinel-hub-form';
import { SentinelHubTypeComponent } from './sentinel-hub-type.component';

describe('SentinelHUB read-only widget', () => {
    it('keeps all Default inputs and disables its separate date picker', () => {
        vi.useFakeTimers();
        const preset = { layers: 'NATURAL-COLOR', format: 'image/jpeg', maxcc: 20, width: 100, height: 100,
            bbox: '1,2,3,4', time: '2026-01-01/2026-02-01' };
        const group = new UntypedFormGroup({});
        const model = new SentinelHubForm(group);
        model.setData({ preset });
        model.build();
        group.disable();
        const component = new SentinelHubTypeComponent({ detectChanges: () => undefined } as any,
            { getSentinelKey: () => of('') } as any);
        component.formModel = model;
        component.isDisabled = true;
        const from = { value: '' };
        const to = { value: '' };
        component.dateFrom = { el: { nativeElement: { querySelector: () => from } } };
        component.dateTo = { el: { nativeElement: { querySelector: () => to } } };
        try {
            component.ngOnInit();
            vi.runAllTimers();
            for (const [key, value] of Object.entries(preset)) {
                expect(model.getControlByName(key).disabled).toBe(true);
                expect(model.getValue(key)).toEqual(value);
            }
            expect(component.fromControl.disabled).toBe(true);
            expect(component.toControl.disabled).toBe(true);
            expect(from.value).toBe('2026-01-01');
            expect(to.value).toBe('2026-02-01');
        } finally {
            component.ngOnDestroy();
            vi.useRealTimers();
        }
    });
});
