import { of, Subject } from 'rxjs';
import { ToolsListComponent } from './tools-list.component';

describe('Tool schema reference validation', () => {
    const tool = { id: 'tool' };

    it('waits for validation before starting Dry Run', () => {
        const response = new Subject<{ warnings: unknown[] }>();
        const checkReferences = vi.fn(() => response);
        const dryRun = vi.fn(() => of({ isValid: true }));
        const component = Object.assign(Object.create(ToolsListComponent.prototype), {
            _destroy$: new Subject<void>(),
            schemaService: { checkReferences },
            toolsService: { dryRun },
            loadAllTools: vi.fn()
        });
        component.dryRunTool(tool);

        expect(checkReferences).toHaveBeenCalledWith({ toolId: 'tool' }, 'Dry Run tool');
        expect(dryRun).not.toHaveBeenCalled();
        response.next({ warnings: [] });
        response.complete();
        expect(dryRun).toHaveBeenCalledWith('tool');
    });

    it('publishes after the check returns a warning', () => {
        const confirmation = new Subject();
        const pushPublish = vi.fn(() => of({ taskId: 'published' }));
        const checkReferences = vi.fn(() => of({ warnings: [{ message: 'Missing child field' }] }));
        const component = Object.assign(Object.create(ToolsListComponent.prototype), {
            _destroy$: new Subject<void>(),
            dialogService: { open: () => ({ onClose: confirmation }) },
            schemaService: { checkReferences },
            toolsService: { pushPublish },
            router: { navigate: vi.fn() }
        });
        component.setToolVersion(tool);
        confirmation.next({ version: '1.0.0' });

        expect(checkReferences).toHaveBeenCalledWith({ toolId: 'tool' }, 'Publish tool');
        expect(pushPublish).toHaveBeenCalledWith('tool', { version: '1.0.0' });
    });

    it('still starts Dry Run after leaving the page but does not reload the list', () => {
        const response = new Subject<{ warnings: unknown[] }>();
        const dryRun = vi.fn(() => of({ isValid: true }));
        const component = Object.assign(Object.create(ToolsListComponent.prototype), {
            _destroy$: new Subject<void>(),
            schemaService: { checkReferences: () => response },
            toolsService: { dryRun },
            loadAllTools: vi.fn()
        });
        component.dryRunTool(tool);
        component.ngOnDestroy();
        response.next({ warnings: [] });
        response.complete();

        expect(dryRun).toHaveBeenCalledWith('tool');
        expect(component.loadAllTools).not.toHaveBeenCalled();
    });

    it('still publishes after leaving the page but does not open its task', () => {
        const confirmation = new Subject();
        const response = new Subject<{ warnings: unknown[] }>();
        const pushPublish = vi.fn(() => of({ taskId: 'published' }));
        const navigate = vi.fn();
        const component = Object.assign(Object.create(ToolsListComponent.prototype), {
            _destroy$: new Subject<void>(),
            dialogService: { open: () => ({ onClose: confirmation }) },
            schemaService: { checkReferences: () => response },
            toolsService: { pushPublish },
            router: { navigate }
        });
        component.setToolVersion(tool);
        confirmation.next({ version: '1.0.0' });
        component.ngOnDestroy();
        response.next({ warnings: [] });
        response.complete();

        expect(pushPublish).toHaveBeenCalledWith('tool', { version: '1.0.0' });
        expect(navigate).not.toHaveBeenCalled();
    });
});
