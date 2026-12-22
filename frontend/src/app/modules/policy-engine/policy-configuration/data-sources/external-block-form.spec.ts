import { addMappingRow, columnOn, errorTitle, parameterRows, pruneBindings, setBinding, toggleColumn, unmappedFields, updatedAgo } from './external-block-form';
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

    it('shows every field as a column while the list is empty', () => {
        expect(columnOn([], 'name')).toBe(true);
        expect(columnOn(['id'], 'name')).toBe(false);
        expect(columnOn(['id'], 'id')).toBe(true);
    });

    it('turns a column off and on, keeping the order of the list and an empty list for all fields', () => {
        expect(toggleColumn(ds(), [], 'name', false)).toEqual(['id', 'country']);
        expect(toggleColumn(ds(), ['country'], 'id', true)).toEqual(['country', 'id']);
        expect(toggleColumn(ds(), ['id', 'country'], 'name', true)).toEqual([]);
        expect(toggleColumn(ds(), ['id'], 'id', false)).toEqual(['id']);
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
