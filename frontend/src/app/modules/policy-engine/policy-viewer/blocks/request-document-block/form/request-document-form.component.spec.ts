import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { FormControl, UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { of, Subscription, throwError } from 'rxjs';
import { DatePipe } from '@angular/common';
import { DialogService } from 'primeng/dynamicdialog';
import { RequestDocumentFormComponent } from './request-document-form.component';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { SchemaRulesService } from 'src/app/services/schema-rules.service';
import { RelayerAccountsService } from 'src/app/services/relayer-accounts.service';
import { IndexedDbRegistryService } from 'src/app/services/indexed-db-registry.service';
import { TablePersistenceService } from 'src/app/services/table-persistence.service';
import { GeoFilePersistenceService } from 'src/app/services/geo-file-persistence.service';
import { IPFSService } from 'src/app/services/ipfs.service';
import { PolicyTestAutomationService } from '../../../policy-test-automation/policy-test-automation.service';
import { FormulasService } from 'src/app/services/formulas.service';
import { CalculationPreviewService } from 'src/app/services/calculation-preview.service';
import { PolicyProgressService } from '../../../../services/policy-progress.service';
import { ToastService } from 'src/app/services/toast.service';
import { SchemaService } from 'src/app/services/schema.service';
import { FieldForm } from 'src/app/modules/schema-engine/schema-form-model/field-form';
import { Schema, SchemaHelper } from '@guardian/interfaces';

describe('RequestDocumentFormComponent', () => {
    const progress = {
        activeStep$: of({ label: 'Project submittal' }),
        getCurrentRole: () => 'Project Proponent',
        getHasNavigation: () => true,
    };
    const apiCall = vi.fn();

    const create = (parentOverrides: Record<string, unknown> = {}, formOverrides: Record<string, unknown> = {}) => {
        const fixture = TestBed.createComponent(RequestDocumentFormComponent);
        const component = fixture.componentInstance;
        component.parent = {
            id: 'block-1',
            policyId: 'policy-1',
            title: 'Project submittal',
            dryRun: false,
            edit: false,
            draft: false,
            isDestroyed: false,
            getRef: () => null,
            getAutosaveId: () => 'autosave',
            duplicateSubmitted: vi.fn(),
            onDialogOpen: vi.fn(),
            ...parentOverrides,
        } as any;
        Object.assign(component, formOverrides);
        fixture.detectChanges();
        component.loading = false;
        return { fixture, component };
    };

    beforeEach(async () => {
        apiCall.mockClear();
        await TestBed.configureTestingModule({
            declarations: [RequestDocumentFormComponent],
            imports: [DatePipe],
            providers: [
                UntypedFormBuilder,
                { provide: DialogService, useValue: {} },
                { provide: PolicyEngineService, useValue: { setBlockDataWithResult: apiCall } },
                { provide: SchemaRulesService, useValue: { getSchemaRuleData: () => of([]) } },
                { provide: RelayerAccountsService, useValue: {} },
                { provide: IndexedDbRegistryService, useValue: { registerStore: () => undefined } },
                { provide: TablePersistenceService, useValue: {} },
                { provide: GeoFilePersistenceService, useValue: {} },
                { provide: IPFSService, useValue: {} },
                { provide: PolicyTestAutomationService, useValue: {} },
                { provide: FormulasService, useValue: {} },
                { provide: CalculationPreviewService, useValue: {} },
                { provide: SchemaService, useValue: { getSchemasByType: () => of(null) } },
                { provide: PolicyProgressService, useValue: progress },
                { provide: ToastService, useValue: { success: vi.fn() } },
            ],
            schemas: [NO_ERRORS_SCHEMA],
        }).compileComponents();
    });

    it('keeps the default action of a click inside the More actions menu and closes the menu', () => {
        const { fixture, component } = create();
        const element: HTMLElement = fixture.nativeElement;
        element.querySelector<HTMLButtonElement>('.form-menu-toggle')!.click();
        fixture.detectChanges();
        expect(component.menuOpen).toBe(true);

        const click = new MouseEvent('click', { bubbles: true, cancelable: true });
        element.querySelector('request-draft-file-actions')!.dispatchEvent(click);
        fixture.detectChanges();

        expect(click.defaultPrevented).toBe(false);
        expect(component.menuOpen).toBe(false);
        expect(element.querySelector<HTMLElement>('.form-menu-pop')!.hidden).toBe(true);
        fixture.destroy();
    });

    it('keeps the menu in edit mode', () => {
        const { fixture } = create({ edit: true });
        expect(fixture.nativeElement.querySelector('.form-menu-toggle')).not.toBeNull();
        fixture.destroy();
    });

    describe('validation results', () => {
        const useForm = (component: RequestDocumentFormComponent, model: FieldForm) => {
            component.dataForm = model.form;
            const root = { model, revealErrors: vi.fn(), getIssues: () => [] };
            Object.defineProperty(component, 'formRoot', { get: () => root, set: () => undefined, configurable: true });
            return model.form;
        };

        const withLockedDefault = (component: RequestDocumentFormComponent) => {
            const model = new FieldForm(new UntypedFormGroup({}));
            const fields = [SchemaHelper.parseField('country', {
                type: 'string', default: 'Verra', $comment: '{"defaultReadOnly":true}',
            }, true, '')];
            model.setData({ fields });
            model.build();
            return useForm(component, model);
        };

        const withLinkedAnswers = (
            component: RequestDocumentFormComponent, sourceReadOnly: boolean, presetFields: string[] = []
        ) => {
            const source = SchemaHelper.parseField('country', {
                type: 'string', default: 'Verra', $comment: JSON.stringify({ defaultReadOnly: sourceReadOnly }),
            }, true, '');
            const target = SchemaHelper.parseField('country', { type: 'string' }, true, '');
            const plots = SchemaHelper.parseField('plots', { type: 'array', items: { $ref: '#Plot' } }, true, '');
            const reports = SchemaHelper.parseField('reports', { type: 'array', items: { $ref: '#Report' } }, true, '');
            const region = SchemaHelper.parseField('region', { type: 'string' }, true, '');
            const schema = new Schema();
            schema.setFields([
                { ...plots, fields: [{ ...source, path: 'plots.country' }], conditions: [] },
                { ...reports, fields: [{ ...target, path: 'reports.country' }], conditions: [] },
                ...(presetFields.includes('region') ? [region] : []),
            ], []);
            schema.arrayDependencies = [{
                field: ['reports'], on: ['plots'], kind: 'array',
                valueMappings: [{ source: ['country'], target: ['country'] }],
            }];
            const model = new FieldForm(new UntypedFormGroup({}));
            model.setData({
                schema,
                readonlyFields: presetFields.map(name => ({ name })),
                preset: { plots: [{ country: 'Verra' }], region: 'North' },
            });
            model.build();
            return useForm(component, model);
        };

        it('submits the locked Default when the only answer is disabled by its schema', async () => {
            const { fixture, component } = create();
            const form = withLockedDefault(component);
            const submit = vi.spyOn(component as any, 'onSubmit').mockResolvedValue(undefined);
            expect(form.status).toBe('DISABLED');
            await component.onStep();
            expect(submit).toHaveBeenCalledWith(false);
            expect(form.getRawValue()).toEqual({ country: 'Verra' });
            fixture.destroy();
        });

        it('runs Preview when every answer comes from a locked Default', async () => {
            const { fixture, component } = create();
            withLockedDefault(component);
            component.previewMode = true;
            const preview = vi.spyOn(component as any, 'runPreview').mockResolvedValue(undefined);
            await component.onStep();
            expect(preview).toHaveBeenCalledTimes(1);
            expect(preview).toHaveBeenCalledWith(false);
            fixture.destroy();
        });

        for (const previewMode of [false, true]) {
            it(`accepts a fully disabled form with a Read-only source and its linked answers in ${previewMode ? 'Preview' : 'submit'}`, async () => {
                const { fixture, component } = create();
                const form = withLinkedAnswers(component, true);
                component.previewMode = previewMode;
                const action = vi.spyOn(component as any, previewMode ? 'runPreview' : 'onSubmit').mockResolvedValue(undefined);
                expect(form.status).toBe('DISABLED');
                expect(form.getRawValue()).toEqual({
                    plots: [{ country: 'Verra' }], reports: [{ country: 'Verra' }],
                });
                const model = component.formRoot!.model!;
                const plots = model.controls!.find(item => item.name === 'plots')!;
                model.addItem(plots);
                expect(form.getRawValue()).toEqual({
                    plots: [{ country: 'Verra' }, { country: 'Verra' }],
                    reports: [{ country: 'Verra' }, { country: 'Verra' }],
                });
                expect(form.get('reports.1.country')!.disabled).toBe(true);
                model.removeItem(plots, plots.list![0]);
                expect(form.status).toBe('DISABLED');
                await component.onStep();
                expect(action).toHaveBeenCalledWith(false);
                fixture.destroy();
            });
        }

        it('keeps submission available when an ordinary Repeatable Link source is editable', async () => {
            const { fixture, component } = create();
            const form = withLinkedAnswers(component, false);
            const submit = vi.spyOn(component as any, 'onSubmit').mockResolvedValue(undefined);
            expect(form.get('reports.0.country')!.disabled).toBe(true);
            expect(form.status).toBe('VALID');
            await component.onStep();
            expect(submit).toHaveBeenCalledWith(false);
            fixture.destroy();
        });

        for (const presetField of ['plots.country', 'reports.country', 'region']) {
            it(`blocks a fully disabled form with a readonly preset on ${presetField}`, fakeAsync(() => {
                const { fixture, component } = create();
                const form = withLinkedAnswers(component, presetField !== 'plots.country', [presetField]);
                const submit = vi.spyOn(component as any, 'onSubmit').mockResolvedValue(undefined);
                tick();
                expect(form.status).toBe('DISABLED');
                void component.onStep();
                flushMicrotasks();
                expect(component.screen).toBe('results');
                expect(submit).not.toHaveBeenCalled();
                fixture.destroy();
            }));
        }

        for (const status of ['INVALID', 'PENDING', 'DISABLED']) {
            it(`blocks submission when an ordinary answer is ${status.toLowerCase()}`, async () => {
                const { fixture, component } = create();
                const form = withLockedDefault(component);
                const editable = new FormControl('', Validators.required);
                form.addControl('editable', editable);
                if (status === 'PENDING') { editable.markAsPending(); }
                if (status === 'DISABLED') { editable.disable(); }
                expect(form.status).toBe(status);
                const submit = vi.spyOn(component as any, 'onSubmit').mockResolvedValue(undefined);
                await component.onStep();
                expect(component.screen).toBe('results');
                expect(submit).not.toHaveBeenCalled();
                fixture.destroy();
            });
        }

        const invalid = (component: RequestDocumentFormComponent) => {
            const form = new UntypedFormGroup({ name: new FormControl('', Validators.required) });
            component.dataForm = form;
            const root = {
                revealErrors: vi.fn(),
                getIssues: () => [{ path: 'name', label: 'Name', message: 'Required' }],
                focusField: vi.fn(),
            };
            // The spec renders no schema, so there is no real form root. A fixed accessor keeps the
            // stand-in when change detection refreshes the @ViewChild query after a template change.
            Object.defineProperty(component, 'formRoot', { get: () => root, set: () => undefined, configurable: true });
            return root;
        };

        it('opens the results screen on an invalid submit and does not call the API', async () => {
            const { fixture, component } = create();
            const root = invalid(component);
            await component.onStep();
            fixture.detectChanges();

            expect(component.screen).toBe('results');
            expect(component.issues.length).toBe(1);
            expect(root.revealErrors).toHaveBeenCalledWith(false);
            expect(apiCall).not.toHaveBeenCalled();
            expect(fixture.nativeElement.querySelector('.form-issue')).not.toBeNull();
            fixture.destroy();
        });

        it('shows the error count on the step after going back', async () => {
            const { fixture, component } = create();
            invalid(component);
            await component.onStep();
            component.showForm();
            fixture.detectChanges();

            expect(component.screen).toBe('form');
            const state = component.stepState('results');
            expect(state.bad).toBe(true);
            expect(state.clickable).toBe(true);
            expect(fixture.nativeElement.querySelector('.form-step-count').textContent).toBe('1');
            fixture.destroy();
        });

        it('goes to the field through the form root after showing the form', async () => {
            const { fixture, component } = create();
            const root = invalid(component);
            await component.onStep();
            component.goToField('name');

            expect(component.screen).toBe('form');
            expect(root.focusField).toHaveBeenCalledWith('name');
            fixture.destroy();
        });

        it('re-validates from the step without submitting', async () => {
            const { fixture, component } = create();
            invalid(component);
            await component.onStep();
            component.showForm();
            component.dataForm.get('name')!.setValue('x');
            component.revalidate();

            expect(component.screen).toBe('form');
            expect(component.issues.length).toBe(0);
            expect(apiCall).not.toHaveBeenCalled();
            fixture.destroy();
        });
    });

    describe('submitted', () => {
        const document = { id: 'urn:uuid:1', issuanceDate: '2026-11-01T10:42:00.000Z' };

        it('gives the document to the viewer and marks the active view button', () => {
            const { fixture, component } = create();
            (component as any).showSubmitted({ response: { document } }, { name: 'x' });
            fixture.detectChanges();
            const element: HTMLElement = fixture.nativeElement;

            expect((element.querySelector('app-document-view') as any).document).toBe(document);
            const buttons = [...element.querySelectorAll<HTMLButtonElement>('.form-submitted-bar .form-toggle button')];
            expect(buttons.map((button) => button.classList.contains('on'))).toEqual([true, false]);
            expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);

            buttons[1].click();
            fixture.detectChanges();
            expect(buttons.map((button) => button.classList.contains('on'))).toEqual([false, true]);
            expect(element.querySelector('app-document-view')).not.toBeNull();
            expect(element.querySelector<HTMLElement>('pre.form-submitted-json')!.hidden).toBe(false);
            fixture.destroy();
        });

        it('keeps a viewer per visited preview card and shows the document in it', () => {
            const { fixture, component } = create();
            const item = (id: string, role: 'input' | 'result') => ({
                role, label: id, blockType: null, source: null, target: null, document: { id }, title: id, sub: ''
            });
            component.previewMode = true;
            (component as any).previewSubmitLabel = true;
            component.previewItems = [item('a', 'input'), item('b', 'result')] as any;
            component.previewIndex = 1;
            component.previewVisited = new Set([1]);
            component.screen = 'presults';
            (component as any).changeDetectorRef.markForCheck();
            fixture.detectChanges();
            const element: HTMLElement = fixture.nativeElement;
            const views = () => [...element.querySelectorAll('app-document-view')] as any[];

            expect(views().map((view) => view.document)).toEqual([{ id: 'b' }]);
            component.selectPreviewItem(0);
            (component as any).changeDetectorRef.markForCheck();
            fixture.detectChanges();
            expect(views().map((view) => view.document)).toEqual([{ id: 'a' }, { id: 'b' }]);
            expect(views().map((view) => view.parentElement.parentElement.hidden)).toEqual([false, true]);
            const buttons = [...element.querySelectorAll<HTMLButtonElement>('.form-pres-head .form-toggle button')];
            expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
            fixture.destroy();
        });

        it('builds the snapshot and stops the autosave', () => {
            const { fixture, component } = create();
            const autosave = new Subscription();
            (component as any).sub = autosave;
            (component as any).showSubmitted({ response: { document } }, { name: 'x' });
            fixture.detectChanges();

            expect(component.screen).toBe('submitted');
            expect(component.submitted).toEqual(expect.objectContaining({
                document,
                vcId: 'urn:uuid:1',
                issuedAt: '2026-11-01T10:42:00.000Z',
                role: 'Project Proponent',
                title: 'Project submittal',
                stepLabel: 'Project submittal',
                policyId: 'policy-1',
                dryRun: false,
                edit: false,
                payload: { name: 'x' },
            }));
            expect(autosave.closed).toBe(true);
            expect(fixture.nativeElement.querySelector('.form-submitted-banner')).not.toBeNull();
            expect(component.backLabel).toBe('Back to Project submittal');
            fixture.destroy();
        });

        it('shows only the banner when no document comes back', () => {
            const { fixture, component } = create();
            (component as any).showSubmitted({ response: {} }, { name: 'x' });
            fixture.detectChanges();

            expect(component.submitted!.document).toBeNull();
            expect(component.submitted!.vcId).toBeNull();
            const element: HTMLElement = fixture.nativeElement;
            expect(element.querySelector('.form-submitted-banner')).not.toBeNull();
            expect(element.querySelector('app-document-view')).toBeNull();
            fixture.destroy();
        });

        it('plain Back when the policy has no navigation', () => {
            const { component } = create();
            progress.getHasNavigation = () => false;
            (component as any).showSubmitted({ response: { document } }, {});
            progress.getHasNavigation = () => true;
            expect(component.backLabel).toBe('Back');
        });

        it('offers Duplicate and Create another in new mode', () => {
            const { fixture, component } = create();
            (component as any).showSubmitted({ response: { document } }, { name: 'x' });
            fixture.detectChanges();
            const labels = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.form-footer button'))
                .map((button) => button.textContent!.trim());
            expect(labels).toEqual(['Duplicate as new draft', 'Create another', 'Back to Project submittal']);

            component.onDuplicate();
            expect((component.parent as any).duplicateSubmitted).toHaveBeenCalledWith({ name: 'x' }, 'urn:uuid:1');
            fixture.destroy();
        });

        it('hides Duplicate and Create another in edit mode', () => {
            const { fixture, component } = create({ edit: true });
            (component as any).showSubmitted({ response: { document } }, {});
            fixture.detectChanges();
            expect(component.canDuplicate).toBe(false);
            const labels = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.form-footer button'))
                .map((button) => button.textContent!.trim());
            expect(labels).toEqual(['Back to Project submittal']);
            fixture.destroy();
        });

        it('hides Duplicate and Create another once the block is destroyed', () => {
            const { fixture, component } = create();
            (component as any).showSubmitted({ response: { document } }, {});
            (component.parent as any).isDestroyed = true;
            fixture.detectChanges();
            expect(component.canDuplicate).toBe(false);
            expect(fixture.nativeElement.querySelectorAll('.form-footer button').length).toBe(1);
            fixture.destroy();
        });

        it('closes without the unsaved changes dialog', () => {
            const { fixture, component } = create();
            component.dataForm.markAsDirty();
            (component as any).showSubmitted({ response: { document } }, {});
            let closed = 0;
            component.closed.subscribe(() => closed++);
            component.onClose();
            expect(closed).toBe(1);
            fixture.destroy();
        });
    });

    describe('submit timing', () => {
        const submit = (component: RequestDocumentFormComponent, draft: boolean) => {
            const target = component as any;
            target.storage = { delete: async () => undefined };
            target.tablePersist = { persistTablesInDocument: async () => undefined, rollbackIpfsUploads: async () => undefined };
            target.geoFilePersist = { persistGeoFilesInDocument: async () => undefined, rollbackGridFsUploads: async () => undefined };
            apiCall.mockReturnValue(of({ response: { document: { id: 'urn:uuid:1' } } }));
            return target.onSubmit(draft) as Promise<void>;
        };

        it('shows the Submitted screen 1 s after the request returns', fakeAsync(() => {
            const { fixture, component } = create();
            submit(component, false);
            tick(0);
            expect(apiCall).toHaveBeenCalled();
            expect(component.screen).not.toBe('submitted');
            tick(1000);
            expect(component.screen).toBe('submitted');
            fixture.destroy();
        }));

        it('marks a draft as saved instead of showing the Submitted screen', fakeAsync(() => {
            const { fixture, component } = create();
            submit(component, true);
            tick(1000);
            expect(component.screen).not.toBe('submitted');
            expect(component.dataSaved).toBe(true);
            fixture.destroy();
        }));

        it('gives the uploaded tables back to the browser when the request fails after the upload, and stores them on retry', fakeAsync(() => {
            const { fixture, component } = create();
            const target = component as any;
            const steps: string[] = [];
            target.storage = { delete: async () => undefined };
            target.tablePersist = {
                persistTablesInDocument: async () => { steps.push('upload'); },
                rollbackIpfsUploads: async () => { steps.push('rollback'); },
            };
            target.geoFilePersist = { persistGeoFilesInDocument: async () => undefined, rollbackGridFsUploads: async () => undefined };
            apiCall.mockReturnValueOnce(throwError(() => ({ error: 'failed' })));
            vi.spyOn(console, 'error').mockImplementation(() => undefined);

            target.onSubmit(false);
            tick(0);

            expect(steps).toEqual(['upload', 'rollback']);
            expect(component.loading).toBe(false);

            apiCall.mockReturnValueOnce(of({ response: { document: { id: 'urn:uuid:1' } } }));
            target.onSubmit(false);
            tick(1000);

            expect(steps).toEqual(['upload', 'rollback', 'upload']);
            expect(component.screen).toBe('submitted');
            fixture.destroy();
        }));

        it('clears the timer on destroy', fakeAsync(() => {
            const { fixture, component } = create();
            submit(component, false);
            tick(0);
            fixture.destroy();
            tick(1000);
            expect(component.screen).not.toBe('submitted');
        }));
    });
    describe('preview results display', () => {
        const item = (id: string) => ({ role: 'result', label: id, source: id, target: null,
            blockType: null, document: { id }, final: true, sameSchema: true, title: id, sub: '' });

        it('keeps the document list and final mark for a single result', () => {
            const { fixture, component } = create({}, { previewMode: true, screen: 'presults',
                previewItems: [item('output')], previewIndex: 0, previewVisited: new Set([0]),
                previewTab: 'json', previewJson: '{"total":20}' });
            const element: HTMLElement = fixture.nativeElement;
            expect(element.querySelector('.form-timeline')).not.toBeNull();
            expect(element.querySelector('.form-tl-expand')).toBeNull();
            expect(element.querySelector('.form-pres-doc')).not.toBeNull();
            expect(element.querySelector('.form-pres-doc')?.textContent).toContain('Final');
            expect(element.querySelector('.form-pres-doc')?.textContent).toContain('20');
            expect(element.textContent).not.toContain('Incomplete result');
            fixture.destroy();
        });

        it('shows a list for several matching final documents', () => {
            const { fixture } = create({}, { previewMode: true, screen: 'presults',
                previewItems: [item('first'), item('second')], previewIndex: 0, previewTab: 'json' });
            expect(fixture.nativeElement.querySelectorAll('.form-tl-item').length).toBe(2);
            fixture.destroy();
        });

        it('expands intermediate documents in order and lets the user select one', () => {
            const { fixture, component } = create({}, { previewMode: true, screen: 'presults',
                previewItems: [
                    { ...item('input'), role: 'input', final: false },
                    { ...item('middle-a'), final: false },
                    { ...item('middle-b'), final: false }, item('final')
                ], previewIndex: 3, previewTab: 'json' });
            const element: HTMLElement = fixture.nativeElement;
            expect(element.querySelectorAll('.form-tl-item:not(.form-tl-more)').length).toBe(2);
            const expand = element.querySelector<HTMLButtonElement>('.form-tl-expand')!;
            expect(expand.textContent?.trim()).toBe('2 intermediate documents');
            expand.click();
            fixture.detectChanges();
            expect(element.querySelector('.form-tl-expand')).toBeNull();
            const cards = element.querySelectorAll<HTMLButtonElement>('.form-tl-card');
            expect(Array.from(cards).map((card) => card.querySelector('b')?.textContent)).toEqual(['input', 'middle-a', 'middle-b', 'final']);
            expect(Array.from(cards).map((card) => card.querySelector('.form-tl-role')?.textContent))
                .toEqual(['Input document', 'Intermediate document', 'Intermediate document', 'Final document']);
            cards[1].click();
            fixture.detectChanges();
            expect(component.previewSelected?.document).toEqual({ id: 'middle-a' });
            expect(element.querySelector('.form-submitted-json')?.textContent).toContain('middle-a');
            fixture.destroy();
        });

        it('keeps the last unfinished document visible without a Final mark', () => {
            const { fixture } = create({}, { previewMode: true, screen: 'presults',
                previewItems: [{ ...item('input'), role: 'input', final: false },
                    { ...item('middle'), final: false }, { ...item('last'), final: false }],
                previewIndex: 2, previewVisited: new Set([2]), previewTab: 'json', previewJson: '{"id":"last"}',
                previewProblems: [{ blockType: 'customLogicBlock', message: 'stopped', errorData: null }] });
            const element: HTMLElement = fixture.nativeElement;
            expect(element.querySelector('h1')?.textContent).toBe('Preview results');
            expect(element.querySelectorAll('.form-tl-item:not(.form-tl-more)').length).toBe(2);
            expect(element.querySelector('.form-pres-doc')?.textContent).toContain('last');
            expect(element.querySelector('.form-pres-doc')?.textContent).not.toContain('Final');
            expect(element.querySelector('.form-pres-head .form-pill')?.textContent).toBe('Intermediate');
            const roles = element.querySelectorAll('.form-tl-role');
            expect(roles[roles.length - 1].textContent).toBe('Intermediate document');
            expect(element.querySelector('.form-notice-warn')).toBeNull();
            expect(element.textContent).toContain('Incomplete result');
            fixture.destroy();
        });

        it('keeps partial results visible until the incomplete result button is clicked', () => {
            const { fixture } = create({}, { previewMode: true, screen: 'presults',
                previewItems: [item('output')], previewIndex: 0, previewVisited: new Set([0]), previewTab: 'json',
                previewProblems: [{ blockType: 'customLogicBlock', message: 'amount above 100', errorData: null }] });
            const element: HTMLElement = fixture.nativeElement;
            expect(element.querySelector('.form-pres-doc')).not.toBeNull();
            expect(element.querySelector('.form-notice-warn')).toBeNull();
            const button = Array.from(element.querySelectorAll('button')).find((candidate) => candidate.textContent?.trim() === 'Incomplete result');
            expect(button).toBeDefined();
            button!.click();
            fixture.detectChanges();
            expect(element.querySelector('h1')?.textContent).toBe('The preview is incomplete');
            expect(element.querySelector('.form-pres-doc')).toBeNull();
            expect(element.textContent).toContain('amount above 100');
            expect(element.textContent).toContain('Back to the form');
            expect(element.textContent).toContain('Preview again');
            expect(element.textContent).not.toContain('Go to field');
            fixture.destroy();
        });
    });

    describe('draft and autosave', () => {
        const prepare = (component: RequestDocumentFormComponent) => {
            const target = component as any;
            target.storage = {
                load: vi.fn().mockResolvedValue(null),
                save: vi.fn().mockResolvedValue(undefined),
                delete: vi.fn().mockResolvedValue(undefined),
            };
            target.tablePersist = { persistTablesInDocument: async () => undefined, rollbackIpfsUploads: async () => undefined };
            target.geoFilePersist = { persistGeoFilesInDocument: async () => undefined, rollbackGridFsUploads: async () => undefined };
            component.dataForm.addControl('title', new FormControl('Blue carbon'));
            return target.storage as { load: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
        };
        const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

        it('saves a draft only in the browser when the policy does not store drafts', async () => {
            const { fixture, component } = create({ draftEnabled: false });
            const storage = prepare(component);
            await component.onStep(true);
            expect(apiCall).not.toHaveBeenCalled();
            expect(storage.save).toHaveBeenCalledWith('autosave', { title: 'Blue carbon' }, undefined);
            expect(storage.delete).not.toHaveBeenCalled();
            expect(component.dataSaved).toBe(true);
            fixture.destroy();
        });

        it('sends the draft to the server when the policy stores drafts', async () => {
            const { fixture, component } = create({ draftEnabled: true });
            const storage = prepare(component);
            apiCall.mockReturnValue(of({ response: {} }));
            await component.onStep(true);
            expect(apiCall).toHaveBeenCalledTimes(1);
            expect(apiCall.mock.lastCall![2].draft).toBe(true);
            expect(storage.save).not.toHaveBeenCalled();
            fixture.destroy();
        });

        it('does not write the autosave on the timer right after a draft was saved', fakeAsync(() => {
            const { fixture, component } = create();
            const storage = prepare(component);
            // Adding the control above counts as an edit, so let it settle first
            tick(2000);
            component.dataSaved = true;
            tick(118000);
            flushMicrotasks();
            expect(storage.save).not.toHaveBeenCalled();
            component.dataSaved = false;
            tick(120000);
            flushMicrotasks();
            expect(storage.save).toHaveBeenCalledTimes(1);
            fixture.destroy();
        }));

        it('keeps the autosave when the server rejects the request', async () => {
            const { fixture, component } = create();
            const storage = prepare(component);
            apiCall.mockReturnValue(throwError(() => ({ error: 'rejected' })));
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            await (component as any).onSubmit(true);
            await settle();
            expect(apiCall).toHaveBeenCalled();
            expect(storage.delete).not.toHaveBeenCalled();
            fixture.destroy();
        });

        it('deletes the autosave once the server accepts the request', async () => {
            const { fixture, component } = create();
            const storage = prepare(component);
            apiCall.mockReturnValue(of({ response: {} }));
            await (component as any).onSubmit(true);
            await settle();
            expect(storage.delete).toHaveBeenCalledWith('autosave');
            fixture.destroy();
        });

        describe('save labels', () => {
            const savedText = (fixture: { nativeElement: HTMLElement }) =>
                fixture.nativeElement.querySelector('.form-saved')?.textContent?.trim();

            it('calls the button Save and the top bar Saved just now when the values stay in the browser', async () => {
                const { fixture, component } = create({ draftEnabled: false });
                prepare(component);
                expect(component.saveLabel).toBe('Save');
                expect(component.getButtonName({ id: 'save', text: 'Save Draft' })).toBe('Save');
                await component.onStep(true);
                fixture.detectChanges();
                expect(savedText(fixture)).toBe('Saved just now');
                fixture.destroy();
            });

            it('calls the button Save as Draft and the top bar Draft saved just now when the server stores the draft', async () => {
                const { fixture, component } = create({ draftEnabled: true });
                prepare(component);
                apiCall.mockReturnValue(of({ response: {} }));
                expect(component.saveLabel).toBe('Save as Draft');
                expect(component.getButtonName({ id: 'save', text: 'Save' })).toBe('Save as Draft');
                await component.onStep(true);
                await settle();
                await new Promise((resolve) => setTimeout(resolve, 1100));
                fixture.detectChanges();
                expect(savedText(fixture)).toBe('Draft saved just now');
                fixture.destroy();
            });
        });

        describe('connected draft', () => {
            const T0 = '2026-11-14T09:00:00.000Z';
            const T1 = '2026-11-14T10:00:00.000Z';
            const T2 = '2026-11-14T10:05:00.000Z';

            it('updates the record created by the first Save Draft instead of creating another one', async () => {
                const { fixture, component } = create();
                prepare(component);
                apiCall.mockReturnValueOnce(of({ response: { draftRecord: { id: 'draft-1', updateDate: T1 } } })).mockReturnValueOnce(of({ response: {} }));
                await (component as any).onSubmit(true);
                await settle();
                await (component as any).onSubmit(true);
                await settle();
                expect(apiCall.mock.calls[0][2].draftId).toBeNull();
                expect(apiCall.mock.calls[1][2].draftId).toBe('draft-1');
                fixture.destroy();
            });

            it('keeps the id of the opened draft when it is saved again', async () => {
                const { fixture, component } = create({ draftId: 'opened-1' });
                prepare(component);
                apiCall.mockReturnValue(of({ response: {} }));
                await (component as any).onSubmit(true);
                await settle();
                expect(apiCall.mock.lastCall![2].draftId).toBe('opened-1');
                fixture.destroy();
            });

            it('moves the autosave to the draft id after the first save', async () => {
                const { fixture, component } = create();
                const storage = prepare(component);
                apiCall.mockReturnValue(of({ response: { draftRecord: { id: 'draft-1', updateDate: T1 } } }));
                await (component as any).onSubmit(true);
                await settle();
                expect(storage.delete).toHaveBeenCalledWith('autosave');
                expect(component.autosaveId).toBe('draft-1');
                fixture.destroy();
            });

            it('turns the connected draft into the final document on submit', async () => {
                const { fixture, component } = create();
                prepare(component);
                apiCall.mockReturnValueOnce(of({ response: { draftRecord: { id: 'draft-1', updateDate: T1 } } })).mockReturnValueOnce(of({ response: {} }));
                await (component as any).onSubmit(true);
                await settle();
                await (component as any).onSubmit(false);
                expect(apiCall.mock.lastCall![2].draftId).toBe('draft-1');
                expect(apiCall.mock.lastCall![2].draft).toBeFalsy();
                fixture.destroy();
            });

            it('does not take the id from a response that only carries _id', async () => {
                const { fixture, component } = create();
                prepare(component);
                apiCall.mockReturnValue(of({ response: { _id: 'draft-1' } }));
                await (component as any).onSubmit(true);
                await settle();
                await (component as any).onSubmit(true);
                await settle();
                expect(apiCall.mock.calls[1][2].draftId).toBeNull();
                fixture.destroy();
            });

            it('stores the update time of the saved draft with the next autosave', async () => {
                const { fixture, component } = create();
                const storage = prepare(component);
                apiCall.mockReturnValue(of({ response: { draftRecord: { id: 'draft-1', updateDate: T1 } } }));
                await (component as any).onSubmit(true);
                await settle();
                await (component as any).autosave();
                expect(storage.save).toHaveBeenCalledWith('draft-1', { title: 'Blue carbon' }, T1);
                fixture.destroy();
            });

            it('moves the stored update time forward when the draft is saved again', async () => {
                const { fixture, component } = create();
                const storage = prepare(component);
                apiCall
                    .mockReturnValueOnce(of({ response: { draftRecord: { id: 'draft-1', updateDate: T1 } } }))
                    .mockReturnValueOnce(of({ response: { draftRecord: { id: 'draft-1', updateDate: T2 } } }));
                await (component as any).onSubmit(true);
                await settle();
                await (component as any).onSubmit(true);
                await settle();
                await (component as any).autosave();
                expect(storage.save).toHaveBeenCalledWith('draft-1', { title: 'Blue carbon' }, T2);
                fixture.destroy();
            });

            it('stores the update time the opened draft had when the form was opened', async () => {
                const { fixture, component } = create({ draft: true, draftId: 'opened-1', ref: { id: 'opened-1', updateDate: T0 } });
                const storage = prepare(component);
                await (component as any).autosave();
                expect(storage.save).toHaveBeenCalledWith('autosave', { title: 'Blue carbon' }, T0);
                fixture.destroy();
            });

            it('stores no update time for a new request that was not saved yet', async () => {
                const { fixture, component } = create();
                const storage = prepare(component);
                await (component as any).autosave();
                expect(storage.save).toHaveBeenCalledWith('autosave', { title: 'Blue carbon' }, undefined);
                fixture.destroy();
            });

            it('keeps creating records and the shared autosave when the response has no id', async () => {
                const { fixture, component } = create();
                prepare(component);
                apiCall.mockReturnValue(of({ response: {} }));
                await (component as any).onSubmit(true);
                await settle();
                await (component as any).onSubmit(true);
                await settle();
                expect(apiCall.mock.calls[1][2].draftId).toBeNull();
                expect(component.autosaveId).toBe('autosave');
                fixture.destroy();
            });
        });
    });

});
