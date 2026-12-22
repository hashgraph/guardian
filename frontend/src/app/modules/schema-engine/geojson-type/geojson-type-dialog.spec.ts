import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { fromLonLat } from 'ol/proj';
import { GeoJsonService } from 'src/app/services/geo-json.service';
import { GeoFileLink } from 'src/app/services/geo-file-persistence.service';
import { GeojsonTypeComponent } from './geojson-type.component';

describe('GeojsonTypeComponent geometry dialog', () => {
    let value: any;
    let errors: Record<string, string[]>;
    let geoFiles: MockedObject<any>;
    let component: GeojsonTypeComponent;

    const link = (idbKey: string): GeoFileLink => ({
        idbKey, name: `${idbKey}.geojson`, format: 'geojson', sizeBytes: 10, previewSizeBytes: 10
    });

    beforeEach(() => {
        value = {};
        errors = {};
        geoFiles = {
            keepOriginal: vi.fn().mockName("GeoFilePersistenceService.keepOriginal"),
            discard: vi.fn().mockName("GeoFilePersistenceService.discard")
        };
        geoFiles.discard.mockResolvedValue(undefined);
        component = new GeojsonTypeComponent({ detectChanges: () => undefined } as any, new GeoJsonService(), geoFiles, {} as any, { getGeospatialLimits: () => of({}) } as any, {} as any);
        component.formModel = {
            getValue: () => value,
            setControlValue: (next: unknown) => value = next,
            getErrors: () => errors
        } as any;
        vi.spyOn(component as any, 'setupMap').mockImplementation(() => undefined);
        vi.spyOn(component as any, 'centerMap').mockImplementation(() => undefined);
    });

    it('describes a single shape, several shapes and a large value', () => {
        value = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
        expect(component.summaryText()).toBe('1 polygon · 4 points');

        value = { type: 'MultiPolygon', coordinates: [[[[0, 0], [1, 0], [1, 1], [0, 0]]], [[[5, 5], [6, 5], [6, 6], [5, 5]]]] };
        expect(component.summaryText()).toBe('2 polygons · 8 points');

        value = {
            type: 'FeatureCollection',
            features: [
                { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [1, 2] } },
                { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }
            ]
        };
        expect(component.summaryText()).toBe('2 shapes · 1 polygon · 5 points');
    });

    it('adds the size to the description of a large value', () => {
        const ring = Array.from({ length: 25000 }, (_, i) => [i / 100000, i / 100000]);
        value = { type: 'Polygon', coordinates: [ring] };

        expect(component.isLargeValue()).toBe(true);
        expect(component.summaryText()).toMatch(/^1 polygon · 25,000 points · [\d.]+ MB$/);
    });

    it('offers Edit only for a small value that has a preview', () => {
        value = {};
        expect(component.canEdit()).toBe(false);

        value = { type: 'Point', coordinates: [1, 2] };
        expect(component.canEdit()).toBe(true);

        value = { type: 'Point', coordinates: [1, 2], geoFile: { ...link('a'), noPreview: true } };
        expect(component.canEdit()).toBe(false);

        const ring = Array.from({ length: 25000 }, (_, i) => [i / 100000, i / 100000]);
        value = { type: 'Polygon', coordinates: [ring] };
        expect(component.canEdit()).toBe(false);

        component.isDisabled = true;
        value = { type: 'Point', coordinates: [1, 2] };
        expect(component.canEdit()).toBe(false);
    });

    it('restores the value and the original file when the dialog is cancelled after a new file was picked', async () => {
        const previous = link('previous');
        const original = { type: 'Point', coordinates: [1, 2], geoFile: previous };
        value = original;
        (component as any).pendingGeoFile = previous;
        const picked = link('picked');
        geoFiles.keepOriginal.mockResolvedValue(picked);

        component.openDialog();
        await (component as any).replacePendingFile(new File(['x'], 'picked.geojson'), 'geojson');
        expect(value).toEqual({});
        expect(geoFiles.discard).not.toHaveBeenCalledWith(previous);

        component.cancelDialog();

        expect(value).toEqual(original);
        expect((component as any).pendingGeoFile).toBe(previous);
        expect(geoFiles.discard).toHaveBeenCalledTimes(1);
        expect(geoFiles.discard).toHaveBeenCalledWith(picked);
        expect(component.dialogVisible).toBe(false);
    });

    it('reopens an empty field without discarded features or file details', async () => {
        const point = { type: 'Point', coordinates: [3, 4] };
        const file = new File([JSON.stringify(point)], 'discarded.geojson');
        geoFiles.keepOriginal.mockResolvedValue(link('discarded'));

        component.openDialog();
        await component.importFromFile(file);
        component.selectAllImportedFeatures();
        expect(component.dialogHasPreview()).toBe(true);
        expect(component.fileImportName).toBe(file.name);

        component.cancelDialog();
        component.openDialog();

        expect(value).toEqual({});
        expect(component.dialogHasPreview()).toBe(false);
        expect(component.fileImportName).toBe('');
        expect(component.geometriesList).toHaveLength(0);
    });

    it('restores the saved attachment details and pickable features after a replacement', async () => {
        const file = (coordinates: number[], name: string) =>
            new File([JSON.stringify({ type: 'Point', coordinates })], name);
        const saved = link('saved');
        const picked = link('replacement');
        geoFiles.keepOriginal.mockResolvedValueOnce(saved).mockResolvedValueOnce(picked);

        component.openDialog();
        await component.importFromFile(file([1, 2], saved.name));
        component.selectAllImportedFeatures();
        component.saveDialog();
        const savedValue = structuredClone(value);

        component.openDialog();
        await component.importFromFile(file([3, 4], picked.name));
        component.cancelDialog();
        component.openDialog();

        expect(value).toEqual(savedValue);
        expect(component.fileImportName).toBe(saved.name);
        expect(component.dialogHasPreview()).toBe(true);
        expect(component.importedLocations).toHaveLength(0);
        expect(geoFiles.discard.mock.calls).toEqual([[picked]]);
    });

    it('discards a late original without changing a reopened dialog', async () => {
        const original = { type: 'Point', coordinates: [1, 2], geoFile: link('saved') };
        value = original;
        const picked = link('replacement');
        let finish!: (link: GeoFileLink) => void;
        const storing = new Promise<void>(started => {
            geoFiles.keepOriginal.mockImplementation(() => new Promise<GeoFileLink>(resolve => {
                finish = resolve;
                started();
            }));
        });

        component.openDialog();
        const importing = component.importFromFile(new File([JSON.stringify(original)], picked.name));
        await storing;
        component.cancelDialog();
        component.openDialog();
        finish(picked);
        await importing;

        expect(value).toEqual(original);
        expect(component.fileImportName).toBe('');
        expect(component.dialogVisible).toBe(true);
        expect(geoFiles.discard.mock.calls).toEqual([[picked]]);
    });

    it('discards the previous file only when the dialog is saved', async () => {
        const previous = link('previous');
        value = { type: 'Point', coordinates: [1, 2], geoFile: previous };
        (component as any).pendingGeoFile = previous;
        const picked = link('picked');
        geoFiles.keepOriginal.mockResolvedValue(picked);

        component.openDialog();
        await (component as any).replacePendingFile(new File(['x'], 'picked.geojson'), 'geojson');
        value = { type: 'Point', coordinates: [3, 4], geoFile: picked };
        component.saveDialog();

        expect(value.coordinates).toEqual([3, 4]);
        expect(geoFiles.discard).toHaveBeenCalledTimes(1);
        expect(geoFiles.discard).toHaveBeenCalledWith(previous);
    });

    it('does not close with Save while the value has errors', () => {
        value = { type: 'Point', coordinates: [200, 100] };
        errors = { 0: ['Invalid Point coordinates'] };
        component.openDialog();

        component.saveDialog();

        expect(component.canSave()).toBe(false);
        expect(component.dialogVisible).toBe(true);
    });

    it('keeps the GeoJSON download for a value with validation errors', () => {
        value = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
        errors = { 0: ['Polygon: ring #1 must not cross or touch ring #0'] };

        expect(component.haveErrors()).toBe(true);
        expect(component.canDownload()).toBe(true);
    });

    it('lists the first five errors and counts the rest', () => {
        value = { type: 'Point', coordinates: [200, 100] };
        errors = { 0: Array.from({ length: 8 }, (_, i) => `error ${i}`) };

        expect(component.visibleErrors()).toEqual(['error 0', 'error 1', 'error 2', 'error 3', 'error 4']);
        expect(component.hiddenErrorCount()).toBe(3);
    });

    it('reports nothing for a geometry card that is still empty, for example after the type was changed', () => {
        errors = { 0: ['A GeoJSON object is required', 'Invalid Point coordinates', 'Unrecognized GeoJSON format'] };

        expect(component.rowErrors(0, { coordinatesString: undefined })).toEqual([]);
        expect(component.rowErrors(0, { coordinatesString: '  ' })).toEqual([]);
        expect(component.rowErrors(0, { coordinatesString: '[1, 2' })).toEqual(['Unrecognized GeoJSON format']);
    });

    it('shows the example coordinates on one line', () => {
        const geometry = {
            coordinatesPlaceholder: JSON.stringify([[[1.23, 4.56], [1.23, 4.56]]], null, 4)
        };

        expect(component.placeholderText(geometry)).toBe('[[[1.23, 4.56], [1.23, 4.56]]]');
        expect(component.placeholderText({})).toBe('');
    });

    it('does not turn a card into a shape when only its type was changed', () => {
        value = { type: 'Point', coordinates: [1, 2] };
        const card = component.addGeometry(value);

        card.type = 'Polygon';
        component.onTypeChange(card);

        expect(value).toEqual({});
        expect(component.summaryText()).toBe('');
        expect((component as any).geoShapesSource.getFeatures().length).toBe(0);
    });

    it('keeps an empty card out of the value and still reports errors under the right card', () => {
        const empty = component.addGeometry();
        const filled = component.addGeometry({ type: 'Point', coordinates: [200, 100] });
        empty.coordinatesString = undefined;
        filled.coordinatesString = '[200, 100]';

        (component as any).updateMap(true);
        errors = { 0: ['Invalid Point coordinates'] };

        expect(value.features.length).toBe(1);
        expect(value.features[0].geometry.coordinates).toEqual([200, 100]);
        expect(component.rowErrors(0, empty)).toEqual([]);
        expect(component.rowErrors(1, filled)).toEqual(['Invalid Point coordinates']);
    });

    it('lists only the cards typed by the user and numbers them from one', () => {
        component.onUploadMultiLocationFile({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [1, 2] } }]
        } as any);
        component.selectAllImportedFeatures();
        const typed = component.addGeometry({ type: 'Point', coordinates: [5, 6] });

        const cards = component.manualCards();

        expect(cards.length).toBe(1);
        expect(cards[0].geometry).toBe(typed);
        expect(cards[0].index).toBe(1);
    });

    it('describes a card by its type and point count', () => {
        expect(component.shapeSummary({ type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] })).toBe('Polygon · 4 points');
        expect(component.shapeSummary({ type: 'Point', coordinates: [1, 2] })).toBe('Point · 1 point');
        expect(component.shapeSummary({ type: 'Polygon', coordinates: [[]] })).toBe('Polygon');
    });

    it('opens on the manual tab for a typed value and on the file tab for an empty one', () => {
        component.openDialog();
        expect(component.dialogTab).toBe('file');
        component.cancelDialog();

        value = { type: 'Point', coordinates: [1, 2] };
        component.loadValue();
        component.openDialog();
        expect(component.dialogTab).toBe('manual');
    });

    it('empties the value with Clear and keeps the original file link for the next pick', () => {
        const previous = link('previous');
        value = { type: 'Point', coordinates: [1, 2], geoFile: previous };

        component.clearValue();

        expect(value).toEqual({});
        expect((component as any).pendingGeoFile).toBe(previous);
        expect(geoFiles.discard).not.toHaveBeenCalled();
    });

    it('does not open or clear in read-only mode', () => {
        component.isDisabled = true;
        value = { type: 'Point', coordinates: [1, 2] };

        component.openDialog();
        component.clearValue();

        expect(component.dialogVisible).toBe(false);
        expect(value).toEqual({ type: 'Point', coordinates: [1, 2] });
    });

    it('opens a lone card, keeps several collapsed and opens a card that was just added', () => {
        value = { type: 'Point', coordinates: [1, 2] };
        component.loadValue();
        component.openDialog();
        const [first] = component.manualCards().map(card => card.geometry);
        expect(component.isCardOpen(first)).toBe(true);

        component.toggleCard(first);
        expect(component.isCardOpen(first)).toBe(false);

        component.addManualCard();
        const added = component.manualCards()[1].geometry;
        expect(component.isCardOpen(added)).toBe(true);
        expect(component.isCardOpen(first)).toBe(false);
    });

    it('zooms the dialog map to the shapes of a file right after it is loaded', () => {
        const fit = vi.fn();
        component.dialogMap = { updateSize: () => undefined, getView: () => ({ fit }) } as any;
        const file = {
            type: 'FeatureCollection',
            features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [[[[10, 10], [11, 10], [11, 11], [10, 10]]]] } }]
        };
        (component as any).geoJsonService = { getFileNames: () => new Map([['a', 'a.json']]), getFile: () => file, saveFile: () => undefined };

        component.getShapeFromFile();

        expect(fit).toHaveBeenCalled();
    });

    it('zooms the dialog map to the picked shapes', () => {
        const fit = vi.fn();
        component.dialogMap = { updateSize: () => undefined, getView: () => ({ fit }) } as any;
        component.onUploadMultiLocationFile({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [30, 40] } }]
        } as any);

        component.selectAllImportedFeatures();

        expect(fit).toHaveBeenCalled();
    });

    it('shows under a card without points only its own parse error, not the error of another shape', () => {
        const empty = { coordinatesString: '[]', type: 'Polygon', coordinates: [] };
        errors = { 0: ['Feature #0: ring must be closed', 'Unrecognized GeoJSON format'] };

        expect(component.rowErrors(0, empty)).toEqual(['Unrecognized GeoJSON format']);

        errors = { 0: ['Feature #0: ring must be closed'] };
        expect(component.rowErrors(0, empty)).toEqual([]);
    });

    it('puts the unchanged mark back when the dialog is cancelled after an edit', () => {
        let interaction = { dirty: false, touched: false };
        value = { type: 'Point', coordinates: [1, 2] };
        (component.formModel as any).getInteraction = () => interaction;
        (component.formModel as any).setInteraction = (state: any) => interaction = state;
        (component.formModel as any).setControlValue = (next: unknown, dirty = true) => {
            value = next;
            if (dirty)
                interaction = { dirty: true, touched: true };
        };

        component.openDialog();
        (component as any).setControlValue({ type: 'Point', coordinates: [3, 4] });
        expect(interaction.dirty).toBe(true);

        component.cancelDialog();

        expect(value).toEqual({ type: 'Point', coordinates: [1, 2] });
        expect(interaction).toEqual({ dirty: false, touched: false });
    });

    describe('picking a shape of a file by a click on the map', () => {
        let host: HTMLElement;

        beforeEach(() => {
            vi.useFakeTimers();
            host = document.createElement('div');
            host.style.cssText = 'width: 400px; height: 400px; position: fixed; left: 0; top: 0;';
            document.body.appendChild(host);
        });

        afterEach(() => {
            component.ngOnDestroy();
            host.remove();
            vi.useRealTimers();
        });

        it('picks a polygon in a field that allows only Polygon', () => {
            component.availableOptions = ['Polygon'];
            (component as any).applyAvailableOptionsFilter();
            component.dialogTab = 'file';
            component.onUploadMultiLocationFile({
                type: 'FeatureCollection',
                features: [{
                    type: 'Feature', properties: {},
                    geometry: { type: 'Polygon', coordinates: [[[10, 10], [12, 10], [12, 12], [10, 12], [10, 10]]] }
                }]
            } as any);
            const map = (component as any).buildMap(host, true);
            component.dialogMap = map;
            map.setSize([400, 400]);
            map.getView().setCenter(fromLonLat([11, 11]));
            map.getView().setZoom(8);
            map.renderSync();

            const coordinate = fromLonLat([11, 11]);
            map.dispatchEvent({ type: 'singleclick', coordinate, pixel: map.getPixelFromCoordinate(coordinate) } as any);
            vi.runAllTimers();

            expect(component.geometriesList.length).toBe(1);
            expect(component.geometriesList[0].type).toBe('Polygon');
            expect(component.importedLocations.length).toBe(0);
        });
    });

    describe('right-click on the map', () => {
        let host: HTMLElement;

        beforeEach(() => {
            host = document.createElement('div');
            host.style.cssText = 'width: 400px; height: 400px; position: fixed; left: 0; top: 0;';
            document.body.appendChild(host);
        });

        afterEach(() => {
            component.ngOnDestroy();
            host.remove();
        });

        it('leaves the shape and the browser context menu alone', () => {
            const ring = [[10, 10], [12, 10], [12, 12], [10, 12], [10, 10]];
            value = { type: 'Polygon', coordinates: [ring.map(p => [...p])] };
            component.loadValue();
            component.dialogTab = 'manual';
            const map = (component as any).buildMap(host, true);
            component.dialogMap = map;
            map.setSize([400, 400]);
            map.getView().setCenter(fromLonLat([11, 11]));
            map.getView().setZoom(8);
            map.renderSync();

            const [x, y] = map.getPixelFromCoordinate(fromLonLat([11, 11]));
            const event = new MouseEvent('contextmenu', { clientX: x, clientY: y, bubbles: true, cancelable: true });
            map.getViewport().dispatchEvent(event);

            expect(event.defaultPrevented).toBe(false);
            expect(component.geometriesList[0].coordinates[0].length).toBe(5);
        });
    });
});
