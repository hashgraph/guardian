import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogService } from 'primeng/dynamicdialog';
import { of } from 'rxjs';
import { LogsService } from './services/logs.service';
import { DataDialog } from './logs/data-dialog/data-dialog';
import { MessagesComponent } from './logs/messages/messages.component';

describe('MessagesComponent', () => {
    const message = JSON.stringify({ version: 1 });
    const rows = [
        {
            topicId: '0.0.1',
            consensusTimestamp: '1706817538.066128662',
            type: 'Message',
            status: 'LOADED',
            message: btoa(message)
        },
        {
            topicId: '0.0.2',
            consensusTimestamp: '1706817539.066128662',
            type: 'Chunk',
            status: 'LOADING',
            message: 'not base64!'
        }
    ];

    let fixture: ComponentFixture<MessagesComponent>;
    let page: HTMLElement;
    let requests: any[];
    let dialogs: any[];
    let total: number;

    const lastRequest = () => requests[requests.length - 1];

    const click = (selector: string) => {
        page.querySelector<HTMLElement>(selector)?.click();
        fixture.detectChanges();
    };

    const choose = async (field: string, label: string) => {
        click(`p-select[inputId="${field}"]`);
        await fixture.whenStable();
        const options = Array.from(document.querySelectorAll<HTMLElement>('.p-select-option'));
        options.find((option) => option.textContent?.trim() === label)?.click();
        fixture.detectChanges();
        await fixture.whenStable();
    };

    const range = () => page.querySelector('.p-paginator-current')?.textContent?.trim();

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
            imports: [MessagesComponent],
            providers: [
                {
                    provide: LogsService,
                    useValue: {
                        getMessages: (options: any) => {
                            requests.push(options);
                            return of({ items: total ? rows.map((row) => ({ ...row })) : [], total });
                        }
                    }
                },
                {
                    provide: DialogService,
                    useValue: {
                        open: (component: any, config: any) => {
                            dialogs.push({ component, config });
                            return null;
                        }
                    }
                }
            ]
        });
        fixture = TestBed.createComponent(MessagesComponent);
        page = fixture.nativeElement;
        fixture.detectChanges();
    });

    it('asks once for the first page when it opens', () => {
        expect(requests).toEqual([{ pageIndex: 0, pageSize: 20 }]);
    });

    it('shows the rows with the decoded message', () => {
        const cells = Array.from(page.querySelectorAll('td')).map((cell) => cell.textContent?.trim());

        expect(cells).toEqual([
            '0.0.1', '1706817538.066128662', 'Message', 'LOADED', message,
            '0.0.2', '1706817539.066128662', 'Chunk', 'LOADING', 'not base64!'
        ]);
    });

    it('sorts a column up, then down, then not at all', () => {
        const sorted = [1, 2, 3, 4].map(() => {
            click('th.column-topicId');
            return lastRequest();
        });

        expect(sorted).toEqual([
            { pageIndex: 0, pageSize: 20, orderDir: 'ASC', orderField: 'topicId' },
            { pageIndex: 0, pageSize: 20, orderDir: 'DESC', orderField: 'topicId' },
            { pageIndex: 0, pageSize: 20 },
            { pageIndex: 0, pageSize: 20, orderDir: 'ASC', orderField: 'topicId' }
        ]);
        expect(requests.length).toBe(5);
    });

    it('starts another column with the upward order', () => {
        click('th.column-topicId');
        click('th.column-topicId');
        click('th.column-type');

        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20, orderDir: 'ASC', orderField: 'type' });
    });

    it('opens the next and the last page', () => {
        click('.p-paginator-next');
        expect(lastRequest()).toEqual({ pageIndex: 1, pageSize: 20 });

        click('.p-paginator-last');
        expect(lastRequest()).toEqual({ pageIndex: 17, pageSize: 20 });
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

    it('stays on the page when the order changes', () => {
        click('.p-paginator-next');
        click('th.column-status');

        expect(lastRequest()).toEqual({ pageIndex: 1, pageSize: 20, orderDir: 'ASC', orderField: 'status' });
    });

    it('asks for the chosen type and forgets it after None', async () => {
        const shown = () => page.querySelector('p-select[inputId="type"] .p-select-label')?.textContent?.trim();

        await choose('type', 'Chunk');
        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20, type: 'Chunk' });
        expect(shown()).toBe('Chunk');

        await choose('type', 'None');
        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20 });
        expect(shown()).toBe('');
    });

    it('asks for the chosen status', async () => {
        await choose('status', 'Compressed');

        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20, status: 'COMPRESSED' });
    });

    it('asks for the typed timestamp', () => {
        const field = page.querySelector<HTMLInputElement>('#timestamp')!;
        field.value = ' 1706817538.066128662 ';
        field.dispatchEvent(new Event('input'));

        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20, timestamp: '1706817538.066128662' });
    });

    for (const [field, label] of [['type', 'Type'], ['status', 'Status']]) {
        it(`names the filter "${label}" and gives it the focus after a click on its name`, () => {
            const filter = page.querySelector<HTMLElement>(`#${field}`)!;
            const name = document.getElementById(filter.getAttribute('aria-labelledby')!)!;
            expect(name.textContent).toBe(label);

            name.click();

            expect(document.activeElement).toBe(filter);
        });
    }

    it('announces the new range of rows', () => {
        const range = page.querySelector('.p-paginator-current')!;
        expect(range.getAttribute('aria-live')).toBe('polite');

        click('.p-paginator-next');

        expect(page.querySelector('.p-paginator-current')).toBe(range);
        expect(range.textContent?.trim()).toBe('21 – 40 of 345');
    });

    for (const [field, label, value] of [['type', 'Chunk', 'Chunk'], ['status', 'Compressed', 'COMPRESSED']]) {
        it(`goes back to the first page after a new choice in "${field}"`, async () => {
            click('.p-paginator-last');

            await choose(field, label);

            expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20, [field]: value });
            expect(range()).toBe('1 – 20 of 345');
        });
    }

    it('goes back to the first page after a new timestamp, also when nothing is found', () => {
        click('.p-paginator-next');

        total = 0;
        type('1706817538.066128662');
        fixture.detectChanges();
        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20, timestamp: '1706817538.066128662' });
        expect(range()).toBe('0 of 0');

        total = 345;
        type('');
        fixture.detectChanges();
        expect(lastRequest()).toEqual({ pageIndex: 0, pageSize: 20 });
        expect(range()).toBe('1 – 20 of 345');
    });

    it('keeps the page and the range together when the page size changes', async () => {
        click('.p-paginator-next');
        click('.p-paginator-next');
        click('.p-paginator p-select');
        await fixture.whenStable();
        Array.from(document.querySelectorAll<HTMLElement>('.p-select-option'))
            .find((option) => option.textContent?.trim() === '10')!.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(lastRequest()).toEqual({ pageIndex: 4, pageSize: 10 });
        expect(range()).toBe('41 – 50 of 345');
    });

    it('opens a message as formatted JSON in the dialog', () => {
        click('td.column-message');

        expect(dialogs.length).toBe(1);
        expect(dialogs[0].component).toBe(DataDialog);
        expect(dialogs[0].config.dismissableMask).toBe(true);
        expect(dialogs[0].config.data).toEqual({ data: JSON.stringify({ version: 1 }, null, 4) });
    });

    it('opens a message that is not JSON as it came', () => {
        click('tr:last-child td.column-message');

        expect(dialogs[0].config.data).toEqual({ data: 'not base64!' });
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
