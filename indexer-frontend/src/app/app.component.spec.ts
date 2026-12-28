import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import en from '../assets/i18n/en.json';
import { AppComponent } from './app.component';
import { appConfig } from './app.config';

describe('AppComponent', () => {
    const menus = {
        [en.header.accounts]: ['/registries', '/registry-users'],
        [en.header.methodologies]: [
            '/policies',
            '/tools',
            '/modules',
            '/schemas',
            '/tokens',
            '/roles',
            '/statistics',
            '/labels',
            '/formulas'
        ],
        [en.header.documents]: [
            '/did-documents',
            '/vc-documents',
            '/vp-documents',
            '/statistic-documents',
            '/label-documents'
        ],
        [en.header.others]: ['/nfts', '/topics', '/contracts']
    };

    let fixture: ComponentFixture<AppComponent>;
    let page: HTMLElement;
    let http: HttpTestingController;
    let router: Router;

    const button = (label: string) =>
        Array.from(page.querySelectorAll<HTMLElement>('.header-nav-menu'))
            .find((item) => item.textContent!.trim() === label)!;

    const links = () => Array.from(page.querySelectorAll<HTMLAnchorElement>('.p-menu a'));

    const expectLinks = (addresses: string[]) => vi.waitFor(() => {
        fixture.detectChanges();
        expect(links().map((link) => link.getAttribute('href'))).toEqual(addresses);
    });

    const navigation = () =>
        firstValueFrom(router.events.pipe(filter((event) => event instanceof NavigationEnd)));

    const distanceToMiddle = (iconElement: Element, fieldElement: Element) => {
        const field = fieldElement.getBoundingClientRect();
        const icon = iconElement.getBoundingClientRect();
        return icon.top + icon.height / 2 - field.top - field.height / 2;
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [...appConfig.providers, provideHttpClientTesting()]
        });
        fixture = TestBed.createComponent(AppComponent);
        page = fixture.nativeElement;
        http = TestBed.inject(HttpTestingController);
        router = TestBed.inject(Router);
        fixture.detectChanges();
        http.expectOne('/assets/i18n/en.json').flush(en);
        fixture.detectChanges();
    });

    it('shows the name of the application', () => {
        expect(page.querySelector('.header-logo__name')!.textContent!.trim()).toBe(en.header.name);
    });

    for (const [label, addresses] of Object.entries(menus)) {
        it(`opens and closes the menu "${label}"`, async () => {
            expect(links()).toEqual([]);

            button(label).click();
            await expectLinks(addresses);

            button(label).click();
            await expectLinks([]);
        });
    }

    it('keeps the space around the entries of a menu', async () => {
        button(en.header.accounts).click();
        await expectLinks(menus[en.header.accounts]);

        for (const link of links()) {
            expect(parseFloat(getComputedStyle(link).paddingLeft)).toBeGreaterThan(0);
            expect(parseFloat(getComputedStyle(link).paddingTop)).toBeGreaterThan(0);
        }
    });

    it('opens the chosen page and closes the menu', async () => {
        const opened = navigation();
        button(en.header.others).click();
        await expectLinks(menus[en.header.others]);

        links()[1].click();
        await opened;

        expect(router.url).toBe('/topics');
        await expectLinks([]);
    });

    it('keeps the search icon at the left end of the field', () => {
        const field = page.querySelector('.header-nav-search input')!.getBoundingClientRect();
        const icon = page.querySelector('.header-nav-search .pi-search')!.getBoundingClientRect();

        expect(icon.left).toBeGreaterThanOrEqual(field.left);
        expect(icon.left - field.left).toBeLessThan(20);
        expect(icon.top).toBeGreaterThanOrEqual(field.top);
        expect(icon.bottom).toBeLessThanOrEqual(field.bottom);
    });

    it('keeps the search icon in the middle of the field in the header', () => {
        const search = page.querySelector('.header-nav-search')!;

        expect(distanceToMiddle(search.querySelector('.pi-search')!, search.querySelector('input')!)).toBeCloseTo(0, 1);
    });

    for (const url of ['/', '/search', '/priority-queue']) {
        it(`keeps the search icon in the middle of the field on ${url}`, async () => {
            await router.navigateByUrl(url);
            fixture.detectChanges();

            const field = page.querySelector('router-outlet + * p-iconField')!;

            expect(distanceToMiddle(field.querySelector('.pi-search')!, field)).toBeCloseTo(0, 1);
        });
    }

    it('searches from the header', async () => {
        const opened = navigation();
        const field = page.querySelector<HTMLInputElement>('.header-nav-search input')!;
        field.value = 'solar';
        field.dispatchEvent(new Event('input'));

        page.querySelector('.header-nav-search form')!.dispatchEvent(new Event('submit', { cancelable: true }));
        await opened;

        expect(router.url).toBe('/search?search=solar');
    });

    it('shows how much data is still being loaded', () => {
        http.expectOne((request) => request.url.endsWith('/landing/data-loading-progress'))
            .flush({ loadedCount: 30, total: 100 });
        fixture.detectChanges();

        expect(page.querySelector('.header-progress-bar')!.textContent).toContain(`70 ${en.header.left}`);
    });
});
