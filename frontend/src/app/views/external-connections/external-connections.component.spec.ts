import { of, throwError } from 'rxjs';
import { ExternalConnectionsComponent } from './external-connections.component';

describe('ExternalConnectionsComponent', () => {
    const stored = (over: any = {}): any => ({
        id: 'c1', name: 'verra', title: 'Verra', baseUrl: 'https://api.example.org/v1', timeoutMs: 12000, keySet: true,
        auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-key' }] }, usedBy: [], ...over
    });

    function create(permissions: string[] = ['SETTINGS_CONNECTIONS_READ', 'SETTINGS_CONNECTIONS_CREATE', 'SETTINGS_CONNECTIONS_UPDATE', 'SETTINGS_CONNECTIONS_DELETE']) {
        const service: any = {
            created: [] as any[], updated: [] as any[], tested: [] as any[],
            list: () => of([]),
            create: (c: any, k: any) => { service.created.push([c, k]); return of({}); },
            update: (n: string, c: any, k: any) => { service.updated.push([n, c, k]); return of({}); },
            test: (n: string, p: string) => { service.tested.push([n, p]); return of({ ok: true, status: 200, latencyMs: 5 }); },
        };
        const component: any = Object.create(ExternalConnectionsComponent.prototype);
        Object.assign(component, {
            connectionsService: service,
            connections: [],
            search: '',
            error: '',
            loading: false,
            saving: false,
            testRunning: false,
            testResult: null,
            user: Object.fromEntries(permissions.map((p) => [p, true])),
        });
        component.loadData = () => { component.loads = (component.loads || 0) + 1; };
        return { component, service };
    }

    describe('editor fields', () => {
        it('asks for a header name and a key for the API key method', () => {
            const { component } = create();
            component.onCreate();
            expect(component.method).toBe('apiKey');
            expect(component.showKeyInput).toBe(true);
            expect(component.keyLabel).toBe('API key');
            expect(component.preview).toBe('x-api-key: ••••••••••••');
        });
        it('asks only for a token for bearer and for nothing for none', () => {
            const { component } = create();
            component.onCreate();
            component.onSelectMethod('bearer');
            expect(component.showKeyInput).toBe(true);
            expect(component.keyLabel).toBe('Token');
            expect(component.preview).toBe('Authorization: Bearer ••••••••••••');
            component.onSelectMethod('none');
            expect(component.showKeyInput).toBe(false);
            expect(component.preview).toBe('');
            expect(component.status).toBe('ready');
        });
    });

    describe('existing key', () => {
        it('shows the key as set, without an input, until Replace is pressed', () => {
            const { component } = create();
            component.onEdit(stored());
            expect(component.showKeyInput).toBe(false);
            expect(component.status).toBe('ready');
            component.onReplaceKey();
            expect(component.showKeyInput).toBe(true);
            expect(component.canSave).toBe(false);
            component.key = 'new';
            expect(component.canSave).toBe(true);
        });
        it('asks for a key when the connection had none', () => {
            const { component } = create();
            component.onEdit(stored({ keySet: false }));
            expect(component.showKeyInput).toBe(true);
            expect(component.status).toBe('no-key');
        });
        it('does not send the key on save unless it was replaced', () => {
            const { component, service } = create();
            component.onEdit(stored());
            component.onSave();
            expect(service.updated[0][0]).toBe('verra');
            expect(service.updated[0][2]).toBeUndefined();
            expect(service.updated[0][1].timeoutMs).toBe(12000);
            expect(service.updated[0][1].auth).toEqual({ type: 'apiKey', placements: [{ in: 'header', name: 'x-key' }] });
        });
        it('sends the new key after Replace', () => {
            const { component, service } = create();
            component.onEdit(stored());
            component.onReplaceKey();
            component.key = 'fresh';
            component.onSave();
            expect(service.updated[0][2]).toBe('fresh');
        });
        it('never loads a stored key into the form', () => {
            const { component } = create();
            component.onEdit(stored({ key: 'leak' }));
            expect(component.key).toBe('');
        });
    });

    describe('validation and create', () => {
        it('needs a valid name, https URL, title, header and key to create', () => {
            const { component } = create();
            component.onCreate();
            expect(component.canSave).toBe(false);
            component.title = 'Verra';
            component.name = 'Bad Name';
            component.baseUrl = 'https://api.example.org';
            component.key = 'k';
            expect(component.canSave).toBe(false);
            component.name = 'verra-hub';
            expect(component.canSave).toBe(true);
            component.baseUrl = 'not a url';
            expect(component.canSave).toBe(false);
            component.baseUrl = 'https://api.example.org';
            component.header = ' ';
            expect(component.canSave).toBe(false);
            component.header = 'x-api-key';
            component.timeoutSec = 0;
            expect(component.canSave).toBe(false);
        });
        it('creates with the key, converting the timeout to milliseconds', () => {
            const { component, service } = create();
            component.onCreate();
            component.title = ' Verra ';
            component.name = 'verra-hub';
            component.baseUrl = 'https://api.example.org';
            component.timeoutSec = 7;
            component.key = 'secret';
            component.onSave();
            const [connection, key] = service.created[0];
            expect(connection).toEqual({
                name: 'verra-hub', title: 'Verra', baseUrl: 'https://api.example.org', timeoutMs: 7000,
                auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] }
            });
            expect(key).toBe('secret');
            expect(component.editing).toBe(false);
            expect(component.key).toBe('');
            expect(component.loads).toBe(1);
        });
        it('creates a connection without authentication without a key', () => {
            const { component, service } = create();
            component.onCreate();
            component.title = 'Public';
            component.name = 'public';
            component.baseUrl = 'https://api.example.org';
            component.onSelectMethod('none');
            expect(component.canSave).toBe(true);
            component.onSave();
            expect(service.created[0][1]).toBeUndefined();
        });
        it('keeps the editor open and shows the message when saving fails', () => {
            const { component, service } = create();
            service.create = () => throwError(() => ({ error: { message: 'A connection named "x" already exists' } }));
            component.onCreate();
            component.title = 'X'; component.name = 'x'; component.baseUrl = 'https://a.org'; component.key = 'k';
            component.onSave();
            expect(component.editing).toBe(true);
            expect(component.error).toContain('already exists');
            expect(component.saving).toBe(false);
        });
    });

    describe('test', () => {
        it('is unavailable for a connection that is not saved yet and sends the saved connection otherwise', () => {
            const { component, service } = create();
            component.onCreate();
            expect(component.canTest).toBe(false);
            component.onEdit(stored());
            component.testPath = '/projects?pageSize=1';
            expect(component.canTest).toBe(true);
            component.onTest();
            expect(service.tested[0]).toEqual(['verra', '/projects?pageSize=1']);
            expect(component.testSummary).toBe('200 · 5 ms');
        });
        it('needs the update permission and a path that starts with a slash', () => {
            const { component } = create(['SETTINGS_CONNECTIONS_READ']);
            component.original = stored(); component.isNew = false; component.testPath = '/p';
            expect(component.canTest).toBe(false);
            const other = create().component;
            other.original = stored(); other.isNew = false; other.testPath = 'p';
            expect(other.canTest).toBe(false);
        });
    });

    describe('list and permissions', () => {
        it('filters by title and name and counts keys and usage', () => {
            const { component } = create();
            component.connections = [
                stored({ usedBy: [{ id: 'p1' }, { id: 'p2' }] }),
                stored({ id: 'c2', name: 'sandbox', title: 'Sandbox', keySet: false }),
                stored({ id: 'c3', name: 'public', title: 'Public', keySet: false, auth: { type: 'none' } }),
            ];
            expect(component.keysSet).toBe(2);
            expect(component.usedByTotal).toBe(2);
            component.search = 'SAND';
            expect(component.filtered.map((c: any) => c.name)).toEqual(['sandbox']);
        });
        it('does not open the editor without the update permission', () => {
            const { component } = create(['SETTINGS_CONNECTIONS_READ']);
            component.onEdit(stored());
            expect(component.editing).toBeFalsy();
        });
    });

    describe('stored key and target', () => {
        it('asks for the key again when the base URL or the authentication changes', () => {
            const { component } = create();
            component.onEdit(stored());
            expect(component.showKeyInput).toBe(false);
            component.baseUrl = 'https://attacker.example.org/v1';
            expect(component.targetChanged).toBe(true);
            expect(component.showKeyInput).toBe(true);
            expect(component.status).toBe('no-key');
            expect(component.canSave).toBe(false);
            component.key = 'NEW';
            expect(component.canSave).toBe(true);
            component.baseUrl = 'https://api.example.org/v1';
            component.key = '';
            component.header = 'x-other';
            expect(component.showKeyInput).toBe(true);
            component.header = 'x-key';
            component.onSelectMethod('bearer');
            expect(component.showKeyInput).toBe(true);
        });
    });

    describe('paging and messages', () => {
        it('shows one page of the filtered connections and returns to the first page on search', () => {
            const { component } = create();
            component.connections = Array.from({ length: 30 }, (_, i) => stored({ name: `c${i}`, title: `C${i}` }));
            component.pageSize = 25;
            component.pageIndex = 0;
            expect(component.page.length).toBe(25);
            component.onPage({ pageIndex: 1, pageSize: 25 });
            expect(component.page.length).toBe(5);
            component.onSearch();
            expect(component.pageIndex).toBe(0);
        });
        it('explains a failed test in plain words', () => {
            const { component } = create();
            component.testResult = { ok: false, status: null, error: 'unavailable: the request timed out' };
            expect(component.testSummary).toBe('The server did not answer in time. Try again or raise the timeout.');
        });
    });
});
