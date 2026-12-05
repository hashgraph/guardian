import { of, Subject, throwError } from 'rxjs';
import { PolicyConfigurationComponent } from './policy-configuration.component';

describe('Policy configuration schema reference validation', () => {
    const finding = { level: 'warning', message: 'The predicate field is missing.' };
    const policyRoot = { id: 'policy-root' };
    const moduleRoot = { id: 'module-root' };
    const block = {
        id: 'block',
        isValid: false,
        errors: ['A block input is missing.'],
        warnings: ['A block input is deprecated.'],
        infos: ['A block input uses its default.']
    };

    function createComponent(validateReferences: () => unknown, validate: () => unknown) {
        const component = Object.create(PolicyConfigurationComponent.prototype);
        Object.assign(component, {
            _destroy$: new Subject<void>(),
            validationRun: 0,
            policyId: 'policy',
            policyTemplate: { topicId: 'topic', root: policyRoot, getJSON: () => ({ config: {} }), rebuild: vi.fn() },
            ignoreRules: [],
            schemaService: { validateReferences: vi.fn(validateReferences) },
            policyEngineService: { validate: vi.fn(validate) },
            openFolder: { root: moduleRoot },
            onSelect: vi.fn(),
            toastService: { warn: vi.fn(), error: vi.fn() }
        });
        return component;
    }

    const validated = (results: object = {}) => () => of({ policy: { config: {} }, results });

    it('sends the policy validation at the click without waiting for the reference check', () => {
        const references = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => references, validated({ blocks: [block] }));
        component.loading = true;
        component.validationPolicy();

        expect(component.schemaService.validateReferences).toHaveBeenCalledWith({ policyId: 'policy' });
        expect(component.policyEngineService.validate).toHaveBeenCalledOnce();
        expect(component.errorsMap.block).toEqual(block.errors);
        expect(component.onSelect).toHaveBeenCalledWith({ block: moduleRoot, isMultiSelect: false });
        expect(component.loading).toBe(false);
    });

    it('adds warnings that arrive after the policy result to the policy root without erasing it', () => {
        const references = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => references, validated({ blocks: [block] }));
        component.validationPolicy();
        references.next({ warnings: [finding] });

        expect(component.warningsListMap[policyRoot.id]).toEqual([finding.message]);
        expect(component.warningsListMap[moduleRoot.id]).toBeUndefined();
        expect(component.referenceWarnings.has(finding.message)).toBe(true);
        expect(component.referenceWarnings.has(block.warnings[0])).toBe(false);
        expect(component.errorsMap.block).toEqual(block.errors);
        expect(component.warningsListMap.block).toEqual(block.warnings);
        expect(component.infosListMap.block).toEqual(block.infos);
        expect(component.warningsCount).toBe(2);
        expect(component.validationLevel).toBe('error');
        expect(component.toastService.warn).not.toHaveBeenCalled();
    });

    it('marks the policy root in the tree and counts it once for several warnings', () => {
        const references = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => references, validated({ blocks: [block] }));
        component.validationPolicy();
        const maps = { errors: component.errorsMap, warnings: component.warningsMap, infos: component.infosMap };
        references.next({ warnings: [finding, { ...finding, message: 'Another field is missing.' }] });

        expect(component.warningsMap[policyRoot.id]).toBe(true);
        expect(component.warningsMap.block).toBe(true);
        expect(component.warningsCount).toBe(2);
        expect(component.warningsMap).not.toBe(maps.warnings);
        expect(component.errorsMap).not.toBe(maps.errors);
        expect(component.infosMap).not.toBe(maps.infos);
        expect(component.errorsMap).toEqual(maps.errors);
    });

    it('drops late warnings when the panel was reset after the click', () => {
        const references = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => references, validated({ blocks: [block] }));
        component.validationPolicy();
        Object.assign(component, {
            currentView: 'blocks',
            rootTemplate: { rebuild: vi.fn(), getModule: () => undefined, getRootModule: () => ({ root: moduleRoot }) },
            updateMenuStatus: vi.fn()
        });
        component.loadState({ view: 'blocks', value: '{}' });
        references.next({ warnings: [finding] });
        references.error?.({ status: 500 });

        expect(component.warningsListMap[policyRoot.id]).toBeUndefined();
        expect(component.validationLevel).toBe('ok');
        expect(component.toastService.warn).not.toHaveBeenCalled();
    });

    it('keeps warnings that arrive before the policy result and shows them with it', () => {
        const result = new Subject<unknown>();
        const component = createComponent(() => of({ warnings: [finding] }), () => result);
        component.validationPolicy();

        expect(component.warningsListMap?.[policyRoot.id]).toBeUndefined();
        result.next({ policy: { config: {} }, results: {} });

        expect(component.warningsListMap[policyRoot.id]).toEqual([finding.message]);
        expect(component.warningsCount).toBe(1);
        expect(component.validationLevel).toBe('warning');
    });

    for (const order of ['before', 'after']) {
        it(`keeps the previous panel and shows warnings in a toast when the policy validation fails, warnings ${order}`, () => {
            const references = new Subject<{ warnings: unknown[] }>();
            const component = createComponent(() => references, validated({ blocks: [block] }));
            component.validationPolicy();
            references.next({ warnings: [] });
            component.onSelect.mockClear();
            component.policyEngineService.validate.mockReturnValue(throwError(() => ({ status: 500 })));
            const next = new Subject<{ warnings: unknown[] }>();
            component.schemaService.validateReferences.mockReturnValue(order === 'before' ? of({ warnings: [finding] }) : next);

            component.validationPolicy();
            next.next({ warnings: [finding] });

            expect(component.errorsMap.block).toEqual(block.errors);
            expect(component.warningsListMap.block).toEqual(block.warnings);
            expect(component.warningsListMap[policyRoot.id]).toBeUndefined();
            expect(component.toastService.warn).toHaveBeenCalledOnce();
            expect(component.toastService.warn).toHaveBeenCalledWith(finding.message, 'Validate policy', { sticky: true });
            expect(component.onSelect).not.toHaveBeenCalled();
            expect(component.loading).toBe(false);
        });

        it(`separates several warnings with a blank line in the toast when the policy validation fails, warnings ${order}`, () => {
            const second = { level: 'warning', message: 'The target field is missing.' };
            const next = new Subject<{ warnings: unknown[] }>();
            const component = createComponent(() => order === 'before' ? of({ warnings: [finding, second] }) : next,
                () => throwError(() => ({ status: 500 })));

            component.validationPolicy();
            next.next({ warnings: [finding, second] });

            expect(component.toastService.warn).toHaveBeenCalledWith(`${finding.message}\n\n${second.message}`,
                'Validate policy', { sticky: true });
        });
    }

    it('shows nothing extra when the policy validation fails without reference warnings', () => {
        const component = createComponent(() => of({ warnings: [] }), () => throwError(() => ({ status: 500 })));
        component.validationPolicy();

        expect(component.toastService.warn).not.toHaveBeenCalled();
        expect(component.onSelect).not.toHaveBeenCalled();
        expect(component.loading).toBe(false);
    });

    for (const status of [0, 403, 500]) {
        it(`still shows the policy result when the reference check fails with status ${status}`, () => {
            const component = createComponent(() => throwError(() => ({ status })), validated({ blocks: [block] }));
            component.validationPolicy();

            expect(component.toastService.warn).toHaveBeenCalledOnce();
            expect(component.toastService.warn).toHaveBeenCalledWith('Could not check schema references.', 'Validate policy', { sticky: true });
            expect(component.errorsMap.block).toEqual(block.errors);
            expect(component.warningsListMap.block).toEqual(block.warnings);
            expect(component.warningsListMap[policyRoot.id]).toBeUndefined();
            expect(component.loading).toBe(false);
        });
    }

    it('says nothing about the reference check when the session has ended', () => {
        const component = createComponent(() => throwError(() => ({ status: 401 })), validated());
        component.validationPolicy();

        expect(component.toastService.warn).not.toHaveBeenCalled();
    });

    it('does not add warnings to another policy opened while the check waits', () => {
        const references = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => references, validated());
        component.validationPolicy();
        component.policyId = 'other';
        references.next({ warnings: [finding] });

        expect(component.warningsListMap[policyRoot.id]).toBeUndefined();
        expect(component.toastService.warn).not.toHaveBeenCalled();
    });

    it('does not add warnings of an earlier Validate to a newer result', () => {
        const first = new Subject<{ warnings: unknown[] }>();
        const second = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => first, validated());
        component.validationPolicy();
        component.schemaService.validateReferences.mockReturnValue(second);
        component.validationPolicy();

        first.next({ warnings: [finding] });
        expect(component.warningsListMap[policyRoot.id]).toBeUndefined();
        second.next({ warnings: [finding] });
        expect(component.warningsListMap[policyRoot.id]).toEqual([finding.message]);
    });

    for (const outcome of ['result', 'failure']) {
        it(`keeps the newer warning when the earlier policy validation ${outcome} arrives last`, () => {
            const firstPolicy = new Subject<unknown>();
            const component = createComponent(() => of({ warnings: [] }), () => firstPolicy);
            component.validationPolicy();
            component.schemaService.validateReferences.mockReturnValue(of({ warnings: [finding] }));
            component.policyEngineService.validate.mockReturnValue(of({ policy: { config: {} }, results: {} }));
            component.validationPolicy();
            expect(component.validationLevel).toBe('warning');
            component.loading = true;

            if (outcome === 'result') {
                firstPolicy.next({ policy: { config: {} }, results: {} });
            } else {
                firstPolicy.error({ status: 500 });
            }

            expect(component.validationLevel).toBe('warning');
            expect(component.warningsListMap[policyRoot.id]).toEqual([finding.message]);
            expect(component.policyTemplate.rebuild).toHaveBeenCalledOnce();
            expect(component.toastService.warn).not.toHaveBeenCalled();
            expect(component.loading).toBe(true);
        });
    }

    it('clears the loading screen when an earlier Validate answers after the panel was reset', () => {
        const policy = new Subject<unknown>();
        const component = createComponent(() => of({ warnings: [] }), () => policy);
        component.loading = true;
        component.validationPolicy();
        component.validationRun++;

        policy.next({ policy: { config: {} }, results: {} });

        expect(component.policyTemplate.rebuild).not.toHaveBeenCalled();
        expect(component.loading).toBe(false);
    });

    it('does not report a failed reference check of an earlier Validate after a newer one', () => {
        const first = new Subject<{ warnings: unknown[] }>();
        const second = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => first, validated());
        component.validationPolicy();
        component.schemaService.validateReferences.mockReturnValue(second);
        component.validationPolicy();

        second.next({ warnings: [] });
        first.error({ status: 500 });
        expect(component.toastService.warn).not.toHaveBeenCalled();
    });

    it('does not report a failed reference check for another policy opened while it waits', () => {
        const references = new Subject<{ warnings: unknown[] }>();
        const component = createComponent(() => references, validated());
        component.validationPolicy();
        component.policyId = 'other';
        references.error({ status: 500 });

        expect(component.toastService.warn).not.toHaveBeenCalled();
    });
});
