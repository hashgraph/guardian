import { of, Subject, throwError } from 'rxjs';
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

    it('keeps the list visible when validation blocks publication', () => {
        const page = [{ id: 'schema' }];
        const pushPublish = vi.fn();
        const component = Object.assign(Object.create(SchemaConfigComponent.prototype), {
            _destroy$: new Subject<void>(),
            page,
            schemaService: { checkReferences: () => throwError(() => new Error('Missing field')), pushPublish }
        });
        component.publishSchema('schema', '1.0.0');

        expect(pushPublish).not.toHaveBeenCalled();
        expect(component.page).toBe(page);
        expect(component.loading).toBe(false);
    });
});
