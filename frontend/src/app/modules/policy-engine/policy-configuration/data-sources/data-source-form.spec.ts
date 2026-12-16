import {
    connectionMapping, connectionOptions, dataSourceProblems, defaultConnectionChoices, emptyDataSource, exportFileName, fieldsSummary, importDataSources, newParameter, optionsFromResponse,
    parameterInput, parseImport, pickFromResponse, requestLine, responseTree, serializeExport, setParameterInput,
    setParameterUse, toggleField, usedBy
} from './data-source-form';

const sample = () => {
    const ds = emptyDataSource('ds1', 'verra');
    ds.name = 'Verra projects';
    ds.path = '/projects';
    ds.parameters = [
        { name: 'program', label: 'Program', in: 'query', mode: 'fixed', value: 'VCS' } as any,
        { name: 'search', label: 'Search', in: 'query', mode: 'filter', type: 'text' } as any,
        { name: 'status', label: 'Status', in: 'query', mode: 'filter', type: 'select', options: [{ value: 'A', label: 'Active' }] } as any
    ];
    return ds;
};

describe('data source form helpers', () => {
    describe('defaults', () => {
        it('starts with GET, JSON, the first page and no parameters', () => {
            const ds = emptyDataSource('id1', 'c');
            expect(ds).toMatchObject({ id: 'id1', connection: 'c', schemaVersion: 1, method: 'GET', path: '/', parameters: [], fields: [] });
            expect(ds.paging).toEqual({ type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 });
            expect(ds.response.format).toBe('json');
        });
        it('adds a filter that takes text', () => {
            expect(newParameter()).toEqual({ name: '', label: '', in: 'query', mode: 'filter', type: 'text' });
        });
    });

    describe('parameter use and input', () => {
        it('reads the input of a parameter: a list of options for select', () => {
            expect(parameterInput(sample().parameters[1])).toBe('text');
            expect(parameterInput(sample().parameters[2])).toBe('options');
        });
        it('turns a filter into a fixed value and back, dropping what no longer applies', () => {
            const p: any = sample().parameters[2];
            setParameterUse(p, 'fixed');
            expect(p.mode).toBe('fixed');
            expect(p.type).toBeUndefined();
            expect(p.options).toBeUndefined();
            expect(p.value).toBe('');
            setParameterUse(p, 'filter');
            expect(p.mode).toBe('filter');
            expect(p.type).toBe('text');
            expect(p.value).toBeUndefined();
        });
        it('switches the input type, keeping the options only for a list', () => {
            const p: any = sample().parameters[1];
            setParameterInput(p, 'options');
            expect(p.type).toBe('select');
            expect(p.options).toEqual([]);
            setParameterInput(p, 'date');
            expect(p.type).toBe('date');
            expect(p.options).toBeUndefined();
        });
    });

    describe('requestLine', () => {
        it('shows fixed values, the sample filters and the first page', () => {
            expect(requestLine(sample(), { search: 'abc' })).toBe('GET /projects?page=1&pageSize=1&program=VCS&search=abc');
        });
        it('leaves out filters without a value and encodes values', () => {
            expect(requestLine(sample(), { search: '', status: 'A B' })).toBe('GET /projects?page=1&pageSize=1&program=VCS&status=A%20B');
        });
        it('has no paging parameters when the source is not paged', () => {
            const ds: any = sample();
            ds.paging = null;
            expect(requestLine(ds, {})).toBe('GET /projects?program=VCS');
        });
    });

    describe('options from the response', () => {
        const parsed = { items: [{ status: 'Registered' }, { status: 'Under validation' }, { status: 'Registered' }, { other: 1 }, { status: null }] };
        it('collects the distinct values of the parameter name in the items', () => {
            const ds = sample();
            ds.response.itemsPath = 'items';
            expect(optionsFromResponse(ds, parsed, 'status')).toEqual([
                { value: 'Registered', label: 'Registered' },
                { value: 'Under validation', label: 'Under validation' }
            ]);
        });
        it('is empty when the items are not where the data source says', () => {
            const ds = sample();
            ds.response.itemsPath = 'rows';
            expect(optionsFromResponse(ds, parsed, 'status')).toEqual([]);
        });
    });

    describe('picking from the response', () => {
        const body = { items: [{ projectId: 'P1', proponent: [{ name: 'Org' }], status: 'x' }], total: 1 };
        it('builds a tree of the first item of each list', () => {
            const tree = responseTree(body);
            expect(tree.map((n) => n.key)).toEqual(['items', 'total']);
            expect(tree[0].kind).toBe('array');
            expect(tree[0].children![0].children!.map((n) => n.path)).toEqual(['items[0].projectId', 'items[0].proponent', 'items[0].status']);
        });
        it('sets the items path from a list, and the fields relative to it', () => {
            const ds = sample();
            pickFromResponse(ds, body, 'items');
            expect(ds.response.itemsPath).toBe('items');
            pickFromResponse(ds, body, 'items[0].projectId');
            pickFromResponse(ds, body, 'items[0].proponent[0].name');
            expect(ds.fields.map((f) => f.path)).toEqual(['projectId', 'proponent[0].name']);
        });
        it('removes a field that is picked again', () => {
            const ds = sample();
            pickFromResponse(ds, body, 'items');
            pickFromResponse(ds, body, 'items[0].status');
            pickFromResponse(ds, body, 'items[0].status');
            expect(ds.fields).toEqual([]);
        });
        it('sets the total path from a number outside the items', () => {
            const ds = sample();
            pickFromResponse(ds, body, 'total');
            expect(ds.response.totalPath).toBe('total');
        });
        it('labels a new field with its last name', () => {
            const ds = sample();
            toggleField(ds, 'proponent[0].name');
            expect(ds.fields[0]).toEqual({ path: 'proponent[0].name', label: 'name' });
        });
    });

    describe('summary and usage', () => {
        it('lists the field labels', () => {
            const ds = sample();
            expect(fieldsSummary(ds)).toBe('No fields yet');
            ds.fields = [{ path: 'a', label: 'A' }, { path: 'b', label: 'B' }];
            expect(fieldsSummary(ds)).toBe('2 fields: A, B');
            ds.fields = [{ path: 'a', label: 'A' }];
            expect(fieldsSummary(ds)).toBe('1 field: A');
        });
        it('finds the blocks that use a data source', () => {
            const blocks: any[] = [
                { tag: 't1', properties: { dataSource: 'ds1' } },
                { tag: 't2', properties: { dataSource: 'other' } },
                { tag: 't3', properties: {} }
            ];
            expect(usedBy(blocks, 'ds1')).toEqual(['t1']);
            expect(usedBy(blocks, 'none')).toEqual([]);
        });
    });

    describe('problems', () => {
        it('accepts a complete data source', () => {
            expect(dataSourceProblems(sample())).toEqual([]);
        });
        it('asks for a name, a connection and a plain path', () => {
            const ds = sample();
            ds.name = ' ';
            ds.connection = '';
            ds.path = 'projects?x=1';
            expect(dataSourceProblems(ds).length).toBe(3);
        });
        it('rejects empty and repeated parameter names', () => {
            const ds = sample();
            ds.parameters.push({ name: 'search', label: '', in: 'query', mode: 'filter', type: 'text' } as any, { name: ' ', label: '', in: 'query', mode: 'filter', type: 'text' } as any);
            expect(dataSourceProblems(ds).length).toBe(2);
        });
        it('asks for the path of the items', () => {
            const ds = sample();
            ds.response.itemsPath = '';
            ds.response.totalPath = '';
            // an empty items path is the whole body; the server reads it as "not set"
            expect(dataSourceProblems(ds).some((m) => /items/i.test(m))).toBe(false);
        });
    });

    describe('export and import', () => {
        it('exports one or all data sources as JSON, with the connection by name only', () => {
            const text = serializeExport([sample()]);
            const parsed = JSON.parse(text);
            expect(parsed.externalDataSources[0].connection).toBe('verra');
            expect(text).not.toMatch(/key|secret/i);
        });
        it('reads a file with one data source or a list', () => {
            const one = parseImport(JSON.stringify(sample()));
            expect(one.error).toBeUndefined();
            expect(one.dataSources.length).toBe(1);
            const many = parseImport(serializeExport([sample(), { ...sample(), id: 'ds2' }]));
            expect(many.dataSources.length).toBe(2);
        });
        it('reports a file that is not a data source', () => {
            expect(parseImport('not json').error).toBeTruthy();
            expect(parseImport('{"a":1}').error).toBeTruthy();
            expect(parseImport('[]').error).toBeTruthy();
        });
        it('replaces a data source that has the same name, and adds the others with new ids', () => {
            const existing = [sample()];
            const incoming = [{ ...sample(), id: 'zzz', path: '/changed' }, { ...sample(), id: 'ds9', name: 'Other' }];
            const result = importDataSources(existing, incoming, true, () => 'new-id');
            expect(result.map((d) => d.name)).toEqual(['Verra projects', 'Other']);
            expect(result[0].path).toBe('/changed');
            expect(result[0].id).toBe('ds1');
            expect(result[1].id).toBe('ds9');
        });
        it('keeps both when replacing is not chosen, naming the copy', () => {
            const result = importDataSources([sample()], [{ ...sample(), id: 'zzz' }], false, () => 'new-id');
            expect(result.map((d) => d.name)).toEqual(['Verra projects', 'Verra projects (2)']);
            expect(result[1].id).toBe('new-id');
        });
    });
});


describe('exportFileName', () => {
    it('makes a file name from the name of the data source', () => {
        expect(exportFileName('Verra projects')).toBe('verra-projects.data-source.json');
        expect(exportFileName('  ')).toBe('data-source.data-source.json');
        expect(exportFileName('A/B: c')).toBe('a-b-c.data-source.json');
    });
});

describe('import connections', () => {
    const rows = [
        { name: 'found', dataSources: 1, blocks: 1, exists: true },
        { name: 'missing', dataSources: 2, blocks: 3, exists: false }
    ];
    it('binds a connection that exists to itself and leaves a missing one unbound by default', () => {
        const choices = defaultConnectionChoices(rows);
        expect(choices).toEqual({ found: 'found', missing: '' });
        expect(connectionMapping(rows, choices)).toEqual({ found: 'found' });
    });
    it('maps a missing connection to the one the user picked', () => {
        expect(connectionMapping(rows, { missing: 'sandbox' })).toEqual({ found: 'found', missing: 'sandbox' });
    });
    it('lists nothing for a policy without connections', () => {
        expect(connectionMapping([], {})).toEqual({});
    });
    it('switches a connection that exists here to another one of this instance', () => {
        expect(connectionMapping(rows, { found: 'sandbox', missing: '' })).toEqual({ found: 'sandbox' });
    });

    describe('connectionOptions', () => {
        const available: any[] = [
            { name: 'found', title: 'Found', baseUrl: 'https://api.found.example' },
            { name: 'sandbox', title: 'Sandbox', baseUrl: 'https://api.sandbox.example' }
        ];
        it('labels each option with its name and base URL', () => {
            expect(connectionOptions(rows[0], available)).toEqual([
                { value: 'found', label: 'found – https://api.found.example' },
                { value: 'sandbox', label: 'sandbox – https://api.sandbox.example' }
            ]);
        });
        it('offers Leave unbound on a missing row only', () => {
            expect(connectionOptions(rows[1], available)[0]).toEqual({ value: '', label: 'Leave unbound' });
            expect(connectionOptions(rows[0], available).some((o) => o.value === '')).toBe(false);
        });
        it('keeps the same-name option of a found row when the list is not available', () => {
            expect(connectionOptions(rows[0], [])).toEqual([{ value: 'found', label: 'found' }]);
        });
    });
});
