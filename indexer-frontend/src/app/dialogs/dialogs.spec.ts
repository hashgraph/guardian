import { ApplicationRef, getDebugNode } from '@angular/core';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { TRANSLOCO_LOADER } from '@jsverse/transloco';
import { DialogService } from 'primeng/dynamicdialog';
import { of } from 'rxjs';
import { SchemaFormViewComponent } from '@components/schema-form-view/schema-form-view.component';
import { EntitiesService } from '@services/entities.service';
import { SettingsService } from '@services/settings.service';
import { LogsService } from '../_dev/services/logs.service';
import { appConfig } from '../app.config';
import en from '../../assets/i18n/en.json';
import { TableDialogComponent } from './table-dialog/table-dialog.component';

describe('Dialogs of the pages', () => {
    let app: ApplicationRef;

    const details = {
        id: '1',
        row: { consensusTimestamp: '1' },
        item: { consensusTimestamp: '1', options: {} },
        tags: [{ name: 'Verified' }]
    };

    const dialog = () => document.querySelector<HTMLElement>('.p-dialog');

    const expectShown = () => vi.waitFor(() => {
        app.tick();
        expect(dialog()?.style.zIndex).toBeTruthy();
    });

    const expectClosed = () => vi.waitFor(() => {
        app.tick();
        expect(dialog()).toBeNull();
    });

    const button = (label: string) =>
        Array.from(dialog()!.querySelectorAll<HTMLElement>('button')).find((item) => item.textContent!.trim() === label)!;

    const openPage = async (url: string) => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl(url);
        const page: any = harness.routeDebugElement!.componentInstance;
        page.loading = false;
        harness.detectChanges();
        return { page, element: harness.routeNativeElement! };
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                ...appConfig.providers,
                provideHttpClientTesting(),
                { provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => of(en) } },
                { provide: SettingsService, useValue: { getHederaNetExplorer: () => of(null) } },
                {
                    provide: EntitiesService,
                    useValue: {
                        getContract: () => of(details),
                        getVcDocument: () => of(details),
                        getVcComments: () => of({ items: [], total: 0 })
                    }
                },
                {
                    provide: LogsService,
                    useValue: {
                        getMessages: () => of({ items: [{ message: 'e30=' }], total: 1 }),
                        getDocumentFilters: () => of(null),
                        getDocuments: () => of({ items: [{ options: {}, files: [], documents: [] }], total: 1 })
                    }
                }
            ]
        });
        app = TestBed.inject(ApplicationRef);
    });

    afterEach(() => {
        document.querySelectorAll('p-dynamicdialog').forEach((item) => item.remove());
    });

    it('shows a tag and closes with the button or the cross', async () => {
        const { element } = await openPage('/contracts/1');

        for (const closing of ['.header-icon', '.guardian-button']) {
            element.querySelector<HTMLElement>('.tag-item')!.click();
            await expectShown();

            expect(dialog()!.classList.contains('guardian-dialog')).toBe(true);
            expect(dialog()!.style.width).toBe('850px');
            expect(dialog()!.querySelector('.p-dialog-header')).toBeNull();
            expect(dialog()!.querySelector('.header-text')!.textContent).toBe('Tag');
            expect(JSON.parse(dialog()!.querySelector('.json')!.textContent!)).toEqual({ name: 'Verified' });

            dialog()!.querySelector(closing)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await expectClosed();
        }
    });

    it('opens a closed record and scrolls to its field when a comment links to it', async () => {
        const { page } = await openPage('/vc-documents/1');
        const name = { name: 'name', fullPath: 'doc/people.name', description: 'Name', type: 'string', isArray: false, isRef: false };
        page.first = { ...page.first, analytics: {}, _ipfs: [{ credentialSubject: { people: [{ name: 'Ann' }, { name: 'Bob' }] } }] };
        page.schema = {
            fields: [{ name: 'people', fullPath: 'doc/people', description: 'People', type: '#people', isArray: true, isRef: true, fields: [name] }]
        };
        page.onOpenComments({ consensusTimestamp: '2' });
        await expectShown();
        const field = () => dialog()!.querySelector<HTMLInputElement>('[field-id="doc/people.name"] input');
        const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
        expect(dialog()!.querySelectorAll('.record-toggle').length).toBe(2);
        expect(field()).toBeNull();

        getDebugNode(dialog()!.querySelector('app-comments')!)!.componentInstance.onLinkText({ type: 'field', tag: name.fullPath });

        await vi.waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
        expect(field()!.value).toBe('Ann');
        expect(scroll.mock.contexts[0]).toBe(field()!.closest('[field-id="doc/people.name"]'));
        button('Back').click();
        await expectClosed();
    });

    it('shows a discussion of a document and closes with "Back"', async () => {
        const { page } = await openPage('/vc-documents/1');

        page.onOpenComments({ consensusTimestamp: '2' });
        await expectShown();

        expect(dialog()!.parentElement!.classList.contains('guardian-fullscreen-dialog')).toBe(true);
        expect(dialog()!.querySelector('.p-dialog-header')).toBeNull();
        expect(dialog()!.querySelector('app-comments')).not.toBeNull();

        button('Back').click();
        await expectClosed();
    });

    it('shows the formulas of a field and closes with "Close"', async () => {
        const form = TestBed.createComponent(SchemaFormViewComponent).componentInstance;

        form.showFormulas({});
        await expectShown();

        expect(dialog()!.style.width).toBe('950px');
        expect(dialog()!.querySelector('.header-text')!.textContent).toBe('View Formula');
        const tabs = Array.from(dialog()!.querySelectorAll('p-tab')).map((tab) => tab.textContent!.trim());
        expect(tabs).toEqual([en.details.formula.tabs.formulas, en.details.formula.tabs.files]);

        button('Close').click();
        await expectClosed();
    });

    it('closes the formulas with Escape while a tab has the focus', async () => {
        const form = TestBed.createComponent(SchemaFormViewComponent).componentInstance;

        for (const index of [0, 1]) {
            form.showFormulas({});
            await expectShown();
            const tab = dialog()!.querySelectorAll<HTMLElement>('p-tab')[index];
            tab.click();
            tab.focus();
            expect(document.activeElement).toBe(tab);

            tab.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
            await expectClosed();
        }
    });

    for (const [url, column] of [['/messages', 'td.column-message'], ['/documents', 'td.column-options']]) {
        it(`closes the text of ${url} when the user leaves the page`, async () => {
            const harness = await RouterTestingHarness.create();
            await harness.navigateByUrl(url);
            const text = harness.routeNativeElement!.querySelector<HTMLElement>(column)!;
            text.click();
            text.click();
            await expectShown();
            expect(document.body.classList.contains('p-overflow-hidden')).toBe(true);

            await harness.navigateByUrl('/contracts/1');

            await expectClosed();
            expect(document.body.classList.contains('p-overflow-hidden')).toBe(false);
        });
    }

    it('shows a table and closes with "Close"', async () => {
        TestBed.inject(DialogService).open(TableDialogComponent, {
            header: 'View table',
            width: '70vw',
            data: { columnDefs: [{ field: 'year', headerName: 'Year' }], rowData: [{ year: '2026' }], readonly: true }
        });
        await expectShown();

        expect(dialog()!.querySelector('.p-dialog-title')!.textContent).toBe('View table');
        await vi.waitFor(() => expect(dialog()!.querySelector('.ag-cell[col-id="year"]')?.textContent).toBe('2026'));
        expect(button('Save')).toBeUndefined();

        button('Close').click();
        await expectClosed();
    });
});
