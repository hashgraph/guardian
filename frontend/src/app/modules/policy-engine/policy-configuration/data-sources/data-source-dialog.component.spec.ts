import { of, throwError } from 'rxjs';
import { DataSourceDialogComponent } from './data-source-dialog.component';
import { emptyDataSource } from './data-source-form';

describe('DataSourceDialogComponent', () => {
    const source = () => {
        const ds = emptyDataSource('ds1', 'verra');
        ds.name = 'Projects';
        ds.path = '/projects';
        ds.parameters = [
            { name: 'program', label: 'Program', in: 'query', mode: 'fixed', value: 'VCS' },
            { name: 'status', label: 'Status', in: 'query', mode: 'filter', type: 'select', options: [] }
        ];
        return ds;
    };

    function create(over: any = {}) {
        const calls: any[] = [];
        const closed: any[] = [];
        const engine: any = {
            tryDataSource: (policyId: string, body: any) => {
                calls.push([policyId, body]);
                return over.reply ?? of({ status: 200, raw: '{"items":[{"status":"Registered"},{"status":"Rejected"}],"total":2}', descriptor: {} });
            }
        };
        const component: any = Object.create(DataSourceDialogComponent.prototype);
        Object.assign(component, {
            policyEngine: engine,
            ref: { close: (value: any) => closed.push(value) },
            ds: over.ds ?? source(),
            isNew: false,
            readonly: false,
            policyId: 'p1',
            connections: over.connections ?? [{ name: 'verra', title: 'Verra', keySet: true }],
            samples: {},
            optionsOpen: null,
            submitted: false,
            trying: false,
            result: null,
            parsed: null,
            tree: []
        });
        return { component, calls, closed };
    }

    it('edits a copy: a changed field is only in the result when saved', () => {
        const component: any = Object.create(DataSourceDialogComponent.prototype);
        const original = source();
        const closed: any[] = [];
        Object.assign(component, { ref: { close: (v: any) => closed.push(v) }, config: { data: { dataSource: original, connections: [], policyId: 'p1' } } });
        component.ngOnInit();
        component.ds.name = 'Changed';
        expect(original.name).toBe('Projects');
        component.onSave();
        expect(closed[0].name).toBe('Changed');
        component.onCancel();
        expect(closed[1]).toBeNull();
    });

    it('does not save while there are problems and shows the first one', () => {
        const { component, closed } = create();
        component.ds.name = '';
        component.onSave();
        expect(closed).toEqual([]);
        expect(component.submitted).toBe(true);
        expect(component.problems[0]).toBe('Name is required');
    });

    describe('parameters', () => {
        it('adds a filter and removes a parameter with its sample value', () => {
            const { component } = create();
            component.addParameter();
            expect(component.ds.parameters.length).toBe(3);
            component.samples.status = 'x';
            component.removeParameter(1);
            expect(component.ds.parameters.map((p: any) => p.name)).toEqual(['program', '']);
            expect(component.samples.status).toBeUndefined();
        });

        it('edits the options of a list: add, remove, and open the editor', () => {
            const { component } = create();
            const status = component.ds.parameters[1];
            component.addOption(status);
            status.options[0].value = 'A';
            component.addOption(status);
            component.removeOption(status, 1);
            expect(status.options).toEqual([{ value: 'A', label: '' }]);
            component.toggleOptions(1);
            expect(component.optionsOpen).toBe(1);
            component.toggleOptions(1);
            expect(component.optionsOpen).toBeNull();
        });
    });

    describe('Try it', () => {
        it('sends the data source with the sample filters and shows the response', () => {
            const { component, calls } = create();
            component.samples = { status: 'Registered', empty: '' };
            component.send();
            expect(calls[0][0]).toBe('p1');
            expect(calls[0][1].dataSource.name).toBe('Projects');
            expect(calls[0][1].filters).toEqual({ status: 'Registered' });
            expect(component.result.status).toBe(200);
            expect(component.tree.map((n: any) => n.key)).toEqual(['items', 'total']);
            expect(component.trying).toBe(false);
        });

        it('does not send without a connection, or when the connection is not on this instance', () => {
            const { component, calls } = create({ connections: [{ name: 'other', keySet: true }] });
            component.send();
            expect(calls).toEqual([]);
            expect(component.connectionState).toBe('missing');
        });

        it('keeps a body that is not JSON as text', () => {
            const { component } = create({ reply: of({ status: 200, raw: '<html>', descriptor: {} }) });
            component.send();
            expect(component.tree).toEqual([]);
            expect(component.result.raw).toBe('<html>');
        });

        it('shows the problem of a failed request next to the request', () => {
            const { component } = create({ reply: throwError(() => ({ error: { message: 'Insufficient permissions' } })) });
            component.send();
            expect(component.result.error.message).toBe('Insufficient permissions');
            expect(component.trying).toBe(false);
        });

        it('takes the values of a filter from the response', () => {
            const { component } = create();
            component.ds.response.itemsPath = 'items';
            component.send();
            const status = component.ds.parameters[1];
            component.takeValues(status);
            expect(status.options.map((o: any) => o.value)).toEqual(['Registered', 'Rejected']);
            status.options[0].label = 'Reg.';
            component.takeValues(status);
            expect(status.options.length).toBe(2);
            expect(status.options[0].label).toBe('Reg.');
        });

        it('picks the items, a field and the total by clicking in the response', () => {
            const { component } = create();
            component.send();
            const [items, total] = component.tree;
            component.pick(items);
            expect(component.ds.response.itemsPath).toBe('items');
            component.pick(items.children[0].children[0]);
            expect(component.ds.fields.map((f: any) => f.path)).toEqual(['status']);
            expect(component.isPicked(items.children[0].children[0])).toBe(true);
            component.pick(total);
            expect(component.ds.response.totalPath).toBe('total');
            component.removeField(0);
            expect(component.ds.fields).toEqual([]);
        });
    });

    it('lets a read-only editor look but not pick', () => {
        const { component } = create();
        component.send();
        component.readonly = true;
        component.pick(component.tree[0]);
        expect(component.ds.response.itemsPath).toBe('');
    });
});
