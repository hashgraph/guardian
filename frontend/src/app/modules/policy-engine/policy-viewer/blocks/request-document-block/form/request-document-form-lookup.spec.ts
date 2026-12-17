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

describe('RequestDocumentFormComponent external lookup step', () => {
    const progress = {
        activeStep$: of({ label: 'Project submittal' }),
        getCurrentRole: () => 'Project Proponent',
        getHasNavigation: () => true,
    };
    const apiCall = vi.fn();
    const addon = {
        sourceName: 'Verra Project Hub', recordName: 'project', dataSource: 'ds1', allowNew: true, fixed: [], filters: [],
        mapping: [{ field: 'verraId', source: 'projectId' }, { field: 'projectName', source: 'projectName' }],
        columns: [{ path: 'projectId', label: 'ID' }, { path: 'projectName', label: 'Name' }]
    };
    const record = { fields: { projectId: '6841', projectName: 'Río Cuarto', status: 'Registered' } };
    const getData = vi.fn(() => of(addon));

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
                { provide: PolicyEngineService, useValue: { setBlockDataWithResult: apiCall, getBlockData: getData } },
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

    it('has no first step when the request block has no addon', () => {
        const { fixture, component } = create();
        expect(component.step).toBe('fill');
        expect(component.stepperSteps.map((item) => item.id)).toEqual(['fill', 'results', 'submitted']);
        expect(fixture.nativeElement.querySelector('app-request-lookup-step')).toBeNull();
        fixture.destroy();
    });

    it('starts at the lookup step for a new document and puts it first in the stepper', () => {
        const { fixture, component } = create({ lookup: { id: 'lookup-1' } });
        expect(component.step).toBe('lookup');
        expect(component.stepperSteps.map((item) => item.id)).toEqual(['lookup', 'fill', 'results', 'submitted']);
        expect(fixture.nativeElement.querySelector('app-request-lookup-step')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('.form-footer .form-button')).toBeNull();
        fixture.destroy();
    });

    it('skips the step for an edit, a duplicate, a draft and restored values', () => {
        for (const parent of [{ edit: true }, { draft: true }, { restored: true }]) {
            const { fixture, component } = create({ lookup: { id: 'lookup-1' }, ...parent });
            expect(component.step).toBe('fill');
            fixture.destroy();
        }
        const duplicate = create({ lookup: { id: 'lookup-1' } }, { duplicatedFrom: 'doc-1' });
        expect(duplicate.component.lookupId).toBeNull();
        duplicate.fixture.destroy();
    });

    it('"Create new" goes to the form with nothing copied', () => {
        const preset = vi.fn();
        const { fixture, component } = create({ lookup: { id: 'lookup-1' }, preset });
        component.onLookupCreateNew();
        expect(component.step).toBe('fill');
        expect(component.lookupChosen).toBeNull();
        expect(preset).not.toHaveBeenCalled();
        fixture.destroy();
    });

    it('"Use" presets the mapped values through the parent and keeps those fields read-only', () => {
        const preset = vi.fn();
        const { fixture, component } = create({ lookup: { id: 'lookup-1' }, preset, presetReadonlyFields: [{ name: 'other', readonly: true }] });
        component.onLookupUse({ item: record, data: addon });
        expect(preset).toHaveBeenCalledWith({ verraId: '6841', projectName: 'Río Cuarto' });
        expect(component.step).toBe('fill');
        expect(component.presetReadonlyFields.map((item: any) => item.name)).toEqual(['other', 'verraId', 'projectName']);
        expect(component.presetReadonlyFields.slice(1).map((item: any) => item.tag)).toEqual(['From Verra Project Hub', 'From Verra Project Hub']);
        expect(component.lookupChosen).toEqual(expect.objectContaining({ banner: 'Filled from Verra Project Hub', summary: '6841 – Río Cuarto. 2 fields are read-only.', change: 'Change project' }));
        fixture.destroy();
    });

    it('"Change" goes back to the search of a picked record, the stepper to the choice when nothing was picked', () => {
        const { fixture, component } = create({ lookup: { id: 'lookup-1' }, preset: vi.fn() });
        component.changeLookup();
        expect(component.lookupMode).toBe('ask');
        component.onLookupUse({ item: record, data: addon });
        component.changeLookup();
        expect(component.lookupMode).toBe('search');
        fixture.destroy();
    });

    it('does not make the preset fields of the block editable when nothing was copied', () => {
        const base = [{ name: 'other', readonly: true }];
        const { fixture, component } = create({ lookup: { id: 'lookup-1' }, presetReadonlyFields: base });
        expect(component.presetReadonlyFields).toBe(base);
        fixture.destroy();
    });

    it('going back and choosing "Create new" clears what was copied', () => {
        const preset = vi.fn();
        const { fixture, component } = create({ lookup: { id: 'lookup-1' }, preset, presetDocument: { keep: 1 } });
        component.onLookupUse({ item: record, data: addon });
        component.changeLookup();
        expect(component.step).toBe('lookup');
        component.onLookupCreateNew();
        expect(component.lookupChosen).toBeNull();
        expect(component.lookupFields).toEqual([]);
        expect(preset).toHaveBeenLastCalledWith({ keep: 1 });
        fixture.destroy();
    });

    it('stores the lookup in a draft, not in a submit', async () => {
        apiCall.mockReturnValue(of({ response: {} }));
        const { fixture, component } = create({ lookup: { id: 'lookup-1' }, preset: vi.fn() });
        const target = component as any;
        target.storage = { delete: async () => undefined };
        target.tablePersist = { persistTablesInDocument: async () => undefined, rollbackIpfsUploads: async () => undefined };
        target.geoFilePersist = { persistGeoFilesInDocument: async () => undefined, rollbackGridFsUploads: async () => undefined };
        component.onLookupUse({ item: record, data: addon });
        await target.onSubmit(true);
        expect(apiCall.mock.calls[0][2].lookup).toEqual({
            dataSource: 'ds1', fields: ['verraId', 'projectName'], banner: 'Filled from Verra Project Hub', summary: '6841 – Río Cuarto. 2 fields are read-only.'
        });
        apiCall.mockClear();
        await target.onSubmit(false);
        expect(apiCall.mock.calls[0][2].lookup).toBeUndefined();
        fixture.destroy();
    });

    it('brings the copied fields of a draft back read-only, with the banner', () => {
        const { fixture, component } = create({
            lookup: { id: 'lookup-1' }, draft: true,
            ref: { option: { lookup: { dataSource: 'ds1', fields: ['verraId'], banner: 'Filled from Verra Project Hub', summary: '6841 – Río Cuarto' } } }
        });
        expect(component.step).toBe('fill');
        expect(component.presetReadonlyFields.map((item: any) => item.name)).toEqual(['verraId']);
        expect(component.lookupChosen?.summary).toBe('6841 – Río Cuarto');
        expect(component.lookupChosen?.change).toBe('Change project');
        fixture.destroy();
    });

    it('keeps the copied fields when a restored draft is saved again', async () => {
        apiCall.mockReturnValue(of({ response: {} }));
        const { fixture, component } = create({
            lookup: { id: 'lookup-1' }, draft: true,
            ref: { option: { lookup: { dataSource: 'ds1', fields: ['verraId'], banner: 'Filled from Verra Project Hub', summary: '6841 – Río Cuarto' } } }
        });
        const target = component as any;
        target.storage = { delete: async () => undefined };
        target.tablePersist = { persistTablesInDocument: async () => undefined, rollbackIpfsUploads: async () => undefined };
        target.geoFilePersist = { persistGeoFilesInDocument: async () => undefined, rollbackGridFsUploads: async () => undefined };
        await target.onSubmit(true);
        expect(apiCall.mock.calls[0][2].lookup).toEqual({
            dataSource: 'ds1', fields: ['verraId'], banner: 'Filled from Verra Project Hub', summary: '6841 – Río Cuarto'
        });
        fixture.destroy();
    });
});
