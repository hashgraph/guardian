import { of, throwError } from 'rxjs';
import { RequestLookupStepComponent } from './request-lookup-step.component';

describe('RequestLookupStepComponent', () => {
    const answer = (over: any = {}) => ({
        sourceName: 'Verra Project Hub', recordName: 'project', allowNew: true, error: null, total: 25, pageSize: 10,
        items: [{ fields: { projectId: '1' } }], columns: [{ path: 'projectId', label: 'ID' }],
        filters: [{ name: 'search', label: 'Search', type: 'text', minLength: 2 }], fixed: [], mapping: [], ...over
    });

    function create(reply: any = answer()) {
        const calls: any[] = [];
        const service: any = {
            getBlockData: (id: string, policyId: string, savepointIds: any, query: any) => {
                calls.push(query);
                return reply instanceof Error ? throwError(() => reply) : of(reply);
            }
        };
        const component: any = new RequestLookupStepComponent(service);
        component.id = 'a1';
        component.policyId = 'p1';
        component.typingSubscription = undefined;
        return { component, calls };
    }

    it('loads the texts and offers the two choices', () => {
        const { component } = create();
        component.ngOnInit();
        expect(component.mode).toBe('ask');
        expect(component.texts.have).toBe('I have a project in Verra Project Hub');
        expect(component.allowNew).toBe(true);
        component.ngOnDestroy();
    });

    it('opens on the search when the user came back to change the record, and tells the form which screen is open', () => {
        const { component } = create();
        const modes: string[] = [];
        component.modeChange.subscribe((mode: string) => modes.push(mode));
        component.startMode = 'search';
        component.ngOnInit();
        expect(component.mode).toBe('search');
        component.back();
        component.startSearch();
        expect(modes).toEqual(['ask', 'search']);
        component.ngOnDestroy();
    });

    it('asks the registry again on refresh', () => {
        const { component, calls } = create();
        component.ngOnInit();
        component.refresh();
        expect(calls[calls.length - 1]).toEqual({ page: 1, refresh: true });
        component.ngOnDestroy();
    });

    it('hides "Create new" when the addon does not allow it', () => {
        const { component } = create(answer({ allowNew: false }));
        component.ngOnInit();
        expect(component.allowNew).toBe(false);
        component.ngOnDestroy();
    });

    it('disables the search when the connection is missing on this instance', () => {
        const { component } = create(answer({ items: [], error: { code: 'connection-missing', message: 'x' } }));
        component.ngOnInit();
        expect(component.unavailable).toBe(true);
        component.startSearch();
        expect(component.mode).toBe('ask');
        component.ngOnDestroy();
    });

    it('sends the filled filters when long enough, and pages', () => {
        const { component, calls } = create();
        component.ngOnInit();
        component.startSearch();
        component.values = { search: 'a' };
        component.search();
        expect(calls[calls.length - 1]).toEqual({ page: 1 });
        component.values = { search: 'ab' };
        component.search();
        expect(calls[calls.length - 1]).toEqual({ page: 1, 'filter.search': 'ab' });
        component.next();
        expect(calls[calls.length - 1]).toEqual({ page: 2, 'filter.search': 'ab' });
        component.previous();
        expect(component.page).toBe(1);
        component.ngOnDestroy();
    });

    it('does not load again when it comes back with its data', () => {
        const { component, calls } = create();
        component.loaded = answer();
        component.ngOnInit();
        expect(calls.length).toBe(0);
        component.ngOnDestroy();
    });

    it('emits the record the user picks, with the data it came from', () => {
        const { component } = create();
        component.ngOnInit();
        const picked: any[] = [];
        component.use.subscribe((event: any) => picked.push(event));
        component.pick(component.items[0]);
        expect(picked[0].item.fields.projectId).toBe('1');
        expect(picked[0].data.recordName).toBe('project');
        component.ngOnDestroy();
    });
});
