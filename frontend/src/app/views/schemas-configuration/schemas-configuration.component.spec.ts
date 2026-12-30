import { Observable, of, Subject, throwError } from 'rxjs';
import { UntypedFormGroup } from '@angular/forms';
import { Schema, SchemaCategory, SchemaEntity, SchemaField } from '@guardian/interfaces';
import { SchemasConfigurationComponent } from './schemas-configuration.component';
import { FIELD_TYPES_UI } from 'src/app/modules/schema-engine/field-type-ui';
import { FieldForm } from 'src/app/modules/schema-engine/schema-form-model/field-form';

describe('SchemasConfigurationComponent', () => {

    function makeSchema(overrides: any = {}): any {
        const schema: any = {
            id: overrides.id,
            _id: overrides.id,
            uuid: overrides.uuid || `uuid-${overrides.id || 'x'}`,
            iri: overrides.iri || `#${overrides.id || 'x'}`,
            name: overrides.name || 'Schema',
            status: overrides.status || 'DRAFT',
            entity: overrides.entity || '',
            topicId: 'topic-1',
            conditions: [],
            fields: overrides.fields || [],
            document: overrides.document || { $defs: {} },
            templateId: overrides.templateId,
            templateSchemaId: overrides.templateSchemaId,
            update: () => { },
        };
        return schema;
    }

    function makeField(overrides: any = {}): any {
        return {
            name: overrides.name || 'field_1',
            title: overrides.title || 'Field',
            description: overrides.description || 'A field',
            type: 'string',
            enum: undefined,
            dependency: undefined,
            ...overrides,
        };
    }

    /** enterSubSchema pulls in view and suggestion plumbing that is irrelevant to dirty tracking */
    function stubDrillPlumbing(component: any): void {
        component._elRef = { nativeElement: { querySelector: () => null } };
        component.fieldTypes = [];
        component.activeCanvasTab = 'fields';
        for (const name of ['persistSuggestionsForContext', 'restoreOrClearSuggestionsForContext',
            'autoLoadSuggestionsFor', 'resetArrayDependencyEditor', 'loadParentSchemas']) {
            component[name] = () => { };
        }
    }

    function createComponent(state: any = {}): any {
        const component: any = Object.create(SchemasConfigurationComponent.prototype);

        component.created = [];
        component.updated = [];
        component.templateSaves = [];

        component.destroy$ = new Subject<void>();
        component.type = state.type || '';
        component.topic = 'topic-1';
        component.templateId = '';
        component.schemas = state.schemas || [];
        component.selectedSchema = state.selectedSchema ?? null;
        component.selectedField = null;
        component.schemaTemplate = state.schemaTemplate ?? null;
        component.templateConfigDirty = !!state.templateConfigDirty;
        component.templateConfigSaving = false;
        component.isSaving = !!state.isSaving;
        component.isValidatingReferences = false;
        component.drillStack = [];
        component.schemaEditVersion = 0;
        component.schemasLoading = false;
        component.schemasLoadingMore = false;
        component.schemasFetched = false;
        component.schemasTotal = 0;
        component.schemasPage = 0;
        component.schemaSearch = '';
        component.dirtySchemaIds = new Set<string>(state.dirtyIds || []);
        component.savedSignatures = new Map<string, string>();
        component.newSchemaKeys = new Set<string>(state.newKeys || []);
        component.pinnedSubSchemas = new Map<string, any>();
        component.skipLeaveGuard = false;

        component.router = { url: state.url || '/schema-configuration', navigate: () => Promise.resolve(true) };
        component.route = {};
        component.toasts = [];
        component.toastService = {
            error: (detail: string, action?: string) => { component.toasts.push({ detail, action }); },
            success: () => { },
            warn: () => { },
        };
        component.schemaService = {
            checkReferences: () => of({ warnings: [] }),
            update: (s: any) => { component.updated.push(s); return of([]); },
            create: (_c: any, s: any) => { component.created.push(s); return of([]); },
            updateSystemSchema: (s: any) => { component.updated.push(s); return of([]); },
            getSchemasByPage: () => of({ body: [], headers: { get: () => '0' } }),
        };
        component.tagsService = { updateSchema: (s: any) => { component.updated.push(s); return of([]); } };
        component.schemaTemplatesService = {
            update: (_id: string, body: any) => { component.templateSaves.push(body); return of({}); },
        };
        component.projectComparisonService = { getProperties: () => of([]) };
        component._cancelLoadSchemas$ = new Subject<void>();
        component._subSchemasByIri = new Map();
        component.suggestionResults = [];
        component.suggestionsAvailable = true;
        component.suggestionsCacheByContextKey = new Map();

        component._buildRefs = () => ({});
        component.loadAppliedSchemaTemplate = () => { };
        component.rebuildPreview = () => { };
        component.loadParentSchemas = () => { };
        component.getCategory = () => 'POLICY';

        return component;
    }

    describe('schema reference validation', () => {
        function editorSchema(name: string, fields: SchemaField[], saved = true) {
            const schema = Object.assign(new Schema(), {
                name, topicId: 'topic-1', entity: SchemaEntity.NONE, fields, conditions: [], status: 'DRAFT'
            });
            if (saved) { schema.id = name; }
            schema.update(fields, [], true);
            const document = schema.document;
            if (!document?.$id) { throw new Error('Schema document has no ID.'); }
            return Object.assign(schema, { iri: document.$id, document });
        }

        function referenceField(child: Schema): SchemaField {
            return makeField({ name: child.name, type: child.iri, isRef: true, fields: child.fields });
        }

        it('sends one batch with new and edited schemas, then waits before saving', () => {
            const parent = makeSchema({ id: 'parent' });
            const child = makeSchema({ uuid: 'new-child', iri: '#new-child' });
            const component = createComponent({
                schemas: [parent, child], selectedSchema: parent,
                dirtyIds: ['parent', 'new:new-child'], newKeys: ['new:new-child']
            });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn(() => response);
            component.saveAll();

            expect(component.schemaService.checkReferences).toHaveBeenCalledWith({
                schemas: [
                    { id: undefined, iri: child.iri, name: child.name, document: child.document },
                    { id: parent.id, iri: parent.iri, name: parent.name, document: parent.document }
                ]
            }, 'Save all');
            expect(component.created).toEqual([]);
            expect(component.updated).toEqual([]);

            response.next({ warnings: [{ message: 'A child field is no longer required.' }] });
            response.complete();

            expect(component.created).toEqual([expect.objectContaining(child)]);
            expect(component.updated).toEqual([expect.objectContaining(parent)]);
        });

        it('keeps the editor in its saving state until the first write finishes', () => {
            const schema = makeSchema({ uuid: 'uuid-child' });
            const dirtyKey = `new:${schema.uuid}`;
            const component = createComponent({
                schemas: [schema], selectedSchema: schema, dirtyIds: [dirtyKey], newKeys: [dirtyKey]
            });
            const preflight = new Subject<{ warnings: unknown[] }>();
            const write = new Subject<unknown[]>();
            component.schemaService.checkReferences = vi.fn(() => preflight);
            component.schemaService.create = vi.fn(() => write);
            const navigate = vi.spyOn(component.router, 'navigate');

            component.saveAll();
            expect(component.isSaving).toBe(true);
            expect(component.schemaService.create).not.toHaveBeenCalled();
            expect(navigate).not.toHaveBeenCalled();

            preflight.next({ warnings: [] });
            preflight.complete();
            expect(component.isSaving).toBe(true);
            expect(component.schemaService.create).toHaveBeenCalledOnce();
            expect(navigate).not.toHaveBeenCalled();

            write.next([{ id: 'child', uuid: schema.uuid, topicId: schema.topicId }]);
            write.complete();
            expect(component.isSaving).toBe(false);
            expect(component.hasUnsavedChanges).toBe(false);
            expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({
                queryParams: expect.objectContaining({ schemaId: 'child' })
            }));
        });

        it('keeps nested keys in the presets sent for checking and saving', () => {
            const address = editorSchema('address', [makeField({ name: 'path' })]);
            const field = referenceField(address);
            field.default = { path: 'North' };
            field.suggest = { path: 'South' };
            field.examples = [{ path: 'West' }];
            const project = editorSchema('project', [field]);
            const component = createComponent({
                schemas: [project, address], selectedSchema: project, dirtyIds: ['project']
            });
            delete component._buildRefs;
            component._subSchemasByIri.set(address.iri, address);
            component.schemaService.checkReferences = vi.fn(() => of({ warnings: [] }));

            component.saveAll();

            const sent = component.updated[0].document;
            const checked = component.schemaService.checkReferences.mock.calls[0][0].schemas[0].document;
            expect(checked).toBe(sent);
            expect(sent.properties.address.default).toEqual({ path: 'North' });
            expect(sent.properties.address.examples).toEqual([{ path: 'West' }]);
            expect(Schema.fromDocument(sent)?.fields.find(item => item.name === 'address')?.suggest).toEqual({ path: 'South' });
        });

        it('keeps transitive definitions when the parent is the first dirty schema', () => {
            const region = editorSchema('region', [makeField({ name: 'code' })]);
            const address = editorSchema('address', [referenceField(region)]);
            address.updateRefs([region]);
            const storedAddress = Object.assign(new Schema(), address);
            const project = editorSchema('project', [referenceField(address)]);
            project.updateRefs([storedAddress]);
            const component = createComponent({
                schemas: [project, address, region], selectedSchema: project, dirtyIds: ['project', 'address']
            });
            delete component._buildRefs;
            component._subSchemasByIri = new Map([[address.iri, storedAddress], [region.iri, region]]);
            component.schemaService.checkReferences = vi.fn(() => of({ warnings: [] }));
            project.description = 'Updated project';
            address.description = 'Updated address';

            component.saveAll();

            const sent = component.updated[0].document;
            expect(sent).toBe(component.schemaService.checkReferences.mock.calls[0][0].schemas[0].document);
            expect(sent.$defs[address.iri].properties.region.$ref).toBe(region.iri);
            expect(sent.$defs[region.iri].properties.code.type).toBe('string');
        });

        it('leaves after saving a schema deeper than the dirty signature supports', () => {
            let schema = editorSchema('leaf', [makeField({ name: 'code' })]);
            const descendants = [schema];
            for (let depth = 1; depth <= 13; depth++) {
                schema = editorSchema(`level-${depth}`, [referenceField(schema)]);
                schema.updateRefs(descendants);
                descendants.push(schema);
            }
            const component = createComponent({ schemas: descendants, selectedSchema: schema, dirtyIds: [schema.id] });
            delete component._buildRefs;
            component._subSchemasByIri = new Map(descendants.slice(0, -1).map(child => [child.iri, child]));
            component.askUnsavedAction = () => of('save');
            const canLeave = vi.fn();
            schema.description = 'Updated root';
            expect(component.schemaSignature(schema)).toBeNull();

            component.canLeave().subscribe(canLeave);

            expect(component.updated[0].document.description).toBe('Updated root');
            expect(component.hasUnsavedChanges).toBe(false);
            expect(canLeave).toHaveBeenCalledWith(true);
        });

        for (const saved of [false, true]) {
            it(`previews the Save all payload without writing a ${saved ? 'dirty' : 'new'} schema`, () => {
                const schema = editorSchema('child', [makeField()], saved);
                const storedDocument = schema.document;
                schema.name = 'Edited child';
                const key = saved ? 'child' : `new:${schema.uuid}`;
                const component = createComponent({
                    schemas: [schema], selectedSchema: schema, dirtyIds: [key], newKeys: saved ? [] : [key]
                });
                component.schemaService.checkReferences = vi.fn(() => of({ warnings: [] }));

                component.validateReferences();
                const preview = component.schemaService.checkReferences.mock.calls[0][0];
                expect(preview.schemas[0].document.title).toBe('Edited child');
                expect(schema.document).toBe(storedDocument);
                expect(component.updated).toHaveLength(0);
                expect(component.created).toHaveLength(0);
                component.saveAll();

                expect(component.schemaService.checkReferences.mock.calls[1][0]).toEqual(preview);
            });
        }

        it('cancels a pending Validate when the author chooses to save and leave', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['child'] });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn((_request: unknown, label: string) =>
                label === 'Validate schema' ? response : of({ warnings: [] }));
            component.askUnsavedAction = () => of('save');
            const canLeave = vi.fn();

            component.validateReferences();
            component.canLeave().subscribe(canLeave);

            expect(component.isValidatingReferences).toBe(false);
            expect(response.observed).toBe(false);
            expect(component.updated).toHaveLength(1);
            expect(canLeave).toHaveBeenCalledWith(true);
        });

        it('keeps a pending Validate when the leave dialog is cancelled', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['child'] });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn(() => response);
            component.askUnsavedAction = () => of('cancel');
            const canLeave = vi.fn();

            component.validateReferences();
            component.canLeave().subscribe(canLeave);

            expect(canLeave).toHaveBeenCalledWith(false);
            expect(component.isValidatingReferences).toBe(true);
            expect(response.observed).toBe(true);
        });

        it('keeps a pending Validate when the switch dialog is cancelled and drops it on a real switch', () => {
            const schema = makeSchema({ id: 'child' });
            const other = makeSchema({ id: 'other' });
            const component = createComponent({ schemas: [schema, other], selectedSchema: schema, dirtyIds: ['child'] });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn(() => response);
            component.doSwitchSchema = vi.fn();
            let answer = 'cancel';
            component.askUnsavedAction = () => of(answer);

            component.validateReferences();
            component.switchSchema(other);
            expect(component.doSwitchSchema).not.toHaveBeenCalled();
            expect(response.observed).toBe(true);

            answer = 'discard';
            component.discardUnsavedChanges = vi.fn();
            component.switchSchema(other);
            expect(component.doSwitchSchema).toHaveBeenCalledWith(other);
            expect(response.observed).toBe(false);
            expect(component.isValidatingReferences).toBe(false);
        });

        it('keeps a pending Validate when Save and leave fails', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['child'] });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn((_request: unknown, label: string) =>
                label === 'Validate schema' ? response : of({ warnings: [] }));
            component.schemaService.update = () => throwError(() => ({ status: 500 }));
            component.toastService.success = vi.fn();
            component.askUnsavedAction = () => of('save');
            const canLeave = vi.fn();

            component.validateReferences();
            component.canLeave().subscribe(canLeave);

            expect(canLeave).toHaveBeenCalledWith(false);
            expect(component.toasts[0].action).toBe('Save all');
            expect(component.isSaving).toBe(false);
            expect(component.isValidatingReferences).toBe(true);
            expect(response.observed).toBe(true);

            response.next({ warnings: [] });
            response.complete();
            expect(component.isValidatingReferences).toBe(false);
            expect(component.toastService.success).toHaveBeenCalledWith('No stale schema references found.', 'Validate schema');
        });

        it('keeps a pending Validate when a second leave cancels the first Save and leave', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['child'] });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn((_request: unknown, label: string) =>
                label === 'Validate schema' ? response : of({ warnings: [] }));
            const written = new Subject<unknown>();
            component.schemaService.update = () => written;
            component.askUnsavedAction = () => of('save');
            const canLeave = vi.fn();

            component.validateReferences();
            const firstLeave = component.canLeave().subscribe(canLeave);
            expect(component.isSaving).toBe(true);
            expect(component.canLeave()).toBe(false);
            firstLeave.unsubscribe();

            written.next([]);
            written.complete();

            expect(canLeave).not.toHaveBeenCalled();
            expect(component.isValidatingReferences).toBe(true);
            expect(response.observed).toBe(true);
        });

        it('keeps a pending Validate when Save and open fails and drops it once the save succeeds', () => {
            const schema = makeSchema({ id: 'child' });
            const other = makeSchema({ id: 'other' });
            const component = createComponent({ schemas: [schema, other], selectedSchema: schema, dirtyIds: ['child'] });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn((_request: unknown, label: string) =>
                label === 'Validate schema' ? response : of({ warnings: [] }));
            let write: () => Observable<unknown> = () => throwError(() => ({ status: 500 }));
            component.schemaService.update = () => write();
            component.doSwitchSchema = vi.fn();
            component.askUnsavedAction = () => of('save');

            component.validateReferences();
            component.switchSchema(other);
            expect(component.doSwitchSchema).not.toHaveBeenCalled();
            expect(component.isValidatingReferences).toBe(true);
            expect(response.observed).toBe(true);

            write = () => of([]);
            component.switchSchema(other);
            expect(component.doSwitchSchema).toHaveBeenCalledWith(other);
            expect(component.isValidatingReferences).toBe(false);
            expect(response.observed).toBe(false);
        });

        it('ignores Export and the Builder and Preview tabs while Validate runs', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn(() => response);
            component.schemaService.exportInMessage = vi.fn(() => of({}));
            component.dialogService = { open: vi.fn() };
            component.activeTab = 'preview';

            component.validateReferences();
            component.onExport();
            component.setActiveTab('builder');

            expect(component.schemaService.exportInMessage).not.toHaveBeenCalled();
            expect(component.dialogService.open).not.toHaveBeenCalled();
            expect(component.activeTab).toBe('preview');

            response.complete();
            component.setActiveTab('builder');
            expect(component.activeTab).toBe('builder');
        });

        it('does not start Validate while an export is loading', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const exported = new Subject<unknown>();
            component.schemaService.exportInMessage = vi.fn(() => exported);
            component.schemaService.checkReferences = vi.fn(() => of({ warnings: [] }));
            component.dialogService = { open: vi.fn() };

            component.onExport();
            component.validateReferences();
            expect(component.schemaService.checkReferences).not.toHaveBeenCalled();

            exported.next({});
            exported.complete();
            expect(component.dialogService.open).toHaveBeenCalledTimes(1);
            expect(component.isExporting).toBe(false);

            component.validateReferences();
            expect(component.schemaService.checkReferences).toHaveBeenCalledTimes(1);
        });

        it('keeps a pending Validate when the address only gains the id of the schema just saved', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const params = new Subject<{ get: (key: string) => string | null }>();
            const paramMap = (values: Record<string, string>) => ({ get: (key: string) => values[key] ?? null });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn(() => response);
            component.schemaService.getSchemaWithSubSchemas = () => new Subject();
            component.route = { queryParamMap: params };
            component.restoreCanvasTab = () => { };
            component.aiSearchService = { isGlossaryAiEnabled: () => of(false) };
            component.loadProperties = () => { };
            component.loadSchemaTemplate = () => { };
            component.schemaLoad$ = new Subject<string>();
            component.schemaSearch$ = new Subject<string>();
            component.ngOnInit();

            component.validateReferences();
            params.next(paramMap({ schemaId: 'child' }));
            expect(component.isValidatingReferences).toBe(true);
            expect(response.observed).toBe(true);

            params.next(paramMap({ schemaId: 'other' }));
            expect(response.observed).toBe(false);
        });

        it('ignores Schema details, copying and the schema list border while Validate runs', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.schemaService.checkReferences = vi.fn(() => new Subject());
            component.sidebarResize = { cancel: vi.fn() };
            component.identityMenu = { hide: vi.fn() };
            const writeText = vi.fn(() => Promise.resolve());
            vi.stubGlobal('navigator', { clipboard: { writeText } });

            component.validateReferences();
            component.copyIri('#child');
            component.copyIdentity('uuid', 'uuid-1');

            expect(component.sidebarResize.cancel).toHaveBeenCalledOnce();
            expect(component.identityMenu.hide).toHaveBeenCalledOnce();
            expect(writeText).not.toHaveBeenCalled();
            vi.unstubAllGlobals();
        });

        it('ignores a second Export click while the first export is loading', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const exported = new Subject<unknown>();
            component.schemaService.exportInMessage = vi.fn(() => exported);
            component.dialogService = { open: vi.fn() };

            component.onExport();
            component.onExport();
            expect(component.schemaService.exportInMessage).toHaveBeenCalledTimes(1);

            exported.next({});
            exported.complete();
            expect(component.dialogService.open).toHaveBeenCalledTimes(1);
            expect(component.isExporting).toBe(false);
        });

        it('drops a field drag and a table column drag released while Validate runs', () => {
            const fields = [makeField({ name: 'a' }), makeField({ name: 'b' })];
            const columns = [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }];
            const schema = makeSchema({ id: 'child', fields });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn(() => response);
            component.toastService.success = vi.fn();
            component.toastService.warn = vi.fn();
            component.isTemplateFieldLocked = () => false;
            Object.assign(component, {
                reorderField: fields[0], _dragFields: fields, isDragActive: true, reorderOverIndex: 1,
                selectedField: makeField({ customType: 'table', tableColumns: columns }),
                tableColumnDragIndex: 0, tableColumnDragOverIndex: 1, isTableColumnDragActive: true
            });

            component.validateReferences();
            component.onDocMouseUp({});
            component.onTableColumnMouseUp();

            expect(fields.map(field => field.name)).toEqual(['a', 'b']);
            expect(columns.map(column => column.key)).toEqual(['a', 'b']);
            expect(component.reorderField).toBeNull();
            expect(component.tableColumnDragIndex).toBe(-1);
            expect(component.schemaEditVersion).toBe(0);

            response.next({ warnings: [] });
            response.complete();
            expect(component.toastService.warn).not.toHaveBeenCalled();
            expect(component.toastService.success).toHaveBeenCalledWith('No stale schema references found.', 'Validate schema');
        });

        it('drops a pending Validate only when the new schema is created', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn(() => response);

            component.validateReferences();
            component.onNewSchema();
            expect(component.showNewSchemaDialog).toBe(true);
            expect(response.observed).toBe(true);

            component.newSchemaName = 'Address';
            component.saveNewSchema();

            expect(component.selectedSchema.name).toBe('Address');
            expect(component.isValidatingReferences).toBe(false);
            expect(response.observed).toBe(false);
        });

        it('cancels a pending Validate when its new draft is removed', () => {
            const schema = editorSchema('draft', [makeField()], false);
            const key = `new:${schema.uuid}`;
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: [key], newKeys: [key] });
            const response = new Subject<{ warnings: unknown[] }>();
            const success = vi.fn();
            component.toastService.success = success;
            component.schemaService.checkReferences = vi.fn(() => response);

            component.validateReferences();
            expect(response.observed).toBe(true);
            component.onDeleteSchema(schema);
            response.next({ warnings: [] });

            expect(component.isValidatingReferences).toBe(false);
            expect(response.observed).toBe(false);
            expect(success).not.toHaveBeenCalled();
        });

        it('continues saving if the advisory check was unavailable', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['child'] });
            component.schemaService.checkReferences = vi.fn(() => of(null));
            const failed = vi.fn();
            component.saveAll(undefined, failed);

            expect(component.updated).toEqual([expect.objectContaining(schema)]);
            expect(component.dirtySchemaIds.has('child')).toBe(false);
            expect(component.isSaving).toBe(false);
            expect(failed).not.toHaveBeenCalled();
        });

        it('does not show a clean result if the advisory check was unavailable', () => {
            const schema = editorSchema('child', [makeField()]);
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.schemaService.checkReferences = vi.fn(() => of(null));
            component.toastService.success = vi.fn();

            component.validateReferences();

            expect(component.schemaService.checkReferences).toHaveBeenCalledWith({ schemaId: schema.id }, 'Validate schema');
            expect(component.toastService.success).not.toHaveBeenCalled();
            expect(component.isValidatingReferences).toBe(false);
        });

        it('does not validate unsaved changes that Save all could not save', () => {
            const field = makeField();
            field.description = '';
            const schema = editorSchema('child', [field]);
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['child'] });
            component.schemaService.checkReferences = vi.fn(() => of({ warnings: [] }));

            component.validateReferences();

            expect(component.schemaService.checkReferences).not.toHaveBeenCalled();
            expect(component.isValidatingReferences).toBe(false);
        });

        it('does not report a clean result for a schema edited while Validate ran', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const response = new Subject<{ warnings: unknown[] }>();
            component.schemaService.checkReferences = vi.fn(() => response);
            component.toastService.success = vi.fn();
            component.toastService.warn = vi.fn();

            component.validateReferences();
            component.schemaEditVersion++;
            response.next({ warnings: [] });
            response.complete();

            expect(component.toastService.success).not.toHaveBeenCalled();
            expect(component.toastService.warn).toHaveBeenCalledWith('The schema changed while Validate was running. Run Validate again.', 'Validate schema');
            expect(component.isValidatingReferences).toBe(false);
        });

        it('reports an open editor dialog so Validate can wait for it', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.dialogService = { dialogComponentRefMap: new Map() };
            expect(component.hasOpenDialog).toBe(false);
            component.dialogService.dialogComponentRefMap.set({}, {});
            expect(component.hasOpenDialog).toBe(true);
        });

        it('validates the selected stored schema without saving it', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.schemaService.checkReferences = vi.fn(() => of({ warnings: [] }));

            component.validateReferences();

            expect(component.schemaService.checkReferences).toHaveBeenCalledWith({ schemaId: 'child' }, 'Validate schema');
            expect(component.updated).toEqual([]);
            expect(component.isValidatingReferences).toBe(false);
        });

        it('keeps the IWA upgrade marked as running from the preview until the upgrade answers', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const preview = new Subject<any>();
            const closed = new Subject<string>();
            const upgrade = new Subject<any>();
            component.schemaService.iwaUpgradePreview = vi.fn(() => preview);
            component.schemaService.upgradeToIwaV3 = vi.fn(() => upgrade);
            component.dialogService = { open: () => ({ onClose: closed }) };
            component.schemaLoad$ = new Subject<string>();
            const reloaded: string[] = [];
            component.schemaLoad$.subscribe((id: string) => reloaded.push(id));

            component.onUpgradeToIwaV3();
            expect(component.isUpgradingIwa).toBe(true);
            preview.next({});
            expect(component.isUpgradingIwa).toBe(true);
            closed.next('Upgrade');
            expect(component.schemaService.upgradeToIwaV3).toHaveBeenCalledWith('child');
            expect(component.isUpgradingIwa).toBe(true);
            upgrade.next({});
            upgrade.complete();
            expect(reloaded).toEqual(['child']);
            expect(component.isUpgradingIwa).toBe(false);
        });

        it('keeps a schema deletion marked as running from the preview until the deletion answers', () => {
            const schema = makeSchema({ id: 'child' });
            const open = makeSchema({ id: 'open' });
            const component = createComponent({ schemas: [open, schema], selectedSchema: open });
            const preview = new Subject<any>();
            const closed = new Subject<any>();
            const deletion = new Subject<any>();
            component.schemaService.getSchemaDeletionPreview = vi.fn(() => preview);
            component.schemaService.delete = vi.fn(() => deletion);
            component.dialogService = { open: () => ({ onClose: closed }) };

            component.onDeleteSchema(schema);
            expect(component.isDeletingSchema).toBe(true);
            component.onDeleteSchema(schema);
            expect(component.schemaService.getSchemaDeletionPreview).toHaveBeenCalledTimes(1);
            preview.next({ deletableChildren: [], blockedChildren: [] });
            expect(component.isDeletingSchema).toBe(true);
            closed.next({ action: 'Delete', includeChildren: false });
            expect(component.schemaService.delete).toHaveBeenCalledWith('child', false);
            expect(component.isDeletingSchema).toBe(true);
            deletion.next({ taskId: 'task' });
            deletion.complete();
            expect(component.isDeletingSchema).toBe(false);
        });

        it('ends the schema deletion mark when the preview fails or the dialog is closed', () => {
            const schema = makeSchema({ id: 'child' });
            const open = makeSchema({ id: 'open' });
            const component = createComponent({ schemas: [open, schema], selectedSchema: open });
            component.schemaService.getSchemaDeletionPreview = vi.fn(() => throwError(() => ({ error: { message: 'blocked' } })));

            component.onDeleteSchema(schema);
            expect(component.isDeletingSchema).toBe(false);

            component.schemaService.getSchemaDeletionPreview = vi.fn(() => of({ deletableChildren: [], blockedChildren: [] }));
            component.schemaService.delete = vi.fn(() => of({}));
            component.dialogService = { open: () => ({ onClose: of(null) }) };
            component.onDeleteSchema(schema);
            expect(component.schemaService.delete).not.toHaveBeenCalled();
            expect(component.isDeletingSchema).toBe(false);
        });

        it('does not start a second IWA upgrade while one is in progress', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const preview = new Subject<any>();
            const opened: Subject<string>[] = [];
            component.schemaService.iwaUpgradePreview = vi.fn(() => preview);
            component.dialogService = {
                open: () => {
                    const closed = new Subject<string>();
                    opened.push(closed);
                    return { onClose: closed };
                }
            };

            component.onUpgradeToIwaV3();
            component.onUpgradeToIwaV3();
            expect(component.schemaService.iwaUpgradePreview).toHaveBeenCalledTimes(1);
            preview.next({});
            opened[0].next('Cancel');
            expect(opened.length).toBe(1);
            expect(component.isUpgradingIwa).toBe(false);
        });

        it('ends the IWA upgrade mark when the preview fails or the dialog is closed', () => {
            const schema = makeSchema({ id: 'child' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.schemaService.iwaUpgradePreview = vi.fn(() => throwError(() => ({ error: { message: 'nope' } })));

            component.onUpgradeToIwaV3();
            expect(component.isUpgradingIwa).toBe(false);

            component.schemaService.iwaUpgradePreview = vi.fn(() => of({}));
            component.schemaService.upgradeToIwaV3 = vi.fn(() => of({}));
            component.dialogService = { open: () => ({ onClose: of(undefined) }) };
            component.onUpgradeToIwaV3();
            expect(component.schemaService.upgradeToIwaV3).not.toHaveBeenCalled();
            expect(component.isUpgradingIwa).toBe(false);
        });
    });

    describe('read-only Default option', () => {
        for (const value of ['A', '   ', false, 0, 0.5]) {
            it(`offers the option for a nonempty editor Default ${JSON.stringify(value)}`, () => {
                const component = createComponent();
                component.selectedField = makeField({ default: value });
                expect(component.selectedFieldSupportsDefaultReadOnly).toBe(true);
                component.toggleDefaultReadOnly(true);
                expect(component.selectedField.defaultReadOnly).toBe(true);
            });
        }

        for (const value of [null, undefined, '', []]) {
            it(`hides the option for an empty Default ${JSON.stringify(value)}`, () => {
                const component = createComponent();
                component.selectedField = makeField({ default: value });
                expect(component.selectedFieldSupportsDefaultReadOnly).toBe(false);
            });
        }

        for (const category of [SchemaCategory.TAG, SchemaCategory.SYSTEM, SchemaCategory.STATISTIC, SchemaCategory.LABEL]) {
            it(`hides the option for a ${category} schema with a Default`, () => {
                const component = createComponent();
                component.selectedSchema = { category };
                component.selectedField = makeField({ default: 'A' });
                expect(component.selectedFieldSupportsDefaultReadOnly).toBe(false);
            });
        }

        it('retains an empty list Default and turns the lock off', () => {
            const component = createComponent();
            component.selectedField = makeField({ isArray: true, default: ['A'], defaultReadOnly: true });
            component.setFieldPresetValue('default', []);
            expect(component.selectedField.default).toEqual([]);
            expect(component.selectedField.defaultReadOnly).toBeUndefined();
        });

        it('removes the flag when the Default is cleared and starts off for a new Default', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: 'A', defaultReadOnly: true });
            component.clearFieldValue('default');
            expect(component.selectedFieldSupportsDefaultReadOnly).toBe(false);
            expect(Object.hasOwn(component.selectedField, 'defaultReadOnly')).toBe(false);
            component.setFieldPresetValue('default', 'B');
            expect(component.selectedFieldSupportsDefaultReadOnly).toBe(true);
            expect(component.selectedField.defaultReadOnly).toBeUndefined();
            component.toggleDefaultReadOnly(true);
            component.setFieldPresetValue('default', '');
            expect(component.selectedField.defaultReadOnly).toBeUndefined();
        });

        it('keeps the option for Boolean No until save, and removes it when the Default is cleared', () => {
            const component = createComponent();
            component.selectedField = makeField({ type: 'boolean', default: true, defaultReadOnly: true });
            component.setFieldBooleanValue('default', false);
            expect(component.selectedFieldSupportsDefaultReadOnly).toBe(true);
            expect(component.selectedField.defaultReadOnly).toBe(true);
            component.setFieldBooleanValue('default', null);
            expect(component.selectedField.defaultReadOnly).toBeUndefined();
        });

        for (const customType of ['geo', 'sentinel', 'subSchema', 'table']) {
            it(`hides the option for ${customType}`, () => {
                const component = createComponent();
                component.selectedField = makeField({
                    isRef: customType !== 'table', type: customType === 'table' ? 'object' : '#Ref',
                    customType, default: { type: 'Point', coordinates: [1, 2] },
                });
                expect(component.selectedFieldSupportsDefaultReadOnly).toBe(false);
            });
        }

        it('keeps the nested Default, Suggested and Test answers when editing one preset', () => {
            const component = createComponent();
            const country = makeField({ name: 'country', default: 'Verra', defaultReadOnly: true });
            component.selectedField = makeField({
                isRef: true, type: '#Child', customType: 'subSchema', fields: [country, makeField({ name: 'note' })],
                default: { country: 'ABC', note: 'default' }, suggest: { country: 'DEF', note: 'suggested' },
                examples: [{ country: 'GHI', note: 'test' }],
            });
            const form = new UntypedFormGroup({});
            const model = new FieldForm(form);
            model.setData({ fields: component.refPresetFormFields, preset: component.refPresetValues, editPresets: true });
            model.build();
            component.onRefPresetFormChange(form);
            form.get('suggest.note')!.setValue('edited');
            expect(component.selectedField.default).toEqual({ country: 'ABC', note: 'default' });
            expect(component.selectedField.suggest).toEqual({ country: 'DEF', note: 'edited' });
            expect(component.selectedField.examples).toEqual([{ country: 'GHI', note: 'test' }]);
            expect(country.defaultReadOnly).toBe(true);
        });

        it('restores both a Rich Text Default and its lock when an empty edit is cancelled', () => {
            const component = createComponent();
            component.selectedField = makeField({ customType: 'richText', default: 'Original', defaultReadOnly: true });
            component.openRichTextPresetDialog('default');
            component.setRichTextPresetValue('');
            expect(component.selectedField.defaultReadOnly).toBeUndefined();
            component.cancelRichTextPresetDialog();
            expect(component.selectedField.default).toBe('Original');
            expect(component.selectedField.defaultReadOnly).toBe(true);
        });

        it('turns off and hides the lock when a file is added to a Rich Text Default', () => {
            const component = createComponent();
            component.selectedField = makeField({ customType: 'richText', default: 'Original', defaultReadOnly: true });
            component.openRichTextPresetDialog('default');
            component.setRichTextPresetValue('![image](ipfs://sample)');
            component.closeRichTextPresetDialog();
            expect(component.selectedFieldSupportsDefaultReadOnly).toBe(false);
            expect(component.selectedField.defaultReadOnly).toBeUndefined();
        });

        it('drops the flag on type changes that reset the Default', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: 'A', defaultReadOnly: true });
            component.changeFieldType(FIELD_TYPES_UI.find(type => type.key === 'number')!);
            expect(component.selectedField.default).toBeNull();
            expect(component.selectedField.defaultReadOnly).toBeUndefined();
        });

        for (const [type, value] of [['boolean', false], ['number', 0]] as const) {
            it(`saves a read-only ${type} Default ${value} with its lock, and drops it without the lock as before`, () => {
                const locked = makeField({ name: 'locked', type, default: value, defaultReadOnly: true });
                const plain = makeField({ name: 'plain', type, default: value });
                const schema = new Schema();
                schema.id = 'answers';
                schema.iri = '#answers';
                schema.uuid = 'uuid-answers';
                schema.fields = [locked, plain];
                schema.conditions = [];
                const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['answers'] });

                component.saveAll();

                expect(component.updated.length).toBe(1);
                const properties = component.updated[0].document.properties;
                expect(properties.locked.default).toBe(value);
                expect(JSON.parse(properties.locked.$comment).defaultReadOnly).toBe(true);
                expect(Object.hasOwn(properties.plain, 'default')).toBe(false);
                expect(JSON.parse(properties.plain.$comment).defaultReadOnly).toBeUndefined();
            });
        }

        it('uses the same option in template configuration mode', () => {
            const component = createComponent();
            component.templateRouteValue = 'configuration';
            expect(component.isTemplateConfigMode).toBe(true);
            component.selectedField = makeField({ default: 'A' });
            component.toggleDefaultReadOnly(true);
            expect(component.selectedField.defaultReadOnly).toBe(true);
        });
    });

    describe('help text italic option', () => {
        it('is off for a new help text and reset turns it off with the other styles', () => {
            const component = createComponent();
            component.markDirty = vi.fn();
            const field = makeField({ type: 'null', textBold: true });
            component.selectedField = field;
            expect(field.textItalic).toBeFalsy();
            field.textItalic = true;
            component.resetHelpText();
            expect(field.textItalic).toBe(false);
            expect(field.textBold).toBe(false);
            expect(component.markDirty).toHaveBeenCalledTimes(1);
        });
    });

    describe('field advisory text', () => {
        it('starts off, opens for typing, and deletes text when turned off', () => {
            const component = createComponent();
            component.markDirty = vi.fn();
            const field = makeField();
            component.selectedField = field;
            expect(component.advisoryTextEnabled).toBe(false);
            component.toggleAdvisoryText(true);
            expect(component.advisoryTextEnabled).toBe(true);
            expect(field.advisoryText).toBeUndefined();
            field.advisoryText = 'Guidance';
            component.toggleAdvisoryText(false);
            expect(component.advisoryTextEnabled).toBe(false);
            expect(Object.hasOwn(field, 'advisoryText')).toBe(false);
            expect(component.markDirty).toHaveBeenCalledTimes(2);
        });

        it('restores the toggle from stored text when selecting another field', () => {
            const component = createComponent();
            component.selectedField = makeField({ advisoryText: 'Guidance' });
            expect(component.advisoryTextEnabled).toBe(true);
            component.selectedField = makeField({ advisoryText: '   ' });
            expect(component.advisoryTextEnabled).toBe(false);
            component.selectedField = null;
            expect(component.advisoryTextEnabled).toBe(false);
        });

        it('offers guidance for input types and geographic references', () => {
            const component = createComponent();
            for (const type of FIELD_TYPES_UI.filter(type => !['helptext', 'sub-schema', 'autocalculate'].includes(type.key))) {
                component.selectedField = makeField({
                    type: type.schemaType || 'string', isRef: !!type.isRef, customType: type.customType || '',
                });
                expect(component.selectedFieldSupportsAdvisoryText, type.key).toBe(true);
            }
        });

        it('offers guidance for sub-schemas and keeps it when the referenced schema changes', () => {
            const component = createComponent();
            component.markDirty = vi.fn();
            component.selectedField = makeField({ isRef: true, customType: 'subSchema', type: '#old', advisoryText: 'Guidance' });
            expect(component.selectedFieldSupportsAdvisoryText).toBe(true);
            expect(component.advisoryTextEnabled).toBe(true);
            component.changeSubSchemaRef({ iri: '#new', fields: [], document: {} } as any);
            expect((component.selectedField as any).advisoryText).toBe('Guidance');
            expect(component.advisoryTextEnabled).toBe(true);
        });

        it('hides guidance on excluded fields and ignores attempts to enable it', () => {
            const component = createComponent();
            component.markDirty = vi.fn();
            for (const extra of [{ type: 'null' }, { readOnly: true }, { autocalculate: true },
                { name: 'policyId' }, { name: 'ref' }, { name: 'guardianVersion' }]) {
                component.selectedField = makeField(extra);
                expect(component.selectedFieldSupportsAdvisoryText).toBe(false);
                component.toggleAdvisoryText(true);
                expect(component.advisoryTextEnabled).toBe(false);
            }
            expect(component.markDirty).not.toHaveBeenCalled();
        });
    });

    describe('advisory text when field support changes', () => {
        for (const key of ['helptext']) {
            it(`clears guidance when switching to ${key} and never restores it on String`, () => {
                const component = createComponent();
                component.markDirty = vi.fn();
                component.fieldTypes = FIELD_TYPES_UI;
                const field = makeField({ advisoryText: 'Use Project Hub' });
                component.selectedField = field;
                component.changeFieldType(FIELD_TYPES_UI.find(type => type.key === key)!);
                expect(Object.hasOwn(field, 'advisoryText')).toBe(false);
                expect(component.advisoryTextEnabled).toBe(false);
                expect(component.selectedFieldSupportsAdvisoryText).toBe(false);
                component.changeFieldType(FIELD_TYPES_UI.find(type => type.key === 'string')!);
                expect(field.advisoryText).toBeUndefined();
                expect(component.advisoryTextEnabled).toBe(false);
            });
        }

        it('keeps guidance when switching to sub-schema and choosing a referenced schema', () => {
            const component = createComponent();
            component.markDirty = vi.fn();
            component.fieldTypes = FIELD_TYPES_UI;
            const field = makeField({ advisoryText: 'Use Project Hub' });
            component.selectedField = field;
            component.changeFieldType(FIELD_TYPES_UI.find(type => type.key === 'sub-schema')!);
            expect(field.advisoryText).toBe('Use Project Hub');
            component.changeSubSchemaRef(makeSchema({ id: 'child', fields: [makeField()] }));
            expect(field.advisoryText).toBe('Use Project Hub');
            expect(component.advisoryTextEnabled).toBe(true);
            expect(component.selectedFieldSupportsAdvisoryText).toBe(true);
            expect(component.markDirty).toHaveBeenCalled();
        });

        it('clears guidance on Auto-Calculate and keeps it absent when returning to Required', () => {
            const component = createComponent();
            component.markDirty = vi.fn();
            const field = makeField({ type: 'number', advisoryText: 'Use Project Hub' });
            component.selectedField = field;
            component.setFieldRequiredMode('autocalculate');
            expect(Object.hasOwn(field, 'advisoryText')).toBe(false);
            expect(component.advisoryTextEnabled).toBe(false);
            expect(component.selectedFieldSupportsAdvisoryText).toBe(false);
            component.setFieldRequiredMode('required');
            expect(field.advisoryText).toBeUndefined();
            expect(component.advisoryTextEnabled).toBe(false);
        });

        it('keeps guidance when changing between supported types and visibility modes', () => {
            const component = createComponent();
            component.markDirty = vi.fn();
            const field = makeField({ advisoryText: 'Use Project Hub' });
            component.selectedField = field;
            component.changeFieldType(FIELD_TYPES_UI.find(type => type.key === 'number')!);
            component.setFieldRequiredMode('hidden');
            expect(field.advisoryText).toBe('Use Project Hub');
            expect(component.advisoryTextEnabled).toBe(true);
        });

        for (const customType of ['geo', 'sentinel']) {
            it(`omits ${customType} guidance from all value-editor presets without changing the original`, () => {
                const component = createComponent();
                const field = makeField({ type: '#spatial', isRef: true, customType, advisoryText: 'Use Project Hub' });
                component.selectedField = field;
                expect(component.refPresetFormFields.map((preset: SchemaField) => preset.name)).toEqual(['default', 'suggest', 'example']);
                expect(component.refPresetFormFields.every((preset: SchemaField) => preset.advisoryText === undefined)).toBe(true);
                expect(field.advisoryText).toBe('Use Project Hub');
                expect(component.advisoryTextEnabled).toBe(true);
            });
        }
    });

    describe('removing a condition', () => {
        it('keeps the branch fields in the schema as ordinary fields', () => {
            const a: any = { name: 'a', conditionUserOrdered: true };
            const b: any = { name: 'b', conditionUserOrdered: true };
            const schema: any = {
                fields: [a, b],
                conditions: [{ thenFields: [a], elseFields: [b] }],
            };
            const component = createComponent({ selectedSchema: schema });
            component.markDirty = () => { };
            component.condThenRefVal = {};
            component.condElseRefVal = {};
            component.removeConditionAt(0);
            expect(schema.conditions).toEqual([]);
            expect(schema.fields).toEqual([a, b]);
            expect(a.conditionUserOrdered).toBe(false);
            expect(b.conditionUserOrdered).toBe(false);
        });

        it('keeps the ordering flag of a field still owned by another condition', () => {
            const a: any = { name: 'a', conditionUserOrdered: true };
            const schema: any = {
                fields: [a],
                conditions: [{ thenFields: [a] }, { elseFields: [a] }],
            };
            const component = createComponent({ selectedSchema: schema });
            component.markDirty = () => { };
            component.condThenRefVal = {};
            component.condElseRefVal = {};
            component.removeConditionAt(0);
            expect(a.conditionUserOrdered).toBe(true);
        });
    });

    describe('THEN and ELSE field picker groups', () => {
        function createPickerComponent(rootItems: any[]): any {
            const schema = makeSchema({ id: 'root', fields: [makeField({ name: 'note' })] });
            const component = createComponent({ selectedSchema: schema });
            component.condPickerCache = new WeakMap();
            component.getSelectableThenElseFields = () => rootItems;
            component.getCrossTargetPSelectGroups = () => [
                { label: 'Project Details', name: 'Project Details', parents: '', items: [{ pathStr: 'details.code', label: 'Code', fullLabel: 'Project Details › Code' }] },
            ];
            return component;
        }

        it('names the group of this schema\'s own fields This schema', () => {
            const component = createPickerComponent([{ pathStr: 'note', label: 'Note', disabled: false }]);
            const groups = component.getCondFieldPickerOptions({ thenFields: [], elseFields: [] });
            expect(groups.map((group: any) => group.name)).toEqual(['This schema', 'Project Details']);
            expect(groups[0].label).toBe('This schema');
        });

        it('shows no This schema group when none of this schema\'s fields can be picked', () => {
            const component = createPickerComponent([]);
            const groups = component.getCondFieldPickerOptions({ thenFields: [], elseFields: [] });
            expect(groups.map((group: any) => group.name)).toEqual(['Project Details']);
        });
    });

    describe('Rich Text preset dialog', () => {
        it('opens the requested preset and routes its value back to the selected field', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: '<p>Default</p>' });
            component.markDirty = vi.fn();

            component.openRichTextPresetDialog('default');
            component.setRichTextPresetValue('<p>Changed</p>');

            expect(component.richTextPresetTarget).toBe('default');
            expect(component.getRichTextPresetDialogTitle()).toBe('Default value');
            expect(component.getRichTextPresetValue()).toBe('<p>Changed</p>');
            expect(component.selectedField.default).toBe('<p>Changed</p>');
            expect(component.markDirty).toHaveBeenCalled();
        });

        it('restores the previous preset value when the dialog is cancelled', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: '<p>Default</p>' });
            component.markDirty = vi.fn();

            component.openRichTextPresetDialog('default');
            component.setRichTextPresetValue('<p>Changed</p>');
            component.cancelRichTextPresetDialog();

            expect(component.selectedField.default).toBe('<p>Default</p>');
            expect(component.richTextPresetTarget).toBeNull();
        });

        it('restores an absent test value when the dialog is cancelled', () => {
            const component = createComponent();
            component.selectedField = makeField();
            component.markDirty = vi.fn();
            const before = component.selectedField.examples;

            component.openRichTextPresetDialog('test');
            component.setRichTextPresetValue('<p>Example</p>');
            component.cancelRichTextPresetDialog();

            expect(component.selectedField.examples).toEqual(before);
        });

        it('keeps the preset value on Done and ignores the hide event that follows', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: '<p>Default</p>' });
            component.markDirty = vi.fn();

            component.openRichTextPresetDialog('default');
            component.setRichTextPresetValue('<p>Changed</p>');
            component.closeRichTextPresetDialog();
            component.cancelRichTextPresetDialog();

            expect(component.selectedField.default).toBe('<p>Changed</p>');
        });

        it('writes a Rich Text test value through the existing example value flow', () => {
            const component = createComponent();
            component.selectedField = makeField();
            component.markDirty = vi.fn();

            component.openRichTextPresetDialog('test');
            component.setRichTextPresetValue('<p>Example</p>');

            expect(component.getRichTextPresetDialogTitle()).toBe('Test value');
            expect(component.selectedField.examples).toEqual(['<p>Example</p>']);
        });

        it('refuses to close while the editor still has its link dialog open', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: '<p>Default</p>' });
            component.richTextPresetEditor = { showLinkDialog: true, cancelLink: vi.fn() };

            component.openRichTextPresetDialog('default');
            component.closeRichTextPresetDialog();

            expect(component.isRichTextPresetLinkOpen()).toBe(true);
            expect(component.richTextPresetTarget).toBe('default');
            expect(component.richTextPresetEditor.cancelLink).not.toHaveBeenCalled();
        });

        it('refuses to close while the editor is still uploading an image', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: '<p>Default</p>' });
            component.richTextPresetEditor = {
                showLinkDialog: false,
                imageLoading: true,
                cancelLink: vi.fn()
            };

            component.openRichTextPresetDialog('default');
            component.closeRichTextPresetDialog();

            expect(component.isRichTextPresetBusy()).toBe(true);
            expect(component.isRichTextPresetLinkOpen()).toBe(false);
            expect(component.richTextPresetTarget).toBe('default');
            expect(component.richTextPresetEditor.cancelLink).not.toHaveBeenCalled();
        });

        it('closes once the upload has finished', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: '<p>Default</p>' });
            component.richTextPresetEditor = {
                showLinkDialog: false,
                imageLoading: false,
                cancelLink: vi.fn()
            };

            component.openRichTextPresetDialog('default');
            component.closeRichTextPresetDialog();

            expect(component.isRichTextPresetBusy()).toBe(false);
            expect(component.richTextPresetTarget).toBeNull();
        });

        it('clears the editor link state when it does close', () => {
            const component = createComponent();
            component.selectedField = makeField({ default: '<p>Default</p>' });
            component.richTextPresetEditor = { showLinkDialog: false, cancelLink: vi.fn() };

            component.openRichTextPresetDialog('default');
            component.closeRichTextPresetDialog();

            expect(component.richTextPresetTarget).toBeNull();
            expect(component.richTextPresetEditor.cancelLink).toHaveBeenCalled();
        });

        it('closes when no editor is rendered at all', () => {
            const component = createComponent();
            component.selectedField = makeField();

            component.openRichTextPresetDialog('test');
            component.closeRichTextPresetDialog();

            expect(component.isRichTextPresetLinkOpen()).toBe(false);
            expect(component.richTextPresetTarget).toBeNull();
        });

        it('survives two pencil clicks arriving for the same preset', () => {
            const component = createComponent();
            component.selectedField = makeField({ suggest: '<p>Suggested</p>' });
            component.markDirty = vi.fn();

            component.openRichTextPresetDialog('suggest');
            component.openRichTextPresetDialog('suggest');

            expect(component.richTextPresetTarget).toBe('suggest');
            expect(component.getRichTextPresetValue()).toBe('<p>Suggested</p>');
        });
    });

    describe('schema template guidelines', () => {
        it('stores selected schema guidelines in template config and marks it dirty', () => {
            const schema = makeSchema({ id: 'schema-1', templateSchemaId: 'template-schema-1' });
            const component = createComponent({
                url: '/schema-template-configuration',
                selectedSchema: schema,
                schemaTemplate: { id: 'template-1', status: 'DRAFT', config: {} },
            });

            component.setSelectedSchemaGuidelines('Use this schema for project registration.');

            expect(component.schemaTemplate.config.schemas['template-schema-1'].guidelines)
                .toBe('Use this schema for project registration.');
            expect(component.selectedSchemaGuidelines).toBe('Use this schema for project registration.');
            expect(component.hasUnsavedChanges).toBe(true);
        });

        it('stores selected field guidelines in template config and marks it dirty', () => {
            const field = makeField({ name: 'field_1', templateFieldId: 'template-field-1' });
            const schema = makeSchema({
                id: 'schema-1',
                templateSchemaId: 'template-schema-1',
                fields: [field],
            });
            const component = createComponent({
                url: '/schema-template-configuration',
                selectedSchema: schema,
                schemaTemplate: { id: 'template-1', status: 'DRAFT', config: {} },
            });
            component.selectedField = field;

            component.setSelectedFieldGuidelines('Use the external registry identifier.');

            expect(component.schemaTemplate.config.schemas['template-schema-1'].fields['template-field-1'].guidelines)
                .toBe('Use the external registry identifier.');
            expect(component.selectedFieldGuidelines).toBe('Use the external registry identifier.');
            expect(component.hasUnsavedChanges).toBe(true);
        });

        it('does not change guidelines on a published template', () => {
            const field = makeField({ name: 'field_1', templateFieldId: 'template-field-1' });
            const schema = makeSchema({
                id: 'schema-1',
                templateSchemaId: 'template-schema-1',
                fields: [field],
            });
            const component = createComponent({
                type: 'template',
                selectedSchema: schema,
                schemaTemplate: {
                    id: 'template-1',
                    status: 'PUBLISHED',
                    config: {
                        schemas: {
                            'template-schema-1': {
                                guidelines: 'Existing schema note',
                                fields: {
                                    'template-field-1': {
                                        guidelines: 'Existing field note',
                                    },
                                },
                            },
                        },
                    },
                },
            });
            component.selectedField = field;

            component.setSelectedSchemaGuidelines('Changed schema note');
            component.setSelectedFieldGuidelines('Changed field note');

            expect(component.selectedSchemaGuidelines).toBe('Existing schema note');
            expect(component.selectedFieldGuidelines).toBe('Existing field note');
            expect(component.hasUnsavedChanges).toBe(false);
        });
    });

    describe('a drill edit followed by a sidebar search', () => {

        it('keeps the sub-schema key when the search returns it, and saveAll sends the drill edits', () => {
            const root: any = makeSchema({ id: 'root', iri: '#root', fields: [makeField()] });
            const sub: any = makeSchema({ id: 'sub', iri: '#sub', fields: [makeField({ name: 'f_sub' })] });
            const component = createComponent({ schemas: [root, sub], selectedSchema: root });
            component.drillStack = [{ fieldLabel: 'Sub', fields: sub.fields, schemaIri: '#sub' }];

            component.markDirty();
            expect(Array.from(component.dirtySchemaIds)).toEqual(['sub']);

            const fresh: any = makeSchema({ id: 'sub', iri: '#sub', fields: [makeField({ name: 'f_sub' })] });
            component.schemaService.getSchemasByPage = () => of({
                body: [fresh], headers: { get: () => '1' },
            });

            component.schemas = [];
            component.loadSchemas('topic-1');

            expect(component.dirtySchemaIds.has('sub')).toBe(true);
            expect(component.hasUnsavedChanges).toBe(true);

            component.saveAll();
            expect(component.updated.length).toBe(1);
            expect(component.updated[0].fields).toBe(component.drillCurrentFields);
        });

        it('keeps a drilled sub-schema dirty after deleting every field when the list copy had no fields', () => {
            const ev = { stopPropagation: () => { } };
            // the sidebar list carries the sub-schema without its fields
            const sub: any = makeSchema({ id: 'sub', iri: '#sub' });
            sub.fields = undefined;
            const refField = makeField({
                name: 'ref', type: '#sub', isRef: true,
                fields: [makeField({ name: 'a' }), makeField({ name: 'b' })],
            });
            const root: any = makeSchema({ id: 'root', iri: '#root', fields: [refField] });
            const component = createComponent({ schemas: [root, sub], selectedSchema: root });
            stubDrillPlumbing(component);
            component.snapshotSchema(sub); // list load: baseline of a schema without fields

            component.enterSubSchema(refField, ev);
            expect(component.drillCurrentFields.length).toBe(2);
            expect(component.hasUnsavedChanges).toBe(false);

            component.deleteDrillField(component.drillCurrentFields[0], ev);
            component.deleteDrillField(component.drillCurrentFields[0], ev);
            expect(component.drillCurrentFields.length).toBe(0);

            expect(component.hasUnsavedChanges).toBe(true);
            component.saveAll();
            expect(component.updated.length).toBe(1);
            expect(component.updated[0].id).toBe('sub');
            expect(component.updated[0].fields.length).toBe(0);
        });

        it('keeps the drilled edit dirty when the list reloads field-less copies after drill-in', () => {
            const ev = { stopPropagation: () => { } };
            const sub: any = makeSchema({ id: 'sub', iri: '#sub' });
            sub.fields = undefined;
            const refField = makeField({
                name: 'ref', type: '#sub', isRef: true,
                fields: [makeField({ name: 'a' }), makeField({ name: 'b' })],
            });
            const root: any = makeSchema({ id: 'root', iri: '#root', fields: [refField] });
            const component = createComponent({ schemas: [root, sub], selectedSchema: root });
            stubDrillPlumbing(component);
            component.snapshotSchema(sub);
            component.enterSubSchema(refField, ev);
            component.deleteDrillField(component.drillCurrentFields[0], ev);

            const fresh: any = makeSchema({ id: 'sub', iri: '#sub' });
            fresh.fields = undefined;
            component.schemas = [root, fresh];
            component.snapshotSchema(fresh); // what loadSchemas does for list items

            component.deleteDrillField(component.drillCurrentFields[0], ev);
            expect(component.drillCurrentFields.length).toBe(0);
            expect(component.hasUnsavedChanges).toBe(true);
        });

        it('keeps removing the last array dependency of a drilled sub-schema detectable after hydration', () => {
            const ev = { stopPropagation: () => { } };
            const sub: any = makeSchema({ id: 'sub', iri: '#sub' });
            sub.fields = undefined;
            sub.document = undefined;
            const refField = makeField({
                name: 'ref', type: '#sub', isRef: true, fields: [makeField({ name: 'a' })],
            });
            const root: any = makeSchema({ id: 'root', iri: '#root', fields: [refField] });
            const component = createComponent({ schemas: [root, sub], selectedSchema: root });
            stubDrillPlumbing(component);
            component.arrayDependencyDataVersion = 0;
            component.getCategory = () => 'policy';
            const link = { field: ['a'], on: ['b'], kind: 'array' };
            component.schemaService.getSchemaWithSubSchemas = () => of({
                schema: {
                    id: 'sub', _id: 'sub', uuid: 'u-sub', status: 'DRAFT', topicId: 'topic-1', name: 'Sub',
                    document: {
                        $id: '#u-sub', title: 'Sub', description: '', type: 'object',
                        $comment: JSON.stringify({ arrayDependencies: [link] }),
                        properties: {
                            a: {
                                title: 'a', description: 'd', readOnly: false, type: 'string',
                                $comment: '{"term":"a","@id":"https://www.schema.org/text","orderPosition":0}'
                            }
                        },
                        required: [], additionalProperties: false, $defs: {}
                    }
                },
                subSchemas: [],
            });

            // the clone baselines at drill-in, then the fetch brings the array dependency
            component.enterSubSchema(refField, ev);
            expect(sub.arrayDependencies.length).toBe(1);
            expect(component.hasUnsavedChanges).toBe(false);

            sub.arrayDependencies = [];
            component.markDirty();

            expect(component.hasUnsavedChanges).toBe(true);
        });

        describe('a drilled sub-schema seeded from the parent clone', () => {
            const text = (extra: object = {}): string =>
                JSON.stringify({ '@id': 'https://www.schema.org/text', ...extra });
            const property = (name: string, extra: object): any =>
                ({ title: name, description: name, readOnly: false, type: 'string', $comment: text({ term: name, ...extra }) });

            const setup = (withCondition: boolean = true) => {
                const sub: any = makeSchema({ id: 'sub', iri: '#sub' });
                sub.fields = undefined;
                sub.document = undefined;
                const refField = makeField({
                    name: 'ref', type: '#sub', isRef: true,
                    fields: [makeField({ name: 'field_2' }), makeField({ name: 'field_3', conditionUserOrdered: true })],
                });
                const root: any = makeSchema({ id: 'root', iri: '#root', fields: [refField] });
                const component = createComponent({ schemas: [root, sub], selectedSchema: root });
                stubDrillPlumbing(component);
                component.arrayDependencyDataVersion = 0;
                component.getCategory = () => 'policy';
                const response = new Subject<any>();
                component.schemaService.getSchemaWithSubSchemas = () => response;
                const document: any = {
                    $id: '#u-sub', title: 'Sub', description: '', type: 'object',
                    properties: {
                        field_2: property('field_2', { orderPosition: 0 }),
                        field_3: property('field_3', { orderPosition: 1, conditionUserOrdered: true }),
                    },
                    required: ['field_2'], additionalProperties: false, $defs: {}
                };
                if (withCondition) {
                    document.allOf = [{
                        if: { properties: { field_2: { const: '1' } }, required: ['field_2'] },
                        then: {
                            properties: {
                                field_3: property('field_3', { orderPosition: 0, conditionUserOrdered: true, conditionRequired: true }),
                            },
                        },
                        else: { properties: { field_3: false } },
                    }];
                }
                const loaded = {
                    schema: { id: 'sub', _id: 'sub', uuid: 'u-sub', status: 'DRAFT', topicId: 'topic-1', name: 'Sub', document },
                    subSchemas: [],
                };
                const enter = () => component.enterSubSchema(refField, { stopPropagation: () => { } } as any);
                const finish = () => { response.next(loaded); response.complete(); };
                return { component, sub, enter, finish };
            };

            it('brings the conditions and the required flag of its conditional fields', () => {
                const { component, sub, enter, finish } = setup();
                enter();
                finish();

                expect(sub.conditions.length).toBe(1);
                expect(component.drillCurrentFields.find((field: any) => field.name === 'field_3')?.required).toBe(true);
                expect(component.hasUnsavedChanges).toBe(false);
            });

            it('keeps the seeded fields when the loaded schema has no conditions', () => {
                const { component, sub, enter, finish } = setup(false);
                enter();
                const seeded = sub.fields;
                finish();

                expect(sub.fields).toBe(seeded);
                expect(component.drillCurrentFields).toBe(seeded);
                expect(component.hasUnsavedChanges).toBe(false);
            });

            it('does not overwrite a schema that was edited before the load finished', () => {
                const { component, sub, enter, finish } = setup();
                enter();
                const seeded = sub.fields;
                component.dirtySchemaIds.add('sub');
                finish();

                expect(sub.fields).toBe(seeded);
                expect(sub.conditions.length).toBe(0);
            });

            it('points the selected field at the field of the loaded list', () => {
                const { component, sub, enter, finish } = setup();
                enter();
                component.selectedField = sub.fields.find((field: any) => field.name === 'field_3');
                finish();

                expect(component.selectedField).toBe(sub.fields.find((field: any) => field.name === 'field_3'));
                expect(component.selectedField?.required).toBe(true);
            });

            it('clears a selected field that the loaded schema no longer has', () => {
                const { component, sub, enter, finish } = setup();
                enter();
                sub.fields.push({ ...sub.fields[0], name: 'only_in_clone' });
                component.selectedField = sub.fields[sub.fields.length - 1];
                finish();

                expect(component.selectedField).toBeNull();
            });
        });

        it('drops the sub-schema key when the search does not return it', () => {
            const root: any = makeSchema({ id: 'root', iri: '#root', fields: [makeField()] });
            const sub: any = makeSchema({ id: 'sub', iri: '#sub', fields: [makeField({ name: 'f_sub' })] });
            const component = createComponent({ schemas: [root, sub], selectedSchema: root });
            component.drillStack = [{ fieldLabel: 'Sub', fields: sub.fields, schemaIri: '#sub' }];

            component.markDirty();
            component.schemaService.getSchemasByPage = () => of({
                body: [], headers: { get: () => '0' },
            });

            component.schemas = [];
            component.loadSchemas('topic-1');

            expect(component.dirtySchemaIds.has('sub')).toBe(false);
            expect(component.hasUnsavedChanges).toBe(false);
        });
    });

    // Every error path in this component was a silent no-op: the button stayed enabled,
    // the click fired, and a failed backend call produced no toast, dialog or message -
    // indistinguishable from a dead button.
    describe('backend failures are surfaced', () => {
        it('reports a failed export instead of never opening the dialog', () => {
            const schema: any = makeSchema({ id: 'a' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.schemaService.exportInMessage = () => throwError(() => ({ error: { message: 'nope' } }));
            component.dialogService = { open: () => ({ onClose: of(null) }) };

            component.onExport();

            expect(component.toasts.length).toBe(1);
            expect(component.toasts[0].detail).toBe('nope');
            expect(component.toasts[0].action).toBe('Export');
        });

        it('reports a failed deletion preview instead of doing nothing', () => {
            const schema: any = makeSchema({ id: 'a' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.schemaService.getSchemaDeletionPreview = () => throwError(() => ({ error: { message: 'blocked' } }));
            component.dialogService = { open: () => ({ onClose: of(null) }) };

            component.onDeleteSchema(schema);

            expect(component.toasts.length).toBe(1);
            expect(component.toasts[0].detail).toBe('blocked');
        });

        it('reports a rejected save and clears the saving flag', () => {
            const schema: any = makeSchema({ id: 'a', fields: [makeField()] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['a'] });
            component.schemaService.update = () => throwError(() => ({ error: { message: 'rejected' } }));

            component.saveAll();

            expect(component.isSaving).toBe(false);
            expect(component.toasts.length).toBe(1);
            expect(component.toasts[0].action).toBe('Save all');
        });

        it('falls back to a generic detail when the error carries no message', () => {
            const schema: any = makeSchema({ id: 'a' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.schemaService.exportInMessage = () => throwError(() => ({}));
            component.dialogService = { open: () => ({ onClose: of(null) }) };

            component.onExport();

            expect(component.toasts[0].detail).toBe('Unknown error');
        });
    });

    // Dirty tracking was add-only: markDirty() added the schema id and nothing ever
    // removed it, so once touched a schema stayed dirty until saved even if the user
    // undid the change.
    describe('reverting an edit clears the dirty flag', () => {

        function withBaseline() {
            const field = makeField({ name: 'f1', title: 'Original' });
            const schema: any = makeSchema({ id: 'a', fields: [field] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.snapshotSchema(schema);
            return { component, schema, field };
        }

        it('marks dirty on edit and clean again on revert', () => {
            const { component, field } = withBaseline();

            field.title = 'Changed';
            component.markDirty();
            expect(component.dirtySchemaIds.has('a')).toBe(true);
            expect(component.hasUnsavedChanges).toBe(true);

            field.title = 'Original';
            component.markDirty();
            expect(component.dirtySchemaIds.has('a')).toBe(false);
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('notices an added and then removed field', () => {
            const { component, schema } = withBaseline();

            schema.fields.push(makeField({ name: 'f2' }));
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);

            schema.fields.pop();
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('notices an added and then removed condition', () => {
            const { component, schema } = withBaseline();

            schema.conditions.push({
                ifCondition: { field: { name: 'f1' }, fieldValue: 'x' },
                thenFields: [makeField({ name: 'then_1' })],
                elseFields: [],
            });
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);

            schema.conditions.pop();
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('stays dirty when only part of the edit is reverted', () => {
            const { component, schema, field } = withBaseline();

            field.title = 'Changed';
            schema.fields.push(makeField({ name: 'f2' }));
            component.markDirty();

            field.title = 'Original';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);
        });

        // A false clean would hide Save all and silently discard the user's work, so
        // anything the signature cannot model has to leave the schema dirty.
        it('stays dirty when there is no saved baseline', () => {
            const field = makeField({ name: 'f1' });
            const schema: any = makeSchema({ id: 'a', fields: [field] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });

            component.markDirty();
            expect(component.dirtySchemaIds.has('a')).toBe(true);
            component.markDirty();
            expect(component.dirtySchemaIds.has('a')).toBe(true);
        });

        it('stays dirty when the field tree is cyclic', () => {
            const field = makeField({ name: 'f1' });
            const schema: any = makeSchema({ id: 'a', fields: [field] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.snapshotSchema(schema);

            field.fields = [field];
            component.markDirty();
            expect(component.dirtySchemaIds.has('a')).toBe(true);

            component.markDirty();
            expect(component.dirtySchemaIds.has('a')).toBe(true);
        });

        it('a never-saved schema is always dirty', () => {
            const schema: any = makeSchema({ uuid: 'u-new' });
            schema.id = undefined;
            schema._id = undefined;
            const component = createComponent({
                schemas: [schema], selectedSchema: schema, newKeys: ['new:u-new'],
            });

            component.markDirty();
            expect(component.dirtySchemaIds.has('new:u-new')).toBe(true);
        });

        it('a successful save becomes the new baseline', () => {
            const { component, field } = withBaseline();

            field.title = 'Changed';
            component.markDirty();
            component.saveAll();
            expect(component.hasUnsavedChanges).toBe(false);

            field.title = 'Original';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);
        });
    });

    describe('pruneDirtySchemaIds', () => {

        it('keeps a dirty key whose schema is still in the reloaded list', () => {
            const a = makeSchema({ id: 'a' });
            const component = createComponent({ schemas: [a], dirtyIds: ['a'] });

            component.pruneDirtySchemaIds();

            expect(Array.from(component.dirtySchemaIds)).toEqual(['a']);
            expect(component.hasUnsavedChanges).toBe(true);
        });

        it('drops a dirty key whose schema is gone from the reloaded list', () => {
            const b = makeSchema({ id: 'b' });
            const component = createComponent({ schemas: [b], dirtyIds: ['a'] });

            component.pruneDirtySchemaIds();

            expect(component.dirtySchemaIds.size).toBe(0);
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('keeps the open schema key even when the reloaded list does not contain it', () => {
            const a = makeSchema({ id: 'a' });
            const b = makeSchema({ id: 'b' });
            const component = createComponent({ schemas: [b], selectedSchema: a, dirtyIds: ['a'] });

            component.pruneDirtySchemaIds();

            expect(Array.from(component.dirtySchemaIds)).toEqual(['a']);
        });

        it('keeps a new-schema key for the open unsaved schema, with its newSchemaKeys entry', () => {
            const fresh = makeSchema({ id: undefined, uuid: 'u-new' });
            fresh.id = undefined;
            fresh._id = undefined;
            const component = createComponent({
                schemas: [],
                selectedSchema: fresh,
                dirtyIds: ['new:u-new'],
                newKeys: ['new:u-new'],
            });

            component.pruneDirtySchemaIds();

            expect(component.dirtySchemaIds.has('new:u-new')).toBe(true);
            expect(component.newSchemaKeys.has('new:u-new')).toBe(true);
        });

        it('drops a new-schema key that is in neither the list nor the open slot', () => {
            const component = createComponent({
                schemas: [],
                selectedSchema: null,
                dirtyIds: ['new:u-gone'],
                newKeys: ['new:u-gone'],
            });

            component.pruneDirtySchemaIds();

            expect(component.dirtySchemaIds.size).toBe(0);
            expect(component.newSchemaKeys.size).toBe(0);
        });

        it('removes nothing when every dirty key is still reachable', () => {
            const a = makeSchema({ id: 'a' });
            const b = makeSchema({ id: 'b' });
            const component = createComponent({ schemas: [a, b], dirtyIds: ['a', 'b'] });

            component.pruneDirtySchemaIds();

            expect(Array.from(component.dirtySchemaIds).sort()).toEqual(['a', 'b']);
        });

        it('returns early and touches nothing when there is nothing to prune', () => {
            const component = createComponent({ schemas: [], dirtyIds: [] });

            component.pruneDirtySchemaIds();

            expect(component.dirtySchemaIds.size).toBe(0);
            expect(component.savedSignatures.size).toBe(0);
        });

        it('drops the saved baseline of a schema that is gone from the list', () => {
            const a = makeSchema({ id: 'a' });
            const component = createComponent({ schemas: [a] });
            component.snapshotSchema(a);
            component.snapshotSchema(makeSchema({ id: 'gone' }));
            expect(component.savedSignatures.size).toBe(2);

            component.pruneDirtySchemaIds();

            expect(Array.from(component.savedSignatures.keys())).toEqual(['a']);
        });

        it('keeps the baseline of the open schema even when the list does not contain it', () => {
            const open = makeSchema({ id: 'open' });
            const component = createComponent({ schemas: [], selectedSchema: open });
            component.snapshotSchema(open);

            component.pruneDirtySchemaIds();

            expect(component.savedSignatures.has('open')).toBe(true);
        });

        it('still prunes baselines when no key is dirty', () => {
            // The guard used to key off dirtySchemaIds alone, so a baseline could
            // outlive every dirty mark and never be reached.
            const component = createComponent({ schemas: [], dirtyIds: [] });
            component.snapshotSchema(makeSchema({ id: 'gone' }));
            expect(component.savedSignatures.size).toBe(1);

            component.pruneDirtySchemaIds();

            expect(component.savedSignatures.size).toBe(0);
        });
    });

    describe('the signature covers everything the editor can change', () => {

        function withBaseline(schema: any) {
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.snapshotSchema(schema);
            return component;
        }

        // Each of these is editable in the UI but was absent from the old allow-list,
        // so an edit touching only it hashed to the same signature and was discarded.
        [
            ['hidden', true],
            ['isUpdatable', true],
            ['textBold', true],
            ['textItalic', true],
            ['textColor', '#ff0000'],
            ['default', 'a default'],
            ['suggest', 'a suggestion'],
            ['examples', ['an example']],
        ].forEach(([prop, value]: any) => {
            it(`notices a change to ${prop}`, () => {
                const field = makeField({ name: 'f1' });
                const schema = makeSchema({ id: 'a', fields: [field] });
                const component = withBaseline(schema);

                const before = field[prop];
                field[prop] = value;
                component.markDirty();
                expect(component.hasUnsavedChanges).toBe(true);

                field[prop] = before;
                component.markDirty();
                expect(component.hasUnsavedChanges).toBe(false);
            });
        });

        it('notices an edit to a predicate inside an AND condition', () => {
            // ifCondition is { AND: [...] } here, so it has no .field / .fieldValue of
            // its own - reading those two returned undefined for every predicate.
            const target = makeField({ name: 'target' });
            const schema = makeSchema({ id: 'a', fields: [makeField({ name: 'f1' })] });
            schema.conditions = [{
                    ifCondition: { AND: [{ field: { name: 'f1' }, fieldValue: 'yes' }] },
                    thenFields: [target],
                    elseFields: [],
                }];
            const component = withBaseline(schema);

            schema.conditions[0].ifCondition.AND[0].fieldValue = 'no';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);

            schema.conditions[0].ifCondition.AND[0].fieldValue = 'yes';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('notices a predicate added to an OR condition', () => {
            const schema = makeSchema({ id: 'a', fields: [makeField({ name: 'f1' })] });
            schema.conditions = [{
                    ifCondition: { OR: [{ field: { name: 'f1' }, fieldValue: 'yes' }] },
                    thenFields: [],
                    elseFields: [],
                }];
            const component = withBaseline(schema);

            schema.conditions[0].ifCondition.OR.push({ field: { name: 'f2' }, fieldValue: 'x' });
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);

            schema.conditions[0].ifCondition.OR.pop();
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('notices an edit to a then-field of a condition', () => {
            const target = makeField({ name: 'target', title: 'Original' });
            const schema = makeSchema({ id: 'a', fields: [makeField({ name: 'f1' })] });
            schema.conditions = [{
                    ifCondition: { field: { name: 'f1' }, fieldValue: 'yes' },
                    thenFields: [target],
                    elseFields: [],
                }];
            const component = withBaseline(schema);

            target.title = 'Changed';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);

            target.title = 'Original';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('notices an array dependency being added and removed', () => {
            const schema = makeSchema({ id: 'a', fields: [makeField({ name: 'f1' })] });
            schema.arrayDependencies = [];
            const component = withBaseline(schema);

            schema.arrayDependencies.push({ field: ['a'], on: ['b'], kind: 'array' });
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);

            schema.arrayDependencies.pop();
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('signs a tree that reaches the same sub-schema object twice', () => {
            // Two ref fields pointing at one sub-schema IRI share their field objects.
            // A single set for the whole traversal calls the second visit a cycle, so
            // the signature came back null and the schema stayed dirty forever.
            const shared = makeField({ name: 'shared', title: 'Original' });
            const left = makeField({ name: 'left', isRef: true, fields: [shared] });
            const right = makeField({ name: 'right', isRef: true, fields: [shared] });
            const schema = makeSchema({ id: 'a', fields: [left, right] });
            const component = withBaseline(schema);

            expect(component.savedSignatures.get('a')).toBeDefined();

            shared.title = 'Changed';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);

            shared.title = 'Original';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('treats a property cleared back to undefined as absent', () => {
            // JSON.stringify drops undefined-valued keys, so the two states save
            // identically; the signature has to agree or the flag can never clear.
            const bare = makeSchema({ id: 'a', fields: [makeField({ name: 'f1' })] });
            const withUndefined = makeSchema({ id: 'a', fields: [makeField({ name: 'f1' })] });
            withUndefined.fields[0].hidden = undefined;
            const component = createComponent({ schemas: [bare] });

            expect(component.schemaSignature(withUndefined)).toBe(component.schemaSignature(bare));
        });

        it('still refuses to sign a genuine cycle', () => {
            const field = makeField({ name: 'f1' });
            field.fields = [field];
            const schema = makeSchema({ id: 'a', fields: [field] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });

            expect(component.schemaSignature(schema)).toBeNull();
        });

        it('signs a deeply nested field tree', () => {
            // The walk descends every object and array level, so a field one level
            // deeper costs two of the depth budget. A realistic tree must still sign:
            // a throw means "cannot prove clean", which latches Unsaved changes.
            const root = makeField({ name: 'level_0' });
            let cursor = root;
            for (let i = 1; i <= 8; i++) {
                const child = makeField({ name: `level_${i}` });
                cursor.fields = [child];
                cursor = child;
            }
            const schema = makeSchema({ id: 'a', fields: [root] });
            const component = withBaseline(schema);

            expect(component.savedSignatures.get('a')).toBeDefined();

            cursor.title = 'Changed';
            component.markDirty();
            expect(component.hasUnsavedChanges).toBe(true);
        });
    });

    describe('a failed sidebar list load', () => {

        function failingComponent(state: any = {}): any {
            const component = createComponent(state);
            component.schemaService.getSchemasByPage = () => throwError(() => new Error('boom'));
            return component;
        }

        it('drops the dirty key of a schema that was only in the list', () => {
            const a = makeSchema({ id: 'a' });
            const component = failingComponent({ schemas: [a], dirtyIds: ['a'] });

            component.loadSchemas('topic-1');

            expect(component.schemas).toEqual([]);
            expect(component.dirtySchemaIds.size).toBe(0);
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('keeps the open schema key, and saveAll still sends it', () => {
            const a = makeSchema({ id: 'a', fields: [makeField()] });
            const component = failingComponent({ schemas: [a], selectedSchema: a, dirtyIds: ['a'] });

            component.loadSchemas('topic-1');

            expect(component.dirtySchemaIds.has('a')).toBe(true);
            component.saveAll();
            expect(component.updated.length).toBe(1);
        });

        it('keeps a new-schema key for the open unsaved schema', () => {
            const fresh = makeSchema({ uuid: 'u-new', fields: [makeField()] });
            fresh.id = undefined;
            fresh._id = undefined;
            const component = failingComponent({
                schemas: [fresh], selectedSchema: fresh,
                dirtyIds: ['new:u-new'], newKeys: ['new:u-new'],
            });

            component.loadSchemas('topic-1');

            expect(component.dirtySchemaIds.has('new:u-new')).toBe(true);
            expect(component.newSchemaKeys.has('new:u-new')).toBe(true);
        });

        it('leaves the list and the dirty keys alone when an append fails', () => {
            const a = makeSchema({ id: 'a' });
            const b = makeSchema({ id: 'b' });
            const component = failingComponent({ schemas: [a, b], dirtyIds: ['a', 'b'] });

            component.loadSchemas('topic-1', true);

            expect(component.schemas.length).toBe(2);
            expect(component.dirtySchemaIds.size).toBe(2);
            expect(component.schemasLoadingMore).toBe(false);
        });

        it('clears the loading flag on a failed full load', () => {
            const component = failingComponent({ schemas: [], dirtyIds: [] });

            component.loadSchemas('topic-1');

            expect(component.schemasLoading).toBe(false);
        });

        it('clears the next-page flag when a full load replaces a running page load', () => {
            const component = createComponent({ schemas: [], dirtyIds: [] });
            component.schemaService.getSchemasByPage = () => new Subject<any>();

            component.loadSchemas('topic-1', true);
            expect(component.schemasLoadingMore).toBe(true);

            component.loadSchemas('topic-1');

            expect(component.schemasLoadingMore).toBe(false);
            expect(component.schemasLoading).toBe(true);
        });
    });

    describe('comparators of conditions on repeatable lists', () => {

        function createListsComponent(comparator: string, linked: boolean): any {
            const answer = makeField({ name: 'answer' });
            const value = makeField({ name: 'value' });
            const list = (name: string, field: any) => ({
                schema: makeSchema({ id: `${name}-entry`, fields: [field] }),
                field: makeField({ name, type: `#${name}-entry`, isRef: true, isArray: true }),
            });
            const lists = [list('groups', makeField({ name: 'title' })), list('answers', answer), list('params', value)];
            const report = makeSchema({ id: 'report', fields: lists.map((item) => item.field) });
            const link = (target: string) => ({ on: ['groups'], field: [target], kind: 'array' });
            report.arrayDependencies = linked ? [link('answers'), link('params')] : [];
            report.conditions = [{
                ifCondition: { field: answer, fieldValue: 'Yes', fieldPath: ['answers', 'answer'], comparator },
                thenFields: [],
                elseFields: [],
                thenTargets: [{ field: value, fieldPath: ['params', 'value'] }],
            }];
            return createComponent({
                schemas: [report, ...lists.map((item) => item.schema)], selectedSchema: report, dirtyIds: ['report'],
            });
        }

        it('are dropped on save when the lists are linked', () => {
            for (const comparator of ['contains', 'equals']) {
                const component = createListsComponent(comparator, true);
                component.saveAll();
                expect(component.updated.length).toBe(1);
                expect(component.updated[0].conditions[0].ifCondition.comparator).toBeUndefined();
            }
        });

        it('are kept on save when the lists are not linked', () => {
            for (const comparator of ['contains', 'equals']) {
                const component = createListsComponent(comparator, false);
                component.saveAll();
                expect(component.updated[0].conditions[0].ifCondition.comparator).toBe(comparator);
            }
        });

        it('are kept while the documents are only validated', () => {
            const component = createListsComponent('contains', true);
            component.buildSaveDocuments(component.schemas, false);
            expect(component.selectedSchema.conditions[0].ifCondition.comparator).toBe('contains');
        });

        it('tell the IF editor whether a row reads linked lists', () => {
            for (const linked of [true, false]) {
                const component = createListsComponent('contains', linked);
                component._arrayContexts = new WeakMap();
                const condition = component.selectedSchema.conditions[0];
                expect(component.arrayContextFor(condition)(condition.ifCondition)).toEqual({ crossesArray: true, linked });
            }
        });
    });

    describe('saveAll resolving a new unsaved schema', () => {

        function newSchemaComponent(state: any): any {
            const fresh = makeSchema({ uuid: 'u-new', fields: [makeField()] });
            fresh.id = undefined;
            fresh._id = undefined;
            const component = createComponent({
                schemas: state.inList ? [fresh] : [],
                selectedSchema: state.open ? fresh : null,
                dirtyIds: ['new:u-new'],
                newKeys: ['new:u-new'],
            });
            return component;
        }

        it('creates it from the open schema when the list is empty', () => {
            const component = newSchemaComponent({ open: true, inList: false });

            component.saveAll();

            expect(component.created.length).toBe(1);
            expect(component.created[0].uuid).toBe('u-new');
        });

        it('still creates it from the list when it is not the open schema', () => {
            const component = newSchemaComponent({ open: false, inList: true });

            component.saveAll();

            expect(component.created.length).toBe(1);
        });

        it('sends nothing when it is in neither place', () => {
            const component = newSchemaComponent({ open: false, inList: false });

            component.saveAll();

            expect(component.created.length).toBe(0);
            expect(component.updated.length).toBe(0);
        });

        it('creates and updates in the same run when both are dirty', () => {
            const saved = makeSchema({ id: 'a', fields: [makeField()] });
            const fresh = makeSchema({ uuid: 'u-new', fields: [makeField()] });
            fresh.id = undefined;
            fresh._id = undefined;
            const component = createComponent({
                schemas: [saved],
                selectedSchema: fresh,
                dirtyIds: ['a', 'new:u-new'],
                newKeys: ['new:u-new'],
            });

            component.saveAll();

            expect(component.created.length).toBe(1);
            expect(component.updated.length).toBe(1);
        });

        it('does not confuse the open saved schema with a new-schema key', () => {
            const saved = makeSchema({ id: 'a', uuid: 'u-new', fields: [makeField()] });
            const component = createComponent({
                schemas: [saved],
                selectedSchema: saved,
                dirtyIds: ['a'],
            });

            component.saveAll();

            expect(component.created.length).toBe(0);
            expect(component.updated.length).toBe(1);
        });
    });

    describe('save invariant: after any list change, an enabled Save all always sends something', () => {

        function saveButtonEnabled(component: any): boolean {
            return !(component.isTemplateReadonly
                || !component.hasUnsavedChanges
                || component.isSaving
                || (!component.isTemplateConfigMode && component.currentSchemaErrorCount > 0));
        }

        function sentCount(component: any): number {
            return component.created.length + component.updated.length + component.templateSaves.length;
        }

        const validField = () => makeField({ name: 'field_1', title: 'Field', description: 'A field' });
        const brokenField = () => makeField({ name: '', title: '', description: '' });

        const states: {
            name: string;
            build: () => any;
            pending?: string;
        }[] = [
            {
                name: 'nothing dirty',
                build: () => createComponent({ schemas: [makeSchema({ id: 'a' })] }),
            },
            {
                name: 'dirty schema is the open one',
                build: () => {
                    const a = makeSchema({ id: 'a', fields: [validField()] });
                    return createComponent({ schemas: [a], selectedSchema: a, dirtyIds: ['a'] });
                },
            },
            {
                name: 'dirty schema is in the list but not open',
                build: () => {
                    const a = makeSchema({ id: 'a', fields: [validField()] });
                    const b = makeSchema({ id: 'b', fields: [validField()] });
                    return createComponent({ schemas: [a, b], selectedSchema: b, dirtyIds: ['a'] });
                },
            },
            {
                name: 'dirty schema is neither open nor in the list',
                build: () => {
                    const b = makeSchema({ id: 'b', fields: [validField()] });
                    return createComponent({ schemas: [b], selectedSchema: b, dirtyIds: ['a'] });
                },
            },
            {
                name: 'one dirty schema resolvable, one not',
                build: () => {
                    const a = makeSchema({ id: 'a', fields: [validField()] });
                    return createComponent({ schemas: [a], selectedSchema: a, dirtyIds: ['a', 'gone'] });
                },
            },
            {
                name: 'empty list, nothing open',
                build: () => createComponent({ schemas: [], selectedSchema: null, dirtyIds: ['a'] }),
            },
            {
                name: 'new unsaved schema, open, present in the list',
                build: () => {
                    const fresh = makeSchema({ uuid: 'u-new', fields: [validField()] });
                    fresh.id = undefined;
                    fresh._id = undefined;
                    return createComponent({
                        schemas: [fresh], selectedSchema: fresh,
                        dirtyIds: ['new:u-new'], newKeys: ['new:u-new'],
                    });
                },
            },
            {
                name: 'new unsaved schema, open, list emptied by a search',
                build: () => {
                    const fresh = makeSchema({ uuid: 'u-new', fields: [validField()] });
                    fresh.id = undefined;
                    fresh._id = undefined;
                    return createComponent({
                        schemas: [], selectedSchema: fresh,
                        dirtyIds: ['new:u-new'], newKeys: ['new:u-new'],
                    });
                },
            },
            {
                name: 'save already in flight',
                build: () => {
                    const a = makeSchema({ id: 'a', fields: [validField()] });
                    return createComponent({ schemas: [a], selectedSchema: a, dirtyIds: ['a'], isSaving: true });
                },
            },
            {
                name: 'dirty schema has an invalid field',
                build: () => {
                    const a = makeSchema({ id: 'a', fields: [brokenField()] });
                    return createComponent({ schemas: [a], selectedSchema: a, dirtyIds: ['a'] });
                },
            },
            {
                name: 'published template, read only',
                build: () => {
                    const a = makeSchema({ id: 'a', fields: [validField()] });
                    return createComponent({
                        schemas: [a], selectedSchema: a, dirtyIds: ['a'],
                        type: 'template', schemaTemplate: { id: 't1', status: 'PUBLISHED' },
                    });
                },
            },
            {
                name: 'template configuration route, template marked dirty',
                build: () => createComponent({
                    url: '/schema-template-configuration',
                    schemaTemplate: { id: 't1', status: 'DRAFT', config: {} },
                    templateConfigDirty: true,
                }),
            },
        ];

        states.forEach((state) => {
            const title = `${state.name}: if the button is enabled, a click sends at least one request`;
            const runner = state.pending ? it.skip : it;
            runner(title, () => {
                const component = state.build();
                component.pruneDirtySchemaIds();

                if (!saveButtonEnabled(component)) {
                    component.saveAll();
                    expect(sentCount(component)).toBe(0);
                    return;
                }

                component.saveAll();
                expect(sentCount(component), `enabled button sent nothing for state: ${state.name}`)
                    .toBeGreaterThan(0);
            });
        });
    });

    describe('getFieldValueInputType', () => {
        const fieldTypes = [
            { key: 'string', schemaType: 'string' },
            { key: 'number', schemaType: 'number' },
            { key: 'boolean', schemaType: 'boolean' },
            { key: 'date', schemaType: 'string', format: 'date' },
            { key: 'hederaAccount', schemaType: 'string', pattern: '^\\d+\\.\\d+\\.\\d+$', customType: 'hederaAccount' },
            { key: 'richText', schemaType: 'string', customType: 'richText' },
        ];

        function typeOf(field: any): string {
            const component = createComponent();
            component.fieldTypes = fieldTypes;
            return component.getFieldValueInputType(field);
        }

        it('asks for the rich text editor on a rich text field', () => {
            expect(typeOf(makeField({ type: 'string', customType: 'richText' }))).toBe('richText');
        });

        it('keeps a plain string field on a text input', () => {
            expect(typeOf(makeField({ type: 'string' }))).toBe('text');
        });

        it('keeps the other scalar types on their own inputs', () => {
            expect(typeOf(makeField({ type: 'boolean' }))).toBe('boolean');
            expect(typeOf(makeField({ type: 'number' }))).toBe('number');
            expect(typeOf(makeField({ type: 'string', format: 'date' }))).toBe('date');
        });

        it('does not treat another custom type as rich text', () => {
            const account = makeField({
                type: 'string',
                pattern: '^\\d+\\.\\d+\\.\\d+$',
                customType: 'hederaAccount',
            });
            expect(typeOf(account)).not.toBe('richText');
        });

        it('no longer knows a markdown custom type', () => {
            expect(typeOf(makeField({ type: 'string', customType: 'markdown' }))).toBe('text');
        });
    });

    describe('Rich Text preset preview', () => {

        function componentWithRichTextField(): any {
            const component = createComponent();
            component.fieldTypes = [{ key: 'richText', schemaType: 'string', customType: 'richText' }];
            component.selectedField = makeField({ type: 'string', customType: 'richText' });
            return component;
        }

        it('treats a rich text field as the formatted preset field', () => {
            expect(componentWithRichTextField().isFormattedPresetField()).toBe(true);
        });

        it('renders the stored markdown as html', () => {
            const component = componentWithRichTextField();
            expect(component.getPresetPreviewHtml('# Title')).toBe('<h1>Title</h1>');
            expect(component.getPresetPreviewHtml('a **bold** word'))
                .toBe('<p>a <b>bold</b> word</p>');
        });

        it('returns an empty string for a value that is not text', () => {
            const component = componentWithRichTextField();
            expect(component.getPresetPreviewHtml(null)).toBe('');
            expect(component.getPresetPreviewHtml(42)).toBe('');
            expect(component.getPresetPreviewHtml('')).toBe('');
        });

        it('clears a default and a suggested value from the card', () => {
            const component = componentWithRichTextField();
            component.selectedField.default = '# Title';
            component.selectedField.suggest = '# Other';
            component.markDirty = vi.fn();

            component.clearFieldValue('default');
            component.clearFieldValue('suggest');

            expect(component.selectedField.default).toBeNull();
            expect(component.selectedField.suggest).toBeNull();
            expect(component.markDirty).toHaveBeenCalledTimes(2);
        });

        it('clears a test value from the card', () => {
            const component = componentWithRichTextField();
            component.selectedField.examples = ['# Title'];
            component.markDirty = vi.fn();

            component.clearFieldTestValue();

            expect(component.getFieldTestValue()).toBeNull();
            expect(component.markDirty).toHaveBeenCalled();
        });
    });

    describe('table column configuration', () => {

        function tableComponent(fieldOverrides: any = {}): any {
            const field = makeField({ type: 'string', customType: 'table', ...fieldOverrides });
            const schema = makeSchema({ id: 'root', iri: '#root', fields: [field] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.fieldTypes = FIELD_TYPES_UI;
            component.tableColumnKeyUnlocked = new WeakSet<object>();
            component.tableColumnDragIndex = -1;
            component.tableColumnDragOverIndex = -1;
            component.isTableColumnDragActive = false;
            component.selectedField = field;
            return component;
        }

        function typeUi(key: string): any {
            return FIELD_TYPES_UI.find(ft => ft.key === key);
        }

        it('shows the section only for the Table type', () => {
            const component = tableComponent();
            expect(component.selectedFieldIsTable).toBe(true);

            component.selectedField = makeField({ type: 'string', customType: '' });
            expect(component.selectedFieldIsTable).toBe(false);
        });

        it('reads the toggle as off when the field has no declared columns', () => {
            const component = tableComponent();

            expect(component.selectedFieldTableColumnsEnabled).toBe(false);
            expect(component.selectedFieldTableColumns).toEqual([]);
        });

        it('turning the toggle on creates exactly one empty row', () => {
            const component = tableComponent();

            component.toggleTableColumns();

            expect(component.selectedFieldTableColumnsEnabled).toBe(true);
            expect(component.selectedField.tableColumns).toEqual([{ name: '', key: '' }]);
        });

        it('turning the toggle off removes the property entirely', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'year' }] });

            component.toggleTableColumns();

            expect(component.selectedFieldTableColumnsEnabled).toBe(false);
            expect('tableColumns' in component.selectedField).toBe(false);
        });

        it('adds an empty row at the end', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'year' }] });

            component.addTableColumn();

            expect(component.selectedField.tableColumns).toEqual([
                { name: 'Year', key: 'year' },
                { name: '', key: '' },
            ]);
        });

        it('removes a row but refuses to remove the last one', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'Year', key: 'year' }, { name: 'CO2', key: 'co2' }],
            });

            component.removeTableColumn(0);
            expect(component.selectedField.tableColumns).toEqual([{ name: 'CO2', key: 'co2' }]);

            component.removeTableColumn(0);
            expect(component.selectedField.tableColumns).toEqual([{ name: 'CO2', key: 'co2' }]);
        });

        it('reorders rows and refuses to move past either end', () => {
            const component = tableComponent({
                tableColumns: [
                    { name: 'A', key: 'a' },
                    { name: 'B', key: 'b' },
                    { name: 'C', key: 'c' },
                ],
            });

            component.moveTableColumn(2, -1);
            expect(component.selectedField.tableColumns.map((c: any) => c.key)).toEqual(['a', 'c', 'b']);

            component.moveTableColumn(0, -1);
            expect(component.selectedField.tableColumns.map((c: any) => c.key)).toEqual(['a', 'c', 'b']);

            component.moveTableColumn(2, 1);
            expect(component.selectedField.tableColumns.map((c: any) => c.key)).toEqual(['a', 'c', 'b']);
        });

        function armDrag(component: any, from: number, over: number): void {
            component.tableColumnDragIndex = from;
            component.tableColumnDragOverIndex = over;
            component.isTableColumnDragActive = true;
        }

        it('gives a duplicated field its own copy of the columns', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'Year', key: 'year' }, { name: 'CO2', key: 'co2' }],
            });
            const original = component.selectedField;

            component.duplicateField(original, { stopPropagation: () => { } } as any);

            const fields = component.selectedSchema.fields;
            const clone = fields[fields.indexOf(original) + 1];

            expect(clone).toBeDefined();
            expect(clone.tableColumns).toEqual(original.tableColumns);
            expect(clone.tableColumns).not.toBe(original.tableColumns);

            clone.tableColumns[0].name = 'Changed';
            expect(original.tableColumns[0].name).toBe('Year');
        });

        it('refuses to start a drag while there is only one column', () => {
            const component = tableComponent({ tableColumns: [{ name: 'A', key: 'a' }] });
            const event: any = { preventDefault: () => { }, clientX: 0, clientY: 0, currentTarget: null };

            expect(component.selectedFieldTableColumnsDraggable).toBe(false);

            component.onTableColumnMouseDown(event, 0);

            expect(component.tableColumnDragIndex).toBe(-1);
            expect(component.isTableColumnDragActive).toBe(false);
        });

        it('allows a drag once a second column exists', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }],
            });

            expect(component.selectedFieldTableColumnsDraggable).toBe(true);
        });

        it('exposes the dragged column for the floating card', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }],
            });

            expect(component.tableColumnDragged).toBeNull();

            component.tableColumnDragIndex = 1;

            expect(component.tableColumnDragged).toEqual({ name: 'B', key: 'b' });
        });

        it('reorders a row onto the row it was dragged over', () => {
            const component = tableComponent({
                tableColumns: [
                    { name: 'A', key: 'a' },
                    { name: 'B', key: 'b' },
                    { name: 'C', key: 'c' },
                ],
            });

            armDrag(component, 0, 2);
            component.applyTableColumnDrag();

            expect(component.selectedField.tableColumns.map((c: any) => c.key)).toEqual(['b', 'c', 'a']);
        });

        it('reorders upwards as well as downwards', () => {
            const component = tableComponent({
                tableColumns: [
                    { name: 'A', key: 'a' },
                    { name: 'B', key: 'b' },
                    { name: 'C', key: 'c' },
                ],
            });

            armDrag(component, 2, 0);
            component.applyTableColumnDrag();

            expect(component.selectedField.tableColumns.map((c: any) => c.key)).toEqual(['c', 'a', 'b']);
        });

        it('does nothing when the row is dropped on itself', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }],
            });

            armDrag(component, 1, 1);
            component.applyTableColumnDrag();

            expect(component.selectedField.tableColumns.map((c: any) => c.key)).toEqual(['a', 'b']);
        });

        it('does nothing when the pointer never passed the drag threshold', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }],
            });

            component.tableColumnDragIndex = 0;
            component.tableColumnDragOverIndex = 1;
            component.isTableColumnDragActive = false;

            component.applyTableColumnDrag();

            expect(component.selectedField.tableColumns.map((c: any) => c.key)).toEqual(['a', 'b']);
        });

        it('does nothing when the drag ended outside every row', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }],
            });

            armDrag(component, 0, -1);
            component.applyTableColumnDrag();

            expect(component.selectedField.tableColumns.map((c: any) => c.key)).toEqual(['a', 'b']);
        });

        it('clears the drag state and the document styles when the drag ends', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }],
            });
            armDrag(component, 0, 1);

            component.clearTableColumnDrag();

            expect(component.tableColumnDragIndex).toBe(-1);
            expect(component.tableColumnDragOverIndex).toBe(-1);
            expect(component.isTableColumnDragActive).toBe(false);
            expect(document.body.style.userSelect).toBe('');
            expect(document.body.style.cursor).toBe('');
        });

        it('writes a typed value into the right row and field', () => {
            const component = tableComponent({
                tableColumns: [{ name: '', key: '' }, { name: '', key: '' }],
            });

            component.setTableColumnValue(1, 'name', 'Site');

            expect(component.selectedField.tableColumns[0]).toEqual({ name: '', key: '' });
            expect(component.selectedField.tableColumns[1].name).toBe('Site');
        });

        it('derives the key from the name while the key is locked', () => {
            const component = tableComponent({ tableColumns: [{ name: '', key: '' }] });

            component.setTableColumnValue(0, 'name', 'CO2 (tonnes)');

            expect(component.selectedField.tableColumns[0])
                .toEqual({ name: 'CO2 (tonnes)', key: 'co2_tonnes' });
        });

        it('keeps the derived key in step with later edits to the name', () => {
            const component = tableComponent({ tableColumns: [{ name: '', key: '' }] });

            component.setTableColumnValue(0, 'name', 'Year');
            expect(component.selectedField.tableColumns[0].key).toBe('year');

            component.setTableColumnValue(0, 'name', 'Reporting Year');
            expect(component.selectedField.tableColumns[0].key).toBe('reporting_year');
        });

        it('leaves the key empty when the name produces no usable slug', () => {
            const component = tableComponent({ tableColumns: [{ name: '', key: '' }] });

            component.setTableColumnValue(0, 'name', 'Год');

            expect(component.selectedField.tableColumns[0].key).toBe('');
        });

        it('reports the key as locked while it matches the name', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'year' }] });
            const column = component.selectedField.tableColumns[0];

            expect(component.isTableColumnKeyUnlocked(column)).toBe(false);
        });

        it('stops deriving the key once it has been unlocked', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'year' }] });
            const column = component.selectedField.tableColumns[0];

            component.toggleTableColumnKeyLock(0);
            expect(component.isTableColumnKeyUnlocked(column)).toBe(true);

            component.setTableColumnValue(0, 'key', 'yr');
            component.setTableColumnValue(0, 'name', 'Reporting Year');

            expect(column.key).toBe('yr');
            expect(column.name).toBe('Reporting Year');
        });

        it('locking again rebuilds the key from the current name', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'year' }] });
            const column = component.selectedField.tableColumns[0];

            component.toggleTableColumnKeyLock(0);
            component.setTableColumnValue(0, 'key', 'yr');
            component.setTableColumnValue(0, 'name', 'Reporting Year');
            expect(column.key).toBe('yr');

            component.toggleTableColumnKeyLock(0);

            expect(component.isTableColumnKeyUnlocked(column)).toBe(false);
            expect(column.key).toBe('reporting_year');
        });

        it('follows the name again after it has been locked back', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'year' }] });
            const column = component.selectedField.tableColumns[0];

            component.toggleTableColumnKeyLock(0);
            component.setTableColumnValue(0, 'key', 'yr');
            component.toggleTableColumnKeyLock(0);

            component.setTableColumnValue(0, 'name', 'Site Code');

            expect(column.key).toBe('site_code');
        });

        it('treats a stored key that differs from its name as already unlocked', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'yr' }] });
            const column = component.selectedField.tableColumns[0];

            expect(component.isTableColumnKeyUnlocked(column)).toBe(true);

            component.setTableColumnValue(0, 'name', 'Reporting Year');

            expect(column.key).toBe('yr');
        });

        it('keeps the unlocked key with its own row after a reorder', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'A', key: 'a' }, { name: 'B', key: 'b' }],
            });
            component.toggleTableColumnKeyLock(1);

            component.moveTableColumn(1, -1);

            const moved = component.selectedField.tableColumns[0];
            expect(moved.name).toBe('B');
            expect(component.isTableColumnKeyUnlocked(moved)).toBe(true);
        });

        it('seeds one row when the type becomes Table', () => {
            const component = tableComponent({ customType: '' });

            component.changeFieldType(typeUi('table'));

            expect(component.selectedField.tableColumns).toEqual([{ name: '', key: '' }]);
        });

        it('drops the columns when the type stops being Table', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'year' }] });

            component.changeFieldType(typeUi('string'));

            expect('tableColumns' in component.selectedField).toBe(false);
        });

        it('reports nothing while the toggle is off', () => {
            const component = tableComponent();
            const field = component.selectedField;

            const errors = component.getFieldErrors(field, [field]);

            expect(errors.some((e: string) => e.toLowerCase().includes('column'))).toBe(false);
        });

        it('reports an empty display name', () => {
            const component = tableComponent({ tableColumns: [{ name: '  ', key: 'year' }] });
            const field = component.selectedField;

            expect(component.getFieldErrors(field, [field]))
                .toContain('Every column needs a display name');
        });

        it('reports an empty key', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: '' }] });
            const field = component.selectedField;

            expect(component.getFieldErrors(field, [field]))
                .toContain('Every column needs a key');
        });

        it('reports a key with a space, once the keys are filled', () => {
            const component = tableComponent({ tableColumns: [{ name: 'Year', key: 'the year' }] });
            const field = component.selectedField;

            expect(component.getFieldErrors(field, [field]))
                .toContain('Column key must not contain spaces');
        });

        it('reports duplicate keys inside the same field', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'Year', key: 'year' }, { name: 'Year again', key: 'year' }],
            });
            const field = component.selectedField;

            expect(component.getFieldErrors(field, [field]))
                .toContain('Column keys must be unique within the field');
        });

        it('reports an empty column list while the toggle is on', () => {
            const component = tableComponent({ tableColumns: [] });
            const field = component.selectedField;

            expect(component.getFieldErrors(field, [field]))
                .toContain('Table must have at least one column');
        });

        it('accepts a fully filled, unique column list', () => {
            const component = tableComponent({
                tableColumns: [{ name: 'Year', key: 'year' }, { name: 'CO2', key: 'co2_tonnes' }],
            });
            const field = component.selectedField;

            const errors = component.getFieldErrors(field, [field]);

            expect(errors.some((e: string) => e.toLowerCase().includes('column'))).toBe(false);
        });
    });

    describe('IWA property suggestion invalidation', () => {

        function suggestion(fieldName: string): any {
            return { fieldName, candidates: [{ title: `${fieldName}-prop`, confidence: 0.9 }] };
        }

        function suggestionComponent(): any {
            const fieldA = makeField({ name: 'fieldA', type: 'string' });
            const fieldB = makeField({ name: 'fieldB', type: 'string' });
            const schema = makeSchema({ id: 'root', iri: '#root', fields: [fieldA, fieldB] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.fieldTypes = FIELD_TYPES_UI;
            component.selectedField = fieldA;
            component.suggestionResults = [suggestion('fieldA'), suggestion('fieldB')];
            component.suggestionsCacheByContextKey.set('root', {
                results: component.suggestionResults,
                available: true,
            });
            return component;
        }

        function names(results: any[]): string[] {
            return results.map((r) => r.fieldName);
        }

        it('drops the selected field suggestion when its type changes', () => {
            const component = suggestionComponent();

            component.changeFieldType(FIELD_TYPES_UI.find(ft => ft.key === 'number'));

            expect(names(component.suggestionResults)).toEqual(['fieldB']);
        });

        it('drops only the selected field suggestion when its name or description is edited', () => {
            const component = suggestionComponent();

            component.invalidateSelectedFieldSuggestion();

            expect(names(component.suggestionResults)).toEqual(['fieldB']);
            expect(component.rightPanelSuggestion).toBeNull();
        });

        it('updates the cached results so returning to the schema does not bring it back', () => {
            const component = suggestionComponent();

            component.invalidateSelectedFieldSuggestion();

            expect(names(component.suggestionsCacheByContextKey.get('root').results)).toEqual(['fieldB']);
        });

        it('leaves results and cache untouched when the field has no suggestion', () => {
            const component = suggestionComponent();
            component.selectedField = makeField({ name: 'fieldC' });
            const cached = component.suggestionsCacheByContextKey.get('root');

            component.invalidateSelectedFieldSuggestion();

            expect(names(component.suggestionResults)).toEqual(['fieldA', 'fieldB']);
            expect(component.suggestionsCacheByContextKey.get('root')).toBe(cached);
        });

        it('does nothing when no field is selected', () => {
            const component = suggestionComponent();
            component.selectedField = null;

            component.invalidateSelectedFieldSuggestion();
            component.changeFieldType(FIELD_TYPES_UI.find(ft => ft.key === 'number'));

            expect(names(component.suggestionResults)).toEqual(['fieldA', 'fieldB']);
        });
    });

    describe('editing a saved repeatable field link', () => {

        function arrayField(name: string, itemFields: string[] = ['a', 'b']): any {
            return {
                name,
                title: name,
                description: name,
                type: `#${name}`,
                isRef: true,
                isArray: true,
                readOnly: false,
                fields: itemFields.map((item) => ({
                    name: item,
                    title: item,
                    description: item,
                    type: 'string',
                    isRef: false,
                    isArray: false,
                    readOnly: false,
                })),
            };
        }

        function link(on: string, field: string, extra: any = {}): any {
            return { on: on.split('.'), field: field.split('.'), kind: 'array', ...extra };
        }

        function createLinkComponent(links: any[], arrays: string[] = ['one', 'two', 'three']): any {
            const schema = makeSchema({ id: 'a', fields: arrays.map((name) => arrayField(name)) });
            schema.arrayDependencies = links;
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.resolveRefSchema = () => undefined;
            component.editingArrayDependency = null;
            component.newArrayDependencyOn = null;
            component.newArrayDependencyField = null;
            component.newArrayDependencyTitle = null;
            component.newArrayDependencyMappingSource = null;
            component.newArrayDependencyMappingTarget = null;
            component.newArrayDependencyValueMappings = [];
            component.dirtyCalls = 0;
            component.markDirty = () => { component.dirtyCalls++; };
            return component;
        }

        it('blocks a nested competing declaration and explains the dependent', () => {
            const component = createLinkComponent([]);
            const child = makeSchema({ id: 'section', fields: [arrayField('one'), arrayField('two')] });
            child.arrayDependencies = [link('one', 'two')];
            component.selectedSchema.fields.push(makeField({
                name: 'section', type: child.iri, isRef: true, fields: child.fields
            }));
            component.schemas.push(child);
            component.resolveRefSchema = (iri: string) => iri === child.iri ? child : undefined;
            component.newArrayDependencyOn = 'one';
            component.newArrayDependencyField = 'section.two';
            expect(component.canApplyArrayDependency()).toBe(false);
            expect(component.arrayDependencyError).toContain('section.two');
            component.applyArrayDependency();
            expect(component.arrayDependencies).toEqual([]);
            component.newArrayDependencyOn = 'section.one';
            expect(component.canApplyArrayDependency()).toBe(false);
        });

        it('computes the relationship error once per state and again after a change', () => {
            const component = createLinkComponent([]);
            const child = makeSchema({ id: 'section', fields: [arrayField('one'), arrayField('two')] });
            child.arrayDependencies = [link('one', 'two')];
            component.selectedSchema.fields.push(makeField({
                name: 'section', type: child.iri, isRef: true, fields: child.fields
            }));
            component.schemas.push(child);
            component.resolveRefSchema = (iri: string) => iri === child.iri ? child : undefined;
            component.newArrayDependencyOn = 'one';
            component.newArrayDependencyField = 'section.two';
            const tree = vi.spyOn(component, 'arrayDependencyTree');
            expect(component.arrayDependencyError).toContain('section.two');
            const calls = vi.mocked(tree).mock.calls.length;
            expect(calls).toBeGreaterThan(0);
            expect(component.arrayDependencyError).toContain('section.two');
            expect(component.canApplyArrayDependency()).toBe(false);
            expect(vi.mocked(tree).mock.calls.length).toBe(calls);
            component.newArrayDependencyField = 'three';
            expect(component.arrayDependencyError).toBeNull();
            expect(vi.mocked(tree).mock.calls.length).toBeGreaterThan(calls);
            const afterChange = vi.mocked(tree).mock.calls.length;
            component.selectedSchema.arrayDependencies = [link('two', 'three')];
            expect(component.arrayDependencyError).toBeNull();
            expect(vi.mocked(tree).mock.calls.length).toBe(afterChange);
            component.schemaEditVersion++;
            expect(component.arrayDependencyError).toContain('already linked to "two"');
        });

        it('allows an unchanged Excel copy but rejects changes to its title', () => {
            const copy = { on: ['section', 'one'], field: ['section', 'two'], kind: 'array' };
            const component = createLinkComponent([copy]);
            const child = makeSchema({ id: 'section', fields: [arrayField('one'), arrayField('two')] });
            child.arrayDependencies = [link('one', 'two')];
            component.selectedSchema.fields.push(makeField({
                name: 'section', type: child.iri, isRef: true, fields: child.fields
            }));
            component.schemas.push(child);
            component.resolveRefSchema = (iri: string) => iri === child.iri ? child : undefined;
            component.startEditArrayDependency(copy);
            expect(component.canApplyArrayDependency()).toBe(true);
            component.newArrayDependencyTitle = 'a';
            expect(component.canApplyArrayDependency()).toBe(false);
            expect(component.arrayDependencyError).toContain('section.two');
        });

        it('allows adding and saving in an unrelated schema when another schema has a conflict', () => {
            const component = createLinkComponent([]);
            const unrelated = makeSchema({ id: 'legacy' });
            unrelated.arrayDependencies = [link('oldSource', 'oldTarget'), link('otherSource', 'oldTarget')];
            component.schemas.push(unrelated);
            component.newArrayDependencyOn = 'one';
            component.newArrayDependencyField = 'two';
            expect(component.arrayDependencyError).toBeNull();
            expect(component.canApplyArrayDependency()).toBe(true);
            component.applyArrayDependency();
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(1);
            expect(component.updated[0].id).toBe('a');
        });

        it('blocks a candidate that conflicts with its loaded Parent after prefixing', () => {
            const component = createLinkComponent([]);
            const child = component.selectedSchema;
            const parent = makeSchema({ id: 'parent', fields: [makeField({
                        name: 'section', type: child.iri, isRef: true
                    })] });
            parent.arrayDependencies = [link('regions', 'section.two')];
            component.schemas.push(parent);
            component.resolveRefSchema = (iri: string) => iri === child.iri ? child : undefined;
            component.newArrayDependencyOn = 'one';
            component.newArrayDependencyField = 'two';
            expect(component.canApplyArrayDependency()).toBe(false);
            expect(component.arrayDependencyError).toContain('section.two');
        });

        it('explains a dirty schema conflict once when Save all is clicked from Fields', () => {
            const component = createLinkComponent([link('one', 'two'), link('three', 'two')]);
            component.activeCanvasTab = 'fields';
            component.schemas = [];
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(0);
            expect(component.created.length).toBe(0);
            expect(component.toasts.length).toBe(1);
            expect(component.toasts[0].action).toBe('Save all');
            expect(component.toasts[0].detail).toContain(`"${component.selectedSchema.name}"`);
            expect(component.toasts[0].detail).toContain('different relationships');
        });

        it('reports the same relationship conflict on Validate and Save all before making a request', () => {
            const component = createLinkComponent([link('one', 'two'), link('three', 'two')]);
            component.activeCanvasTab = 'fields';
            component.dirtySchemaIds.add('a');
            const checkReferences = vi.fn(() => of({ warnings: [] }));
            component.schemaService.checkReferences = checkReferences;

            component.validateReferences();
            component.saveAll();

            expect(checkReferences).not.toHaveBeenCalled();
            expect(component.updated).toEqual([]);
            expect(component.toasts.map((toast: { action: string }) => toast.action)).toEqual(['Validate schema', 'Save all']);
            expect(component.toasts[0].detail).toContain('different relationships');
            expect(component.toasts[0].detail).toBe(component.toasts[1].detail);
        });

        it('checks the edited schema instead of its stale sidebar copy when saving', () => {
            const component = createLinkComponent([]);
            const stale = makeSchema({ id: 'a' });
            stale.arrayDependencies = [link('one', 'two'), link('three', 'two')];
            component.schemas = [stale];
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(1);
            expect(component.updated[0]).toBe(component.selectedSchema);
            expect(component.toasts.length).toBe(0);
        });

        it('still blocks saving a changed child that conflicts with its loaded Parent', () => {
            const component = createLinkComponent([link('one', 'two')]);
            const child = component.selectedSchema;
            const parent = makeSchema({ id: 'parent', fields: [makeField({
                        name: 'section', type: child.iri, isRef: true
                    })] });
            parent.arrayDependencies = [link('regions', 'section.two')];
            component.schemas.push(parent);
            component.resolveRefSchema = (iri: string) => iri === child.iri ? child : undefined;
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(0);
            expect(component.toasts.length).toBe(1);
            expect(component.toasts[0].detail).toContain(`"${parent.name}"`);
        });

        it('ignores an unrelated conflict within a loaded Parent when checking a candidate', () => {
            const component = createLinkComponent([]);
            const child = component.selectedSchema;
            const parent = makeSchema({ id: 'parent', fields: [makeField({
                        name: 'section', type: child.iri, isRef: true
                    })] });
            parent.arrayDependencies = [link('oldSource', 'oldTarget'), link('otherSource', 'oldTarget')];
            component.schemas.push(parent);
            component.resolveRefSchema = (iri: string) => iri === child.iri ? child : undefined;
            component.newArrayDependencyOn = 'one';
            component.newArrayDependencyField = 'two';
            expect(component.arrayDependencyError).toBeNull();
            expect(component.canApplyArrayDependency()).toBe(true);
        });

        function sparseReferenceFixture(links: any[] = [link('one', 'two')]): any {
            const component = createLinkComponent([]);
            delete component.resolveRefSchema;
            const document = {
                $id: '#section', type: 'object', required: [],
                $comment: JSON.stringify({ arrayDependencies: links }),
                properties: {
                    one: { title: 'one', description: 'one', type: 'array', items: { $ref: '#entry' } },
                    two: { title: 'two', description: 'two', type: 'array', items: { $ref: '#entry' } }
                },
                $defs: { '#entry': { $id: '#entry', type: 'object', required: [],
                        properties: { a: { type: 'string', title: 'a', description: 'a' } } } }
            };
            const raw: any = { id: 'section', iri: '#section', name: 'Full Section', document };
            const full = new Schema(raw);
            const sidebar = makeSchema({ id: 'section', iri: '#section', fields: full.fields });
            sidebar.document = undefined;
            sidebar.arrayDependencies = [];
            const field = makeField({ name: 'section', type: '#section', isRef: true, fields: full.fields });
            component.selectedSchema.fields.push(field);
            component.schemas.push(sidebar);
            component.selectedField = field;
            return { component, sidebar, full, raw };
        }

        it('reports the same unloaded relationship on Validate and Save all before making a request', () => {
            const { component, sidebar } = sparseReferenceFixture([]);
            component.dirtySchemaIds.add('a');
            const checkReferences = vi.fn(() => of({ warnings: [] }));
            component.schemaService.checkReferences = checkReferences;

            component.validateReferences();
            component.saveAll();

            expect(checkReferences).not.toHaveBeenCalled();
            expect(component.updated).toEqual([]);
            expect(component.toasts.map((toast: { action: string }) => toast.action)).toEqual(['Validate schema', 'Save all']);
            expect(component.toasts[0].detail).toContain(`Relationships for schema "${sidebar.name}" have not loaded`);
            expect(component.toasts[0].detail).toBe(component.toasts[1].detail);
        });

        it('reads cached full relationships despite a sparse sidebar entry for Add and Save', () => {
            const { component, sidebar, full } = sparseReferenceFixture();
            component._subSchemasByIri.set(full.iri, full);
            expect(component.resolveRefSchema(full.iri)).toBe(sidebar);
            component.newArrayDependencyOn = 'one';
            component.newArrayDependencyField = 'section.two';
            expect(component.canApplyArrayDependency()).toBe(false);
            component.selectedSchema.arrayDependencies = [link('one', 'section.two')];
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(0);
            expect(component.arrayDependencyError).toContain('section.two');
        });

        it('loads relationships for a replaced reference even when its fields already exist', () => {
            const { component, sidebar, raw } = sparseReferenceFixture();
            const response = new Subject<any>();
            component.schemaService.getSchemaWithSubSchemas = () => response;
            component.selectedSchema.arrayDependencies = [link('one', 'section.two')];
            component.changeSubSchemaRef(sidebar);
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(0);
            expect(component.arrayDependencyError).toContain('have not loaded');
            expect(component.toasts.length).toBe(1);
            expect(component.toasts[0].detail).toContain(`"${sidebar.name}"`);
            expect(component.toasts[0].detail).toContain('have not loaded');
            response.next({ schema: raw, subSchemas: [] });
            expect(sidebar.arrayDependencies).toEqual([link('one', 'two')]);
            component.saveAll();
            expect(component.updated.length).toBe(0);
            expect(component.arrayDependencyError).toContain('section.two');
            response.complete();
        });

        function droppedSidebarFixture(links: any[]): any {
            const fixture = sparseReferenceFixture(links);
            const { component, sidebar } = fixture;
            component.selectedSchema.fields.pop();
            component.selectedField = null;
            sidebar.fields = [];
            component.sidebarDropIndex = -1;
            const response = new Subject<any>();
            let requests = 0;
            component.schemaService.getSchemaWithSubSchemas = () => { requests++; return response; };
            return { ...fixture, response, requests: () => requests };
        }

        it('loads a schema dropped from the sidebar so a schema without links saves after loading', () => {
            const { component, sidebar, raw, response, requests } = droppedSidebarFixture([]);
            component.addSchemaField(sidebar);
            expect(requests()).toBe(1);
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(0);
            expect(component.toasts[0].detail).toContain('have not loaded');
            response.next({ schema: raw, subSchemas: [] });
            expect(sidebar.document).toEqual(raw.document);
            expect(component.selectedSchema.fields[component.selectedSchema.fields.length - 1].fields.length).toBeGreaterThan(0);
            component.saveAll();
            expect(component.updated.length).toBe(1);
            response.complete();
        });

        it('checks the links of a dropped schema once it has loaded', () => {
            const { component, sidebar, raw, response } = droppedSidebarFixture([link('one', 'two')]);
            component.addSchemaField(sidebar);
            const name = component.selectedSchema.fields[component.selectedSchema.fields.length - 1].name;
            component.selectedSchema.arrayDependencies = [link('one', `${name}.two`)];
            response.next({ schema: raw, subSchemas: [] });
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(0);
            expect(component.toasts[component.toasts.length - 1].detail).toContain('different relationships');
            response.complete();
        });

        it('loads a schema dropped inside an entered sub-schema', () => {
            const { component, sidebar, raw, response, requests } = droppedSidebarFixture([link('one', 'two')]);
            component.drillStack = [{ schemaIri: '#host', fields: [] }];
            component.addDrillSchemaField(sidebar);
            expect(requests()).toBe(1);
            response.next({ schema: raw, subSchemas: [] });
            expect(sidebar.arrayDependencies).toEqual([link('one', 'two')]);
            expect(component.drillCurrentFields[0].fields.length).toBeGreaterThan(0);
            response.complete();
        });

        it('does not load again when a dropped schema already has its document', () => {
            const { component, sidebar, raw, requests } = droppedSidebarFixture([]);
            sidebar.document = raw.document;
            component.addSchemaField(sidebar);
            expect(requests()).toBe(0);
        });

        it('allows a valid replacement after full loading and preserves its existing field edits', () => {
            const { component, sidebar, raw } = sparseReferenceFixture([]);
            const fields = sidebar.fields;
            fields[0].description = 'Unsaved field description';
            component.schemaService.getSchemaWithSubSchemas = () => of({ schema: raw, subSchemas: [] });
            component.changeSubSchemaRef(sidebar);
            expect(sidebar.fields).toBe(fields);
            expect(sidebar.fields[0].description).toBe('Unsaved field description');
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(1);
        });

        for (const serialized of [false, true]) {
            it(`keeps only stored definitions when hydrating from a whole-topic response (serialized: ${serialized})`, () => {
                const { component, sidebar, raw } = sparseReferenceFixture([]);
                const stored = JSON.parse(JSON.stringify(raw.document));
                const unrelated = Array.from({ length: 5 }, (_, index) => ({
                    id: `other-${index}`, iri: `#other-${index}`, name: 'QA Section',
                    document: { $id: `#other-${index}`, type: 'object', properties: {},
                        $defs: { '#unused': { type: 'object', properties: {} } } }
                }));
                const data = { schema: { ...raw, document: serialized ? JSON.stringify(stored) : raw.document },
                    subSchemas: [{ id: 'entry', iri: '#entry', name: 'Entry', document: stored.$defs['#entry'] },
                        ...unrelated] };
                component.schemaService.getSchemaWithSubSchemas = () => of(data);
                component.changeSubSchemaRef(sidebar);
                expect(sidebar.document).toEqual(stored);
                expect(Object.keys(sidebar.document.$defs)).toEqual(['#entry']);
                for (const item of unrelated) {
                    expect(component._subSchemasByIri.has(item.iri)).toBe(false);
                    expect(component.resolveRefSchema(item.iri)).toBeUndefined();
                }
                expect(component._subSchemasByIri.get('#entry').document).toEqual(stored.$defs['#entry']);
                delete component._buildRefs;
                const definitions = component._buildRefs(component.selectedSchema);
                expect(Object.keys(definitions).sort()).toEqual(['#entry', '#section']);
                expect(definitions['#section'].$defs).toBeUndefined();
                expect(raw.document).toEqual(stored);
            });
        }

        it('caches nested stored definitions without replacing previously loaded schemas', () => {
            const { component, sidebar, raw } = sparseReferenceFixture([]);
            const leaf = { $id: '#leaf', type: 'object', required: [],
                properties: { value: { type: 'string', title: 'value', description: 'value' } } };
            raw.document.$defs['#entry'].properties.nested = { $ref: '#leaf' };
            raw.document.$defs['#leaf'] = leaf;
            const existing = makeSchema({ id: 'existing', iri: '#existing', document: leaf });
            component._subSchemasByIri.set('#existing', existing);
            component.schemaService.getSchemaWithSubSchemas = () => of({ schema: raw, subSchemas: [
                    { id: 'entry', iri: '#entry', document: raw.document.$defs['#entry'] },
                    { id: 'leaf', iri: '#leaf', document: leaf },
                    { id: 'existing', iri: '#existing', document: raw.document },
                    { id: 'unrelated', iri: '#unrelated', document: leaf }
                ] });
            component.changeSubSchemaRef(sidebar);
            expect(Array.from(component._subSchemasByIri.keys()).sort())
                .toEqual(['#entry', '#existing', '#leaf', '#section']);
            expect(component._subSchemasByIri.get('#existing')).toBe(existing);
            expect(component._subSchemasByIri.get('#leaf').document).toEqual(leaf);
            expect(component._subSchemasByIri.get('#entry').fields.find((field: SchemaField) => field.name === 'nested')
                .fields.some((field: SchemaField) => field.name === 'value')).toBe(true);
        });

        it('keeps Save blocked if replacement loading fails', () => {
            const { component, sidebar } = sparseReferenceFixture();
            component.schemaService.getSchemaWithSubSchemas = () => throwError(() => new Error('load failed'));
            component.changeSubSchemaRef(sidebar);
            expect(component.toasts.length).toBe(1);
            component.dirtySchemaIds.add('a');
            component.saveAll();
            expect(component.updated.length).toBe(0);
            expect(component.arrayDependencyError).toContain('have not loaded');
            expect(component.toasts.length).toBe(2);
            expect(component.toasts[1].detail).toContain('have not loaded');
        });

        it('prefers loaded sidebar relationship edits over the full cache', () => {
            const { component, sidebar, full } = sparseReferenceFixture();
            component._subSchemasByIri.set(full.iri, full);
            sidebar.document = full.document;
            sidebar.arrayDependencies = [];
            component.newArrayDependencyOn = 'one';
            component.newArrayDependencyField = 'section.two';
            expect(component.canApplyArrayDependency()).toBe(true);
        });

        it('fills the form from the saved link and copies its pairs by value', () => {
            const saved = link('one', 'two', {
                title: ['a'],
                valueMappings: [{ source: ['a'], target: ['b'] }],
            });
            const component = createLinkComponent([saved]);

            component.startEditArrayDependency(saved);

            expect(component.editingArrayDependency).toBe(saved);
            expect(component.isEditingArrayDependency(saved)).toBe(true);
            expect(component.newArrayDependencyOn).toBe('one');
            expect(component.newArrayDependencyField).toBe('two');
            expect(component.newArrayDependencyTitle).toBe('a');
            expect(component.newArrayDependencyMappingSource).toBeNull();
            expect(component.newArrayDependencyMappingTarget).toBeNull();
            expect(component.newArrayDependencyValueMappings).toEqual([{ source: ['a'], target: ['b'] }]);
            expect(component.newArrayDependencyValueMappings[0]).not.toBe(saved.valueMappings[0]);
            expect(component.newArrayDependencyValueMappings[0].source).not.toBe(saved.valueMappings[0].source);
        });

        it('leaves the display name empty when the saved link has none', () => {
            const saved = link('one', 'two');
            const component = createLinkComponent([saved]);

            component.startEditArrayDependency(saved);

            expect(component.newArrayDependencyTitle).toBeNull();
            expect(component.newArrayDependencyValueMappings).toEqual([]);
        });

        it('clears the form and the editing state on cancel, leaving the saved link untouched', () => {
            const saved = link('one', 'two', { title: ['a'] });
            const component = createLinkComponent([saved]);
            const before = component.selectedSchema.arrayDependencies;

            component.startEditArrayDependency(saved);
            component.cancelEditArrayDependency();

            expect(component.editingArrayDependency).toBeNull();
            expect(component.newArrayDependencyOn).toBeNull();
            expect(component.newArrayDependencyField).toBeNull();
            expect(component.newArrayDependencyTitle).toBeNull();
            expect(component.selectedSchema.arrayDependencies).toBe(before);
            expect(before[0]).toBe(saved);
            expect(saved.title).toEqual(['a']);
        });

        it('accepts the edited link with its own unchanged values', () => {
            const saved = link('one', 'two');
            const component = createLinkComponent([saved]);

            component.startEditArrayDependency(saved);

            expect(component.canApplyArrayDependency()).toBe(true);
        });

        it('accepts a changed source array for the edited link', () => {
            const saved = link('one', 'two');
            const component = createLinkComponent([saved]);

            component.startEditArrayDependency(saved);
            component.newArrayDependencyOn = 'three';

            expect(component.canApplyArrayDependency()).toBe(true);
        });

        it('rejects a dependent array another link already depends on', () => {
            const edited = link('one', 'two');
            const other = link('one', 'three');
            const component = createLinkComponent([edited, other]);

            component.startEditArrayDependency(edited);
            component.newArrayDependencyField = 'three';

            expect(component.canApplyArrayDependency()).toBe(false);
        });

        it('rejects an edit that closes a cycle', () => {
            const edited = link('one', 'two');
            const chain = link('two', 'three');
            const component = createLinkComponent([edited, chain]);

            component.startEditArrayDependency(edited);
            component.newArrayDependencyOn = 'three';
            component.newArrayDependencyField = 'two';

            expect(component.canApplyArrayDependency()).toBe(false);
        });

        it('accepts an edit that leaves a longer chain unclosed', () => {
            const edited = link('one', 'two');
            const chain = link('two', 'three');
            const component = createLinkComponent([edited, chain]);

            component.startEditArrayDependency(edited);
            component.newArrayDependencyOn = 'three';
            component.newArrayDependencyField = 'one';

            expect(component.canApplyArrayDependency()).toBe(true);
        });

        it('accepts re-saving a link whose dependent is itself a source', () => {
            const edited = link('one', 'two');
            const chain = link('two', 'three');
            const component = createLinkComponent([edited, chain]);

            component.startEditArrayDependency(edited);

            expect(component.canApplyArrayDependency()).toBe(true);
        });

        it('still refuses to add a link whose dependent is already a source', () => {
            const chain = link('two', 'three');
            const component = createLinkComponent([chain]);

            component.newArrayDependencyOn = 'one';
            component.newArrayDependencyField = 'two';

            expect(component.canApplyArrayDependency()).toBe(false);
        });

        it('accepts an edit whose only cycle ran through the edge being replaced', () => {
            const saved = link('one', 'two');
            const component = createLinkComponent([saved]);

            component.startEditArrayDependency(saved);
            component.newArrayDependencyOn = 'two';
            component.newArrayDependencyField = 'one';

            expect(component.canApplyArrayDependency()).toBe(true);
        });

        it('replaces the edited link at its own position and marks the schema dirty', () => {
            const first = link('one', 'two');
            const second = link('two', 'three');
            const component = createLinkComponent([first, second]);

            component.startEditArrayDependency(first);
            component.newArrayDependencyTitle = 'b';
            component.applyArrayDependency();

            const links = component.selectedSchema.arrayDependencies;
            expect(links.length).toBe(2);
            expect(links[0].on).toEqual(['one']);
            expect(links[0].field).toEqual(['two']);
            expect(links[0].title).toEqual(['b']);
            expect(links[0]).not.toBe(first);
            expect(links[1]).toBe(second);
            expect(component.editingArrayDependency).toBeNull();
            expect(component.dirtyCalls).toBe(1);
        });

        it('still appends when no link is being edited', () => {
            const existing = link('one', 'two');
            const component = createLinkComponent([existing]);

            component.newArrayDependencyOn = 'two';
            component.newArrayDependencyField = 'three';
            component.applyArrayDependency();

            const links = component.selectedSchema.arrayDependencies;
            expect(links.length).toBe(2);
            expect(links[0]).toBe(existing);
            expect(links[1].on).toEqual(['two']);
            expect(links[1].field).toEqual(['three']);
            expect(component.dirtyCalls).toBe(1);
        });

        it('touches nothing when the edited link is no longer in the list', () => {
            const saved = link('one', 'two');
            const component = createLinkComponent([saved]);

            component.startEditArrayDependency(saved);
            component.selectedSchema.arrayDependencies = [];
            component.applyArrayDependency();

            expect(component.selectedSchema.arrayDependencies).toEqual([]);
            expect(component.editingArrayDependency).toBeNull();
            expect(component.dirtyCalls).toBe(0);
        });

        it('clears the editor when the link being edited is removed', () => {
            const saved = link('one', 'two');
            const component = createLinkComponent([saved]);

            component.startEditArrayDependency(saved);
            component.removeArrayDependency(saved);

            expect(component.selectedSchema.arrayDependencies).toEqual([]);
            expect(component.editingArrayDependency).toBeNull();
            expect(component.newArrayDependencyOn).toBeNull();
        });

        it('keeps the editor open when a different link is removed', () => {
            const edited = link('one', 'two');
            const other = link('two', 'three');
            const component = createLinkComponent([edited, other]);

            component.startEditArrayDependency(edited);
            component.removeArrayDependency(other);

            expect(component.editingArrayDependency).toBe(edited);
            expect(component.newArrayDependencyOn).toBe('one');
        });
    });

    describe('Referenced schema dropdown options', () => {
        function createRefComponent(sidebar: any[], full: any[], selected: any): any {
            const component = createComponent({ schemas: sidebar, selectedSchema: selected });
            component._subSchemasByIri = new Map(full.map((schema: any) => [schema.iri, schema]));
            Object.defineProperty(component, 'canAddFieldToSelectedSchema', { get: () => true });
            return component;
        }

        function refField(iri: string): any {
            return makeField({ name: `ref_${iri.slice(1)}`, isRef: true, type: iri, customType: 'subSchema' });
        }

        function optionIris(component: any): string[] {
            return component.availableRefSchemas.map((schema: any) => schema.iri);
        }

        it('offers a schema that is not loaded in the sidebar', () => {
            const root = makeSchema({ id: 'root' });
            const far = makeSchema({ id: 'far', name: 'VCS Validation Report Template v4.4' });
            const component = createRefComponent([root], [far], root);

            expect(optionIris(component)).toContain('#far');
        });

        it('keeps the previously used schema after the field points to another one', () => {
            const root = makeSchema({ id: 'root' });
            const first = makeSchema({ id: 'first' });
            const second = makeSchema({ id: 'second' });
            const component = createRefComponent([root], [first, second], root);
            component.selectedField = refField('#first');
            component.markDirty = () => component.schemaEditVersion++;
            component.onSubSchemaRefChange('#second');

            expect(component.selectedField.type).toBe('#second');
            expect(optionIris(component)).toContain('#second');
            expect(optionIris(component)).toContain('#first');
        });

        it('lists a schema loaded in both places once, using the sidebar copy', () => {
            const root = makeSchema({ id: 'root' });
            const sidebarCopy = makeSchema({ id: 'shared', name: 'Edited name' });
            const serverCopy = makeSchema({ id: 'shared', name: 'Saved name' });
            const component = createRefComponent([root, sidebarCopy], [serverCopy], root);

            const shared = component.availableRefSchemas.filter((schema: any) => schema.iri === '#shared');

            expect(shared.length).toBe(1);
            expect(shared[0]).toBe(sidebarCopy);
        });

        it('offers a schema of a tool connected to the policy', () => {
            const root = makeSchema({ id: 'root' });
            const toolSchema = makeSchema({ id: 'tool' });
            toolSchema.topicId = 'tool-topic';
            const component = createRefComponent([root], [toolSchema], root);

            expect(optionIris(component)).toContain('#tool');
        });

        it('keeps a schema from another topic when it is already in the sidebar', () => {
            const root = makeSchema({ id: 'root' });
            const toolSchema = makeSchema({ id: 'tool' });
            toolSchema.topicId = 'tool-topic';
            const component = createRefComponent([root, toolSchema], [], root);

            expect(optionIris(component)).toContain('#tool');
        });

        it('does not offer the schema being edited', () => {
            const root = makeSchema({ id: 'root' });
            const other = makeSchema({ id: 'other' });
            const component = createRefComponent([root], [other], root);

            expect(optionIris(component)).not.toContain('#root');
            expect(optionIris(component)).toContain('#other');
        });

        it('does not offer the schema being viewed in drill-down', () => {
            const root = makeSchema({ id: 'root' });
            const middle = makeSchema({ id: 'middle' });
            const other = makeSchema({ id: 'other' });
            const component = createRefComponent([root], [middle, other], root);
            component.drillStack = [{ fieldLabel: 'Middle', fields: [], schemaIri: '#middle' }];

            expect(optionIris(component)).not.toContain('#middle');
            expect(optionIris(component)).toContain('#other');
        });

        it('does not offer a schema whose refs lead back through an unloaded schema', () => {
            const root = makeSchema({ id: 'root' });
            const middle = makeSchema({ id: 'middle', fields: [refField('#root')] });
            const top = makeSchema({ id: 'top', fields: [refField('#middle')] });
            const component = createRefComponent([root, top], [middle], root);

            expect(optionIris(component)).not.toContain('#top');
            expect(optionIris(component)).not.toContain('#middle');
        });

        it('reuses the option list until its inputs change', () => {
            const root = makeSchema({ id: 'root' });
            const other = makeSchema({ id: 'other' });
            const component = createRefComponent([root], [other], root);

            const first = component.availableRefSchemas;

            expect(component.availableRefSchemas).toBe(first);
            component.schemaEditVersion++;
            expect(component.availableRefSchemas).not.toBe(first);
        });

        it('lists schemas newest first, like the sidebar', () => {
            const root = makeSchema({ id: 'id-0' });
            const oldest = makeSchema({ id: 'id-1' });
            const middle = makeSchema({ id: 'id-2' });
            const newest = makeSchema({ id: 'id-3' });
            const component = createRefComponent([root, middle], [oldest, middle, newest], root);

            expect(optionIris(component)).toEqual(['#id-3', '#id-2', '#id-1']);
        });

        it('lists featured template schemas before the others', () => {
            const root = makeSchema({ id: 'id-0' });
            const featured = makeSchema({ id: 'id-1' });
            featured.templateFeatured = true;
            const newest = makeSchema({ id: 'id-2' });
            const component = createRefComponent([root], [newest, featured], root);

            expect(optionIris(component)).toEqual(['#id-1', '#id-2']);
        });

        it('lists a schema that is not saved yet first', () => {
            const root = makeSchema({ id: 'id-0' });
            const saved = makeSchema({ id: 'id-1' });
            const unsaved = makeSchema({ iri: '#unsaved' });
            const component = createRefComponent([root, saved, unsaved], [], root);

            expect(optionIris(component)).toEqual(['#unsaved', '#id-1']);
        });

        it('keeps the current schema on top when it is no longer allowed', () => {
            const root = makeSchema({ id: 'id-0' });
            const blocked = makeSchema({ id: 'id-1', fields: [refField('#id-0')] });
            const newest = makeSchema({ id: 'id-2' });
            const component = createRefComponent([root], [blocked, newest], root);
            component.selectedField = refField('#id-1');

            expect(optionIris(component)).toEqual(['#id-1', '#id-2']);
        });
    });

    describe('field formulas', () => {
        function withFormulas(component: any, pending: boolean): any[] {
            const calls: any[] = [];
            component.fieldFormulas = {
                hasPending: pending,
                save: () => { calls.push(component.updated.length); return of(true); },
            };
            return calls;
        }

        it('counts pending formula assignments as unsaved changes', () => {
            const schema: any = makeSchema({ id: 'a' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            withFormulas(component, true);

            expect(component.hasUnsavedChanges).toBe(true);
        });

        it('saves the formula assignments alone when no schema is dirty', () => {
            const schema: any = makeSchema({ id: 'a' });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            const calls = withFormulas(component, true);

            component.saveAll();

            expect(calls).toEqual([0]);
            expect(component.isSaving).toBe(false);
        });

        it('saves the formula assignments after the schemas', () => {
            const schema: any = makeSchema({ id: 'a', fields: [makeField()] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['a'] });
            const calls = withFormulas(component, true);

            component.saveAll();

            expect(calls).toEqual([1]);
        });

        it('keeps the formula assignments when the schema save fails', () => {
            const schema: any = makeSchema({ id: 'a', fields: [makeField()] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['a'] });
            component.schemaService.update = () => throwError(() => ({ error: { message: 'rejected' } }));
            const calls = withFormulas(component, true);

            component.saveAll();

            expect(calls).toEqual([]);
        });

        it('does not combine formula assignments with a new schema version', () => {
            const schema: any = makeSchema({ id: 'a', status: 'PUBLISHED', fields: [makeField()] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema, dirtyIds: ['a'] });
            component.schemaService.newVersion = () => { throw new Error('should not be called'); };
            const calls = withFormulas(component, true);

            component.saveAll();

            expect(calls).toEqual([]);
            expect(component.toasts.length).toBe(1);
        });
    });

    describe('a sidebar list copy arriving after the full schema load', () => {

        function makeFullSchema(id: string): any {
            return new Schema({
                id, _id: id, uuid: `u-${id}`, status: 'DRAFT', topicId: 'topic-1', name: `Schema ${id}`,
                document: {
                    $id: `#u-${id}`, title: `Schema ${id}`, description: '', type: 'object',
                    properties: {
                        field_1: {
                            title: 'field_1', description: 'd', readOnly: false, type: 'string',
                            $comment: '{"term":"field_1","@id":"https://www.schema.org/text","orderPosition":0}'
                        }
                    },
                    required: [], additionalProperties: false, $defs: {}
                }
            } as any);
        }

        function listItem(id: string): any {
            return { id, _id: id, uuid: `u-${id}`, status: 'DRAFT', topicId: 'topic-1', name: `Schema ${id}` };
        }

        function loadList(component: any, ids: string[]): void {
            component.schemaService.getSchemasByPage = () => of({
                body: ids.map(listItem),
                headers: { get: () => String(ids.length) }
            });
            component.loadSchemas('topic-1');
        }

        it('does not replace the saved baseline of the open schema', () => {
            const full = makeFullSchema('a');
            const component = createComponent({ schemas: [full], selectedSchema: full });
            component.loadedSchemaId = 'a';
            component.snapshotSchema(full);
            const baseline = component.savedSignatures.get('a');

            loadList(component, ['a']);

            expect(component.savedSignatures.get('a')).toBe(baseline);
            component.deleteField(full.fields[0], { stopPropagation: () => { } });
            expect(full.fields.length).toBe(0);
            expect(component.hasUnsavedChanges).toBe(true);
        });

        it('records no baseline for list copies that carry no fields, and keeps an existing one', () => {
            const full = makeFullSchema('a');
            const component = createComponent({ schemas: [full], selectedSchema: full });
            component.loadedSchemaId = 'a';
            component.snapshotSchema(full);
            // a baseline taken once the fields were loaded (e.g. on drill-in)
            component.savedSignatures.set('c', 'loaded-baseline');

            loadList(component, ['a', 'b', 'c']);

            // "no fields" would be a fabricated saved state: deleting every field would match it
            expect(component.savedSignatures.has('b')).toBe(false);
            expect(component.savedSignatures.get('c')).toBe('loaded-baseline');
        });
    });

    describe('preview layout', () => {
        it('keeps the section rail for the schema itself', () => {
            const component = createComponent();
            expect(component.previewLayout).toBe('sections');
        });

        it('drops the section rail for a drilled-in sub-schema', () => {
            const component = createComponent();
            component.drillStack = [{ fieldName: 'child', schemaIri: '#child', fields: [] }];
            expect(component.previewLayout).toBe('single');
        });
    });

    describe('field paths for the preview', () => {
        it('gives new and renamed fields the path the formula links use', () => {
            const added: any = makeField({ name: 'field_2' });
            const nested: any = makeField({ name: 'inner' });
            const group: any = makeField({ name: 'group', fields: [nested] });
            const component = createComponent();

            component.refreshFieldPaths([added, group], '', '#root/');

            expect(added.path).toBe('field_2');
            expect(added.fullPath).toBe('#root/field_2');
            expect(nested.path).toBe('group.inner');
            expect(nested.fullPath).toBe('#root/group.inner');

            added.name = 'renamed';
            component.refreshFieldPaths([added, group], '', '#root/');
            expect(added.fullPath).toBe('#root/renamed');
        });

        it('sets them for the submitter view too, which builds no preset', () => {
            const field: any = makeField({ name: 'field_1' });
            const schema: any = makeSchema({ id: 'a', iri: '#root', fields: [field] });
            const component = createComponent({ schemas: [schema], selectedSchema: schema });
            component.rebuildPreview = SchemasConfigurationComponent.prototype['rebuildPreview'];
            component.previewPill = 'submitter';

            component.rebuildPreview();

            expect(field.fullPath).toBe('#root/field_1');
        });
    });

    describe('Private flag on entity change', () => {
        function schemaWithPrivateFields(entity: string): any {
            const child = makeField({ name: 'child' });
            child.isPrivate = true;
            const parent = makeField({ name: 'parent' });
            parent.isPrivate = true;
            parent.fields = [child];
            const inCondition = makeField({ name: 'cond' });
            inCondition.isPrivate = true;
            const schema = makeSchema({ entity, fields: [parent] });
            schema.conditions = [{ thenFields: [inCondition], elseFields: [] }];
            return schema;
        }

        it('clears the flag of the top-level and condition fields when the schema leaves Encrypted VC', () => {
            const component = createComponent();
            component.markDirty = () => { };
            const schema = schemaWithPrivateFields('EVC');
            schema.entity = 'VC';
            component.onSchemaEntityChange(schema);
            expect(schema.fields[0].isPrivate).toBeUndefined();
            expect(schema.conditions[0].thenFields[0].isPrivate).toBeUndefined();
        });

        it('leaves the fields shared with a referenced sub-schema untouched', () => {
            const component = createComponent();
            component.markDirty = () => { };
            const schema = schemaWithPrivateFields('EVC');
            schema.entity = 'VC';
            component.onSchemaEntityChange(schema);
            expect(schema.fields[0].fields[0].isPrivate).toBe(true);
        });

        it('offers Private for top-level fields of an Encrypted VC schema only', () => {
            const schema = makeSchema({ entity: 'EVC' });
            const component = createComponent({ selectedSchema: schema });
            component.selectedField = makeField();
            expect(component.selectedFieldCanBePrivate).toBe(true);

            component.drillStack = [{ fieldName: 'sub', schemaIri: '#sub', fields: [] }];
            expect(component.selectedFieldCanBePrivate).toBe(false);

            component.drillStack = [];
            schema.entity = 'VC';
            expect(component.selectedFieldCanBePrivate).toBe(false);
        });

        it('keeps the flags while the schema stays Encrypted VC', () => {
            const component = createComponent();
            component.markDirty = () => { };
            const schema = schemaWithPrivateFields('EVC');
            component.onSchemaEntityChange(schema);
            expect(schema.fields[0].isPrivate).toBe(true);
        });
    });

    describe('Parameter label', () => {
        function unused(typeKey: string, extra: any = {}): boolean {
            const component = createComponent();
            component.selectedField = makeField(extra);
            component.getFieldCurrentType = () => typeKey;
            Object.defineProperty(component, 'selectedFieldHasGeoAncestors', { value: false });
            return component.selectedFieldParameterUnused;
        }

        it('is unused for plain types', () => {
            expect(unused('number')).toBe(true);
            expect(unused('boolean')).toBe(true);
        });

        it('is used by types whose value lives in a labelled control', () => {
            for (const key of ['string', 'prefix', 'postfix', 'table', 'helptext', 'sub-schema']) {
                expect(unused(key)).toBe(false);
            }
            expect(unused('number', { autocalculate: true })).toBe(false);
            expect(unused('number', { dependency: { on: 'x', kind: 'geo' } })).toBe(false);
            expect(unused('string', { customType: 'enum' })).toBe(false);
        });
    });

    describe('Auto Calculate validation', () => {
        it('reports an empty expression and clears once it is set', () => {
            const component = createComponent();
            component.getFieldCurrentType = () => 'number';
            const field = makeField({ autocalculate: true });
            field.expression = '  ';
            expect(component.getFieldErrors(field, [field])).toContain('Auto Calculate requires an expression');
            field.expression = 'a + b';
            expect(component.getFieldErrors(field, [field])).not.toContain('Auto Calculate requires an expression');
        });
    });

    describe('Auto Calculate on geographic types', () => {
        function component(typeKey: string): any {
            const c = createComponent();
            c.selectedField = makeField();
            c.getFieldCurrentType = () => typeKey;
            c.markDirty = () => { };
            c.requiredModeOptions = [
                { label: 'None', value: 'none' },
                { label: 'Hidden', value: 'hidden' },
                { label: 'Required', value: 'required' },
                { label: 'Auto Calculate', value: 'autocalculate' },
            ];
            return c;
        }

        it('hides the option for every type that uses Parameter, and for geographic types', () => {
            for (const key of ['enum', 'table', 'helptext', 'prefix', 'postfix', 'sub-schema', 'continent', 'country', 'state', 'image', 'file', 'hederaAccount']) {
                const values = component(key).selectedFieldRequiredModes.map((o: any) => o.value);
                expect(values).not.toContain('autocalculate');
            }
        });

        it('keeps the option for number', () => {
            const values = component('number').selectedFieldRequiredModes.map((o: any) => o.value);
            expect(values).toContain('autocalculate');
        });

        it('reports the type error, not the pattern error, for image, file and Hedera account', () => {
            for (const key of ['image', 'file', 'hederaAccount']) {
                const field = makeField({ autocalculate: true });
                field.expression = 'a';
                const errors = component(key).getFieldErrors(field, [field]);
                expect(errors).toContain('Auto Calculate is not available for this type');
                expect(errors).not.toContain('Auto Calculate cannot be used with a pattern');
            }
        });

        it('reports an error for an already auto calculated geographic field', () => {
            const c = component('country');
            const field = makeField({ autocalculate: true });
            field.expression = 'a';
            expect(c.getFieldErrors(field, [field])).toContain('Auto Calculate is not available for this type');
        });
    });

    describe('Auto Calculate and multiple answers', () => {
        it('clears the array flag when Auto Calculate is selected', () => {
            const component = createComponent();
            component.markDirty = () => { };
            component.selectedField = makeField({ isArray: true });
            component.setFieldRequiredMode('autocalculate');
            expect(component.selectedField.isArray).toBe(false);
        });

        it('reports an already saved auto calculated array field', () => {
            const component = createComponent();
            component.getFieldCurrentType = () => 'number';
            const field = makeField({ autocalculate: true, isArray: true });
            field.expression = 'a';
            expect(component.getFieldErrors(field, [field])).toContain('Auto Calculate cannot allow multiple answers');
        });
    });

    describe('Auto Calculate with a pattern and Help Text rules', () => {
        function component(typeKey: string): any {
            const c = createComponent();
            c.getFieldCurrentType = () => typeKey;
            c.markDirty = () => { };
            c.requiredModeOptions = [
                { label: 'None', value: 'none' },
                { label: 'Hidden', value: 'hidden' },
                { label: 'Required', value: 'required' },
                { label: 'Auto Calculate', value: 'autocalculate' },
            ];
            return c;
        }

        it('reports Auto Calculate on a string with a pattern', () => {
            const c = component('string');
            const field = makeField({ autocalculate: true });
            field.expression = 'a';
            field.pattern = '^[0-9]+$';
            expect(c.getFieldErrors(field, [field])).toContain('Auto Calculate cannot be used with a pattern');
        });

        it('hides Required / Visibility for Help Text', () => {
            const c = component('helptext');
            c.selectedField = makeField();
            expect(c.selectedFieldShowsRequiredModes).toBe(false);
        });

        it('keeps Required / Visibility visible for a Help Text saved as required, without Required as a choice', () => {
            const c = component('helptext');
            c.selectedField = makeField({ required: true });
            expect(c.selectedFieldShowsRequiredModes).toBe(true);
            expect(c.selectedFieldRequiredModes.map((o: any) => o.value)).toEqual(['none', 'hidden']);
            expect(c.getFieldErrors(c.selectedField, [c.selectedField])).toContain('Help Text cannot be required');
        });

        it('resets required, hidden and auto calculate when a field becomes Help Text', () => {
            const c = component('string');
            const field = makeField({ required: true, hidden: true, autocalculate: true });
            field.expression = 'a';
            c.selectedField = field;
            const ft = FIELD_TYPES_UI.find((t: any) => t.key === 'helptext') as any;
            if (ft) {
                c.fieldTypes = FIELD_TYPES_UI;
                c._rebuildRefPreset = () => { };
                c.changeFieldType(ft);
                expect(field.required).toBe(false);
                expect(field.hidden).toBe(false);
                expect(field.autocalculate).toBe(false);
            }
        });
    });

    describe('drop position while dragging fields', () => {
        let host: HTMLElement | null = null;

        function cardHtml(name: string, system = false): string {
            const cls = system ? 'sc-field-card sc-field-card--system' : 'sc-field-card';
            return `<div class="${cls}" style="height:40px;margin:0;padding:0">${name}</div>`;
        }

        function mount(html: string): HTMLElement {
            host = document.createElement('div');
            host.style.cssText = 'position:fixed;top:0;left:0;width:400px;margin:0;padding:0';
            host.innerHTML = html;
            document.body.appendChild(host);
            return host;
        }

        afterEach(() => {
            host?.remove();
            host = null;
        });

        function drilledComponent(fields: any[]): any {
            const c = createComponent();
            c.drillStack = [{ schemaIri: '#sub', fields }];
            const cards = fields.map((f: any) => cardHtml(f.name)).join('');
            c._elRef = { nativeElement: mount(`<div class="sc-editor" style="display:none"><div class="sc-editor-body">${cards}</div></div>` +
                    `<div class="sc-drill-content">${cards}</div>`) };
            return c;
        }

        function topLevelComponent(fields: any[]): any {
            const c = createComponent({ selectedSchema: makeSchema({ id: 's1', fields }) });
            const cards = cardHtml('system', true) + fields.map((f: any) => cardHtml(f.name)).join('');
            c._elRef = { nativeElement: mount(`<div class="sc-editor-body">${cards}</div>`) };
            return c;
        }

        function names(fields: any[]): string[] {
            return fields.map((f: any) => f.name);
        }

        it('shows the palette drop line between sub-schema fields', () => {
            const c = drilledComponent([makeField({ name: 'a' }), makeField({ name: 'b' }), makeField({ name: 'c' })]);
            c.updateSidebarDropIndicator(45);
            expect(c.sidebarDropIndex).toBe(1);
            expect(c.sidebarDropPos).toBe('top');
        });

        it('moves a sub-schema field to the slot it is dropped on, not to the end', () => {
            const fields = [makeField({ name: 'a' }), makeField({ name: 'b' }), makeField({ name: 'c' }), makeField({ name: 'd' })];
            const c = drilledComponent(fields);
            c.isTemplateFieldLocked = () => false;
            c.markDirty = () => { };
            c.reorderField = fields[0];
            c._dragFields = c.drillCurrentFields;
            c.isDragActive = true;
            c.updateDropIndicator(10, 100);
            expect(c.reorderOverIndex).toBe(2);
            expect(c.reorderAtEnd).toBe(false);
            c.onDocMouseUp({});
            expect(names(fields)).toEqual(['b', 'c', 'a', 'd']);
        });

        it('keeps the top-level palette drop line and skips system fields', () => {
            const c = topLevelComponent([makeField({ name: 'a' }), makeField({ name: 'b' }), makeField({ name: 'c' })]);
            c.updateSidebarDropIndicator(90);
            expect(c.sidebarDropIndex).toBe(1);
            expect(c.sidebarDropPos).toBe('top');
        });

        it('keeps top-level card reordering', () => {
            const fields = [makeField({ name: 'a' }), makeField({ name: 'b' }), makeField({ name: 'c' }), makeField({ name: 'd' })];
            const c = topLevelComponent(fields);
            c.isTemplateFieldLocked = () => false;
            c.markDirty = () => { };
            c.reorderField = fields[0];
            c._dragFields = c.selectedSchema.fields;
            c.isDragActive = true;
            c.updateDropIndicator(10, 130);
            expect(c.reorderOverIndex).toBe(2);
            c.onDocMouseUp({});
            expect(names(fields)).toEqual(['b', 'c', 'a', 'd']);
        });

        it('does not start text selection or a move when pressing a locked field', () => {
            const fields = [makeField({ name: 'a' }), makeField({ name: 'b' })];
            const c = drilledComponent(fields);
            c.isTemplateFieldLocked = () => true;
            const card = c._elRef.nativeElement.querySelector('.sc-drill-content .sc-field-card');
            const event = new MouseEvent('mousedown', { cancelable: true });
            Object.defineProperty(event, 'target', { value: card });
            Object.defineProperty(event, 'currentTarget', { value: card });
            c.onCardMouseDown(event, fields[0], c.drillCurrentFields);
            expect(event.defaultPrevented).toBe(true);
            expect(c.reorderField).toBeFalsy();
            expect(c._mouseMoveListener).toBeFalsy();
            expect(document.body.style.userSelect).toBe('');
        });
    });

    describe('template route', () => {
        function countingRouter(url: string): {
            router: any;
            reads: () => number;
        } {
            let count = 0;
            const router: any = { navigate: () => Promise.resolve(true) };
            Object.defineProperty(router, 'url', { get: () => { count++; return url; } });
            return { router, reads: () => count };
        }

        it('reads the router url once however often the template mode is checked', () => {
            const component = createComponent();
            const counting = countingRouter('/schema-template-configuration?templateId=t1');
            component.router = counting.router;
            const answers: boolean[] = [];
            for (let i = 0; i < 50; i++) {
                answers.push(component.isTemplateConfigMode, component.isTemplatePreviewMode, component.isTemplateMode);
            }
            expect(counting.reads()).toBe(1);
            expect(answers.length).toBe(150);
        });

        it('treats the template configuration route as configuration mode', () => {
            const component = createComponent({ url: '/schema-template-configuration?templateId=t1' });
            expect(component.isTemplateConfigMode).toBe(true);
            expect(component.isTemplatePreviewMode).toBe(false);
            expect(component.isTemplateMode).toBe(true);
        });

        it('treats the template preview route as preview mode', () => {
            const component = createComponent({ url: '/schema-template-preview?templateId=t1&schemaId=s1' });
            expect(component.isTemplatePreviewMode).toBe(true);
            expect(component.isTemplateConfigMode).toBe(false);
            expect(component.isTemplateMode).toBe(true);
        });

        it('treats the policy schema route as neither template mode', () => {
            const component = createComponent({ url: '/schema-configuration?schemaId=s1&type=policy&topic=0.0.1' });
            expect(component.isTemplateConfigMode).toBe(false);
            expect(component.isTemplatePreviewMode).toBe(false);
            expect(component.isTemplateMode).toBe(false);
        });
    });

    describe('schema row cycle check', () => {
        function setup(): any {
            const root = makeSchema({ id: 'root' });
            const loop = makeSchema({ id: 'loop', fields: [makeField({ name: 'back', isRef: true, type: '#root' })] });
            const free = makeSchema({ id: 'free' });
            const component = createComponent({ schemas: [root, loop, free], selectedSchema: root });
            return { component, root, loop, free };
        }

        it('walks each row once however often the row is checked', () => {
            const { component, loop, free } = setup();
            vi.spyOn(component, 'isCircularDependency');
            for (let i = 0; i < 5; i++) {
                component.canDragSchema(loop);
                component.canDragSchema(free);
                component.getSchemaRowTooltip(loop);
                component.getSchemaRowTooltip(free);
            }
            expect(component.isCircularDependency).toHaveBeenCalledTimes(2);
        });

        it('gives the same answers as the uncached check', () => {
            const { component, loop, free } = setup();
            expect(component.isCircularDependency(loop)).toBe(true);
            expect(component.isCircularDependency(free)).toBe(false);
            expect(component.canDragSchema(loop)).toBe(false);
            expect(component.canDragSchema(free)).toBe(true);
            expect(component.getSchemaRowTooltip(loop)).toBe('Would create a circular dependency');
            expect(component.getSchemaRowTooltip(free)).toBe('');
        });

        it('checks again after an edit', () => {
            const { component, free } = setup();
            expect(component.canDragSchema(free)).toBe(true);
            free.fields = [makeField({ name: 'back', isRef: true, type: '#root' })];
            component.schemaEditVersion++;
            expect(component.canDragSchema(free)).toBe(false);
        });

        it('checks again when the schema list is replaced', () => {
            const { component, root, free } = setup();
            expect(component.canDragSchema(free)).toBe(true);
            const replaced = makeSchema({ id: 'free', fields: [makeField({ name: 'back', isRef: true, type: '#root' })] });
            component.schemas = [root, replaced];
            expect(component.canDragSchema(replaced)).toBe(false);
        });
    });

    describe('drilled schema lookup', () => {
        function drillInto(component: any, iri: string): void {
            component.drillStack = [{ fieldLabel: 'Sub', fieldName: 'sub', field: makeField(), fields: [], schemaIri: iri }];
        }

        it('scans the schema list once while the drill path and list stay the same', () => {
            const root = makeSchema({ id: 'root' });
            const sub = makeSchema({ id: 'sub' });
            const component = createComponent({ schemas: [root, sub], selectedSchema: root });
            drillInto(component, '#sub');
            vi.spyOn(component.schemas, 'find');
            for (let i = 0; i < 10; i++) {
                expect(component.drilledSchema).toBe(sub);
            }
            expect(component.schemas.find).toHaveBeenCalledTimes(1);
        });

        it('follows a new drill path and a replaced schema list', () => {
            const root = makeSchema({ id: 'root' });
            const first = makeSchema({ id: 'first' });
            const second = makeSchema({ id: 'second' });
            const component = createComponent({ schemas: [root, first, second], selectedSchema: root });
            drillInto(component, '#first');
            expect(component.drilledSchema).toBe(first);
            drillInto(component, '#second');
            expect(component.drilledSchema).toBe(second);
            const reloaded = makeSchema({ id: 'second' });
            component.schemas = [root, first, reloaded];
            expect(component.drilledSchema).toBe(reloaded);
        });

        it('reads sub-schemas outside the list from the sub-schema map every time', () => {
            const root = makeSchema({ id: 'root' });
            const component = createComponent({ schemas: [root], selectedSchema: root });
            const loaded = makeSchema({ id: 'hidden' });
            component._subSchemasByIri.set(loaded.iri, loaded);
            drillInto(component, loaded.iri);
            expect(component.drilledSchema).toBe(loaded);
            const refreshed = makeSchema({ id: 'hidden' });
            component._subSchemasByIri.set(refreshed.iri, refreshed);
            expect(component.drilledSchema).toBe(refreshed);
        });

        it('is null outside a sub-schema', () => {
            const root = makeSchema({ id: 'root' });
            const component = createComponent({ schemas: [root], selectedSchema: root });
            expect(component.drilledSchema).toBeNull();
            expect(component.currentContextSchema).toBe(root);
        });
    });

    describe('unsaved changes when switching schema or leaving the editor', () => {
        const ev = { stopPropagation: () => { } };

        /** which dialog button the user presses; the buttons are told apart by position, not by label */
        type Answer = 'discard' | 'save' | undefined;

        function unsavedComponent(answer: Answer, extra: any = {}) {
            const root: any = makeSchema({ id: 'root', iri: '#root', fields: [makeField({ name: 'a' })] });
            const other: any = makeSchema({ id: 'other', iri: '#other', fields: [makeField({ name: 'b' })] });
            const component = createComponent({ schemas: [root, other], selectedSchema: root, dirtyIds: ['root'], ...extra });
            stubDrillPlumbing(component);
            component.setCanvasTab = () => { };
            component.snapshotSchema(root);
            component.dirtySchemaIds.add('root');
            component.dialogOpened = 0;
            component.dialogData = null;
            component.dialogService = {
                open: (_cmp: any, config: any) => {
                    component.dialogOpened++;
                    component.dialogData = config.data;
                    const index = answer === 'discard' ? 0 : answer === 'save' ? 1 : -1;
                    return { onClose: of(config.data.buttons[index]?.name) };
                },
            };
            const navigations: any[] = [];
            component.router.navigate = (_cmds: any, extras: any) => { navigations.push(extras?.queryParams); return Promise.resolve(true); };
            return { component, root, other, navigations };
        }

        describe('switching to another schema', () => {
            it('stays on the schema and keeps the edits when the dialog is cancelled', () => {
                const { component, other, navigations } = unsavedComponent(undefined);

                component.switchSchema(other);

                expect(component.dialogOpened).toBe(1);
                expect(navigations.length).toBe(0);
                expect(component.hasUnsavedChanges).toBe(true);
                expect(component.selectedSchema.id).toBe('root');
            });

            it('drops the edits and opens the other schema on Discard', () => {
                const { component, other, navigations } = unsavedComponent('discard');

                component.switchSchema(other);

                expect(navigations.length).toBe(1);
                expect(navigations[0].schemaId).toBe('other');
                expect(component.hasUnsavedChanges).toBe(false);
                expect(component.updated.length).toBe(0);
            });

            it('saves the edits first and then opens the other schema on Save', () => {
                const { component, root, other, navigations } = unsavedComponent('save');

                component.switchSchema(other);

                expect(component.updated).toEqual([expect.objectContaining(root)]);
                expect(navigations.length).toBe(1);
                expect(navigations[0].schemaId).toBe('other');
                expect(component.hasUnsavedChanges).toBe(false);
            });

            it('does not open the other schema when the save fails', () => {
                const { component, other, navigations } = unsavedComponent('save');
                component.schemaService.update = () => throwError(() => new Error('save failed'));

                component.switchSchema(other);

                expect(navigations.length).toBe(0);
                expect(component.hasUnsavedChanges).toBe(true);
                expect(component.toasts.length).toBe(1);
            });

            it('offers only Discard when the changes have errors', () => {
                const { component, root, other } = unsavedComponent(undefined);
                root.fields[0].title = '';

                component.switchSchema(other);

                expect(component.dialogData.buttons.map((b: any) => b.name)).toEqual(['Discard and open']);
            });

            it('words the dialog for opening another schema', () => {
                const { component, other } = unsavedComponent(undefined);

                component.switchSchema(other);

                expect(component.dialogData.text).toContain('before opening another schema');
                expect(component.dialogData.buttons.map((b: any) => b.name)).toEqual(['Discard and open', 'Save and open']);
            });

            it('offers only Discard for a published schema, which is saved as a new version', () => {
                const { component, root, other, navigations } = unsavedComponent(undefined);
                root.status = 'PUBLISHED';

                component.switchSchema(other);

                expect(component.dialogData.buttons.map((b: any) => b.name)).toEqual(['Discard and open']);
                expect(component.dialogData.text).toContain('new version');
                expect(navigations.length).toBe(0);
            });

            it('does not start a new-version save on behalf of a waiting caller', () => {
                const { component, root } = unsavedComponent(undefined);
                root.status = 'PUBLISHED';
                component.schemaService.newVersion = vi.fn();
                const onSaved = vi.fn();
                const onFailed = vi.fn();

                component.saveAll(onSaved, onFailed);

                expect(component.schemaService.newVersion).not.toHaveBeenCalled();
                expect(component.updated.length).toBe(0);
                expect(onSaved).not.toHaveBeenCalled();
                expect(onFailed).toHaveBeenCalledTimes(1);
                expect(component.isSaving).toBe(false);
                expect(component.hasUnsavedChanges).toBe(true);
            });

            it('does not ask when nothing is unsaved', () => {
                const { component, other, navigations } = unsavedComponent(undefined);
                component.dirtySchemaIds.clear();

                component.switchSchema(other);

                expect(component.dialogOpened).toBe(0);
                expect(navigations.length).toBe(1);
            });

            it('does not ask for a read-only template', () => {
                const { component, other, navigations } = unsavedComponent(undefined, {
                    type: 'template',
                    schemaTemplate: { status: 'PUBLISHED' },
                });

                component.switchSchema(other);

                expect(component.dialogOpened).toBe(0);
                expect(navigations.length).toBe(1);
            });

            it('asks before opening a template sub-schema as the root schema', () => {
                const refField = makeField({ name: 'ref', type: '#other', isRef: true, fields: [] });
                const { component, root, navigations } = unsavedComponent(undefined, {
                    type: 'template',
                    schemaTemplate: { status: 'DRAFT' },
                });
                root.fields.push(refField);

                component.enterTemplateSubSchema(refField, ev);

                expect(component.dialogOpened).toBe(1);
                expect(navigations.length).toBe(0);
                expect(component.hasUnsavedChanges).toBe(true);
            });

            it('opens the template sub-schema once the changes are discarded', () => {
                const refField = makeField({ name: 'ref', type: '#other', isRef: true, fields: [] });
                const { component, root, navigations } = unsavedComponent('discard', {
                    type: 'template',
                    schemaTemplate: { status: 'DRAFT' },
                });
                root.fields.push(refField);

                component.enterTemplateSubSchema(refField, ev);

                expect(navigations.length).toBe(1);
                expect(navigations[0].schemaId).toBe('other');
                expect(component.hasUnsavedChanges).toBe(false);
            });

            describe('on the template settings screen, where a schema switch keeps the template edits', () => {
                function configScreen() {
                    const refField = makeField({ name: 'ref', type: '#other', isRef: true, fields: [] });
                    const state = unsavedComponent(undefined, {
                        url: '/schema-template-configuration',
                        type: 'template',
                        templateConfigDirty: true,
                        schemaTemplate: { id: 'tpl-1', status: 'DRAFT', config: {} },
                    });
                    state.component.dirtySchemaIds.clear();
                    state.root.fields.push(refField);
                    return { ...state, refField };
                }

                it('does not ask when another schema is clicked', () => {
                    const { component, other, navigations } = configScreen();

                    component.switchSchema(other);

                    expect(component.dialogOpened).toBe(0);
                    expect(navigations.length).toBe(1);
                    expect(component.templateConfigDirty).toBe(true);
                });

                it('does not ask when a sub-schema is opened', () => {
                    const { component, refField, navigations } = configScreen();

                    component.enterTemplateSubSchema(refField, ev);

                    expect(component.dialogOpened).toBe(0);
                    expect(navigations.length).toBe(1);
                    expect(component.templateConfigDirty).toBe(true);
                });
            });

            it('does not ask while drilling in and out of sub-schemas', () => {
                const sub: any = makeSchema({ id: 'sub', iri: '#sub', fields: [makeField({ name: 's' })] });
                const refField = makeField({ name: 'ref', type: '#sub', isRef: true, fields: sub.fields });
                const { component, root } = unsavedComponent(undefined);
                root.fields.push(refField);
                component.schemas.push(sub);

                component.enterSubSchema(refField, ev);
                component.drillCurrentFields.push(makeField({ name: 'added' }));
                component.markDirty();
                component.drillBack();
                component.enterSubSchema(refField, ev);
                component.drillClose();

                expect(component.dialogOpened).toBe(0);
                expect(component.hasUnsavedChanges).toBe(true);
            });
        });

        describe('leaving the editor', () => {
            function leave(component: any): boolean | undefined {
                const result = component.canLeave();
                if (typeof result === 'boolean') {
                    return result;
                }
                let value: boolean | undefined;
                result.subscribe((v: boolean) => { value = v; });
                return value;
            }

            it('lets the user go when nothing is unsaved', () => {
                const { component } = unsavedComponent(undefined);
                component.dirtySchemaIds.clear();

                expect(leave(component)).toBe(true);
                expect(component.dialogOpened).toBe(0);
            });

            it('words the dialog for leaving the page, not for opening a schema', () => {
                const { component } = unsavedComponent(undefined);

                leave(component);

                expect(component.dialogData.text).toContain('before leaving this page');
                expect(component.dialogData.text).not.toContain('another schema');
                expect(component.dialogData.buttons.map((b: any) => b.name)).toEqual(['Discard and leave', 'Save and leave']);
            });

            it('offers only Discard and leave when the changes have errors', () => {
                const { component, root } = unsavedComponent(undefined);
                root.fields[0].title = '';

                leave(component);

                expect(component.dialogData.text).toContain('Discard them and leave');
                expect(component.dialogData.buttons.map((b: any) => b.name)).toEqual(['Discard and leave']);
            });

            it('offers only Discard and leave for a published schema', () => {
                const { component, root } = unsavedComponent(undefined);
                root.status = 'PUBLISHED';

                expect(leave(component)).toBe(false);

                expect(component.dialogData.buttons.map((b: any) => b.name)).toEqual(['Discard and leave']);
                expect(component.dialogData.text).toContain('new version');
            });

            it('blocks leaving when the dialog is cancelled', () => {
                const { component } = unsavedComponent(undefined);

                expect(leave(component)).toBe(false);
                expect(component.hasUnsavedChanges).toBe(true);
            });

            it('allows leaving and drops the edits on Discard', () => {
                const { component } = unsavedComponent('discard');

                expect(leave(component)).toBe(true);
                expect(component.hasUnsavedChanges).toBe(false);
            });

            it('allows leaving after a successful save', () => {
                const { component, root } = unsavedComponent('save');

                expect(leave(component)).toBe(true);
                expect(component.updated).toEqual([expect.objectContaining(root)]);
            });

            it('blocks leaving when the save fails', () => {
                const { component } = unsavedComponent('save');
                component.schemaService.update = () => throwError(() => new Error('save failed'));

                expect(leave(component)).toBe(false);
                expect(component.hasUnsavedChanges).toBe(true);
                expect(component.toasts.length).toBe(1);
            });

            it('does not ask again for the navigation that follows a new-version save', () => {
                const { component } = unsavedComponent(undefined);
                component.skipLeaveGuard = true;

                expect(leave(component)).toBe(true);
                expect(component.dialogOpened).toBe(0);
            });

            it('can save the template settings from the dialog', () => {
                const { component } = unsavedComponent('save', {
                    url: '/schema-template-configuration',
                    templateConfigDirty: true,
                    schemaTemplate: { id: 'tpl-1', name: 'T', description: '', status: 'DRAFT', config: {} },
                });
                component.dirtySchemaIds.clear();

                expect(leave(component)).toBe(true);
                expect(component.templateSaves.length).toBe(1);
                expect(component.templateConfigDirty).toBe(false);
            });

            it('blocks leaving when the template settings fail to save', () => {
                const { component } = unsavedComponent('save', {
                    url: '/schema-template-configuration',
                    templateConfigDirty: true,
                    schemaTemplate: { id: 'tpl-1', name: 'T', description: '', status: 'DRAFT', config: {} },
                });
                component.dirtySchemaIds.clear();
                component.schemaTemplatesService.update = () => throwError(() => new Error('save failed'));

                expect(leave(component)).toBe(false);
                expect(component.templateConfigDirty).toBe(true);
            });
        });
    });

    describe('drilling into a sub-schema that is not in the sidebar list', () => {
        const ev = { stopPropagation: () => { } };

        function setup() {
            const sub: any = makeSchema({ id: 'sub', iri: '#sub', fields: [makeField({ name: 's' })] });
            const refField = makeField({ name: 'ref', type: '#sub', isRef: true, fields: sub.fields });
            const root: any = makeSchema({ id: 'root', iri: '#root', fields: [refField] });
            // the paginated sidebar list does not contain the sub-schema
            const component = createComponent({ schemas: [root], selectedSchema: root });
            stubDrillPlumbing(component);
            component._subSchemasByIri = new Map([['#sub', sub]]);
            return { component, root, sub, refField };
        }

        it('is not unsaved right after drilling in', () => {
            const { component, refField } = setup();

            component.enterSubSchema(refField, ev);

            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('detects a field added in the drilled sub-schema and saves it', () => {
            const { component, sub, refField } = setup();

            component.enterSubSchema(refField, ev);
            component.drillCurrentFields.push(makeField({ name: 'added' }));
            component.markDirty();

            expect(component.hasUnsavedChanges).toBe(true);
            component.saveAll();
            expect(component.updated).toEqual([expect.objectContaining(sub)]);
            expect(component.updated[0].fields.map((f: any) => f.name)).toEqual(['s', 'added']);
        });

        it('goes back to saved when the added field is removed again', () => {
            const { component, refField } = setup();

            component.enterSubSchema(refField, ev);
            const added = makeField({ name: 'added' });
            component.drillCurrentFields.push(added);
            component.markDirty();
            component.drillCurrentFields.splice(component.drillCurrentFields.indexOf(added), 1);
            component.markDirty();

            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('keeps the edit when the sidebar list is reloaded while drilled in', () => {
            const { component, sub, refField } = setup();
            component.enterSubSchema(refField, ev);
            component.drillCurrentFields.push(makeField({ name: 'added' }));
            component.markDirty();

            component.schemas = [];
            component.loadSchemas('topic-1');

            expect(component.schemas).toContain(sub);
            expect(component.hasUnsavedChanges).toBe(true);
            component.saveAll();
            expect(component.updated).toEqual([expect.objectContaining(sub)]);
        });

        it('lets the sub-schema leave the list once it is saved and closed', () => {
            const { component, sub, refField } = setup();
            component.enterSubSchema(refField, ev);
            component.drillCurrentFields.push(makeField({ name: 'added' }));
            component.markDirty();
            component.saveAll();
            component.drillClose();

            component.schemas = [];
            component.loadSchemas('topic-1');

            expect(component.schemas).not.toContain(sub);
        });
    });

    describe('opening the drilled sub-schema in a new tab', () => {
        it('opens the sub-schema as the root schema of a new tab', () => {
            const sub: any = makeSchema({ id: 'sub', iri: '#sub', fields: [makeField({ name: 's' })] });
            const root: any = makeSchema({ id: 'root', iri: '#root' });
            const component = createComponent({ schemas: [root, sub], selectedSchema: root });
            component.drillStack = [{ fieldLabel: 'Sub', fields: sub.fields, schemaIri: '#sub' }];
            let queryParams: any = null;
            component.router.createUrlTree = (_cmds: any, extras: any) => { queryParams = extras.queryParams; return {}; };
            component.router.serializeUrl = () => '/schema-configuration?schemaId=sub';
            const open = vi.spyOn(window, 'open').mockImplementation(() => undefined as never);

            component.openDrilledSchemaInNewTab();

            expect(queryParams.schemaId).toBe('sub');
            expect(queryParams.topic).toBe('topic-1');
            expect(open).toHaveBeenCalledWith('/schema-configuration?schemaId=sub', '_blank');
        });

        it('does nothing for a sub-schema that has no id yet', () => {
            const sub: any = makeSchema({ iri: '#sub' });
            const root: any = makeSchema({ id: 'root', iri: '#root' });
            const component = createComponent({ schemas: [root, sub], selectedSchema: root });
            component.drillStack = [{ fieldLabel: 'Sub', fields: [], schemaIri: '#sub' }];
            const open = vi.spyOn(window, 'open').mockImplementation(() => undefined as never);

            component.openDrilledSchemaInNewTab();

            expect(open).not.toHaveBeenCalled();
        });
    });

    describe('the System tab', () => {
        // A system schema exists only through the /schemas/system routes, with the Standard Registry or
        // User entity: anything else is stored as a plain draft that no system list shows.
        function systemComponent(state: any = {}): any {
            const component = createComponent({ ...state, type: 'system' });
            component.schemaService.createSystemSchemas = (s: any) => { component.created.push(s); return of({ ...s, id: 'sys-1' }); };
            component.schemaService.getSystemSchemas = vi.fn(() => of({ body: [makeSchema({ id: 'sys-1' })], headers: { get: () => '1' } }));
            component.schemaService.getSchemasByPage = vi.fn(() => of({ body: [], headers: { get: () => '0' } }));
            component.schemaService.create = vi.fn(() => of([]));
            return component;
        }

        it('offers only the Standard Registry and User entities for the schema', () => {
            const component = systemComponent();

            expect(component.schemaEntityOptions.map((o: any) => o.value)).toEqual([SchemaEntity.STANDARD_REGISTRY, SchemaEntity.USER]);
        });

        it('keeps the usual entities outside the System tab', () => {
            const component = createComponent();

            expect(component.schemaEntityOptions.map((o: any) => o.value)).toEqual([SchemaEntity.NONE, SchemaEntity.VC, SchemaEntity.EVC]);
        });

        it('starts a new schema as a Standard Registry schema', () => {
            const component = systemComponent();
            component.newSchemaName = 'New system schema';

            component.saveNewSchema();

            expect(component.selectedSchema.entity).toBe(SchemaEntity.STANDARD_REGISTRY);
        });

        it('creates a new schema through the system schema route', () => {
            const fresh = makeSchema({ uuid: 'u-new', entity: SchemaEntity.USER, fields: [makeField()] });
            fresh.id = undefined;
            fresh._id = undefined;
            const component = systemComponent({ schemas: [fresh], selectedSchema: fresh, dirtyIds: ['new:u-new'], newKeys: ['new:u-new'] });

            component.saveAll();

            expect(component.schemaService.create).not.toHaveBeenCalled();
            expect(component.created.map((s: any) => s.uuid)).toEqual(['u-new']);
            expect(fresh.id).toBe('sys-1');
            expect(component.hasUnsavedChanges).toBe(false);
        });

        it('lists the system schemas in the sidebar', () => {
            const component = systemComponent();

            component.loadSchemas('');

            expect(component.schemaService.getSchemasByPage).not.toHaveBeenCalled();
            expect(component.schemas.map((s: any) => s.id)).toEqual(['sys-1']);
        });

        it('deletes a schema through the system schema route', () => {
            const schema: any = makeSchema({ id: 'sys-1' });
            const component = systemComponent({ schemas: [schema], selectedSchema: schema });
            component.schemaService.getSchemaDeletionPreview = () => of({ deletableChildren: [], blockedChildren: [] });
            component.schemaService.delete = vi.fn(() => of({ taskId: 'generic' }));
            component.schemaService.deleteSystemSchema = vi.fn(() => of({ taskId: 'system' }));
            component.router.createUrlTree = () => ({});
            component.router.serializeUrl = () => '/schema-configuration';
            component.router.navigate = vi.fn(() => Promise.resolve(true));
            component.dialogService = { open: () => ({ onClose: of({ action: 'Delete', includeChildren: false }) }) };

            component.onDeleteSchema(schema);

            expect(component.schemaService.delete).not.toHaveBeenCalled();
            expect(component.schemaService.deleteSystemSchema).toHaveBeenCalledWith('sys-1');
            expect(component.router.navigate).toHaveBeenCalledWith(['task', 'system'], expect.anything());
        });
    });

    describe('editor place across a page reload', () => {
        const key = 'sc-editor-location';
        const where = '/schema-configuration|root';

        afterEach(() => sessionStorage.removeItem(key));

        function placeComponent(): any {
            const deep: any = makeSchema({ id: 'deep', iri: '#deep', fields: [makeField({ name: 'leaf' })] });
            const toDeep = makeField({ name: 'toDeep', type: '#deep', isRef: true, fields: deep.fields });
            const middle: any = makeSchema({ id: 'middle', iri: '#middle', fields: [toDeep] });
            const toMiddle = makeField({ name: 'toMiddle', type: '#middle', isRef: true, fields: middle.fields });
            const root: any = makeSchema({ id: 'root', iri: '#root', fields: [makeField({ name: 'text' }), toMiddle] });
            const component = createComponent({ schemas: [root, middle, deep], selectedSchema: root });
            stubDrillPlumbing(component);
            component.route = { snapshot: { queryParamMap: { get: () => 'root' } } };
            component.pendingSubSchemaLoads = 0;
            component.schemaLoading = false;
            component.templateLoading = false;
            component.activeTab = 'builder';
            component.activeDrillTab = 'fields';
            component.rebuildPreview = () => { };
            component.loadPreviewFormulas = () => { };
            component.previewBuiltFor = { schema: null, version: 0, path: '' };
            component.reloads = 0;
            component.reloadPage = () => { component.reloads++; };
            return { component, root, middle, deep, toMiddle, toDeep };
        }

        function store(place: any): void {
            sessionStorage.setItem(key, JSON.stringify({ where, path: [], field: '', tab: 'builder', drillTab: 'fields', ...place }));
        }

        function drillPath(component: any): string[] {
            return component.drillStack.map((e: any) => e.fieldName);
        }

        it('saves the screen, schema, drill path, field and tabs when the page unloads', () => {
            const { component, toMiddle, toDeep } = placeComponent();
            component.enterSubSchema(toMiddle, new Event('click'));
            component.selectedField = toDeep;
            component.activeTab = 'preview';
            component.activeDrillTab = 'conditions';

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '')).toEqual({
                where, path: ['toMiddle'], field: 'toDeep', tab: 'preview', drillTab: 'conditions'
            });
        });

        it('opens the saved path, field and tabs once nothing is loading', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle', 'toDeep'], field: 'leaf', tab: 'preview', drillTab: 'conditions' });
            component.restorePlace = component.takePlace();
            component.schemasLoading = true;

            component.ngDoCheck();
            expect(component.isDrilling).toBe(false);
            expect(component.restoringPlace).toBe(true);

            component.schemasLoading = false;
            component.ngDoCheck();

            expect(drillPath(component)).toEqual(['toMiddle', 'toDeep']);
            expect(component.selectedField.name).toBe('leaf');
            expect(component.activeTab).toBe('preview');
            expect(component.activeDrillTab).toBe('conditions');
            expect(component.restoringPlace).toBe(false);
        });

        it('waits while the schema, a sub-schema or the template is loading', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'] });
            component.restorePlace = component.takePlace();
            for (const flag of ['schemaLoading', 'templateLoading']) {
                component[flag] = true;
                component.ngDoCheck();
                expect(component.isDrilling).toBe(false);
                component[flag] = false;
            }
            component.pendingSubSchemaLoads = 1;
            component.ngDoCheck();
            expect(component.isDrilling).toBe(false);

            component.pendingSubSchemaLoads = 0;
            component.ngDoCheck();
            expect(drillPath(component)).toEqual(['toMiddle']);
        });

        it('waits for a sub-schema whose target is still loading instead of stopping above it', () => {
            const { component, root, deep } = placeComponent();
            component.schemas = [root, deep];
            store({ path: ['toMiddle'] });
            component.restorePlace = component.takePlace();
            component.pendingSubSchemaLoads = 1;
            component.ngDoCheck();
            expect(component.restoringPlace).toBe(true);

            component.schemas = [root, makeSchema({ id: 'middle', iri: '#middle', fields: [] }), deep];
            component.pendingSubSchemaLoads = 0;
            component.ngDoCheck();

            expect(drillPath(component)).toEqual(['toMiddle']);
        });

        it('stops quietly at the last level that still exists', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle', 'gone'], field: 'toDeep' });
            component.restorePlace = component.takePlace();

            component.ngDoCheck();

            expect(drillPath(component)).toEqual(['toMiddle']);
            expect(component.selectedField).toBeNull();
            expect(component.restoringPlace).toBe(false);
        });

        it('ignores a place saved for another schema or another screen', () => {
            const { component } = placeComponent();
            store({ where: '/schema-configuration|other', path: ['toMiddle'] });
            expect(component.takePlace()).toBeNull();
            store({ where: '/schema-template-preview|root', path: ['toMiddle'] });
            expect(component.takePlace()).toBeNull();
            expect(sessionStorage.getItem(key)).toBeNull();
        });

        it('ignores a damaged record', () => {
            const { component } = placeComponent();
            sessionStorage.setItem(key, '{not json');
            expect(component.takePlace()).toBeNull();
            sessionStorage.setItem(key, JSON.stringify({ where, path: 'toMiddle' }));
            expect(component.takePlace()).toBeNull();
            expect(component.takePlace()).toBeNull();
        });

        it('saves the same place again when the page unloads before it was opened', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle', 'toDeep'], field: 'leaf' });
            component.restorePlace = component.takePlace();
            component.schemaLoading = true;
            component.ngDoCheck();

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '').path).toEqual(['toMiddle', 'toDeep']);
        });

        it('does not save a drill left over from another root schema', () => {
            const { component, toMiddle } = placeComponent();
            component.enterSubSchema(toMiddle, new Event('click'));
            component.selectedSchema = makeSchema({ id: 'first', iri: '#first', fields: [makeField({ name: 'toMiddle' })] });
            component.activeTab = 'preview';

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '')).toEqual(expect.objectContaining({
                where: '/schema-configuration|first', path: []
            }));
        });

        it('shows the formulas on an open Preview when they arrive after it opened', () => {
            const response = new Subject<any>();
            const formulasService: any = {
                getFormulas: () => response,
                parsePage: (body: any) => ({ page: body, count: body.length }),
            };
            const args: any[] = new Array(17).fill({});
            args[1] = { url: '/schema-configuration' };
            args[13] = formulasService;
            const component: any = Reflect.construct(SchemasConfigurationComponent, args);
            component.schemas = [];
            component.activeTab = 'preview';
            component.fieldFormulas.policy = { id: 'p1' };
            component.fieldFormulas.loadFormulas('p1', false);
            component.loadPreviewFormulas();
            expect(component.previewFormulas).toBeNull();

            response.next([{
                id: 'd1', name: 'Doc', config: {
                    formulas: [{ uuid: 'v1', type: 'variable', name: 'V', description: '', link: { type: 'schema', entityId: '#root', item: 'text' } }],
                    files: []
                }
            }]);
            response.complete();

            expect(component.previewFormulas.getFields('#root')['#root/text']).toBeDefined();
        });

        it('keeps the whole saved path when the page unloads while an entered level is still loading', () => {
            const { component } = placeComponent();
            const enter = component.enterSubSchema.bind(component);
            component.enterSubSchema = (field: any, event: Event) => { enter(field, event); component.pendingSubSchemaLoads = 1; };
            store({ path: ['toMiddle', 'toDeep'], field: 'leaf' });
            component.restorePlace = component.takePlace();
            component.ngDoCheck();
            expect(drillPath(component)).toEqual(['toMiddle']);

            component.rememberPlace();

            const next = placeComponent().component;
            next.restorePlace = next.takePlace();
            expect(next.restorePlace.path).toEqual(['toMiddle', 'toDeep']);
            next.ngDoCheck();
            expect(drillPath(next)).toEqual(['toMiddle', 'toDeep']);
            expect(next.selectedField.name).toBe('leaf');
        });

        it('drops the saved place when another schema opens before it was restored', () => {
            const { component, toMiddle } = placeComponent();
            store({ path: ['toMiddle'], tab: 'preview' });
            component.restorePlace = component.takePlace();
            component.schemaLoading = true;
            component.ngDoCheck();

            component.selectedSchema = makeSchema({ id: 'first', iri: '#first', fields: [makeField({ ...toMiddle })] });
            component.schemaLoading = false;
            component.ngDoCheck();

            expect(component.isDrilling).toBe(false);
            expect(component.activeTab).toBe('builder');
            expect(component.restoringPlace).toBe(false);
        });

        it('keeps Builder and Fields when the saved path stops above a missing level', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle', 'gone'], tab: 'preview', drillTab: 'conditions' });
            component.restorePlace = component.takePlace();

            component.ngDoCheck();

            expect(drillPath(component)).toEqual(['toMiddle']);
            expect(component.activeTab).toBe('builder');
            expect(component.activeDrillTab).toBe('fields');
        });

        it('keeps the path when a new schema gets its id on the first save', () => {
            const { component, root, toMiddle } = placeComponent();
            root.id = undefined;
            root._id = undefined;
            component.enterSubSchema(toMiddle, new Event('click'));
            root.id = 'root';
            root._id = 'root';

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '').path).toEqual(['toMiddle']);
        });

        it('does not save a path whose levels were opened under different root schemas', () => {
            const { component, root, toMiddle, toDeep } = placeComponent();
            component.enterSubSchema(toMiddle, new Event('click'));
            component.selectedSchema = makeSchema({ id: 'first', iri: '#first', fields: [] });
            component.enterSubSchema(toDeep, new Event('click'));
            component.selectedSchema = root;
            component.activeTab = 'preview';

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '').path).toEqual([]);
        });

        it('does not save a drill opened in another version of the same schema', () => {
            const { component, root, toMiddle } = placeComponent();
            component.enterSubSchema(toMiddle, new Event('click'));
            component.selectedSchema = makeSchema({ id: 'second', iri: '#second', uuid: root.uuid, fields: [toMiddle] });
            component.activeTab = 'preview';

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '').path).toEqual([]);
        });

        it('saves nothing at the root when only the hidden drilled tab is Conditions', () => {
            const { component } = placeComponent();
            component.activeDrillTab = 'conditions';

            component.rememberPlace();

            expect(sessionStorage.getItem(key)).toBeNull();
        });

        it('waits while the root schema is still loading after a refresh', () => {
            const { component, root } = placeComponent();
            store({ path: ['toMiddle'] });
            component.restorePlace = component.takePlace();
            component.selectedSchema = null;
            component.schemaLoading = true;

            component.ngDoCheck();
            expect(component.restoringPlace).toBe(true);

            component.selectedSchema = root;
            component.schemaLoading = false;
            component.ngDoCheck();

            expect(drillPath(component)).toEqual(['toMiddle']);
            expect(component.restoringPlace).toBe(false);
        });

        it('stops at the root when the saved path names a plain field', () => {
            const { component } = placeComponent();
            store({ path: ['text'] });
            component.restorePlace = component.takePlace();

            component.ngDoCheck();

            expect(drillPath(component)).toEqual([]);
            expect(component.restoringPlace).toBe(false);
        });

        it('selects a saved field that sits inside a condition', () => {
            const { component, root } = placeComponent();
            const inside = makeField({ name: 'inside' });
            root.conditions = [{ thenFields: [inside], elseFields: [] }];
            store({ field: 'inside', tab: 'preview' });
            component.restorePlace = component.takePlace();

            component.ngDoCheck();

            expect(component.selectedField).toBe(inside);
        });

        it('reopens a sub-schema entered from a condition', () => {
            const { component, root, middle } = placeComponent();
            const inside = makeField({ name: 'inside', type: '#middle', isRef: true, fields: middle.fields });
            root.conditions = [{ thenFields: [], elseFields: [inside] }];
            store({ path: ['inside'] });
            component.restorePlace = component.takePlace();

            component.ngDoCheck();

            expect(drillPath(component)).toEqual(['inside']);
            expect(component.drillStack[0].field).toBe(inside);
        });

        it('reads the saved place when the editor starts', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'] });

            try {
                component.ngOnInit();
            } catch {
            }

            expect(component.restoringPlace).toBe(true);
            expect(sessionStorage.getItem(key)).toBeNull();
        });

        it('does not show the New schema dialog when Back leads to it during the restore', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'] });
            component.restorePlace = component.takePlace();
            component.schemasLoading = true;
            component.ngDoCheck();

            component.route = { snapshot: { queryParamMap: { get: () => null } } };
            component.showNewSchemaDialog = true;
            component.ngDoCheck();

            expect(component.showNewSchemaDialog).toBe(false);
            expect(component.restoringPlace).toBe(true);
            expect(component.reloads).toBe(1);
        });

        it('removes a record left in storage when the page is shown again from the browser cache', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'] });

            component.forgetPlace();

            expect(sessionStorage.getItem(key)).toBeNull();
        });

        it('saves nothing when the editor is at the root on Builder with no field', () => {
            const { component } = placeComponent();

            component.rememberPlace();

            expect(sessionStorage.getItem(key)).toBeNull();
        });

        it('still saves a selected root field and an open Preview', () => {
            const { component, root } = placeComponent();
            component.selectedField = root.fields[0];
            component.rememberPlace();
            expect(JSON.parse(sessionStorage.getItem(key) || '').field).toBe('text');

            sessionStorage.removeItem(key);
            component.selectedField = null;
            component.activeTab = 'preview';
            component.rememberPlace();
            expect(JSON.parse(sessionStorage.getItem(key) || '').tab).toBe('preview');
        });

        it('shows the normal error without a reload when the schema fails to load at the same address', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'] });
            component.restorePlace = component.takePlace();
            component.selectedSchema = null;

            component.ngDoCheck();

            expect(component.restoringPlace).toBe(false);
            expect(component.reloads).toBe(0);
        });

        it('reloads the page when Back opens another schema during the restore', () => {
            const { component } = placeComponent();
            const enter = component.enterSubSchema.bind(component);
            component.enterSubSchema = (field: any, event: Event) => { enter(field, event); component.pendingSubSchemaLoads = 1; };
            store({ path: ['toMiddle', 'toDeep'] });
            component.restorePlace = component.takePlace();
            component.ngDoCheck();
            expect(drillPath(component)).toEqual(['toMiddle']);

            component.route = { snapshot: { queryParamMap: { get: () => 'first' } } };
            component.selectedSchema = makeSchema({ id: 'first', iri: '#first', fields: [makeField({ name: 'other' })] });
            component.pendingSubSchemaLoads = 0;
            component.ngDoCheck();

            expect(component.reloads).toBe(1);
            expect(component.restoringPlace).toBe(true);
            expect(drillPath(component)).toEqual(['toMiddle']);
        });

        it('does not continue the restore when Back asks for another schema that fails to load', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'] });
            component.restorePlace = component.takePlace();
            component.schemasLoading = true;
            component.ngDoCheck();

            component.route = { snapshot: { queryParamMap: { get: () => 'first' } } };
            component.schemasLoading = false;
            component.ngDoCheck();

            expect(component.reloads).toBe(1);
            expect(component.restoringPlace).toBe(true);
            expect(component.isDrilling).toBe(false);
        });

        it('does not save a drill from another root even when that root has the same field to the same child', () => {
            const { component, toMiddle } = placeComponent();
            component.enterSubSchema(toMiddle, new Event('click'));
            component.selectedSchema = makeSchema({ id: 'first', iri: '#first', fields: [makeField({ ...toMiddle })] });
            component.activeTab = 'preview';

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '').path).toEqual([]);
        });

        it('keeps the editor blocked and reloads when Back opens a screen without a schema while loading', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'] });
            component.restorePlace = component.takePlace();
            component.schemasLoading = true;
            component.ngDoCheck();
            expect(component.restoringPlace).toBe(true);

            component.route = { snapshot: { queryParamMap: { get: () => null } } };
            component.ngDoCheck();

            expect(component.restoringPlace).toBe(true);
            expect(component.reloads).toBe(1);
        });

        it('opens the saved one of two fields that point to the same sub-schema', () => {
            const { component, root, middle } = placeComponent();
            const first = makeField({ name: 'first', type: '#middle', isRef: true, fields: middle.fields });
            const second = makeField({ name: 'second', type: '#middle', isRef: true, fields: middle.fields });
            root.fields = [first, second];
            store({ path: ['second'] });
            component.restorePlace = component.takePlace();

            component.ngDoCheck();

            expect(drillPath(component)).toEqual(['second']);
            expect(component.drillStack[0].field).toBe(second);
        });

        it('does not save a field selected in a drill left over from another root schema', () => {
            const { component, toMiddle, toDeep } = placeComponent();
            component.enterSubSchema(toMiddle, new Event('click'));
            component.selectedField = toDeep;
            component.selectedSchema = makeSchema({ id: 'first', iri: '#first', fields: [makeField({ name: 'toDeep' })] });
            component.activeTab = 'preview';

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '').field).toBe('');
        });

        it('keeps the drill path when the same root schema is parsed again', () => {
            const { component, root, toMiddle } = placeComponent();
            component.enterSubSchema(toMiddle, new Event('click'));
            component.selectedSchema = makeSchema({ ...root, fields: root.fields.map((f: any) => makeField({ ...f })) });

            component.rememberPlace();

            expect(JSON.parse(sessionStorage.getItem(key) || '').path).toEqual(['toMiddle']);
        });

        it('restores nothing when the address has no schema', () => {
            const { component } = placeComponent();
            component.route = { snapshot: { queryParamMap: { get: () => null } } };
            sessionStorage.setItem(key, JSON.stringify({ where: '/schema-configuration|', path: [], field: '', tab: 'preview', drillTab: 'fields' }));
            expect(component.takePlace()).toBeNull();
        });

        it('ignores a record whose values have the wrong types', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'], field: { name: 'toDeep' } });
            expect(component.takePlace()).toBeNull();
            store({ path: ['toMiddle'], tab: 1 });
            expect(component.takePlace()).toBeNull();
            store({ path: ['toMiddle', 2] });
            expect(component.takePlace()).toBeNull();
        });

        it('forgets the place when the user leaves the editor inside the app', () => {
            const { component } = placeComponent();
            store({ path: ['toMiddle'] });
            component.clearReorder = () => { };
            component.ngOnDestroy();
            expect(sessionStorage.getItem(key)).toBeNull();
        });

        it('keeps the place and canvas tab after the editor is destroyed, so the next editor opens them as after a refresh', () => {
            const canvasKey = 'sc-active-canvas-tab';
            const { component, toMiddle, toDeep } = placeComponent();
            component.canvasTabStorageKey = canvasKey;
            component.clearReorder = () => { };
            component.enterSubSchema(toMiddle, new Event('click'));
            component.selectedField = toDeep;
            component.activeTab = 'preview';
            component.activeCanvasTab = 'links';

            component.ngOnDestroy();
            component.keepPlace();

            const next = placeComponent().component;
            next.canvasTabStorageKey = canvasKey;
            next.restoreCanvasTab();
            next.restorePlace = next.takePlace();
            next.ngDoCheck();
            sessionStorage.removeItem(canvasKey);

            expect(drillPath(next)).toEqual(['toMiddle']);
            expect(next.selectedField.name).toBe('toDeep');
            expect(next.activeTab).toBe('preview');
            expect(next.activeCanvasTab).toBe('links');
        });

        it('applies no saved field or tabs to a level whose sub-schema failed to load', () => {
            const { component, toMiddle, middle } = placeComponent();
            component.enterSubSchema(toMiddle, new Event('click'));
            component.restorePlace = { where, path: ['toMiddle'], field: 'toDeep', tab: 'preview', drillTab: 'conditions' };
            component.schemaService.getSchemaWithSubSchemas = () => throwError(() => ({ error: { message: 'down' } }));
            component.reportError = () => { };

            component.hydrateSubSchemaFields(middle);
            component.ngDoCheck();

            expect(drillPath(component)).toEqual(['toMiddle']);
            expect(component.selectedField).toBeNull();
            expect(component.activeTab).toBe('builder');
            expect(component.activeDrillTab).toBe('fields');
            expect(component.restoringPlace).toBe(false);
        });

        it('keeps the loading cover and reloads when a sub-schema fails after the address showed another schema', () => {
            const { component, middle } = placeComponent();
            component.restorePlace = { where, path: ['toMiddle', 'toDeep'], field: 'leaf', tab: 'preview', drillTab: 'conditions' };
            component.route = { snapshot: { queryParamMap: { get: () => 'other' } } };
            component.schemaService.getSchemaWithSubSchemas = () => throwError(() => ({ error: { message: 'down' } }));
            component.reportError = () => { };

            component.hydrateSubSchemaFields(middle);
            component.ngDoCheck();

            expect(component.reloads).toBeGreaterThan(0);
            expect(component.restoringPlace).toBe(true);
        });
    });

    describe('reads that end with the editor', () => {
        it('keeps one applied-template request while searches come and go, and ends it with the editor', () => {
            const component = createComponent({});
            component.appliedTemplateListByTopic = new Map();
            let starts = 0;
            let ended = 0;
            component.schemaTemplatesService = {
                getAppliedByPolicyTopic: () => new Observable<any>(() => { starts++; return () => { ended++; }; })
            };

            const first = component.getAppliedTemplatesForTopic('topic-1').subscribe();
            first.unsubscribe();
            component.getAppliedTemplatesForTopic('topic-1').subscribe();
            expect(starts).toBe(1);
            expect(ended).toBe(0);

            component.destroy$.next();
            expect(ended).toBe(1);
        });

        it('ends the formula read of its own formula model when the editor is destroyed', () => {
            let ended = 0;
            const formulasService: any = {
                getFormulas: () => new Observable<any>(() => () => { ended++; }),
            };
            const args: any[] = new Array(17).fill({});
            args[1] = { url: '/schema-configuration' };
            args[13] = formulasService;
            const component: any = Reflect.construct(SchemasConfigurationComponent, args);
            component.fieldFormulas.loadFormulas('p1', false);
            expect(ended).toBe(0);

            component.destroy$.next();

            expect(ended).toBe(1);
        });
    });
});
