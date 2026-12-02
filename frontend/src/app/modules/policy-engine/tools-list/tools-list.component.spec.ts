import { of, Subject, throwError } from 'rxjs';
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

    it('stops publication after an error', () => {
        const confirmation = new Subject();
        const pushPublish = vi.fn();
        const checkReferences = vi.fn(() => throwError(() => ({ error: 'Missing required field' })));
        const component = Object.assign(Object.create(ToolsListComponent.prototype), {
            _destroy$: new Subject<void>(),
            dialogService: { open: () => ({ onClose: confirmation }) },
            schemaService: { checkReferences },
            toolsService: { pushPublish }
        });
        component.setToolVersion(tool);
        confirmation.next({ version: '1.0.0' });

        expect(checkReferences).toHaveBeenCalledWith({ toolId: 'tool' }, 'Publish tool');
        expect(pushPublish).not.toHaveBeenCalled();
        expect(component.loading).toBe(false);
    });
});
