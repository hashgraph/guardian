import { applyMapping, bannerSummary, lookupTexts, mappedFields, mergeReadonly, lookupDraft, restoreLookupDraft } from './request-lookup';

describe('request lookup helpers', () => {
    const data = {
        sourceName: 'Verra Project Hub',
        recordName: 'project',
        fixed: [{ name: 'Program', value: 'VCS' }, { name: 'Methodology', value: 'VM0047' }],
        filters: [{ name: 'search', label: 'Search', type: 'text' }],
        mapping: [{ field: 'verraId', source: 'projectId' }, { field: 'projectName', source: 'projectName' }],
        columns: [{ path: 'projectId', label: 'Project ID' }, { path: 'projectName', label: 'Project name' }, { path: 'status', label: 'Status' }],
    };
    const item = { fields: { projectId: '6841', projectName: 'Río Cuarto', status: 'Registered' } };

    it('builds the texts from the names, the bindings and the mapping', () => {
        const texts = lookupTexts(data);
        expect(texts.title).toBe('Verra Project Hub');
        expect(texts.question).toBe('Do you already have this project in Verra Project Hub?');
        expect(texts.have).toBe('I have a project in Verra Project Hub');
        expect(texts.create).toBe('Create a new project');
        expect(texts.haveHint).toBe('Search by ID or name. Its verraId, projectName are copied into the form.');
        expect(texts.searchHeading).toBe('Find your project in Verra Project Hub');
        expect(texts.searchHint).toBe('Only projects with Program VCS, Methodology VM0047.');
        expect(texts.banner).toBe('Filled from Verra Project Hub');
        expect(texts.tag).toBe('From Verra Project Hub');
        expect(texts.change).toBe('Change project');
        expect(texts.pick).toBe('Pick a project to continue');
        expect(texts.empty).toBe('No projects match');
    });

    it('names the copied fields by the labels of the data source, in plain words', () => {
        const two = lookupTexts({ ...data, mappedLabels: ['Project ID', 'Project name'] });
        expect(two.haveHint).toBe('Search by ID or name. Its project ID and project name are copied into the form.');
        const one = lookupTexts({ ...data, mapping: [data.mapping![0]], mappedLabels: ['Country'] });
        expect(one.haveHint).toBe('Search by ID or name. Its country is copied into the form.');
        const three = lookupTexts({ ...data, mappedLabels: ['Name', 'Proponent', 'Country'] });
        expect(three.haveHint).toBe('Search by ID or name. Its name, proponent and country are copied into the form.');
    });

    it('leaves out the hints that have nothing to say', () => {
        const texts = lookupTexts({ ...data, fixed: [], filters: [], mapping: [] });
        expect(texts.haveHint).toBe('');
        expect(texts.searchHint).toBe('');
    });

    it('copies the mapped values and skips the ones the record does not have', () => {
        expect(applyMapping(item, data.mapping)).toEqual({ verraId: '6841', projectName: 'Río Cuarto' });
        expect(applyMapping({ fields: { projectId: '1' } }, data.mapping)).toEqual({ verraId: '1' });
        expect(applyMapping(item, [])).toEqual({});
    });

    it('lists the mapped fields as read-only, next to the preset ones without duplicates', () => {
        expect(mappedFields(data.mapping)).toEqual([{ name: 'verraId' }, { name: 'projectName' }]);
        expect(mergeReadonly([{ name: 'verraId', readonly: true }, { name: 'x', readonly: true }], mappedFields(data.mapping)))
            .toEqual([{ name: 'verraId', readonly: true }, { name: 'x', readonly: true }, { name: 'projectName' }]);
        expect(mergeReadonly(null, [])).toBeNull();
    });

    it('tags the mapped fields with where their values come from', () => {
        expect(mergeReadonly([{ name: 'verraId', readonly: true }], mappedFields(data.mapping), 'From Verra Project Hub'))
            .toEqual([{ name: 'verraId', readonly: true }, { name: 'projectName', tag: 'From Verra Project Hub' }]);
    });

    it('names the record by its first two columns', () => {
        expect(bannerSummary(item, data.columns)).toBe('6841 – Río Cuarto');
        expect(bannerSummary({ fields: { projectId: '7' } }, data.columns)).toBe('7');
        expect(bannerSummary(item, [])).toBe('');
        expect(bannerSummary(item, data.columns, 2)).toBe('6841 – Río Cuarto. 2 fields are read-only.');
        expect(bannerSummary(item, data.columns, 1)).toBe('6841 – Río Cuarto. 1 field is read-only.');
        expect(bannerSummary(item, [], 1)).toBe('1 field is read-only.');
    });

    it('keeps the data source, the copied fields and the banner in a draft and reads them back', () => {
        const stored = lookupDraft('ds1', mappedFields(data.mapping), 'Filled from Verra Project Hub', '6841 – Río Cuarto');
        expect(stored).toEqual({ dataSource: 'ds1', fields: ['verraId', 'projectName'], banner: 'Filled from Verra Project Hub', summary: '6841 – Río Cuarto' });
        expect(restoreLookupDraft(stored)).toEqual({ fields: [{ name: 'verraId' }, { name: 'projectName' }], banner: 'Filled from Verra Project Hub', summary: '6841 – Río Cuarto' });
        expect(restoreLookupDraft(null)).toBeNull();
        expect(restoreLookupDraft({ dataSource: 'x' })).toBeNull();
    });
});
