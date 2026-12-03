import { of, Subject } from 'rxjs';
import { SchemaConfigComponent } from './schemas.component';

describe('Schema list reference validation', () => {
    it('waits before calling the existing publish route', () => {
        const response = new Subject<{ warnings: unknown[] }>();
        const checkReferences = vi.fn(() => response);
        const pushPublish = vi.fn(() => of({ taskId: 'publish-task' }));
        const component = Object.assign(Object.create(SchemaConfigComponent.prototype), {
            _destroy$: new Subject<void>(),
            schemaService: { checkReferences, pushPublish },
            router: { navigate: vi.fn() }
        });
        component.publishSchema('schema', '1.0.0');

        expect(checkReferences).toHaveBeenCalledWith({ schemaId: 'schema', action: 'publish' }, 'Publish schema');
        expect(pushPublish).not.toHaveBeenCalled();
        response.next({ warnings: [{ message: 'An optional reference is missing.' }] });
        response.complete();
        expect(pushPublish).toHaveBeenCalledWith('schema', '1.0.0');
    });

    it('publishes when the advisory check was unavailable', () => {
        const pushPublish = vi.fn(() => of({ taskId: 'publish-task' }));
        const component = Object.assign(Object.create(SchemaConfigComponent.prototype), {
            _destroy$: new Subject<void>(),
            schemaService: { checkReferences: () => of(null), pushPublish },
            router: { navigate: vi.fn() }
        });
        component.publishSchema('schema', '1.0.0');

        expect(pushPublish).toHaveBeenCalledWith('schema', '1.0.0');
    });

    it('still publishes after leaving the page but does not open its task', () => {
        const response = new Subject<{ warnings: unknown[] }>();
        const pushPublish = vi.fn(() => of({ taskId: 'publish-task' }));
        const navigate = vi.fn();
        const component = Object.assign(Object.create(SchemaConfigComponent.prototype), {
            _destroy$: new Subject<void>(),
            schemaService: { checkReferences: () => response, pushPublish },
            router: { navigate }
        });
        component.publishSchema('schema', '1.0.0');
        component.ngOnDestroy();
        response.next({ warnings: [] });
        response.complete();

        expect(pushPublish).toHaveBeenCalledWith('schema', '1.0.0');
        expect(navigate).not.toHaveBeenCalled();
    });
});
