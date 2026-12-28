import { TestBed } from '@angular/core/testing';
import { DynamicDialogConfig } from 'primeng/dynamicdialog';
import { DataDialog } from './logs/data-dialog/data-dialog';

describe('DataDialog', () => {
    it('shows the given text and does not let it be changed', () => {
        TestBed.configureTestingModule({
            imports: [DataDialog],
            providers: [{ provide: DynamicDialogConfig, useValue: { data: { data: '{ "version": 1 }' } } }]
        });
        const fixture = TestBed.createComponent(DataDialog);
        fixture.detectChanges();
        const field: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');

        expect(field.value).toBe('{ "version": 1 }');
        expect(field.readOnly).toBe(true);
    });
});
