import { EventEmitter } from '@angular/core';
import { of, Subject } from 'rxjs';
import { PolicyDataSourcesComponent } from './policy-data-sources.component';
import { emptyDataSource, serializeExport } from './data-source-form';

describe('PolicyDataSourcesComponent', () => {
    const source = (id = 'ds1', name = 'Projects') => {
        const ds = emptyDataSource(id, 'verra');
        ds.name = name;
        ds.path = '/projects';
        ds.parameters = [
            { name: 'program', in: 'query', mode: 'fixed', value: 'VCS' },
            { name: 'status', in: 'query', mode: 'filter', type: 'select', options: [{ value: 'A', label: 'Active' }, { value: 'B', label: 'Blocked' }] }
        ];
        ds.fields = [{ path: 'id', label: 'ID' }];
        return ds;
    };

    function create(list: any[] = [source()], connections: any[] = [{ name: 'verra', keySet: true }]) {
        const dialogs: any[] = [];
        const policy: any = {
            id: 'p1',
            name: 'My policy',
            externalDataSources: list,
            allBlocks: [{ tag: 'table1', properties: { dataSource: 'ds1' } }, { tag: 'other', properties: {} }]
        };
        let result: any = null;
        const dialogService: any = {
            open: (component: any, config: any) => {
                dialogs.push({ component, config });
                return { onClose: of(result) };
            }
        };
        const component: any = Object.create(PolicyDataSourcesComponent.prototype);
        Object.assign(component, {
            policy, readonly: false, collapsed: {}, connections, message: '', error: '',
            dialogService,
            changed: new EventEmitter<void>(),
            destroy$: new Subject<void>()
        });
        return { component, policy, dialogs, answer: (value: any) => { result = value; } };
    }

    it('summarises a data source: fixed values, filters with option counts, fields and the blocks that use it', () => {
        const { component } = create();
        const ds = component.list[0];
        expect(component.fixed(ds)).toEqual(['program=VCS']);
        expect(component.filters(ds)).toEqual([{ name: 'status', count: 2, hover: 'Active, Blocked' }]);
        expect(component.fields(ds)).toBe('1 field: ID');
        expect(component.used(ds)).toEqual(['table1']);
    });

    it('shows the state of the connection on this instance', () => {
        expect(create().component.connectionState(source())).toBe('ready');
        expect(create([source()], [{ name: 'verra', keySet: false }]).component.connectionState(source())).toBe('nokey');
        expect(create([source()], [{ name: 'other', keySet: true }]).component.connectionState(source())).toBe('missing');
        expect(create([source()], []).component.connectionState(source())).toBe('unknown');
    });

    it('opens the editor for a new data source and adds what is saved', () => {
        const { component, policy, dialogs, answer } = create([]);
        answer({ ...source('new1', 'Added') });
        component.onAdd();
        expect(dialogs[0].config.data.isNew).toBe(true);
        expect(dialogs[0].config.data.policyId).toBe('p1');
        expect(dialogs[0].config.data.dataSource.connection).toBe('verra');
        expect(policy.externalDataSources.map((d: any) => d.name)).toEqual(['Added']);
    });

    it('lists the connections in an editor opened before they are loaded', () => {
        const { component, dialogs } = create([], []);
        const answer = new Subject<any[]>();
        component.connectionsService = { list: () => answer };
        component.ngOnInit();
        component.onAdd();
        answer.next([{ name: 'verra', keySet: true }]);
        expect(dialogs[0].config.data.connections.map((c: any) => c.name)).toEqual(['verra']);
    });

    it('asks for the policy to be saved after an add, an edit, a delete and an import, but not after Cancel', () => {
        const { component, policy, answer } = create([source('ds1', 'A')]);
        const saved = vi.fn();
        component.changed.subscribe(saved);
        answer({ ...source('new1', 'Added') });
        component.onAdd();
        expect(saved).toHaveBeenCalledTimes(1);
        answer(null);
        component.onEdit(policy.externalDataSources[0]);
        expect(saved).toHaveBeenCalledTimes(1);
        answer('Delete');
        component.onDelete(policy.externalDataSources[0]);
        expect(saved).toHaveBeenCalledTimes(2);
        component.applyImport([source('imp1', 'Imported')], false);
        expect(saved).toHaveBeenCalledTimes(3);
    });

    it('replaces an edited data source in place and ignores Cancel', () => {
        const { component, policy, answer } = create([source('ds1', 'A'), source('ds2', 'B')]);
        answer({ ...source('ds2', 'B changed') });
        component.onEdit(policy.externalDataSources[1]);
        expect(policy.externalDataSources.map((d: any) => d.name)).toEqual(['A', 'B changed']);
        answer(null);
        component.onEdit(policy.externalDataSources[0]);
        expect(policy.externalDataSources.length).toBe(2);
    });

    it('tells which blocks use a data source before deleting it, and deletes only on Delete', () => {
        const { component, policy, dialogs, answer } = create([source('ds1'), source('ds2', 'B')]);
        answer('Cancel');
        component.onDelete(policy.externalDataSources[0]);
        expect(policy.externalDataSources.length).toBe(2);
        expect(dialogs[0].config.data.text).toContain('table1');
        answer('Delete');
        component.onDelete(policy.externalDataSources[0]);
        expect(policy.externalDataSources.map((d: any) => d.id)).toEqual(['ds2']);
    });

    describe('import', () => {
        it('adds the data sources of a file', () => {
            const { component, policy } = create([]);
            component.importText(serializeExport([source('x1', 'One'), source('x2', 'Two')]));
            expect(policy.externalDataSources.map((d: any) => d.name)).toEqual(['One', 'Two']);
            expect(component.message).toContain('Imported 2');
        });

        it('asks before replacing a name that exists, and replaces on Replace', () => {
            const { component, policy, dialogs, answer } = create([source('ds1', 'Projects')]);
            const changed = { ...source('zzz', 'Projects'), path: '/changed' };
            answer('Replace');
            component.importText(serializeExport([changed]));
            expect(dialogs.length).toBe(1);
            expect(policy.externalDataSources.length).toBe(1);
            expect(policy.externalDataSources[0].path).toBe('/changed');
            expect(policy.externalDataSources[0].id).toBe('ds1');
        });

        it('imports nothing on Cancel', () => {
            const { component, policy, answer } = create([source('ds1', 'Projects')]);
            answer('Cancel');
            component.importText(serializeExport([{ ...source('zzz', 'Projects'), path: '/changed' }]));
            expect(policy.externalDataSources[0].path).toBe('/projects');
        });

        it('reports a file that is not a data source', () => {
            const { component, policy } = create([]);
            component.importText('{"nope":1}');
            expect(component.error).toBeTruthy();
            expect(policy.externalDataSources).toEqual([]);
        });
    });
});
