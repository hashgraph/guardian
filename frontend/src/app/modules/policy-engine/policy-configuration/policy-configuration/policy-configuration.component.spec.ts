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
            toastService: { warn: vi.fn() }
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

    it('shows reference warnings alongside existing block errors, warnings and infos', () => {
        const component = createComponent(
            () => of({ warnings: [finding] }),
            { blocks: [block] }
        );
        component.validationPolicy();

        expect(component.policyEngineService.validate).toHaveBeenCalledOnce();
        expect(component.policyTemplate.rebuild).toHaveBeenCalledWith({});
        expect(component.errorsMap.root).toBeUndefined();
        expect(component.warningsListMap.root).toEqual([finding.message]);
        expect(component.errorsMap.block).toEqual(block.errors);
        expect(component.warningsListMap.block).toEqual(block.warnings);
        expect(component.infosListMap.block).toEqual(block.infos);
        expect(component.toastService.warn).not.toHaveBeenCalled();
        expect(component.validationLevel).toBe('error');
        expect(component.loading).toBe(false);
    });

    it('keeps the previous policy results and shows reference findings when the policy validation request fails', () => {
        const component = createComponent(
            () => of({ warnings: [finding] }),
            { blocks: [block] }
        );
        component.validationPolicy();
        component.onSelect.mockClear();
        component.policyEngineService.validate.mockReturnValue(throwError(() => ({ status: 500 })));

        component.validationPolicy();

        expect(component.policyEngineService.validate).toHaveBeenCalledTimes(2);
        expect(component.errorsMap.block).toEqual(block.errors);
        expect(component.warningsListMap.block).toEqual(block.warnings);
        expect(component.validationLevel).toBe('error');
        expect(component.toastService.warn).toHaveBeenCalledOnce();
        expect(component.toastService.warn).toHaveBeenCalledWith(finding.message, 'Validate policy', { sticky: true });
        expect(component.onSelect).not.toHaveBeenCalled();
        expect(component.loading).toBe(false);
    });

    it('shows nothing extra when the policy validation request fails without reference findings', () => {
        const component = createComponent(() => of({ warnings: [] }));
        component.policyEngineService.validate.mockReturnValue(throwError(() => ({ status: 500 })));

        component.validationPolicy();

        expect(component.toastService.warn).not.toHaveBeenCalled();
        expect(component.onSelect).not.toHaveBeenCalled();
        expect(component.loading).toBe(false);
    });

    for (const status of [0, 403, 500]) {
        it(`still shows existing policy results after a reference request fails with status ${status}`, () => {
            const component = createComponent(
                () => throwError(() => ({ status })),
                { blocks: [block] }
            );
            component.validationPolicy();

            expect(component.toastService.warn).toHaveBeenCalledOnce();
            expect(component.toastService.warn).toHaveBeenCalledWith('Could not check schema references.', 'Validate policy', { sticky: true });
            expect(component.policyEngineService.validate).toHaveBeenCalledOnce();
            expect(component.errorsMap.block).toEqual(block.errors);
            expect(component.warningsListMap.block).toEqual(block.warnings);
            expect(component.infosListMap.block).toEqual(block.infos);
            expect(component.errorsMap.root).toBeUndefined();
            expect(component.loading).toBe(false);
        });
    }

    describe('leaving the page while references are checked', () => {
        function leave(component: any) {
            component.destroyed = true;
            component._destroy$.next();
            component._destroy$.complete();
        }

        function createLeaving() {
            const response = new Subject<{ warnings: unknown[] }>();
            const component = createComponent(() => response);
            Object.assign(component, {
                router: { navigate: vi.fn() },
                clearState: vi.fn(),
                loadData: vi.fn(),
                schemaService: { checkReferences: vi.fn(() => response) }
            });
            return { component, response };
        }

        function answer(response: Subject<{ warnings: unknown[] }>) {
            response.next({ warnings: [] });
            response.complete();
        }

        it('still starts the policy Dry Run but does not open its task', () => {
            const { component, response } = createLeaving();
            component.policyEngineService.pushDryRun = vi.fn(() => of({ taskId: 'dry-run' }));

            component.executeDryRun(true);
            leave(component);
            answer(response);

            expect(component.policyEngineService.pushDryRun).toHaveBeenCalledWith('policy', { enableMock: true });
            expect(component.router.navigate).not.toHaveBeenCalled();
            expect(component.clearState).not.toHaveBeenCalled();
        });

        it('still publishes the policy and clears the local drafts but does not open its task', () => {
            const { component, response } = createLeaving();
            const clearByKeyPrefixAcrossStores = vi.fn().mockResolvedValue(undefined);
            component.policyEngineService.pushPublish = vi.fn(() => of({ taskId: 'published' }));
            component.indexedDb = { clearByKeyPrefixAcrossStores, delete: vi.fn().mockResolvedValue(undefined) };
            component.ensureStore = vi.fn().mockResolvedValue(undefined);

            component.publishPolicy({ policyVersion: '1.0.0' });
            leave(component);
            answer(response);

            expect(component.policyEngineService.pushPublish).toHaveBeenCalledWith('policy', { policyVersion: '1.0.0' });
            expect(clearByKeyPrefixAcrossStores).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'policy__');
            expect(component.indexedDb.delete).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'policy');
            expect(component.router.navigate).not.toHaveBeenCalled();
        });

        it('still starts the tool Dry Run but does not reload the tool', () => {
            const { component, response } = createLeaving();
            component.toolId = 'tool';
            component.toolsService = { dryRun: vi.fn(() => of({ isValid: true })) };

            component.dryRunTool();
            leave(component);
            answer(response);

            expect(component.toolsService.dryRun).toHaveBeenCalledWith('tool');
            expect(component.loadData).not.toHaveBeenCalled();
        });

        it('still publishes the tool but does not open its task', () => {
            const { component, response } = createLeaving();
            const confirmation = new Subject();
            component.toolId = 'tool';
            component.toolTemplate = {};
            component.dialogService = { open: () => ({ onClose: confirmation }) };
            component.toolsService = { pushPublish: vi.fn(() => of({ taskId: 'published' })) };

            component.setToolVersion();
            confirmation.next({ version: '1.0.0' });
            leave(component);
            answer(response);

            expect(component.toolsService.pushPublish).toHaveBeenCalledWith('tool', { version: '1.0.0' });
            expect(component.router.navigate).not.toHaveBeenCalled();
        });
    });
});
