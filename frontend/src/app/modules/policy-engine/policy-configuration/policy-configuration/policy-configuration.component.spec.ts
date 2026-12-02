import { of, Subject, throwError } from 'rxjs';
import { PolicyConfigurationComponent } from './policy-configuration.component';

describe('Policy configuration schema reference validation', () => {
    const finding = { level: 'warning', message: 'The predicate field is missing.' };
    const root = { id: 'root' };
    const block = {
        id: 'block',
        isValid: false,
        errors: ['A block input is missing.'],
        warnings: ['A block input is deprecated.'],
        infos: ['A block input uses its default.']
    };

    function createComponent(validateReferences: () => unknown, results = {}) {
        const component = Object.create(PolicyConfigurationComponent.prototype);
        Object.assign(component, {
            _destroy$: new Subject<void>(),
            policyId: 'policy',
            policyTemplate: { topicId: 'topic', getJSON: () => ({ config: {} }), rebuild: vi.fn() },
            ignoreRules: [],
            schemaService: { validateReferences: vi.fn(validateReferences) },
            policyEngineService: { validate: vi.fn(() => of({ policy: { config: {} }, results })) },
            openFolder: { root },
            onSelect: vi.fn(),
            toastService: { error: vi.fn() }
        });
        return component;
    }

    it('shows returned warnings on the root inspector and still runs policy validation', () => {
        const response = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => response);
        component.validationPolicy();

        expect(component.schemaService.validateReferences).toHaveBeenCalledWith({ policyId: 'policy' });
        expect(component.policyEngineService.validate).not.toHaveBeenCalled();
        response.next({ warnings: [finding] });
        response.complete();

        expect(component.policyEngineService.validate).toHaveBeenCalledOnce();
        expect(component.warningsListMap.root).toEqual([finding.message]);
        expect(component.validationLevel).toBe('warning');
        expect(component.onSelect).toHaveBeenCalledWith({ block: root, isMultiSelect: false });
        expect(component.loading).toBe(false);
    });

    it('shows reference errors alongside existing block errors, warnings and infos', () => {
        const error = { level: 'error', message: 'A required child field is missing.' };
        const component = createComponent(
            () => throwError(() => ({ status: 422, error: { findings: [error, finding] } })),
            { blocks: [block] }
        );
        component.validationPolicy();

        expect(component.policyEngineService.validate).toHaveBeenCalledOnce();
        expect(component.policyTemplate.rebuild).toHaveBeenCalledWith({});
        expect(component.errorsMap.root).toEqual([error.message]);
        expect(component.warningsListMap.root).toEqual([finding.message]);
        expect(component.errorsMap.block).toEqual(block.errors);
        expect(component.warningsListMap.block).toEqual(block.warnings);
        expect(component.infosListMap.block).toEqual(block.infos);
        expect(component.toastService.error).not.toHaveBeenCalled();
        expect(component.validationLevel).toBe('error');
        expect(component.loading).toBe(false);
    });

    it('reports reference findings when the legacy validation request fails', () => {
        const error = { level: 'error', message: 'A required child field is missing.' };
        const component = createComponent(
            () => throwError(() => ({ status: 422, error: { findings: [error, finding] } }))
        );
        component.policyEngineService.validate.mockReturnValue(throwError(() => new Error('Server unavailable')));

        component.validationPolicy();

        expect(component.errorsMap.root).toEqual([error.message]);
        expect(component.warningsListMap.root).toEqual([finding.message]);
        expect(component.onSelect).toHaveBeenCalledWith({ block: root, isMultiSelect: false });
        expect(component.policyTemplate.rebuild).not.toHaveBeenCalled();
        expect(component.loading).toBe(false);
    });

    it.each([0, 403, 500])('still shows existing policy results after a reference request fails with status %s', (status: number) => {
        const message = 'Could not check schema references.';
        const component = createComponent(
            () => throwError(() => ({ status, message })),
            { blocks: [block] }
        );
        component.validationPolicy();

        expect(component.toastService.error).toHaveBeenCalledOnce();
        expect(component.toastService.error).toHaveBeenCalledWith(message, 'Validate policy', { sticky: true });
        expect(component.policyEngineService.validate).toHaveBeenCalledOnce();
        expect(component.errorsMap.block).toEqual(block.errors);
        expect(component.warningsListMap.block).toEqual(block.warnings);
        expect(component.infosListMap.block).toEqual(block.infos);
        expect(component.errorsMap.root).toBeUndefined();
        expect(component.loading).toBe(false);
    });
});
