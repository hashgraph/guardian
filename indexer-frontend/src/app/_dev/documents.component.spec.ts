import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { DialogService } from 'primeng/dynamicdialog';
import { of } from 'rxjs';
import { LogsService } from './services/logs.service';
import { DataDialog } from './logs/data-dialog/data-dialog';
import { DocumentsComponent } from './logs/documents/documents.component';

describe('DocumentsComponent', () => {
    const row = {
        topicId: '0.0.1',
        consensusTimestamp: '1706817538.066128662',
        type: 'VC-Document',
        action: 'create-vc-document',
        status: 'ISSUE',
        options: { issuer: 'did:1' },
        files: ['cid-1'],
        documents: ['{"id":"urn:1"}']
    };

    let fixture: ComponentFixture<DocumentsComponent>;
    let page: HTMLElement;
    let requests: any[];
    let dialogs: any[];
    let total: number;

    const lastRequest = () => requests[requests.length - 1];

    const click = (selector: string) => {
        page.querySelector<HTMLElement>(selector)?.click();
        fixture.detectChanges();
    };

    const open = async (field: string) => {
        click(`p-dropdown[inputId="${field}"] .p-dropdown`);
        await fixture.whenStable();
        return Array.from(document.querySelectorAll<HTMLElement>('.p-dropdown-item'));
    };

    const choose = async (field: string, label: string) => {
        const options = await open(field);
        options.find((option) => option.textContent?.trim() === label)?.click();
        fixture.detectChanges();
        await fixture.whenStable();
    };

    const type = (value: string) => {
        const field = page.querySelector<HTMLInputElement>('#timestamp')!;
        field.value = value;
        field.dispatchEvent(new Event('input'));
    };

    beforeEach(() => {
        requests = [];
        dialogs = [];
        total = 345;
        TestBed.configureTestingModule({
            imports: [DocumentsComponent],
            providers: [
                provideNoopAnimations(),
                {
                    provide: LogsService,
                    useValue: {
                        getDocumentFilters: () => of({
                            types: ['VC-Document', 'Policy'],
                            actions: ['create-vc-document'],
                            statuses: ['ISSUE']
                        }),
                        getDocuments: (options: any) => {
                            requests.push(options);
                            return of({ items: total ? [{ ...row }] : [], total });
                        }
                    }
                },
                {
                    provide: DialogService,
                    useValue: {
                        open: (component: any, config: any) => dialogs.push({ component, config })
                    }
                }
            ]
        });
        fixture = TestBed.createComponent(DocumentsComponent);
        page = fixture.nativeElement;
        fixture.detectChanges();
    });

    it('asks once for the first page when it opens', () => {
        expect(requests).toEqual([{ pageIndex: 0, pageSize: 20 }]);
    });

    it('shows every column of a row', () => {
        const cells = Array.from(page.querySelectorAll('td')).map((cell) => cell.textContent?.trim());

        expect(cells).toEqual([
            row.topicId,
            row.consensusTimestamp,
            row.type,
            row.action,
            row.status,
            JSON.stringify(row.options),
            JSON.stringify(row.files),
            JSON.stringify(row.documents)
        ]);
    });

    it('offers None and the values that came from the server', async () => {
        const options = await open('type');

        expect(options.map((option) => option.textContent?.trim())).toEqual(['None', 'VC-Document', 'Policy']);
    });

    it('asks for the chosen type, action and status', async () => {
        await choose('type', 'Policy');
        await choose('action', 'create-vc-document');
        await choose('status', 'ISSUE');

        expect(lastRequest()).toEqual({
            pageIndex: 0,
            pageSize: 20,
            type: 'Policy',
            action: 'create-vc-document',
            status: 'ISSUE'
        });
    });

    it('leaves a filter empty after None', async () => {
        await choose('action', 'create-vc-document');
        await choose('action', 'None');

        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20 });
        expect(page.querySelector('p-dropdown[inputId="action"] .p-dropdown-label')?.textContent?.trim()).toBe('');
    });

    it('sorts a column up, then down, then not at all', () => {
        const sorted = [1, 2, 3].map(() => {
            click('th.column-action');
            return lastRequest();
        });

        expect(sorted).toEqual([
            { pageIndex: 0, pageSize: 20, orderDir: 'ASC', orderField: 'action' },
            { pageIndex: 0, pageSize: 20, orderDir: 'DESC', orderField: 'action' },
            { pageIndex: 0, pageSize: 20 }
        ]);
    });

    it('shows which rows are open', () => {
        const report = () => page.querySelector('.p-paginator-current')?.textContent?.trim();
        expect(page.querySelector('.table-paginator span')?.textContent).toBe('Items per page:');
        expect(report()).toBe('1 – 20 of 345');

        click('.p-paginator-last');
        expect(report()).toBe('341 – 345 of 345');

        total = 0;
        click('th.column-type');
        expect(report()).toBe('0 of 0');
    });

    it('searches only by a full timestamp and starts again with the first page', () => {
        click('.p-paginator-next');
        type('1706817538');
        expect(requests.length).toBe(2);

        type('1706817538.066128662');
        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20, timestamp: '1706817538.066128662' });
    });

    it('opens the options, the links and the files in the dialog', () => {
        click('td.column-options');
        click('td.column-links');
        click('td.column-files');

        expect(dialogs.map((dialog) => dialog.component)).toEqual([DataDialog, DataDialog, DataDialog]);
        expect(dialogs.map((dialog) => dialog.config.data.data)).toEqual([
            JSON.stringify(row.options, null, 4),
            JSON.stringify(row.files, null, 4),
            JSON.stringify([{ id: 'urn:1' }], null, 4)
        ]);
    });

    it('ends a long text inside of its column', () => {
        for (const cell of Array.from(page.querySelectorAll('td'))) {
            expect(getComputedStyle(cell).overflow).toBe('hidden');
            expect(getComputedStyle(cell).textOverflow).toBe('ellipsis');
        }
    });

    it('makes room for the bar of the header and keeps its own height', () => {
        const box = (selector: string) => page.querySelector(selector)!.getBoundingClientRect();
        const filters = () => box('.table-filters').top - box('.table').top;
        const paginator = () => box('.table-paginator').top - box('.table').top;
        const before = { filters: filters(), paginator: paginator(), height: box('.table').height };
        const bar = document.createElement('div');
        bar.className = 'header-progress-bar';

        document.body.append(bar);
        const after = { filters: filters(), paginator: paginator(), height: box('.table').height };
        bar.remove();

        expect(after).toEqual({ ...before, filters: before.filters + 24 });
        expect(filters()).toBe(before.filters);
    });
});
