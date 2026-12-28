import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TRANSLOCO_LOADER } from '@jsverse/transloco';
import { MessageService } from 'primeng/api';
import { filter, firstValueFrom, of } from 'rxjs';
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
        Array.from(harness.routeNativeElement!.querySelectorAll('.filters__keywords .p-chip-label'))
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

    const search = async (action: () => void) => {
        const addressChanged = firstValueFrom(router.events.pipe(filter((event) => event instanceof NavigationEnd)));
        action();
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
