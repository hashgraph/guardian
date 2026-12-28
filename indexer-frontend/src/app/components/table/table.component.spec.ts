import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TRANSLOCO_LOADER } from '@jsverse/transloco';
import { of } from 'rxjs';
import { userEvent } from 'vitest/browser';
import { appConfig } from '../../app.config';
import en from '../../../assets/i18n/en.json';
import { ColumnType, TableComponent } from './table.component';

describe('TableComponent', () => {
    let fixture: ComponentFixture<TableComponent>;
    let page: HTMLElement;

    const hint = () => document.querySelector('.p-tooltip')?.textContent?.trim();

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [TableComponent],
            providers: [
                ...appConfig.providers,
                { provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => of(en) } }
            ]
        });
        fixture = TestBed.createComponent(TableComponent);
        page = fixture.nativeElement;
        fixture.componentRef.setInput('loading', false);
        fixture.componentRef.setInput('paginator', false);
        fixture.componentRef.setInput('data', [{ id: '1', queued: true }]);
        fixture.componentRef.setInput('columns', [{
            type: ColumnType.CHECK_BOX,
            title: '',
            width: '100px',
            checkField: 'id',
            checkGroup: [],
            disabled: (item: any) => item.queued,
            callback: vi.fn(),
            getTooltip: (item: any) => item.queued ? 'Already in the queue' : ''
        }]);
        fixture.detectChanges();
    });

    it('explains a checkbox that cannot be ticked', async () => {
        const checkbox = page.querySelector('p-checkbox')!;
        expect(checkbox.classList).toContain('p-disabled');
        expect(hint()).toBeUndefined();

        await userEvent.hover(checkbox, { force: true });

        await vi.waitFor(() => expect(hint()).toBe('Already in the queue'));
    });
});
