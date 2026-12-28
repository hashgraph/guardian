import { Location } from '@angular/common';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TRANSLOCO_LOADER } from '@jsverse/transloco';
import { provideEchartsCore } from 'ngx-echarts';
import { filter, firstValueFrom, of } from 'rxjs';
import { ProjectLocationsComponent } from '@components/project-locations/project-locations.component';
import { AnalyticsService } from '@services/analytics.service';
import { EntitiesService } from '@services/entities.service';
import { SettingsService } from '@services/settings.service';
import { appConfig } from '../../app.config';
import en from '../../../assets/i18n/en.json';
import { VcDocumentDetailsComponent } from './vc-document-details/vc-document-details.component';

interface DetailsTab {
    label: string;
    name: string;
    content: string;
}

interface DetailsPage {
    title: string;
    url: string;
    request: string;
    tabs: DetailsTab[];
    item?: object;
    onlyRow?: boolean;
    absentNames?: string[];
    labelsWithoutItem?: string[];
}

@Component({ selector: 'app-project-locations', template: '' })
class MapStub {
    @Input() geoShapes: unknown;
}

const overview = { label: 'Overview', name: 'overview', content: 'app-overview-form' };
const activity = { label: 'Activity', name: 'activity', content: 'app-activity' };
const file = { label: 'Document', name: 'document', content: '.document-cid' };
const relationships = { label: 'Relationships', name: 'relationships', content: '.relationships-chart' };
const changes = { label: 'History', name: 'history', content: 'app-table' };
const labels = { label: 'Labels', name: 'labels', content: 'app-table' };
const origin = { label: 'Origin', name: 'origin', content: 'app-compare' };
const derivations = { label: 'Derivations', name: 'derivations', content: 'app-derivations' };
const raw = { label: 'Raw data', name: 'raw', content: '.text-area-container textarea' };

const documentTabs = [
    overview,
    file,
    { label: 'Comments', name: 'comments', content: '.comments-header' },
    changes,
    relationships,
    raw
];

const pages: DetailsPage[] = [
    {
        title: 'contract',
        url: '/contracts/1',
        request: 'getContract',
        tabs: [overview, raw],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'DID document',
        url: '/did-documents/1',
        request: 'getDidDocument',
        tabs: [overview, file, raw],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'formula',
        url: '/formulas/1',
        request: 'getFormula',
        tabs: [overview, { label: 'View', name: 'view', content: 'app-formula-view' }, file, raw],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'label',
        url: '/labels/1',
        request: 'getLabel',
        tabs: [overview, activity, raw],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'label document',
        url: '/label-documents/1',
        request: 'getLabelDocument',
        tabs: [
            overview,
            { ...file, name: 'documents' },
            { label: 'View', name: 'view', content: '.step-container' },
            changes,
            relationships,
            raw
        ],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'module',
        url: '/modules/1',
        request: 'getModule',
        tabs: [overview, raw],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'NFT',
        url: '/nfts/0.0.1/1',
        request: 'getNFT',
        tabs: [overview, changes, labels, raw],
        onlyRow: true
    },
    {
        title: 'policy',
        url: '/policies/1',
        request: 'getPolicy',
        tabs: [overview, activity, relationships, raw],
        absentNames: ['origin', 'derivations'],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'policy with an origin',
        url: '/policies/1',
        request: 'getPolicy',
        item: { options: { originalMessageId: '1' } },
        tabs: [overview, activity, relationships, raw, origin],
        absentNames: ['derivations']
    },
    {
        title: 'policy with an origin and derivations',
        url: '/policies/1',
        request: 'getPolicy',
        item: { options: { originalMessageId: '1' }, analytics: { derivationsCount: 1 } },
        tabs: [overview, activity, relationships, raw, origin, derivations]
    },
    {
        title: 'policy with derivations only',
        url: '/policies/1',
        request: 'getPolicy',
        item: { analytics: { derivationsCount: 1 } },
        tabs: [overview, activity, relationships, raw, { ...derivations, name: 'origin' }],
        absentNames: ['derivations']
    },
    {
        title: 'registry',
        url: '/registries/1',
        request: 'getRegistry',
        tabs: [overview, activity, relationships, raw],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'registry user',
        url: '/registry-users/1',
        request: 'getRegistryUser',
        tabs: [overview, { ...activity, name: 'users' }, raw],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'role',
        url: '/roles/1',
        request: 'getRole',
        tabs: [overview, { ...activity, name: 'document' }, { ...raw, name: 'activity' }],
        absentNames: ['raw'],
        labelsWithoutItem: ['Activity', 'Raw data']
    },
    {
        title: 'schema',
        url: '/schemas/1',
        request: 'getSchema',
        tabs: [overview, file, { label: 'Tree', name: 'tree', content: '.schema-tree-container' }, activity, raw],
        labelsWithoutItem: ['Activity', 'Raw data']
    },
    {
        title: 'schemas package',
        url: '/schemas-packages/1',
        request: 'getSchemasPackage',
        tabs: [overview, file, activity, raw],
        labelsWithoutItem: ['Activity', 'Raw data']
    },
    {
        title: 'statistic',
        url: '/statistics/1',
        request: 'getStatistic',
        tabs: [overview, activity, raw],
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'statistic document',
        url: '/statistic-documents/1',
        request: 'getVcDocument',
        tabs: documentTabs,
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'token',
        url: '/tokens/1',
        request: 'getToken',
        tabs: [overview, labels, raw],
        onlyRow: true
    },
    {
        title: 'tool',
        url: '/tools/1',
        request: 'getTool',
        tabs: [overview, { label: 'Content', name: 'content', content: 'app-activity' }, raw],
        labelsWithoutItem: ['Content', 'Raw data']
    },
    {
        title: 'topic',
        url: '/topics/1',
        request: 'getTopic',
        tabs: [overview, { ...activity, label: 'Content' }, raw],
        labelsWithoutItem: ['Content', 'Raw data']
    },
    {
        title: 'VC document',
        url: '/vc-documents/1',
        request: 'getVcDocument',
        tabs: documentTabs,
        labelsWithoutItem: ['Raw data']
    },
    {
        title: 'VP document',
        url: '/vp-documents/1',
        request: 'getVpDocument',
        tabs: [overview, { ...file, name: 'documents' }, changes, relationships, labels, raw],
        labelsWithoutItem: ['Raw data']
    }
];

describe('Tabs of the detail pages', () => {
    let harness: RouterTestingHarness;
    let router: Router;
    let result: any;

    const withoutItem = () => ({
        id: '1',
        row: { consensusTimestamp: '1706817538.066128662' }
    });

    const withItem = (item: object = {}) => ({
        ...withoutItem(),
        item: {
            consensusTimestamp: '1706817538.066128662',
            files: ['QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWWU3cV'],
            documents: ['{"id":"1"}'],
            options: {},
            ...item
        },
        activity: { topics: 1 },
        label: {}
    });

    const page = (): any => harness.routeDebugElement!.componentInstance;

    const tabList = (index = 0) =>
        harness.routeNativeElement!.querySelectorAll('p-tablist')[index].querySelectorAll<HTMLElement>('p-tab');

    const text = (tab: HTMLElement) => tab.textContent!.trim();

    const tabLabels = () => Array.from(tabList()).map(text);

    const openTabs = (index = 0) =>
        Array.from(tabList(index)).filter((tab) => tab.getAttribute('aria-selected') === 'true').map(text);

    const openPanels = () =>
        Array.from(harness.routeNativeElement!.querySelector('p-tabpanels')!.children as HTMLCollectionOf<HTMLElement>)
            .filter((panel) => !panel.hidden);

    const finishLoading = () => {
        harness.detectChanges();
        page().loading = false;
        harness.detectChanges();
    };

    const open = async (url: string) => {
        await harness.navigateByUrl(url);
        finishLoading();
    };

    const choose = async (index: number) => {
        const addressChanged = firstValueFrom(router.events.pipe(filter((event) => event instanceof NavigationEnd)));
        tabList()[index].click();
        await addressChanged;
        finishLoading();
    };

    const expectOpen = (tab: DetailsTab) => {
        expect(openTabs()).toEqual([tab.label]);
        const panels = openPanels();
        expect(panels.length).toBe(1);
        expect(panels[0].querySelector(tab.content)).not.toBeNull();
    };

    const start = async (request: string) => {
        const chart = () => of({ relationships: [], links: [], categories: [] });
        TestBed.configureTestingModule({
            providers: [
                ...appConfig.providers,
                provideHttpClientTesting(),
                provideEchartsCore({ echarts: () => new Promise(() => undefined) }),
                { provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => of(en) } },
                { provide: SettingsService, useValue: { getHederaNetExplorer: () => of(null) } },
                {
                    provide: AnalyticsService,
                    useValue: {
                        comparePolicyOriginal: () => of(null),
                        getDerivations: () => of({ items: [], total: 0 })
                    }
                },
                {
                    provide: EntitiesService,
                    useValue: {
                        getPolicyRelationships: chart,
                        getRegistryRelationships: chart,
                        getVcRelationships: chart,
                        getVpRelationships: chart,
                        getFormulaRelationships: () => of({}),
                        getSchemaTree: () => of({ root: { label: 'Schema', data: { id: '1' }, children: [] } }),
                        getVcDiscussions: () => of([]),
                        [request]: () => of(result)
                    }
                }
            ]
        });
        harness = await RouterTestingHarness.create();
        router = TestBed.inject(Router);
    };

    for (const { title, url, request, tabs, item, onlyRow, absentNames, labelsWithoutItem } of pages) {
        describe(title, () => {
            beforeEach(async () => {
                result = onlyRow ? { ...withoutItem(), history: [] } : withItem(item);
                await start(request);
            });

            it('opens the first tab when the address names no tab', async () => {
                await open(url);

                expect(tabLabels()).toEqual(tabs.map((tab) => tab.label));
                expectOpen(tabs[0]);
                expect(router.url).toBe(url);
            });

            it('writes every chosen tab into the address', async () => {
                await open(url);

                for (const index of [...tabs.keys()].reverse()) {
                    await choose(index);

                    expectOpen(tabs[index]);
                    expect(router.url).toBe(`${url}?tab=${tabs[index].name}`);
                }
            });

            for (const tab of tabs) {
                it(`opens ${tab.label} from the address`, async () => {
                    await open(`${url}?tab=${tab.name}`);

                    expectOpen(tab);
                    expect(router.url).toBe(`${url}?tab=${tab.name}`);
                });
            }

            for (const name of ['unknown', ...(absentNames || [])]) {
                it(`opens the first tab when the address asks for "${name}"`, async () => {
                    await open(`${url}?tab=${name}`);

                    expectOpen(tabs[0]);
                });
            }

            if (labelsWithoutItem) {
                it('shows the remaining tabs when only the raw data is known', async () => {
                    result = withoutItem();
                    await open(url);

                    expect(tabLabels()).toEqual(labelsWithoutItem);
                    expect(openTabs()).toEqual([labelsWithoutItem[0]]);

                    if (labelsWithoutItem.length > 1) {
                        await choose(labelsWithoutItem.length - 1);

                        expectOpen(raw);
                        expect(router.url).toBe(`${url}?tab=raw`);
                    }
                });
            }
        });
    }

    it('finishes the loading of a label document when only the raw data is known', async () => {
        result = withoutItem();
        await start('getLabelDocument');
        await harness.navigateByUrl('/label-documents/1');

        await vi.waitFor(() => {
            harness.detectChanges();
            expect(tabLabels()).toEqual(['Raw data']);
        }, { timeout: 3000 });
        expectOpen(raw);
    });

    it('closes and opens the branches of the schema tree with the arrows', async () => {
        const node = (label: string, children: any[] = []) => ({ label, data: { id: label }, expanded: true, children });
        result = withItem();
        await start('getSchema');
        TestBed.inject(EntitiesService).getSchemaTree = () =>
            of({ root: node('Root', [node('Left', [node('Leaf')]), node('Right')]) }) as any;
        await open('/schemas/1?tab=tree');
        const boxes = () => Array.from(harness.routeNativeElement!.querySelectorAll<HTMLElement>('.p-organizationchart-node'));
        const box = (label: string) => boxes().find((item) => item.textContent!.trim() === label)!;
        const arrow = (label: string) => box(label).querySelector<HTMLElement>('.p-organizationchart-node-toggle-button');
        const visible = () => boxes()
            .filter((item) => getComputedStyle(item).visibility === 'visible')
            .map((item) => item.textContent!.trim());

        expect(['Root', 'Left', 'Leaf', 'Right'].filter((label) => arrow(label))).toEqual(['Root', 'Left']);

        arrow('Left')!.click();
        harness.detectChanges();
        expect(visible()).toEqual(['Root', 'Left', 'Right']);

        arrow('Left')!.click();
        harness.detectChanges();
        expect(visible()).toEqual(['Root', 'Left', 'Leaf', 'Right']);
        expect(router.url).toBe('/schemas/1?tab=tree');
    });

    it('keeps the other parameters of the address and adds no step to the browser history', async () => {
        result = withItem();
        await start('getContract');
        await open('/contracts/1?from=list');
        const location = TestBed.inject(Location);
        const go = vi.spyOn(location, 'go');
        const replaceState = vi.spyOn(location, 'replaceState');

        await choose(1);

        expect(router.url).toBe('/contracts/1?from=list&tab=raw');
        expect(replaceState).toHaveBeenCalledTimes(1);
        expect(go).not.toHaveBeenCalled();
    });

    for (const [url, request] of [
        ['/vc-documents/1?tab=comments', 'getVcDocument'],
        ['/vc-documents/1?tab=document', 'getVcDocument'],
        ['/vp-documents/1?tab=documents', 'getVpDocument'],
        ['/did-documents/1?tab=document', 'getDidDocument'],
        ['/label-documents/1?tab=documents', 'getLabelDocument'],
        ['/schemas/1?tab=document', 'getSchema'],
        ['/schemas-packages/1?tab=document', 'getSchemasPackage']
    ]) {
        it(`gives the focus to no button when ${url} opens`, async () => {
            result = withItem({ documents: [null] });
            await start(request);
            await open(url);

            const buttons = Array.from(harness.routeNativeElement!.querySelectorAll('p-button button'));

            expect(buttons.length).toBeGreaterThan(0);
            expect(buttons.filter((item) => item.hasAttribute('autofocus'))).toEqual([]);
            expect(buttons).not.toContain(document.activeElement);
        });
    }

    const openAnswers = async () => {
        const config = {
            children: [{
                id: '1',
                type: 'rules',
                name: 'Rules',
                title: 'Rules',
                tag: 'Rules',
                config: {
                    variables: [],
                    scores: [{
                        id: 'score',
                        type: 'number',
                        description: 'Is the project complete?',
                        relationships: [],
                        options: [{ description: 'Yes', value: 1 }, { description: 'No', value: 2 }]
                    }],
                    formulas: []
                }
            }]
        };
        result = {
            ...withItem({ documents: ['{"id":"1","verifiableCredential":[{"credentialSubject":[{}]},{"credentialSubject":[{}]},{"credentialSubject":[{"score":"No"}]}]}'] }),
            label: { analytics: { config: { name: 'Label', config } } }
        };
        await start('getLabelDocument');
        await open('/label-documents/1?tab=view');

        const answers = Array.from(harness.routeNativeElement!.querySelectorAll<HTMLInputElement>('p-radioButton input'));
        expect(answers.length).toBe(2);
        return answers;
    };

    it('gives the focus to no answer when the view of a label document opens', async () => {
        const answers = await openAnswers();

        expect(answers.filter((item) => item.hasAttribute('autofocus'))).toEqual([]);
        expect(answers).not.toContain(document.activeElement);
    });

    it('shows the saved answer of a label document and does not let it change', async () => {
        const answers = await openAnswers();
        const chosen = () => Array.from(harness.routeNativeElement!.querySelectorAll('.option-container'))
            .filter((option) => option.querySelector('.p-radiobutton-checked'))
            .map((option) => option.textContent!.trim());
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(chosen()).toEqual(['No']);
        });

        answers[0].click();
        harness.routeNativeElement!.querySelector<HTMLElement>('.option-name')!.click();
        harness.detectChanges();

        expect(chosen()).toEqual(['No']);
        expect(answers.map((item) => item.disabled)).toEqual([true, true]);
    });

    it('does not show the hand over the answers of a label document', async () => {
        await openAnswers();
        const parts = Array.from(harness.routeNativeElement!.querySelectorAll('.option-container, .option-checkbox, .option-name'));

        expect(parts.length).toBe(6);
        expect(parts.filter((part) => getComputedStyle(part).cursor === 'pointer')).toEqual([]);
    });

    it('keeps the height of the switch between the JSON and the form', async () => {
        result = withItem();
        await start('getVcDocument');
        await open('/vc-documents/1?tab=document');

        const row = harness.routeNativeElement!.querySelector<HTMLElement>('.document-view-options')!;

        expect(row.offsetHeight).toBe(50);
        expect(row.querySelector<HTMLElement>('p-selectButton')!.offsetHeight).toBe(31);
    });

    it('switches the tabs next to the map without touching the address', async () => {
        TestBed.overrideComponent(VcDocumentDetailsComponent, {
            remove: { imports: [ProjectLocationsComponent] },
            add: { imports: [MapStub] }
        });
        result = withItem();
        await start('getVcDocument');
        await open('/vc-documents/1');
        page().geoShapes = [{ type: 'Point', coordinates: [1, 2] }];
        page().mapPoints = [{ type: 'Point', coordinates: [1, 2] }];
        harness.detectChanges();

        expect(openTabs(1)).toEqual(['JSON']);

        tabList(1)[1].click();
        harness.detectChanges();

        expect(openTabs(1)).toEqual(['Table']);
        expect(openTabs()).toEqual(['Overview']);
        expect(router.url).toBe('/vc-documents/1');
    });
});
