import { addMappingRow, errorTitle, freeFields, moveColumn, parameterRows, pruneBindings, setBinding, unmappedFields, updatedAgo } from './external-block-form';
import { emptyDataSource } from './data-source-form';

describe('external block form', () => {
    const ds = () => {
        const source = emptyDataSource('ds1', 'verra');
        source.parameters = [
            { name: 'program', label: 'Program', in: 'query', mode: 'fixed', value: 'VCS' },
            { name: 'search', in: 'query', mode: 'filter', type: 'text' }
        ];
        source.fields = [{ path: 'id', label: 'ID' }, { path: 'name', label: 'Name' }, { path: 'country', label: 'Country' }];
        return source;
    };

    it('lists every parameter with what the block does with it', () => {
        expect(parameterRows(ds(), { program: { source: 'fixed', value: 'VM0047' }, search: { source: 'filter' } })).toEqual([
            { name: 'program', label: 'Program', mode: 'fixed', value: 'VM0047' },
            { name: 'search', label: 'search', mode: 'filter', value: '' }
        ]);
    });

    it('leaves the data source to decide for a parameter that is not bound', () => {
        expect(parameterRows(ds(), {}).map((row) => row.mode)).toEqual(['default', 'default']);
        expect(parameterRows(null, {})).toEqual([]);
    });

    it('sets and removes a binding', () => {
        const bindings: any = {};
        setBinding(bindings, 'search', 'filter');
        setBinding(bindings, 'program', 'fixed', 'VM0047');
        expect(bindings).toEqual({ search: { source: 'filter' }, program: { source: 'fixed', value: 'VM0047' } });
        setBinding(bindings, 'search', 'default');
        expect(bindings).toEqual({ program: { source: 'fixed', value: 'VM0047' } });
    });

    it('drops the bindings of parameters that the data source does not have', () => {
        const bindings: any = { search: { source: 'filter' }, gone: { source: 'filter' } };
        expect(pruneBindings(ds(), bindings)).toEqual({ search: { source: 'filter' } });
    });

    it('moves a column and stays inside the list', () => {
        expect(moveColumn(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
        expect(moveColumn(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
        expect(moveColumn(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    });

    it('offers the fields that are not columns yet', () => {
        expect(freeFields(ds(), ['name']).map((f) => f.path)).toEqual(['id', 'country']);
        expect(freeFields(ds(), undefined).length).toBe(3);
    });

    it('says how long ago the data was fetched', () => {
        const now = Date.parse('2026-01-01T12:10:00Z');
        expect(updatedAgo('2026-01-01T12:10:00Z', now)).toBe('Updated just now');
        expect(updatedAgo('2026-01-01T12:07:00Z', now)).toBe('Updated 3 min ago');
        expect(updatedAgo(null, now)).toBe('');
    });

    it('gives a title for each error code and a generic one for unknown codes', () => {
        expect(errorTitle('connection-missing')).toContain('not connected');
        expect(errorTitle('rate-limited')).toContain('busy');
        expect(errorTitle('something-new')).toContain('unavailable');
    });
});

describe('field mapping rows', () => {
    it('lists the form fields that are not mapped yet', () => {
        const fields = [{ name: 'verraId' }, { name: 'projectName' }];
        expect(unmappedFields(fields, [{ field: 'verraId', source: 'projectId' }])).toEqual([{ name: 'projectName' }]);
        expect(unmappedFields(fields, undefined)).toEqual(fields);
    });

    it('adds a row once per form field', () => {
        const rows = addMappingRow([], 'verraId', 'projectId');
        expect(rows).toEqual([{ field: 'verraId', source: 'projectId' }]);
        expect(addMappingRow(rows, 'verraId', 'name')).toEqual(rows);
        expect(addMappingRow(rows, '', 'name')).toEqual(rows);
    });
});
