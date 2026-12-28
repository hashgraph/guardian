import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TRANSLOCO_LOADER } from '@jsverse/transloco';
import { MessageService } from 'primeng/api';
import { filter, firstValueFrom, of } from 'rxjs';
import { userEvent } from 'vitest/browser';
import { appConfig } from '../../app.config';
import en from '../../../assets/i18n/en.json';

const lists = [
    'contracts',
    'did-documents',
    'formulas',
    'label-documents',
    'labels',
    'modules',
    'policies',
    'registries',
    'registry-users',
    'roles',
    'schemas',
    'schemas-packages',
    'statistic-documents',
    'statistics',
    'tools',
    'topics',
    'vc-documents',
    'vp-documents'
];

describe('Keywords of the lists', () => {
    let harness: RouterTestingHarness;
    let router: Router;
    let http: HttpTestingController;

    const field = () => harness.routeNativeElement!.querySelector<HTMLInputElement>('.filters__keywords input')!;

    const words = () =>
        Array.from(harness.routeNativeElement!.querySelectorAll<HTMLElement>('.filters__keywords .p-chip-label'))
            .filter((word) => word.checkVisibility())
            .map((word) => word.textContent!.trim());

    const lastSearch = () => http.match((request) => request.url.includes('/entities/')).at(-1)!.request.params;

    const keywordsInAddress = () => router.parseUrl(router.url).queryParams['keywords'];

    const open = (url: string) => harness.navigateByUrl(url);

    const type = (value: string) => {
        field().value = value;
        field().dispatchEvent(new Event('input', { bubbles: true }));
    };

    const press = (code: string) => {
        field().dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
        harness.detectChanges();
    };

    const search = async (action: () => unknown) => {
        const addressChanged = firstValueFrom(router.events.pipe(filter((event) => event instanceof NavigationEnd)));
        await action();
        await addressChanged;
        harness.detectChanges();
    };

    const add = (word: string) => search(() => {
        type(word);
        press('Enter');
    });

    beforeEach(async () => {
        TestBed.configureTestingModule({
            providers: [
                ...appConfig.providers,
                provideHttpClientTesting(),
                MessageService,
                { provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => of(en) } }
            ]
        });
        harness = await RouterTestingHarness.create();
        router = TestBed.inject(Router);
        http = TestBed.inject(HttpTestingController);
    });

    for (const list of lists) {
        it(`searches in ${list}`, async () => {
            await open(`/${list}`);
            expect(lastSearch().has('keywords')).toBe(false);
            expect(field().placeholder).toBe(en.grid.filter.keyword);

            await add('solar');
            await add('wind');

            expect(words()).toEqual(['solar', 'wind']);
            expect(field().value).toBe('');
            expect(keywordsInAddress()).toBe('["solar","wind"]');
            expect(lastSearch().get('keywords')).toBe('["solar","wind"]');
        });
    }

    it('shows the words from the address and searches by them', async () => {
        await open(`/contracts?keywords=${encodeURIComponent('["solar","wind"]')}`);
        harness.detectChanges();

        expect(words()).toEqual(['solar', 'wind']);
        expect(lastSearch().get('keywords')).toBe('["solar","wind"]');
    });

    it('goes back to the first page', async () => {
        await open('/contracts?pageIndex=3&pageSize=25');
        expect(lastSearch().get('pageIndex')).toBe('3');

        await add('solar');

        const params = lastSearch();
        expect(params.get('pageIndex')).toBe('0');
        expect(params.get('pageSize')).toBe('25');
    });

    it('keeps the same word twice', async () => {
        await open('/contracts');

        await add('solar');
        await add('solar');

        expect(words()).toEqual(['solar', 'solar']);
        expect(keywordsInAddress()).toBe('["solar","solar"]');
    });

    it('adds a word without the spaces around it', async () => {
        await open('/contracts');

        await add('  solar farm ');

        expect(words()).toEqual(['solar farm']);
        expect(keywordsInAddress()).toBe('["solar farm"]');
    });

    it('ignores a text of spaces only', async () => {
        await open('/contracts');

        type('   ');
        press('Enter');

        expect(words()).toEqual([]);
        expect(router.url).toBe('/contracts');
    });

    it('adds nothing when the field loses the focus or the Tab key is pressed', async () => {
        await open('/contracts');

        type('solar');
        press('Tab');
        field().dispatchEvent(new Event('blur'));
        harness.detectChanges();

        expect(words()).toEqual([]);
        expect(field().value).toBe('solar');
        expect(router.url).toBe('/contracts');
    });

    it('removes the last word with Backspace only when the field is empty', async () => {
        await open('/contracts');
        await add('solar');
        await add('wind');

        type('wa');
        press('Backspace');
        expect(words()).toEqual(['solar', 'wind']);

        type('');
        await search(() => press('Backspace'));
        expect(words()).toEqual(['solar']);
        expect(keywordsInAddress()).toBe('["solar"]');

        await search(() => press('Backspace'));
        expect(words()).toEqual([]);
        expect(keywordsInAddress()).toBeUndefined();
        expect(lastSearch().has('keywords')).toBe(false);
    });

    const crosses = () => harness.routeNativeElement!.querySelectorAll<HTMLElement>('.filters__keywords .p-chip-remove-icon');

    for (const list of lists) {
        it(`never stops at a cross with the Tab key in ${list}`, async () => {
            await open(`/${list}?keywords=${encodeURIComponent('["sun","rain","sun"]')}`);
            harness.detectChanges();
            expect(words()).toEqual(['sun', 'rain', 'sun']);
            const before = document.createElement('button');
            field().closest('.filters__keywords')!.before(before);

            field().focus();
            await userEvent.tab({ shift: true });
            expect(document.activeElement).toBe(before);

            await userEvent.tab();
            expect(document.activeElement).toBe(field());
            expect(Array.from(crosses()).map((cross) => cross.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true']);
        });
    }

    for (const { steps, left } of [
        { steps: 1, left: ['sun', 'rain'] },
        { steps: 2, left: ['sun', 'sun'] },
        { steps: 3, left: ['rain', 'sun'] }
    ]) {
        it(`removes the chosen word with Backspace after ${steps} x arrow left and shows the others`, async () => {
            await open('/contracts');
            for (const word of ['sun', 'rain', 'sun']) {
                await add(word);
            }

            field().focus();
            await userEvent.keyboard('{ArrowLeft}'.repeat(steps));
            await search(() => userEvent.keyboard('{Backspace}'));

            expect(words()).toEqual(left);
            expect(keywordsInAddress()).toBe(JSON.stringify(left));
            expect(lastSearch().get('keywords')).toBe(JSON.stringify(left));
        });
    }

    for (const key of ['Enter', 'Backspace']) {
        it(`shows the words of the address after Shift+Tab and ${key}`, async () => {
            await open('/contracts');
            await add('sun');
            await add('sun');
            const before = document.createElement('button');
            field().closest('.filters__keywords')!.before(before);

            field().focus();
            await userEvent.tab({ shift: true });
            await userEvent.tab({ shift: true });
            await userEvent.keyboard(`{${key}}`);
            await harness.fixture.whenStable();
            harness.detectChanges();

            expect(words()).toEqual(JSON.parse(keywordsInAddress()));
        });
    }

    it('keeps one of two equal words on the screen after a click on a cross', async () => {
        await open('/contracts');
        await add('sun');
        await add('sun');

        await search(() => userEvent.click(crosses()[0]));

        expect(words()).toEqual(['sun']);
        expect(keywordsInAddress()).toBe('["sun"]');
        expect(lastSearch().get('keywords')).toBe('["sun"]');
    });

    for (const list of lists) {
        it(`keeps the text without Enter when only the page changes in ${list}`, async () => {
            await open(`/${list}`);
            await add('wind');
            await add('wind');
            type('sun');

            await search(() => router.navigate([], { queryParams: { pageIndex: 1 }, queryParamsHandling: 'merge' }));

            expect(field().value).toBe('sun');
            expect(words()).toEqual(['wind', 'wind']);
            expect(keywordsInAddress()).toBe('["wind","wind"]');
            const params = lastSearch();
            expect(params.get('pageIndex')).toBe('1');
            expect(params.get('keywords')).toBe('["wind","wind"]');

            await search(() => press('Enter'));

            expect(field().value).toBe('');
            expect(words()).toEqual(['wind', 'wind', 'sun']);
            expect(keywordsInAddress()).toBe('["wind","wind","sun"]');
            expect(lastSearch().get('keywords')).toBe('["wind","wind","sun"]');
        });
    }

    const element = <T extends HTMLElement>(selector: string) => harness.routeNativeElement!.querySelector<T>(selector)!;

    for (const { name, action, changed } of [
        {
            name: 'the next page',
            action: () => userEvent.click(element('.table-paginator .pi-angle-right')),
            changed: { pageIndex: '1' }
        },
        {
            name: 'another page size',
            action: async () => {
                await userEvent.click(element('.table-paginator [role="combobox"]'));
                await userEvent.click(document.querySelectorAll<HTMLElement>('.p-select-option')[2]);
            },
            changed: { pageSize: '50' }
        },
        {
            name: 'sorting',
            action: () => userEvent.click(element('.table-head__cell[sorting]')),
            changed: { orderDir: null, orderField: null }
        },
        {
            name: 'another filter',
            action: () => userEvent.fill(element('.filters__fields input'), '0.0.1'),
            changed: { topicId: '0.0.1' }
        }
    ]) {
        it(`keeps the text without Enter after ${name}`, async () => {
            await open('/contracts');
            await add('wind');
            http.match((request) => request.url.includes('/entities/')).at(-1)!
                .flush({ items: [{ consensusTimestamp: '1' }], total: 100 });
            harness.detectChanges();
            type('sun');
            expect(router.parseUrl(router.url).queryParams['orderDir']).toBe('DESC');

            await search(action);

            const params = lastSearch();
            for (const [key, value] of Object.entries(changed)) {
                expect(params.get(key)).toBe(value);
            }
            expect(field().value).toBe('sun');
            expect(words()).toEqual(['wind']);
            expect(keywordsInAddress()).toBe('["wind"]');
            expect(params.get('keywords')).toBe('["wind"]');
        });
    }

    it('shows the words of the address after Back and Forward', async () => {
        const location = TestBed.inject(Location);
        router.setUpLocationChangeListener();
        await open('/contracts');
        await add('sun');
        await add('sun');
        await add('rain');

        for (const { action, left } of [
            { action: () => location.back(), left: ['sun', 'sun'] },
            { action: () => location.back(), left: ['sun'] },
            { action: () => location.forward(), left: ['sun', 'sun'] },
            { action: () => location.forward(), left: ['sun', 'sun', 'rain'] }
        ]) {
            await search(action);

            expect(words()).toEqual(left);
            expect(keywordsInAddress()).toBe(JSON.stringify(left));
            expect(lastSearch().get('keywords')).toBe(JSON.stringify(left));
        }
    });

    const longWord = `did:hedera:testnet:${'2naXnVQ86KZySwwW'.repeat(12)}`;

    const expectCrossesInside = () => {
        const box = element('.filters__keywords .p-autocomplete-input-multiple').getBoundingClientRect();
        for (const cross of Array.from(crosses())) {
            const { left, right, top, bottom, width } = cross.getBoundingClientRect();
            expect(width).toBeGreaterThan(0);
            expect(left).toBeGreaterThanOrEqual(box.left);
            expect(right).toBeLessThanOrEqual(box.right);
            expect(top).toBeGreaterThanOrEqual(box.top);
            expect(bottom).toBeLessThanOrEqual(box.bottom);
        }
    };

    for (const list of lists) {
        it(`shows the cross of a very long word and removes the word with a click in ${list}`, async () => {
            await open(`/${list}?keywords=${encodeURIComponent(JSON.stringify(['sun', longWord, 'rain']))}`);
            harness.detectChanges();
            expect(words()).toEqual(['sun', longWord, 'rain']);

            for (const width of [500, 900, 1400]) {
                harness.routeNativeElement!.style.width = `${width}px`;
                expectCrossesInside();
            }

            await search(() => userEvent.click(crosses()[1]));

            expect(words()).toEqual(['sun', 'rain']);
            expect(keywordsInAddress()).toBe('["sun","rain"]');
            expect(lastSearch().get('keywords')).toBe('["sun","rain"]');
        });
    }

    it('shows short words side by side and a long text with spaces in full', async () => {
        const text = 'solar farm in the north '.repeat(12).trim();
        await open(`/contracts?keywords=${encodeURIComponent(JSON.stringify(['sun', 'rain', text]))}`);
        harness.detectChanges();
        harness.routeNativeElement!.style.width = '900px';

        const labels = Array.from(harness.routeNativeElement!.querySelectorAll<HTMLElement>('.filters__keywords .p-chip-label'));
        expect(labels[1].getBoundingClientRect().top).toBe(labels[0].getBoundingClientRect().top);
        expect(labels[2].clientHeight).toBeGreaterThan(labels[0].clientHeight * 2);
        for (const label of labels) {
            expect(label.scrollWidth).toBe(label.clientWidth);
            expect(label.scrollHeight).toBe(label.clientHeight);
        }
        expectCrossesInside();
    });

    it('removes the word whose cross is clicked', async () => {
        await open('/contracts');
        await add('solar');
        await add('wind');

        const cross = harness.routeNativeElement!.querySelector('.filters__keywords .p-chip [data-p-icon="times-circle"]')!;
        await search(() => cross.dispatchEvent(new MouseEvent('click', { bubbles: true })));

        expect(words()).toEqual(['wind']);
        expect(keywordsInAddress()).toBe('["wind"]');
    });
});
