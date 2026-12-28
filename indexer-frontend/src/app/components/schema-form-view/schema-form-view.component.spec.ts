import { TestBed } from '@angular/core/testing';
import { TRANSLOCO_LOADER } from '@jsverse/transloco';
import { from, map, of, throwError } from 'rxjs';
import type { Mock } from 'vitest';
import { userEvent } from 'vitest/browser';
import { appConfig } from '../../app.config';
import en from '../../../assets/i18n/en.json';
import { EntitiesService } from '@services/entities.service';
import { ArtifactsService } from '@services/artifacts.service';
import { GzipService } from '@services/gzip.service';
import { SchemaFormViewComponent } from './schema-form-view.component';

describe('SchemaFormViewComponent', () => {

    function createComponent(): any {
        return Object.create(SchemaFormViewComponent.prototype);
    }

    function makeField(overrides: any = {}): any {
        return {
            type: 'string',
            customType: undefined,
            format: undefined,
            ...overrides,
        };
    }

    function createForm(fields: any[], values: any, analytics?: any) {
        TestBed.configureTestingModule({
            imports: [SchemaFormViewComponent],
            providers: [
                ...appConfig.providers,
                { provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => of(en) } },
                { provide: EntitiesService, useValue: {} },
                { provide: ArtifactsService, useValue: {} },
            ],
        });
        const fixture = TestBed.createComponent(SchemaFormViewComponent);
        fixture.componentRef.setInput('fields', fields);
        fixture.componentRef.setInput('values', values);
        fixture.componentRef.setInput('analytics', analytics);
        fixture.componentInstance.ngOnChanges();
        fixture.detectChanges();
        return fixture;
    }

    function renderForm(fields: any[], values: any, analytics?: any): HTMLElement {
        return createForm(fields, values, analytics).nativeElement;
    }

    describe('isRichText', () => {

        it('should recognise a Rich Text field', () => {
            const component = createComponent();
            expect(component.isRichText(makeField({ customType: 'richText' }))).toBe(true);
        });

        it('should not recognise a plain string or another custom type', () => {
            const component = createComponent();
            expect(component.isRichText(makeField())).toBe(false);
            expect(component.isRichText(makeField({ customType: 'table' }))).toBe(false);
        });
    });

    describe('isInput', () => {

        it('should not claim a Rich Text field', () => {
            const component = createComponent();
            expect(component.isInput(makeField({ customType: 'richText' }))).toBe(false);
        });

        it('should claim a string carrying a custom type it does not know', () => {
            const component = createComponent();
            expect(component.isInput(makeField({ customType: 'markdown' }))).toBe(true);
        });

        it('should still claim a plain string, number and integer', () => {
            const component = createComponent();
            expect(component.isInput(makeField())).toBe(true);
            expect(component.isInput(makeField({ type: 'number' }))).toBe(true);
            expect(component.isInput(makeField({ type: 'integer' }))).toBe(true);
        });

        it('should still refuse the types it refused before', () => {
            const component = createComponent();
            expect(component.isInput(makeField({ customType: 'table' }))).toBe(false);
            expect(component.isInput(makeField({ format: 'date' }))).toBe(false);
            expect(component.isInput(makeField({ format: 'time' }))).toBe(false);
            expect(component.isInput(makeField({ format: 'date-time' }))).toBe(false);
        });
    });

    describe('onRichTextLinkClick', () => {

        function clickOn(html: string): any {
            const host = document.createElement('div');
            host.innerHTML = html;
            const target = host.querySelector('a') || host;
            const event: any = new MouseEvent('click');
            Object.defineProperty(event, 'target', { value: target });
            return event;
        }

        it('should open a safe link in a new tab and cancel the default navigation', () => {
            const component = createComponent();
            const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
            const event = clickOn('<a href="https://example.com">link</a>');
            vi.spyOn(event, 'preventDefault').mockImplementation(() => undefined);

            component.onRichTextLinkClick(event);

            expect(event.preventDefault).toHaveBeenCalled();
            expect(openSpy).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
        });

        it('should not open an unsafe href', () => {
            const component = createComponent();
            const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

            component.onRichTextLinkClick(clickOn('<a href="javascript:alert(1)">link</a>'));

            expect(openSpy).not.toHaveBeenCalled();
        });

        it('should do nothing when the click is not on a link', () => {
            const component = createComponent();
            const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

            component.onRichTextLinkClick(clickOn('<span>text</span>'));

            expect(openSpy).not.toHaveBeenCalled();
        });
    });

    describe('getRichTextValue', () => {

        it('should render the stored Markdown as HTML', () => {
            const component = createComponent();
            expect(component.getRichTextValue('# Title')).toBe('<h1>Title</h1>');
            expect(component.getRichTextValue('- one\n- two')).toBe('<ul><li>one</li><li>two</li></ul>');
        });

        it('should mark a link for a new tab', () => {
            const component = createComponent();
            const result = component.getRichTextValue('[text](https://example.com)');
            expect(result).toContain('target="_blank"');
            expect(result).toContain('rel="noopener noreferrer"');
        });

        it('should return an empty string for a value that is not a string', () => {
            const component = createComponent();
            expect(component.getRichTextValue(null)).toBe('');
            expect(component.getRichTextValue(undefined)).toBe('');
            expect(component.getRichTextValue(42)).toBe('');
        });

        it('should not let markup inside the value become markup', () => {
            const component = createComponent();
            expect(component.getRichTextValue('<img src="x">')).toBe('<p>&lt;img src="x"&gt;</p>');
        });
    });

    describe('rich text images', () => {
        const cid = 'bafkreiabcdef123456';
        const reference = 'ipfs://' + cid;
        const markdown = `Before\n\n![Site photo](${reference})`;
        const png = Uint8Array.from(atob(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII='
        ), character => character.charCodeAt(0));

        function componentFor(getFileBlob: Mock): any {
            const component = createComponent();
            component.resolvedImages = new Map();
            component.pendingImages = new Map();
            component.hide = {};
            component.analytics = { richTextImages: { [cid]: 'grid-image' } };
            component.artifacts = { getFileBlob };
            component.changeDetector = { markForCheck: vi.fn() };
            component.entitiesService = {
                getImageByLink: vi.fn().mockImplementation(() => {
                    throw new Error('Unsafe whole-file route was used');
                }),
            };
            return component;
        }

        const field = (name: string, isArray = false) => ({
            name, type: 'string', customType: 'richText', isArray, isRef: false,
        });

        it('reads a cached image above 1 MB and renders it inline without a file download', async () => {
            const body = new Blob([png, new Uint8Array(2 * 1024 * 1024)], { type: 'text/csv' });
            const getFileBlob = vi.fn().mockReturnValue(of({ body }));
            const component = componentFor(getFileBlob);
            const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
            const source = await component.loadImage(reference);

            expect(body.size).toBeGreaterThan(1024 * 1024);
            expect(getFileBlob).toHaveBeenCalledExactlyOnceWith('grid-image');
            expect(component.entitiesService.getImageByLink).not.toHaveBeenCalled();
            expect(click).not.toHaveBeenCalled();
            const host = document.createElement('div');
            host.innerHTML = component.getRichTextValue(markdown);
            expect(host.querySelector('img')?.getAttribute('src')).toBe(source);
            expect(host.querySelector('button')).toBeNull();
            expect(host.textContent).toContain('Before');
            const image = new Image();
            image.src = source;
            await image.decode();
            expect(image.naturalWidth).toBe(1);
        });

        it('shares a pending image read and reuses the resolved data', async () => {
            const getFileBlob = vi.fn().mockReturnValue(of({ body: new Blob([png]) }));
            const component = componentFor(getFileBlob);
            const [first, second] = await Promise.all([
                component.loadImage(reference), component.loadImage(reference),
            ]);
            expect(first).toBe(second);
            expect(await component.loadImage(reference)).toBe(first);
            expect(getFileBlob).toHaveBeenCalledTimes(1);
        });

        it('does not fall back when the sync has not prepared the image yet', async () => {
            const getFileBlob = vi.fn();
            const component = componentFor(getFileBlob);
            component.analytics = {};
            expect(await component.loadImage(reference)).toBeNull();
            expect(getFileBlob).not.toHaveBeenCalled();
            expect(component.entitiesService.getImageByLink).not.toHaveBeenCalled();
            component.analytics = { richTextImages: { [cid]: 'grid-image' } };
            getFileBlob.mockReturnValue(of({ body: new Blob([png]) }));
            expect(await component.loadImage(reference)).toContain('data:image/jpeg;base64,');
        });

        it('keeps text after a failed fetch and retries on the next field update', async () => {
            const getFileBlob = vi.fn().mockReturnValue(throwError(() => new Error('404')));
            const component = componentFor(getFileBlob);
            expect(await component.loadImage(reference)).toBeNull();
            expect(component.getRichTextValue(markdown)).toContain('Before');
            expect(component.getRichTextValue(markdown)).toContain('src=""');
            getFileBlob.mockReturnValue(of({ body: new Blob([png]) }));
            expect(await component.loadImage(reference)).toContain('data:image/jpeg;base64,');
            expect(getFileBlob).toHaveBeenCalledTimes(2);
        });

        it('retries an empty response instead of remembering a broken image forever', async () => {
            const getFileBlob = vi.fn().mockReturnValue(of({ body: null }));
            const component = componentFor(getFileBlob);
            expect(await component.loadImage(reference)).toBeNull();
            getFileBlob.mockReturnValue(of({ body: new Blob([png]) }));
            expect(await component.loadImage(reference)).not.toBeNull();
        });

        it('loads array field images from the shared analytics map', async () => {
            const getFileBlob = vi.fn().mockReturnValue(of({ body: new Blob([png]) }));
            const component = componentFor(getFileBlob);
            component.values = { photos: [markdown, markdown] };
            component.update([field('photos', true)]);
            await component.loadImage(reference);
            expect(getFileBlob).toHaveBeenCalledExactlyOnceWith('grid-image');
            expect(component.fields[0].list.length).toBe(2);
        });

        it('fetches nothing for text or an ordinary IPFS link', async () => {
            const getFileBlob = vi.fn();
            const component = componentFor(getFileBlob);
            component.values = { note: `Just [a file](${reference})` };
            component.update([field('note')]);
            expect(getFileBlob).not.toHaveBeenCalled();
        });
    });

    describe('geo field', () => {
        const geoValue = {
            type: 'FeatureCollection',
            features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [36, -1] } }],
            geoFile: { name: 'site.kml', format: 'kml', cid: 'bafy-geo' },
        };

        const analytics = { geoFiles: { 'bafy-geo': 'grid-geo', 'bafy-kmz': 'grid-kmz' } };

        async function gzip(text: string): Promise<Blob> {
            const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
            return new Response(stream).blob();
        }

        function createDownloadComponent(getFileBlob: Mock): any {
            const component = createComponent();
            component.loadingGeoFiles = new Set();
            component.geoFileErrors = new Map();
            component.changeDetector = { markForCheck: vi.fn() };
            component.artifacts = { getFileBlob };
            component.analytics = analytics;
            return component;
        }

        function captureDownload(): { blobs: Blob[]; names: string[] } {
            const result = { blobs: [] as Blob[], names: [] as string[] };
            vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: any) => {
                result.blobs.push(blob);
                return 'blob:geo';
            });
            vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
            vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
                result.names.push(this.download);
            });
            return result;
        }

        it('should size the box to the JSON and stop at ten rows', () => {
            const component = createComponent();
            expect(component.getGeoRows({ a: 1 })).toBe(3);
            expect(component.getGeoRows(geoValue)).toBe(10);
        });

        it('should download a gzipped original through the chunked artifacts endpoint, unzipped, under its own name', async () => {
            const text = '<kml><Placemark/></kml>';
            const getFileBlob = vi.fn().mockReturnValue(of({ body: await gzip(text) }));
            const component = createDownloadComponent(getFileBlob);
            const download = captureDownload();

            await component.downloadGeoFile(geoValue.geoFile);

            expect(getFileBlob).toHaveBeenCalledWith('grid-geo');
            expect(download.names).toEqual(['site.kml']);
            expect(await download.blobs[0].text()).toBe(text);
            expect(component.isGeoFileLoading(geoValue.geoFile)).toBe(false);
            expect(component.getGeoFileError(geoValue.geoFile)).toBeUndefined();
        });

        it('should download a file that is not gzipped as it is', async () => {
            const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x01]);
            const component = createDownloadComponent(
                vi.fn().mockReturnValue(of({ body: new Blob([bytes]) }))
            );
            const download = captureDownload();

            await component.downloadGeoFile({ name: 'site.kmz', format: 'kmz', cid: 'bafy-kmz' });

            expect(download.names).toEqual(['site.kmz']);
            expect(new Uint8Array(await download.blobs[0].arrayBuffer())).toEqual(bytes);
        });

        it('should show an error and allow a retry when the file cannot be loaded', async () => {
            const component = createDownloadComponent(
                vi.fn().mockReturnValue(throwError(() => new Error('500')))
            );
            const download = captureDownload();

            await component.downloadGeoFile(geoValue.geoFile);

            expect(download.names).toEqual([]);
            expect(component.getGeoFileError(geoValue.geoFile)).toBe('Failed to download the original file.');
            expect(component.isGeoFileLoading(geoValue.geoFile)).toBe(false);
        });

        it('should request nothing without an IPFS file or before the Indexer has saved it', async () => {
            const getFileBlob = vi.fn();
            const component = createDownloadComponent(getFileBlob);

            await component.downloadGeoFile({ name: 'site.kml', fileId: 'dry-run-only' });
            await component.downloadGeoFile({ name: 'site.kml', cid: 'bafy-not-synced' });
            await component.downloadGeoFile(undefined);

            expect(getFileBlob).not.toHaveBeenCalled();
            expect(component.getGeoFileId({ cid: 'bafy-not-synced' })).toBeUndefined();
            expect(component.getGeoFileId(geoValue.geoFile)).toBe('grid-geo');
        });

        describe('layout', () => {
            const geoField = (overrides: any = {}) => ({
                name: 'location',
                description: 'Location',
                type: '#GeoJSON',
                customType: 'geo',
                isRef: true,
                isArray: false,
                fields: [],
                ...overrides,
            });

            function render(field: any, values: any, fileAnalytics: any = analytics): HTMLElement {
                return renderForm([field], values, fileAnalytics);
            }

            it('should show a single geo value as a plain field, not as a nested form', () => {
                const element = render(geoField(), { location: geoValue });
                const textarea = element.querySelector('textarea.geo-field-json') as HTMLTextAreaElement;

                expect(textarea.closest('.form-field-group')).toBeNull();
                expect(textarea.closest('.form-field-array-item')).toBeNull();
                expect(textarea.rows).toBe(10);
                expect(JSON.parse(textarea.value)).toEqual(geoValue);
                expect(element.querySelector('.geo-field-file-name')?.textContent?.trim()).toBe('site.kml');
                const button = element.querySelector('.geo-field-file button') as HTMLButtonElement;
                expect(button.textContent?.trim()).toBe('Download original file');
                expect(button.disabled).toBe(false);
                expect(element.querySelector('.geo-field-note')).toBeNull();
            });

            it('should disable the button and say so while the Indexer has not saved the file yet', () => {
                const element = render(geoField(), { location: geoValue }, {});
                const button = element.querySelector('.geo-field-file button') as HTMLButtonElement;

                expect(button.disabled).toBe(true);
                expect(element.querySelector('.geo-field-note')?.textContent?.trim())
                    .toBe('The file is still being prepared. Refresh the page in a minute.');
            });

            it('should not offer a download for drawn shapes without a stored file', () => {
                const { geoFile, ...drawn } = geoValue;
                const element = render(geoField(), { location: drawn });

                expect(element.querySelector('textarea.geo-field-json')).not.toBeNull();
                expect(element.querySelector('.geo-field-file')).toBeNull();
            });

            it('should show each value of a geo array without the nested form indent', () => {
                const element = render(geoField({ isArray: true }), { location: [geoValue, geoValue] });
                const textareas = Array.from(element.querySelectorAll('textarea.geo-field-json'));

                expect(textareas.length).toBe(2);
                expect(textareas.every((textarea) => !textarea.closest('.form-field-group'))).toBe(true);
            });
        });
    });

    describe('lists', () => {
        const text = (name: string) => ({
            name, description: name, type: 'string', isArray: false, isRef: false,
        });

        const flags = { name: 'flags', description: 'Flags', type: 'boolean', isArray: true, isRef: false };

        const nested = (name: string, fields: any[], isArray = true) => ({
            name, description: name, type: '#nested', isArray, isRef: true, fields,
        });

        const inputs = (element: Element) =>
            Array.from(element.querySelectorAll('input')).map((input) => input.value);

        const openRecords = (fixture: ReturnType<typeof createForm>): HTMLElement => {
            const element: HTMLElement = fixture.nativeElement;
            const closed = () => element.querySelectorAll<HTMLElement>('.record-toggle[aria-expanded="false"]');
            while (closed().length) {
                closed().forEach((record) => record.click());
                fixture.detectChanges();
            }
            return element;
        };

        const words = (element: Element) =>
            Array.from(element.querySelectorAll('.boolean-show')).map((item) => item.textContent?.trim());

        it('should show the data of every nested schema in a list', () => {
            const element = openRecords(createForm(
                [nested('people', [text('person'), text('phone')])],
                { people: [{ person: 'Ann', phone: '123' }, { person: 'Bob', phone: '456' }] }
            ));

            expect(inputs(element)).toEqual(['Ann', '123', 'Bob', '456']);
        });

        it('should show lists, words and a map inside of a nested list', () => {
            const point = { type: 'Point', coordinates: [36, -1] };
            const map = {
                name: 'location', description: 'Location', type: '#GeoJSON', customType: 'geo',
                isArray: false, isRef: true, fields: [],
            };
            const element = openRecords(createForm(
                [nested('sites', [nested('people', [text('person')]), flags, map])],
                { sites: [{ people: [{ person: 'Ann' }, { person: 'Bob' }], flags: [true], location: point }, {}] }
            ));

            expect(inputs(element)).toEqual(['Ann', 'Bob']);
            expect(words(element)).toEqual(['true']);
            const areas = Array.from(element.querySelectorAll<HTMLTextAreaElement>('textarea.geo-field-json'));
            expect(areas.map((area) => JSON.parse(area.value))).toEqual([point]);
        });

        for (const wrong of ['old', 5, true, { person: 'old' }]) {
            it(`should show all other fields when a nested list is ${JSON.stringify(wrong)}`, () => {
                const map = {
                    name: 'places', description: 'Places', type: '#GeoJSON', customType: 'geo',
                    isArray: true, isRef: true, fields: [],
                };
                const element = openRecords(createForm(
                    [nested('rows', [nested('people', [text('person')]), map, text('data')]), text('after')],
                    {
                        rows: [
                            { people: wrong, places: wrong, data: 'first' },
                            { people: [{ person: 'Ann' }], data: 'second' },
                        ],
                        after: 'end',
                    }
                ));

                expect(inputs(element)).toEqual(['first', 'Ann', 'second', 'end']);
                expect(element.querySelector('textarea')).toBeNull();
            });
        }

        it('should show nothing for an empty or a missing nested list', () => {
            const field = nested('people', [text('person')]);

            expect(inputs(renderForm([field], { people: [] }))).toEqual([]);
            TestBed.resetTestingModule();
            expect(inputs(renderForm([field], {}))).toEqual([]);
        });

        it('should show yes and no of a list as words, like a single value', () => {
            const element = renderForm(
                [{ ...flags, name: 'single', isArray: false }, flags],
                { single: false, flags: [true, false, null] }
            );

            expect(words(element)).toEqual(['false', 'true', 'false', 'Unset']);
            expect(element.querySelector('p-checkbox, input')).toBeNull();
        });

        it('should show a wrong date with a time as it is in the document and keep the other fields', () => {
            const date = (name: string, isArray = false) => ({ ...text(name), format: 'date-time', isArray });
            const valid = '2025-12-01T10:20:30';
            const shown = 'Dec 1, 2025, 10:20:30\u202fAM';
            const element = openRecords(createForm(
                [
                    date('single'), date('correct'), date('empty'), date('dates', true),
                    nested('rows', [date('date'), date('dates', true), text('data')]),
                    nested('row', [date('date')], false),
                    text('after'),
                ],
                {
                    single: 'invalid',
                    correct: valid,
                    empty: '',
                    dates: ['01.12.2025 25:00', valid, null],
                    rows: [
                        { date: 'soon', dates: ['later', valid], data: 'first' },
                        { date: valid, data: 'second' },
                    ],
                    row: { date: 'never' },
                    after: 'end',
                }
            ));

            expect(inputs(element)).toEqual([
                'invalid', shown, '',
                '01.12.2025 25:00', shown, '',
                'soon', 'later', shown, 'first',
                shown, 'second',
                'never',
                'end',
            ]);
        });

        it('should show the data of every table, at the top and in a nested list', async () => {
            const table = { name: 'table', description: 'Table', type: 'string', customType: 'table', isArray: false, isRef: false };
            const lists = ['first', 'second', 'third', 'fourth'];
            const ids = Array.from({ length: 100 }, (_, index) => `file-${index}`);
            const value = (id: string) => JSON.stringify({ type: 'table', cid: id });
            const getFileBlob = vi.fn((id: string) => from(
                new Response(new Blob([id]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
            ).pipe(map((body) => ({ body }))));
            const gunzipToText = (file: Blob) =>
                new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
            TestBed.configureTestingModule({
                imports: [SchemaFormViewComponent],
                providers: [
                    ...appConfig.providers,
                    { provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => of(en) } },
                    { provide: EntitiesService, useValue: {} },
                    { provide: ArtifactsService, useValue: { getFileBlob } },
                    { provide: GzipService, useValue: { gunzipToText } },
                ],
            });
            const fixture = TestBed.createComponent(SchemaFormViewComponent);
            fixture.componentRef.setInput('fields', [table, ...lists.map((name) => nested(name, [table]))]);
            fixture.componentRef.setInput('values', {
                table: value(ids[0]),
                ...Object.fromEntries(lists.map((name, index) => [
                    name,
                    ids.slice(1).slice(index * 25, (index + 1) * 25).map((id) => ({ table: value(id) })),
                ])),
            });
            fixture.componentRef.setInput('analytics', { tableFiles: Object.fromEntries(ids.map((id) => [id, id])) });
            fixture.detectChanges();
            const element = openRecords(fixture);
            const texts = (selector: string) =>
                Array.from(element.querySelectorAll(selector)).map((item) => item.textContent?.trim());

            await vi.waitFor(() => {
                fixture.detectChanges();
                expect(texts('.table-viewer__cell--data').length + texts('.table-viewer__error').length).toBe(ids.length);
            }, { timeout: 10000 });

            expect(texts('.table-viewer__error')).toEqual([]);
            expect(texts('.table-viewer__cell--data')).toEqual(ids);
            expect(getFileBlob).toHaveBeenCalledTimes(ids.length);
        });

        describe('records of a list', () => {
            const people = nested('people', [text('person'), text('phone')]);
            const values = { people: [{ person: 'Ann', phone: '123' }, { person: 'Bob', phone: '456' }] };
            const toggles = (element: Element) =>
                Array.from(element.querySelectorAll<HTMLButtonElement>('.record-toggle'));
            const actions = (element: Element) =>
                Array.from(element.querySelectorAll<HTMLButtonElement>('.records-action'));
            const rows = (element: Element) => toggles(element).map((item) =>
                ['.record-number', 'b', 'small'].map((name) => item.querySelector(name)?.textContent));
            const path = (fullPath: string, field: any) => ({ ...field, fullPath });

            it('should be closed rows that open and close with a click', () => {
                const fixture = createForm([people], values);
                const element: HTMLElement = fixture.nativeElement;

                expect(rows(element)).toEqual([['1', 'Ann', '123'], ['2', 'Bob', '456']]);
                expect(element.querySelector('.records-count')!.textContent).toBe('2 items');
                expect(inputs(element)).toEqual([]);

                toggles(element)[1].click();
                fixture.detectChanges();
                expect(inputs(element)).toEqual(['Bob', '456']);
                expect(toggles(element).map((item) => item.getAttribute('aria-expanded'))).toEqual(['false', 'true']);

                toggles(element)[1].click();
                fixture.detectChanges();
                expect(inputs(element)).toEqual([]);
            });

            it('should open and close with the keyboard and not send the form', async () => {
                const fixture = createForm([people], values);
                const element: HTMLElement = fixture.nativeElement;
                const submit = vi.fn();
                element.addEventListener('submit', submit);
                toggles(element)[0].focus();

                await userEvent.keyboard('{Enter}');
                fixture.detectChanges();
                expect(inputs(element)).toEqual(['Ann', '123']);
                expect(document.activeElement).toBe(toggles(element)[0]);

                await userEvent.keyboard(' ');
                fixture.detectChanges();
                expect(inputs(element)).toEqual([]);
                expect(submit).not.toHaveBeenCalled();
            });

            it('should open and close all records of the open page only', () => {
                const list = nested('people', [text('person')]);
                const fixture = createForm([list], {
                    people: Array.from({ length: 30 }, (_, index) => ({ person: `p${index + 1}` })),
                });
                const element: HTMLElement = fixture.nativeElement;
                const turn = (arrow: string) => {
                    element.querySelector<HTMLElement>(`.table-paginator .pi-angle-${arrow}`)!.click();
                    fixture.detectChanges();
                };
                const press = (index: number) => {
                    actions(element)[index].click();
                    fixture.detectChanges();
                };

                expect(actions(element).map((item) => item.disabled)).toEqual([false, true]);
                press(0);
                expect(inputs(element).length).toBe(25);

                turn('right');
                expect(inputs(element)).toEqual([]);
                expect(actions(element)[1].disabled).toBe(true);
                press(0);
                expect(inputs(element).length).toBe(5);
                press(1);
                expect(inputs(element)).toEqual([]);

                turn('left');
                expect(inputs(element).length).toBe(25);
            });

            it('should keep the lists inside of a record closed', () => {
                const fixture = createForm(
                    [nested('sites', [text('name'), people])],
                    { sites: [{ name: 'North', ...values }] }
                );
                const element: HTMLElement = fixture.nativeElement;
                expect(element.querySelector('.records-count')!.textContent).toBe('1 item');

                toggles(element)[0].click();
                fixture.detectChanges();

                expect(inputs(element)).toEqual(['North']);
                expect(rows(element)).toEqual([['1', 'North', undefined], ['1', 'Ann', '123'], ['2', 'Bob', '456']]);
            });

            it('should take the text of a row from the first values that can be read', () => {
                const field = nested('rows', [
                    text('empty'), { ...text('table'), customType: 'table' }, { ...text('list'), isArray: true },
                    { ...text('rich'), customType: 'richText' }, { ...text('zero'), type: 'number' },
                    { ...text('no'), type: 'boolean' }, text('fourth'), text('fifth'),
                ]);
                const element = renderForm([field], {
                    rows: [
                        {
                            empty: '', table: '{"type":"table"}', list: ['x'], rich: '# Big\nand **bold**',
                            zero: 0, no: false, fourth: 'four', fifth: 'five',
                        },
                        { empty: { a: 1 }, rich: null },
                        null,
                        'old',
                    ],
                });

                expect(rows(element)).toEqual([
                    ['1', 'Big and bold', '0 · false · four'],
                    ['2', 'rows #2', undefined],
                    ['3', 'rows #3', undefined],
                    ['4', 'rows #4', undefined],
                ]);
            });

            it('should cut a long text of a row and not make the form wider', () => {
                const element = renderForm(
                    [nested('site', [people], false)],
                    { site: { people: [{ person: 'long '.repeat(500), phone: 'text '.repeat(500) }] } }
                );

                expect(toggles(element).length).toBe(1);
                expect(element.querySelector('form')!.scrollWidth).toBe(element.querySelector('form')!.clientWidth);
            });

            it('should show no count and no buttons for an empty list', () => {
                expect(renderForm([people], { people: [] }).querySelector('.records-bar')).toBeNull();
            });

            describe('a link to a field', () => {
                const phone = path('doc/sites.people.phone', text('phone'));
                const inner = path('doc/sites.people', nested('people', [phone]));
                const sites = path('doc/sites', nested('sites', [path('doc/sites.name', text('name')), inner]));
                const open = (fixture: ReturnType<typeof createForm>) =>
                    toggles(fixture.nativeElement)
                        .filter((item) => item.getAttribute('aria-expanded') === 'true')
                        .map((item) => item.querySelector('b')!.textContent);

                it('should open the first record that has the field, also inside of another record', () => {
                    const fixture = createForm([sites], {
                        sites: [
                            { name: 'North', people: [] },
                            { name: 'South', people: [{ phone: '1' }, { phone: '2' }] },
                            { name: 'West', people: [{ phone: '3' }] },
                        ],
                    });

                    expect(fixture.componentInstance.openField(phone.fullPath)).toBe(true);

                    expect(open(fixture)).toEqual(['South', '1']);
                    expect(fixture.nativeElement.querySelectorAll(`[field-id="${phone.fullPath}"]`).length).toBe(1);
                });

                it('should keep the open record when it already shows the field', () => {
                    const fixture = createForm([sites], { sites: [{ name: 'North' }, { name: 'South' }] });
                    toggles(fixture.nativeElement)[1].click();
                    fixture.detectChanges();

                    expect(fixture.componentInstance.openField('doc/sites.name')).toBe(true);
                    expect(open(fixture)).toEqual(['South']);
                });

                it('should go to the page of the record', () => {
                    const fixture = createForm([sites], {
                        sites: Array.from({ length: 60 }, (_, index) => ({
                            name: `s${index + 1}`, people: index === 55 ? [{ phone: '1' }] : [],
                        })),
                    });

                    expect(fixture.componentInstance.openField(phone.fullPath)).toBe(true);
                    expect(open(fixture)).toEqual(['s56', '1']);
                });

                it('should open nothing when no record has the field', () => {
                    const fixture = createForm([sites], { sites: [{ name: 'North', people: 'old' }] });

                    expect(fixture.componentInstance.openField(phone.fullPath)).toBe(false);
                    expect(fixture.componentInstance.openField('doc/other')).toBe(false);
                    expect(open(fixture)).toEqual([]);
                });
            });
        });

        describe('long lists', () => {
            const people = (count: number, prefix = 'p') =>
                Array.from({ length: count }, (_, index) => ({ person: `${prefix}${index + 1}` }));
            const range = (from: number, to: number) => people(to).slice(from - 1).map((item) => item.person);
            const list = nested('people', [text('person')]);
            const report = (element: Element) =>
                element.querySelector('.table-paginator__pages')?.textContent?.replace(/\s+/g, ' ').trim();
            const titles = (element: Element) =>
                Array.from(element.querySelectorAll('.record-text b')).map((item) => item.textContent);
            const next = (element: Element) =>
                element.querySelector<HTMLElement>('.table-paginator .pi-angle-right')!.click();
            const previous = (element: Element) =>
                element.querySelector<HTMLElement>('.table-paginator .pi-angle-left')!.click();

            it('should show 25 records on a page and reach all of them in their order', () => {
                const fixture = createForm([list, text('after')], { people: people(60), after: 'end' });
                const element: HTMLElement = fixture.nativeElement;
                const indexes = () => Array.from(element.querySelectorAll('[index]')).map((item) => item.getAttribute('index'));

                expect(titles(element)).toEqual(range(1, 25));
                expect(inputs(element)).toEqual(['end']);
                expect(report(element)).toBe('1 – 25 of 60');

                next(element);
                fixture.detectChanges();
                expect(titles(element)).toEqual(range(26, 50));
                expect(inputs(openRecords(fixture))).toEqual([...range(26, 50), 'end']);
                expect(indexes()[0]).toBe('25');

                next(element);
                fixture.detectChanges();
                expect(titles(element)).toEqual(range(51, 60));
                expect(report(element)).toBe('51 – 60 of 60');

                next(element);
                previous(element);
                fixture.detectChanges();
                expect(titles(element)).toEqual(range(26, 50));
                expect(inputs(element)).toEqual([...range(26, 50), 'end']);
            });

            it('should show no pages for 25 records', () => {
                const element = renderForm([list], { people: people(25) });

                expect(titles(element)).toEqual(range(1, 25));
                expect(element.querySelector('app-paginator')).toBeNull();
            });

            it('should keep the choice of the page size when all records fit on one page', async () => {
                const fixture = createForm([list], { people: people(26) });
                const element: HTMLElement = fixture.nativeElement;

                await userEvent.click(element.querySelector('.table-paginator [role="combobox"]')!);
                await vi.waitFor(() => expect(document.querySelectorAll('[role="option"]').length).toBe(4));
                await userEvent.click(document.querySelectorAll('[role="option"]')[2]);
                fixture.detectChanges();

                expect(titles(element)).toEqual(range(1, 26));
                expect(report(element)).toBe('1 – 26 of 26');
            });

            it('should not take the focus when the document opens', async () => {
                const element = renderForm([list], { people: people(26) });
                await new Promise((resolve) => setTimeout(resolve));

                const pageSize = element.querySelector('.table-paginator [role="combobox"]')!;
                expect(pageSize.hasAttribute('autofocus')).toBe(false);
                expect(document.activeElement).toBe(document.body);
            });

            it('should turn the pages of every list on its own', () => {
                const site = nested('sites', [list]);
                const fixture = createForm([site], { sites: [{ people: people(30, 'a') }, { people: people(30, 'b') }] });
                const element: HTMLElement = fixture.nativeElement;
                element.querySelectorAll<HTMLElement>('.record-toggle').forEach((record) => record.click());
                fixture.detectChanges();

                next(element.querySelectorAll('app-paginator')[1]);
                fixture.detectChanges();

                expect(titles(element)).toEqual([
                    'sites #1',
                    ...people(25, 'a').map((item) => item.person),
                    'sites #2',
                    ...people(30, 'b').slice(25).map((item) => item.person),
                ]);
            });

            it('should start another document on the first page', () => {
                const fixture = createForm([list], { people: people(60) });
                const element: HTMLElement = fixture.nativeElement;
                next(element);
                fixture.detectChanges();
                openRecords(fixture);

                fixture.componentRef.setInput('values', { people: people(30, 'x') });
                fixture.detectChanges();

                expect(titles(element)).toEqual(people(25, 'x').map((item) => item.person));
                expect(inputs(element)).toEqual([]);
                expect(report(element)).toBe('1 – 25 of 30');
            });

            it('should show a list of a thousand simple values without an error', () => {
                const values = Array.from({ length: 1000 }, (_, index) => `v${index}`);
                const element = renderForm([{ ...text('values'), isArray: true }], { values });

                expect(inputs(element)).toEqual(values);
            });

            it('should show a list of a thousand places without an error', () => {
                const places = Array.from({ length: 1000 }, (_, index) => ({ type: 'Point', coordinates: [index % 90, 1] }));
                const element = renderForm([{
                    name: 'places', description: 'Places', type: '#GeoJSON', customType: 'geo',
                    isArray: true, isRef: true, fields: [],
                }], { places });

                expect(element.querySelectorAll('textarea.geo-field-json').length).toBe(1000);
            });
        });

        it('should not reload the page when Enter is pressed in a field', () => {
            const form = renderForm([text('person')], { person: 'Ann' }).querySelector('form')!;
            const submit = new Event('submit', { cancelable: true });

            form.dispatchEvent(submit);

            expect(submit.defaultPrevented).toBe(true);
        });
    });
});
