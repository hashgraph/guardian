import { of, Subject, throwError } from 'rxjs';
import { ExternalTableBlockComponent } from './external-table-block.component';

describe('ExternalTableBlockComponent', () => {
    const answer = (over: any = {}) => ({
        items: [{ fields: { id: '1', name: 'A' } }], page: 1, pageSize: 10, total: 25, fetchedAt: new Date().toISOString(),
        error: null, columns: [{ path: 'id', label: 'ID' }, { path: 'name', label: 'Name' }],
        filters: [{ name: 'search', label: 'Search', type: 'text', minLength: 2 }, { name: 'status', label: 'Status', type: 'select', options: [] }],
        showRefresh: true, emptyText: '', ...over
    });

    function create(reply: any = answer()) {
        const calls: any[] = [];
        const service: any = {
            getBlockData: (id: string, policyId: string, savepointIds: any, query: any) => {
                calls.push(query);
                return reply instanceof Error ? throwError(() => reply) : of(reply);
            }
        };
        const component: any = new ExternalTableBlockComponent(service, { blockSubscribe: () => ({ unsubscribe() { } }) } as any);
        component.id = 'b1';
        component.policyId = 'p1';
        component.typing = new Subject<void>();
        return { component, calls };
    }

    it('loads the first page and shows the data', () => {
        const { component, calls } = create();
        component.ngOnInit();
        expect(calls[0]).toEqual({ page: 1 });
        expect(component.items.length).toBe(1);
        expect(component.columns.map((c: any) => c.label)).toEqual(['ID', 'Name']);
        expect(component.filters.map((f: any) => f.name)).toEqual(['search', 'status']);
        expect(component.isActive).toBe(true);
        component.ngOnDestroy();
    });

    it('sends the filled filters, and leaves out a text that is shorter than the minimum', () => {
        const { component } = create();
        component.data = answer();
        component.values = { search: 'a', status: 'Active' };
        expect(component.query()).toEqual({ page: 1, 'filter.status': 'Active' });
        component.values = { search: 'ab', status: '' };
        expect(component.query()).toEqual({ page: 1, 'filter.search': 'ab' });
    });

    it('pages forward and back, and a new search starts from the first page', () => {
        const { component, calls } = create();
        component.ngOnInit();
        component.next();
        expect(calls[1]).toEqual({ page: 2 });
        expect(component.from).toBe(11);
        expect(component.to).toBe(20);
        component.previous();
        expect(calls[2]).toEqual({ page: 1 });
        component.next();
        component.search();
        expect(calls[4]).toEqual({ page: 1 });
        component.ngOnDestroy();
    });

    it('does not go past the last page', () => {
        const { component, calls } = create(answer({ total: 5 }));
        component.ngOnInit();
        component.next();
        expect(calls.length).toBe(1);
        component.ngOnDestroy();
    });

    it('asks the server to skip its cache on refresh', () => {
        const { component, calls } = create();
        component.ngOnInit();
        component.refresh();
        expect(calls[1]).toEqual({ page: 1, refresh: true });
        component.ngOnDestroy();
    });

    it('shows the typed error of the answer', () => {
        const { component } = create(answer({ items: [], error: { code: 'rate-limited', message: 'Try again in 30 seconds.' } }));
        component.ngOnInit();
        expect(component.error?.code).toBe('rate-limited');
        expect(component.errorTitle).toContain('busy');
        component.ngOnDestroy();
    });

    it('stops loading when the request fails', () => {
        const { component } = create(new Error('x') as any);
        component.ngOnInit();
        expect(component.loading).toBe(false);
        component.ngOnDestroy();
    });
});
