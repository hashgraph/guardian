import { RequestDocumentFormComponent } from '../../policy-engine/policy-viewer/blocks/request-document-block/form/request-document-form.component';
import { UntypedFormGroup } from '@angular/forms';
import { ISchemaDocument, Schema, SchemaDataTypes } from '@guardian/interfaces';
import { FieldForm, IFieldControl, IFieldIndexControl } from './field-form';
import { SchemaFormComponent } from '../schema-form/schema-form.component';

const link = {
    field: ['instances'],
    on: ['locations'],
    kind: 'array',
    title: ['instanceName'],
    valueMappings: [{ source: ['instanceName'], target: ['copiedName'] }],
};

const comment = (dependencies: any[]): string => JSON.stringify({
    '@id': 'ctx:#u-1&1.0.0',
    term: 'u-1&1.0.0',
    arrayDependencies: dependencies,
});

const arrayOf = (ref: string): any => ({ type: 'array', items: { $ref: ref } });

const subSchema = (id: string, property: string): any => ({
    $id: id,
    title: id,
    description: id,
    type: 'object',
    properties: { [property]: { type: 'string', title: property, description: property } },
    required: [],
});

const documentOf = (dependencies: any[], extra: boolean = false): any => {
    const properties: any = {
        locations: arrayOf('#loc'),
        instances: arrayOf('#inst'),
    };
    const defs: any = {
        '#loc': subSchema('#loc', 'instanceName'),
        '#inst': subSchema('#inst', 'copiedName'),
    };
    if (extra) {
        properties.reports = arrayOf('#rep');
        defs['#rep'] = subSchema('#rep', 'reportName');
    }
    return {
        $id: '#u-1&1.0.0',
        $comment: comment(dependencies),
        title: 'Root',
        description: 'Root',
        type: 'object',
        properties,
        required: [],
        $defs: defs,
    };
};

const buildForm = (document: any, preset?: any): FieldForm => {
    const schema = new Schema({ iri: '#u-1&1.0.0', document });
    const form = new FieldForm(new UntypedFormGroup({}));
    form.setData(preset ? { schema, preset } : { schema });
    form.build();
    return form;
};

const controlOf = (form: FieldForm, name: string): IFieldControl<any> => (form.controls || []).find((item) => item.name === name) as IFieldControl<any>;

const entryValue = (item: IFieldControl<any>, index: number, path: string): any => item.list?.[index]?.control?.get(path)?.value;

const setEntryValue = (item: IFieldControl<any>, index: number, path: string, value: string): void => {
    item.list?.[index]?.control?.get(path)?.setValue(value);
};

describe('FieldForm — value formatting after input', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    const cases = [
        { name: 'Date', property: { type: 'string', format: 'date' }, input: '2026-11-29T14:30', expected: '2026-11-29' },
        { name: 'DateTime', property: { type: 'string', format: 'date-time' }, input: '2026-11-29T14:30:49.250',
            expected: new Date(2026, 10, 29, 14, 30).toISOString() },
        { name: 'Time', property: { type: 'string', format: 'time' }, input: '14:30', expected: '14:30:00' },
        { name: 'Number', property: { type: 'number' }, input: '12.5', expected: 12.5 },
        { name: 'Integer', property: { type: 'integer' }, input: '-12', expected: -12 },
        { name: 'invalid Number', property: { type: 'number' }, input: 'abc', expected: 'abc' },
        { name: 'Number with a field pattern', property: { type: 'number', pattern: '^\\+\\d+$' }, input: '+12', expected: 12 },
        { name: 'GeoJSON', property: { type: 'object', $comment: '{"customType":"geo"}' }, input: '{"type":"Point"}',
            expected: { type: 'Point' } },
        { name: 'SentinelHUB', property: { type: 'object', $comment: '{"customType":"sentinel"}' }, input: '{"layer":"TRUE-COLOR"}',
            expected: { layer: 'TRUE-COLOR' } },
    ];

    for (const { name, property, input, expected } of cases) {
        it(`formats ${name} on a control value change without emitting the formatted value`, () => {
            form = buildForm({ ...documentOf([]), properties: { answer: property } });
            const control = form.form.get('answer')!;
            const setValue = vi.spyOn(control, 'setValue');
            control.setValue(input);
            expect(control.value).toEqual(expected);
            expect(setValue).toHaveBeenCalledTimes(2);
            expect(setValue).toHaveBeenLastCalledWith(expected, { emitEvent: false, emitModelToViewChange: false });
        });
    }

    it('keeps an initial unlocked numeric Default as text until input changes', () => {
        form = buildForm({ ...documentOf([]), properties: { amount: { type: 'number', default: '12.5' } } });
        const control = form.form.get('amount')!;
        expect(control.value).toBe('12.5');
        control.setValue('12.5');
        expect(control.value).toBe(12.5);
    });

    it('leaves an ordinary String input without an extra setValue call', () => {
        form = buildForm({ ...documentOf([]), properties: { answer: { type: 'string' } } });
        const control = form.form.get('answer')!;
        const setValue = vi.spyOn(control, 'setValue');
        control.setValue('Verra');
        expect(control.value).toBe('Verra');
        expect(setValue).toHaveBeenCalledTimes(1);
    });
});

describe('FieldForm — repeatable link graph', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    it('maps the source array to its dependent array', () => {
        form = buildForm(documentOf([link]));
        const dependents = form.getDependentArrays(controlOf(form, 'locations'));
        expect(dependents.length).toBe(1);
        expect(dependents[0].control).toBe(controlOf(form, 'instances'));
    });

    it('marks the dependent as managed and the source as not managed', () => {
        form = buildForm(documentOf([link]));
        expect(form.isManagedArray(controlOf(form, 'instances'))).toBe(true);
        expect(form.isManagedArray(controlOf(form, 'locations'))).toBe(false);
    });

    it('ignores a declaration that points at a missing array', () => {
        form = buildForm(documentOf([{ ...link, on: ['nowhere'] }]));
        expect(form.getArrayGroups().size).toBe(0);
    });

    it('ignores a self-link', () => {
        form = buildForm(documentOf([{ ...link, field: ['locations'] }]));
        expect(form.getArrayGroups().size).toBe(0);
    });
});

describe('FieldForm — a schema without repeatable links', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    it('has no groups and no managed arrays', () => {
        form = buildForm(documentOf([]));
        expect(form.getArrayGroups().size).toBe(0);
        expect(form.isManagedArray(controlOf(form, 'instances'))).toBe(false);
    });

    it('does not cascade when an entry is added', () => {
        form = buildForm(documentOf([]));
        form.addItem(controlOf(form, 'locations'));
        expect(controlOf(form, 'locations').list?.length).toBe(1);
        expect(controlOf(form, 'instances').list?.length).toBe(0);
    });
});

describe('FieldForm — synchronized entries', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    it('adding a source entry creates one dependent entry', () => {
        form = buildForm(documentOf([link]));
        form.addItem(controlOf(form, 'locations'));
        expect(controlOf(form, 'locations').list?.length).toBe(1);
        expect(controlOf(form, 'instances').list?.length).toBe(1);
    });

    it('removing a source entry removes the dependent entry at the same index', () => {
        form = buildForm(documentOf([link]));
        const locations = controlOf(form, 'locations');
        form.addItem(locations);
        form.addItem(locations);
        form.removeItem(locations, locations.list![0] as IFieldIndexControl<any>);
        expect(locations.list?.length).toBe(1);
        expect(controlOf(form, 'instances').list?.length).toBe(1);
    });

    it('leaves the values of the remaining entries with their own entries', () => {
        form = buildForm(documentOf([link]));
        const locations = controlOf(form, 'locations');
        form.addItem(locations);
        form.addItem(locations);
        setEntryValue(locations, 0, 'instanceName', 'first');
        setEntryValue(locations, 1, 'instanceName', 'second');
        form.removeItem(locations, locations.list![0] as IFieldIndexControl<any>);
        expect(entryValue(locations, 0, 'instanceName')).toBe('second');
        expect(entryValue(controlOf(form, 'instances'), 0, 'copiedName')).toBe('second');
    });

    it('cascades through a chain of two links', () => {
        const chain = [
            { field: ['instances'], on: ['locations'], kind: 'array' },
            { field: ['reports'], on: ['instances'], kind: 'array' },
        ];
        form = buildForm(documentOf(chain, true));
        form.addItem(controlOf(form, 'locations'));
        expect(controlOf(form, 'instances').list?.length).toBe(1);
        expect(controlOf(form, 'reports').list?.length).toBe(1);
    });

    it('terminates on a declaration that closes a cycle', () => {
        const cycle = [
            { field: ['instances'], on: ['locations'], kind: 'array' },
            { field: ['locations'], on: ['instances'], kind: 'array' },
        ];
        form = buildForm(documentOf(cycle));
        form.addItem(controlOf(form, 'locations'));
        expect(controlOf(form, 'locations').list?.length).toBe(1);
        expect(controlOf(form, 'instances').list?.length).toBe(1);
    });
});

describe('FieldForm — alignment when a document is opened', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    it('appends the dependent entries a stored document is missing', () => {
        form = buildForm(documentOf([link]), {
            locations: [{ instanceName: 'a' }, { instanceName: 'b' }],
        });
        expect(controlOf(form, 'locations').list?.length).toBe(2);
        expect(controlOf(form, 'instances').list?.length).toBe(2);
    });

    it('keeps extra dependent entries instead of deleting user data', () => {
        form = buildForm(documentOf([link]), {
            locations: [{ instanceName: 'a' }],
            instances: [{ copiedName: 'x' }, { copiedName: 'y' }],
        });
        expect(controlOf(form, 'instances').list?.length).toBe(2);
    });
});

describe('FieldForm — copied values', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    it('copies a mapped value into the dependent entry at the same index', () => {
        form = buildForm(documentOf([link]), {
            locations: [{ instanceName: 'first' }, { instanceName: 'second' }],
        });
        const instances = controlOf(form, 'instances');
        expect(entryValue(instances, 0, 'copiedName')).toBe('first');
        expect(entryValue(instances, 1, 'copiedName')).toBe('second');
    });

    it('disables the copied control so it cannot be typed into', () => {
        form = buildForm(documentOf([link]), { locations: [{ instanceName: 'first' }] });
        const copied = controlOf(form, 'instances').list?.[0]?.control?.get('copiedName');
        expect(copied?.disabled).toBe(true);
    });

    it('re-copies when the source value changes after the form is built', () => {
        form = buildForm(documentOf([link]));
        const locations = controlOf(form, 'locations');
        form.addItem(locations);
        setEntryValue(locations, 0, 'instanceName', 'typed later');
        expect(entryValue(controlOf(form, 'instances'), 0, 'copiedName')).toBe('typed later');
    });

    it('leaves the dependent untouched when the link declares no pairs', () => {
        const noPairs = [{ field: ['instances'], on: ['locations'], kind: 'array' }];
        form = buildForm(documentOf(noPairs), { locations: [{ instanceName: 'first' }] });
        const copied = controlOf(form, 'instances').list?.[0]?.control?.get('copiedName');
        expect(copied?.value).toBeFalsy();
        expect(copied?.disabled).toBe(false);
    });
});

describe('FieldForm — linked answers from a locked Default', () => {
    const onward = {
        field: ['reports'],
        on: ['instances'],
        kind: 'array',
        valueMappings: [{ source: ['copiedName'], target: ['reportName'] }],
    };
    let form: FieldForm;

    afterEach(() => form?.destroy());

    function makeForm(locked: boolean, chained: boolean, approval?: 'readonly' | 'required') {
        const document = documentOf(chained ? [link, onward] : [link], chained);
        Object.assign(document.$defs['#loc'].properties.instanceName, {
            type: 'number', default: 12.5,
            ...(locked ? { $comment: '{"defaultReadOnly":true}' } : {}),
        });
        document.$defs['#inst'].properties.copiedName.type = 'number';
        if (chained) {
            document.$defs['#rep'].properties.reportName.type = 'number';
        }
        if (approval) {
            document.properties.approval = { type: 'string' };
            if (approval === 'required') {
                document.required = ['approval'];
            }
        }
        const model = new FieldForm(new UntypedFormGroup({}));
        model.setData({
            schema: new Schema({ iri: '#u-1&1.0.0', document }),
            preset: { locations: [{ instanceName: 12.5 }], ...(approval === 'readonly' ? { approval: 'Preset' } : {}) },
            ...(approval === 'readonly' ? { readonlyFields: [{ name: 'approval' }] } : {}),
        });
        model.build();
        return model;
    }

    const isReady = (model: FieldForm): boolean => Reflect.apply(
        Reflect.get(RequestDocumentFormComponent.prototype, 'isFormReady'),
        { dataForm: model.form, formRoot: { model } },
        []
    );

    it('can submit a form with only a locked source and two linked answers', () => {
        form = makeForm(true, true);
        expect(form.form.getRawValue()).toEqual({
            locations: [{ instanceName: 12.5 }], instances: [{ copiedName: 12.5 }], reports: [{ reportName: 12.5 }],
        });
        expect(form.form.disabled).toBe(true);
        expect(form.hasOnlyReadOnlyDefaults(form.form, true)).toBe(true);
        expect(isReady(form)).toBe(true);
    });

    it('keeps a locked chain ready after adding and removing a source row', () => {
        form = makeForm(true, true);
        const locations = controlOf(form, 'locations');
        form.addItem(locations);
        expect(form.form.get('reports.1.reportName')?.value).toBe(12.5);
        expect(isReady(form)).toBe(true);
        form.removeItem(locations, locations.list![0]);
        expect(form.form.get('reports.0.reportName')?.value).toBe(12.5);
        expect(form.form.get('reports.1')).toBeNull();
        expect(isReady(form)).toBe(true);
    });

    it('keeps an editable source and a direct locked link ready for submission', () => {
        form = makeForm(false, true);
        expect(form.form.valid).toBe(true);
        expect(form.form.get('reports.0.reportName')?.value).toBe(12.5);
        expect(isReady(form)).toBe(true);
        form.destroy();

        form = makeForm(true, false);
        expect(form.form.disabled).toBe(true);
        expect(isReady(form)).toBe(true);
    });

    it('blocks a locked chain with an unrelated readonly preset', () => {
        vi.useFakeTimers();
        try {
            form = makeForm(true, true, 'readonly');
            vi.runOnlyPendingTimers();
            expect(form.form.get('approval')?.disabled).toBe(true);
            expect(form.form.disabled).toBe(true);
            expect(isReady(form)).toBe(false);
        } finally {
            vi.useRealTimers();
        }
    });

    it('keeps a container removable when its answers come from a locked source and its link', () => {
        const canEdit = (model: FieldForm): boolean => Reflect.apply(
            Reflect.get(SchemaFormComponent.prototype, 'canEditContainer'),
            { formModel: model },
            [{ control: model.form, readonly: false }]
        );

        form = makeForm(true, false);
        expect(form.form.disabled).toBe(true);
        expect(canEdit(form)).toBe(true);
        form.destroy();

        form = makeForm(false, false);
        expect(form.form.disabled).toBe(false);
        expect(canEdit(form)).toBe(true);
        form.destroy();

        const document = documentOf([]);
        Object.assign(document.$defs['#loc'].properties.instanceName, {
            type: 'number', default: 12.5, $comment: '{"defaultReadOnly":true}',
        });
        form = buildForm(document, { locations: [{ instanceName: 12.5 }] });
        expect(canEdit(form)).toBe(true);
    });

    it('keeps an optional section removable when its copied answers come from a list outside it', () => {
        const build = (sourceLocked: boolean, noteLocked: boolean): FieldForm => {
            const document = documentOf([{ ...link, field: ['section', 'instances'] }]);
            Object.assign(document.$defs['#loc'].properties.instanceName, {
                type: 'number', default: 12.5,
                ...(sourceLocked ? { $comment: '{"defaultReadOnly":true}' } : {}),
            });
            document.$defs['#inst'].properties.copiedName.type = 'number';
            delete document.properties.instances;
            document.properties.section = { $ref: '#sec' };
            document.$defs['#sec'] = {
                $id: '#sec', title: '#sec', description: '#sec', type: 'object', required: [],
                properties: {
                    note: { type: 'string', title: 'note', description: 'note', default: 'A',
                        ...(noteLocked ? { $comment: '{"defaultReadOnly":true}' } : {}) },
                    instances: arrayOf('#inst'),
                },
            };
            return buildForm(document, { locations: [{ instanceName: 12.5 }], section: {} });
        };
        const canEditSection = (model: FieldForm): boolean => Reflect.apply(
            Reflect.get(SchemaFormComponent.prototype, 'canEditContainer'),
            { formModel: model },
            [{ control: model.form.get('section'), readonly: false }]
        );

        const cases = [[true, true], [true, false], [false, true], [false, false]];
        cases.forEach(([sourceLocked, noteLocked], index) => {
            if (index) { form.destroy(); }
            form = build(sourceLocked, noteLocked);
            expect(form.form.get('section.instances.0.copiedName')?.value).toBe(12.5);
            expect(form.form.get('section')?.disabled).toBe(noteLocked);
            expect(canEditSection(form)).toBe(true);
            expect(form.hasOnlyReadOnlyDefaults(form.form.get('section')!, true)).toBe(false);
        });
    });

    it('blocks a locked chain with an empty required answer', () => {
        form = makeForm(true, true, 'required');
        expect(form.form.get('approval')?.invalid).toBe(true);
        expect(isReady(form)).toBe(false);
    });
});

describe('FieldForm — entry titles', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    it('labels a dependent entry with the source value at the same index', () => {
        form = buildForm(documentOf([link]), {
            locations: [{ instanceName: 'first' }, { instanceName: 'second' }],
        });
        const instances = controlOf(form, 'instances');
        expect(form.getEntryTitle(instances, instances.list![1])).toBe('second');
    });

    it('labels a source entry with its own value', () => {
        form = buildForm(documentOf([link]), { locations: [{ instanceName: 'first' }] });
        const locations = controlOf(form, 'locations');
        expect(form.getEntryTitle(locations, locations.list![0])).toBe('first');
    });

    it('falls back to the numbered description when the source value is empty', () => {
        form = buildForm(documentOf([link]));
        const locations = controlOf(form, 'locations');
        form.addItem(locations);
        const instances = controlOf(form, 'instances');
        expect(form.getEntryTitle(instances, instances.list![0])).toMatch(/#1$/);
    });
});

const plainField = (name: string, extra: any = {}): any => ({
    name,
    title: name,
    description: name,
    type: 'string',
    isArray: false,
    isRef: false,
    required: false,
    readOnly: false,
    ...extra,
});

const ifEquals = (fieldName: string, fieldValue: string, thenFields: any[], elseFields: any[] = []): any => ({
    ifCondition: { field: plainField(fieldName), fieldValue },
    thenFields,
    elseFields,
});

const buildFieldsForm = (fields: any[], conditions: any[]): FieldForm => {
    const form = new FieldForm(new UntypedFormGroup({}));
    form.setData({ fields, conditions });
    form.build();
    return form;
};

const orderedNames = (form: FieldForm): string[] => (form.controls || []).map((item) => item.name);

const visibleNames = (form: FieldForm): string[] => (form.controls || []).filter((item) => item.visibility).map((item) => item.name);

const answer = (form: FieldForm, name: string, value: string): void => {
    form.form.get(name)?.setValue(value);
};

describe('FieldForm — order of the fields a condition reveals', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    it('keeps the fields of one condition in declaration order', () => {
        form = buildFieldsForm([plainField('country')], [ifEquals('country', 'US', [plainField('state'), plainField('zip')])]);
        answer(form, 'country', 'US');
        expect(visibleNames(form)).toEqual(['country', 'state', 'zip']);
    });

    it('attaches a nested condition to the field it reads, after the fields it is declared alongside', () => {
        form = buildFieldsForm([plainField('country')], [
            ifEquals('country', 'US', [plainField('state'), plainField('zip')]),
            ifEquals('state', 'CA', [plainField('county')]),
        ]);
        answer(form, 'country', 'US');
        answer(form, 'state', 'CA');
        expect(visibleNames(form)).toEqual(['country', 'state', 'zip', 'county']);
    });

    it('keeps a whole reveal group together before descending into a nested condition, alongside unrelated root fields', () => {
        form = buildFieldsForm([plainField('A'), plainField('F'), plainField('G'), plainField('H')], [
            ifEquals('A', '2', [plainField('B'), plainField('C'), plainField('D')]),
            ifEquals('B', '3', [plainField('E')]),
        ]);
        answer(form, 'A', '2');
        answer(form, 'B', '3');
        expect(visibleNames(form)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    });

    it('renders two conditions on the same field in declaration order', () => {
        form = buildFieldsForm([plainField('type')], [
            ifEquals('type', 'A', [plainField('aThen')], [plainField('aElse')]),
            ifEquals('type', 'B', [plainField('bThen')], [plainField('bElse')]),
        ]);
        answer(form, 'type', 'A');
        expect(visibleNames(form)).toEqual(['type', 'aThen', 'bElse']);
    });

    it('anchors a revealed field after the last field its condition reads', () => {
        form = buildFieldsForm([plainField('x'), plainField('y'), plainField('z')], [{
                ifCondition: {
                    AND: [
                        { field: plainField('x'), fieldValue: '1' },
                        { field: plainField('y'), fieldValue: '2' },
                    ],
                },
                thenFields: [plainField('revealed')],
                elseFields: [],
            }]);
        answer(form, 'x', '1');
        answer(form, 'y', '2');
        expect(visibleNames(form)).toEqual(['x', 'y', 'revealed', 'z']);
    });

    it('does not move a field while the form is being filled', () => {
        form = buildFieldsForm([plainField('country'), plainField('city')], [
            ifEquals('country', 'US', [plainField('state')]),
            ifEquals('state', 'CA', [plainField('county')], [plainField('province')]),
        ]);
        const before = orderedNames(form);
        answer(form, 'country', 'US');
        answer(form, 'state', 'CA');
        expect(orderedNames(form)).toEqual(before);
        expect(before).toEqual(['country', 'state', 'county', 'province', 'city']);
    });

    it('keeps a field whose condition reads a field outside the form', () => {
        form = buildFieldsForm([plainField('a')], [ifEquals('nowhere', '1', [plainField('orphan')])]);
        expect(orderedNames(form)).toEqual(['a', 'orphan']);
    });
});

describe('FieldForm — conditions that cannot be reached', () => {
    let form: FieldForm;

    // if A == 1 then B / if B == 2 then C / if C == 3 then D else E
    const chain = (): FieldForm => buildFieldsForm([plainField('A')], [
        ifEquals('A', '1', [plainField('B')]),
        ifEquals('B', '2', [plainField('C')]),
        ifEquals('C', '3', [plainField('D')], [plainField('E')]),
    ]);

    afterEach(() => form?.destroy());

    it('hides both branches while the field the condition reads is not shown', () => {
        form = chain();
        expect(visibleNames(form)).toEqual(['A']);
    });

    it('keeps them hidden when the answer does not open the chain', () => {
        form = chain();
        answer(form, 'A', '9');
        expect(visibleNames(form)).toEqual(['A']);
    });

    it('keeps them hidden when the chain stops half way', () => {
        form = chain();
        answer(form, 'A', '1');
        answer(form, 'B', '9');
        expect(visibleNames(form)).toEqual(['A', 'B']);
    });

    it('reveals the else branch once the field it reads is shown', () => {
        form = chain();
        answer(form, 'A', '1');
        answer(form, 'B', '2');
        answer(form, 'C', '9');
        expect(visibleNames(form)).toEqual(['A', 'B', 'C', 'E']);
    });

    it('reveals the then branch when the condition holds', () => {
        form = chain();
        answer(form, 'A', '1');
        answer(form, 'B', '2');
        answer(form, 'C', '3');
        expect(visibleNames(form)).toEqual(['A', 'B', 'C', 'D']);
    });

    it('hides the else branch again when the chain is closed', () => {
        form = chain();
        answer(form, 'A', '1');
        answer(form, 'B', '2');
        answer(form, 'C', '9');
        answer(form, 'A', '9');
        expect(visibleNames(form)).toEqual(['A']);
    });

    it('shows the else branch of a condition on an ordinary field left empty', () => {
        form = buildFieldsForm([plainField('A')], [ifEquals('A', '1', [plainField('B')], [plainField('C')])]);
        expect(visibleNames(form)).toEqual(['A', 'C']);
        answer(form, 'A', '9');
        expect(visibleNames(form)).toEqual(['A', 'C']);
        answer(form, 'A', '1');
        expect(visibleNames(form)).toEqual(['A', 'B']);
    });

    it('treats an OR as reachable while any field it reads is shown', () => {
        form = buildFieldsForm([plainField('A')], [
            ifEquals('A', '1', [plainField('B')]),
            {
                ifCondition: {
                    OR: [
                        { field: plainField('A'), fieldValue: '7' },
                        { field: plainField('B'), fieldValue: '2' },
                    ],
                },
                thenFields: [plainField('X')],
                elseFields: [plainField('Y')],
            },
        ]);
        // A is always shown, so the OR stays answerable and its else branch applies.
        expect(visibleNames(form)).toEqual(['A', 'Y']);
        answer(form, 'A', '7');
        expect(visibleNames(form)).toEqual(['A', 'X']);
    });
});

describe('FieldForm — required fields from a list', () => {
    const numberField = (name: string): ISchemaDocument => ({ type: SchemaDataTypes.number, title: name, description: name });

    const calcDocument: ISchemaDocument = {
        $id: '#calc&1.0.0',
        $comment: JSON.stringify({ '@id': 'ctx:#calc&1.0.0', term: 'calc&1.0.0' }),
        title: 'Calc',
        description: 'Calc',
        type: SchemaDataTypes.object,
        properties: {
            amount: numberField('amount'),
            rate: numberField('rate'),
            note: { type: SchemaDataTypes.string, title: 'note', description: 'note' },
            location: { $ref: '#loc' },
        },
        required: ['amount', 'rate', 'note', 'location'],
        $defs: {
            '#loc': {
                $id: '#loc',
                title: 'loc',
                description: 'loc',
                type: SchemaDataTypes.object,
                properties: { lat: numberField('lat'), lon: numberField('lon') },
                required: ['lat', 'lon'],
            },
        },
    };

    const buildCalcForm = (requiredFields?: string[] | null): FieldForm => {
        const schema = new Schema({ iri: '#calc&1.0.0', document: calcDocument });
        const form = new FieldForm(new UntypedFormGroup({}));
        form.setData(requiredFields === undefined ? { schema } : { schema, requiredFields });
        form.build();
        return form;
    };

    const isRequiredEmpty = (item: IFieldControl<any>): boolean => !!item.control?.errors?.['required'];

    it('keeps the schema rule without a list', () => {
        const form = buildCalcForm();
        expect(controlOf(form, 'amount').required).toBe(true);
        expect(controlOf(form, 'rate').required).toBe(true);
        expect(controlOf(form, 'note').required).toBe(true);
        expect(isRequiredEmpty(controlOf(form, 'note'))).toBe(true);
    });

    it('keeps the schema rule when the list is null', () => {
        const form = buildCalcForm(null);
        expect(controlOf(form, 'rate').required).toBe(true);
    });

    it('requires only the listed fields', () => {
        const form = buildCalcForm(['amount']);
        expect(controlOf(form, 'amount').required).toBe(true);
        expect(isRequiredEmpty(controlOf(form, 'amount'))).toBe(true);
        expect(controlOf(form, 'rate').required).toBe(false);
        expect(isRequiredEmpty(controlOf(form, 'rate'))).toBe(false);
        expect(controlOf(form, 'note').required).toBe(false);
        expect(isRequiredEmpty(controlOf(form, 'note'))).toBe(false);
    });

    it('opens a sub-schema that holds a listed field and requires only that field inside it', () => {
        const form = buildCalcForm(['location.lat']);
        const location = controlOf(form, 'location');
        expect(location.required).toBe(true);
        expect(location.displayRequired).toBe(true);
        const inner: FieldForm = location.model;
        expect(controlOf(inner, 'lat').required).toBe(true);
        expect(isRequiredEmpty(controlOf(inner, 'lat'))).toBe(true);
        expect(controlOf(inner, 'lon').required).toBe(false);
    });

    it('keeps a sub-schema that holds no listed field optional but creates it as an ordinary form does', () => {
        const form = buildCalcForm(['amount']);
        const location = controlOf(form, 'location');
        expect(location.required).toBe(false);
        expect(location.displayRequired).toBe(false);
        expect(location.model).not.toBeNull();
    });

    for (const isArray of [false, true]) {
        it(`keeps a parent optional when its only listed input is hidden, array=${isArray}`, () => {
            const document = structuredClone(calcDocument);
            if (isArray && document.properties) {
                document.properties['location'] = { type: SchemaDataTypes.array, items: { $ref: '#loc' } };
            }
            const schema = new Schema({ iri: '#calc&1.0.0', document });
            const location = schema.fields.find(field => field.name === 'location');
            const lat = location?.fields?.find(field => field.name === 'lat');
            if (!lat)
                throw new Error('Missing fixture field');
            lat.hidden = true;
            const form = new FieldForm(new UntypedFormGroup({}));
            form.setData({ schema, requiredFields: ['location.lat'] });
            form.build();
            expect(controlOf(form, 'location').required).toBe(false);
            expect(controlOf(form, 'location').displayRequired).toBeFalsy();
            expect(form.form.valid).toBe(true);
            form.destroy();
        });
    }

    it('makes the form valid once the listed fields are filled', () => {
        const form = buildCalcForm(['amount']);
        form.form.updateValueAndValidity();
        expect(form.form.valid).toBe(false);
        controlOf(form, 'amount').control.setValue(3);
        form.form.updateValueAndValidity();
        expect(form.form.valid).toBe(true);
    });
});

describe('indexed Preview requirements', () => {
    const make = (requiredFields: string[] | null) => {
        const document: any = { $id: '#rows', type: 'object', properties: {
                rows: { type: 'array', items: { $ref: '#row' } }
            }, $defs: { '#row': { $id: '#row', type: 'object', properties: {
                        amount: { type: 'number' }, note: { type: 'string' }
                    }, required: ['amount'] } } };
        const form = new FieldForm(new UntypedFormGroup({}));
        form.setData({ schema: new Schema({ iri: '#rows', document }), requiredFields,
            preset: { rows: [{ note: 'first' }, { note: 'second' }, { note: 'third' }] } });
        form.build();
        return form;
    };
    it('requires only the indexed row and accepts its zero value', () => {
        const form = make(['rows.1.amount']);
        const amounts = [0, 1, 2].map(index => form.form.get(`rows.${index}.amount`));
        expect(amounts.map(control => !!control?.errors?.['required'])).toEqual([false, true, false]);
        amounts[1]?.setValue(0);
        expect(form.form.valid).toBe(true);
        form.destroy();
    });
    it('updates row requirements after removing an earlier row without losing values', () => {
        const form = make(['rows.1.amount']);
        const rows = form.controls?.find(item => item.name === 'rows');
        if (!rows?.list?.length)
            throw new Error('Missing rows');
        form.form.get('rows.1.amount')?.setValue(0);
        form.removeItem(rows, rows.list[0]);
        expect(form.form.get('rows.0.amount')?.value).toBe(0);
        expect(!!form.form.get('rows.0.amount')?.errors?.['required']).toBe(false);
        expect(!!form.form.get('rows.1.amount')?.errors?.['required']).toBe(false);
        expect(form.form.valid).toBe(true);
        const gate = { dataForm: form.form, loading: false, isRemoteWarning: false,
            ifRelayerAccountDisabled: () => false };
        expect(Reflect.apply(RequestDocumentFormComponent.prototype.ifDisabledBtn, gate, [{ id: 'submit' }])).toBe(false);
        form.form.get('rows.0.amount')?.setValue(null);
        expect(!!form.form.get('rows.0.amount')?.errors?.['required']).toBe(true);
        expect(!!form.form.get('rows.1.amount')?.errors?.['required']).toBe(false);
        form.destroy();
    });
    it('drops a removed row requirement and shifts a still-missing cell with its row', () => {
        const form = make(['rows.1.amount']);
        const rows = form.controls?.find(item => item.name === 'rows');
        if (!rows?.list?.length)
            throw new Error('Missing rows');
        form.removeItem(rows, rows.list[0]);
        expect(!!form.form.get('rows.0.amount')?.errors?.['required']).toBe(true);
        expect(!!form.form.get('rows.1.amount')?.errors?.['required']).toBe(false);
        form.removeItem(rows, rows.list[0]);
        expect(form.form.valid).toBe(true);
        form.destroy();
    });
    it('retains explicit whole-column requirements and ordinary schema rules', () => {
        for (const requirements of [['rows.amount'], null]) {
            const form = make(requirements);
            expect([0, 1, 2].map(index => !!form.form.get(`rows.${index}.amount`)?.errors?.['required']))
                .toEqual([true, true, true]);
            form.destroy();
        }
    });
});

describe('FieldForm links declared in a non-repeatable sub-schema', () => {
    let form: FieldForm;
    afterEach(() => form?.destroy());

    const parentDocument = (): any => {
        const child = documentOf([link]);
        return {
            $id: '#parent', type: 'object', properties: {
                first: { $ref: child.$id }, second: { $ref: child.$id }
            }, required: ['first', 'second'], $defs: { [child.$id]: child, ...child.$defs }
        };
    };

    it('adds, copies, titles and removes within the selected occurrence only', () => {
        form = buildForm(parentDocument());
        const first = controlOf(form, 'first').model;
        const second = controlOf(form, 'second').model;
        if (!(first instanceof FieldForm) || !(second instanceof FieldForm)) {
            throw new Error('Expected two independent sub-schema forms');
        }
        const source = controlOf(first, 'locations');
        const target = controlOf(first, 'instances');
        const before = target.list?.length || 0;
        first.addItem(source);
        expect(target.list?.length).toBe(before + 1);
        expect(form.isManagedArray(controlOf(second, 'instances'))).toBe(true);
        expect(form.isManagedArray(target)).toBe(true);
        const index = (source.list?.length || 1) - 1;
        setEntryValue(source, index, 'instanceName', 'North');
        expect(entryValue(target, index, 'copiedName')).toBe('North');
        expect(first.getEntryTitle(target, target.list![index])).toBe('North');
        const otherLength = controlOf(second, 'instances').list?.length || 0;
        first.removeItem(source, source.list![index]);
        expect(target.list?.length).toBe(before);
        expect(controlOf(second, 'instances').list?.length || 0).toBe(otherLength);
    });

    it('follows an explicit parent to section to instance chain', () => {
        const child = documentOf([link]);
        const document: any = {
            $id: '#parent', $comment: comment([{ on: ['regions'], field: ['section', 'locations'], kind: 'array' }]),
            type: 'object', properties: { regions: arrayOf('#reg'), section: { $ref: child.$id } }, required: ['section'],
            $defs: { [child.$id]: child, ...child.$defs, '#reg': subSchema('#reg', 'regionName') }
        };
        form = buildForm(document);
        const section = controlOf(form, 'section').model;
        if (!(section instanceof FieldForm)) {
            throw new Error('Expected a sub-schema form');
        }
        const regions = controlOf(form, 'regions');
        form.addItem(regions);
        expect(controlOf(section, 'locations').list?.length).toBe(1);
        expect(controlOf(section, 'instances').list?.length).toBe(1);
        expect(form.isManagedArray(controlOf(section, 'locations'))).toBe(true);
        expect(form.isManagedArray(controlOf(section, 'instances'))).toBe(true);
        expect(document.$comment).toBe(comment([{ on: ['regions'], field: ['section', 'locations'], kind: 'array' }]));
    });

    it('copies through a section chain continued by a parent link on every edit', () => {
        const child = documentOf([link]);
        const parentLink = { on: ['section', 'instances'], field: ['reports'], kind: 'array',
            valueMappings: [{ source: ['copiedName'], target: ['reportName'] }] };
        const document: any = {
            $id: '#parent', $comment: comment([parentLink]), type: 'object',
            properties: { section: { $ref: child.$id }, reports: arrayOf('#rep') }, required: ['section'],
            $defs: { [child.$id]: child, ...child.$defs, '#rep': subSchema('#rep', 'reportName') }
        };
        form = buildForm(document);
        const section = controlOf(form, 'section').model;
        if (!(section instanceof FieldForm)) {
            throw new Error('Expected a sub-schema form');
        }
        const source = controlOf(section, 'locations');
        const middle = controlOf(section, 'instances');
        const end = controlOf(form, 'reports');
        section.addItem(source);
        expect(middle.list?.length).toBe(1);
        expect(end.list?.length).toBe(1);
        for (const value of ['North', 'South']) {
            setEntryValue(source, 0, 'instanceName', value);
            expect(entryValue(middle, 0, 'copiedName')).toBe(value);
            expect(entryValue(end, 0, 'reportName')).toBe(value);
        }
    });

    it('copies a root chain the same way whichever order its links are declared in', () => {
        const chain = [link, { on: ['instances'], field: ['reports'], kind: 'array',
                valueMappings: [{ source: ['copiedName'], target: ['reportName'] }] }];
        for (const [index, declared] of [chain, [...chain].reverse()].entries()) {
            if (index > 0) {
                form.destroy();
            }
            form = buildForm(documentOf(declared, true));
            const source = controlOf(form, 'locations');
            form.addItem(source);
            for (const value of ['North', 'South']) {
                setEntryValue(source, 0, 'instanceName', value);
                expect(entryValue(controlOf(form, 'instances'), 0, 'copiedName')).toBe(value);
                expect(entryValue(controlOf(form, 'reports'), 0, 'reportName')).toBe(value);
            }
        }
    });

    it('copies later edits after an optional section opens and reopens', () => {
        const document = parentDocument();
        document.required = [];
        form = buildForm(document);
        const item = controlOf(form, 'first');
        form.addGroup(item);
        let section = item.model;
        if (!(section instanceof FieldForm)) {
            throw new Error('Expected section');
        }
        const subscribe = vi.spyOn(form as any, 'syncArrayDependencyValues');
        form.addGroup(controlOf(form, 'second'));
        let source = controlOf(section, 'locations');
        let target = controlOf(section, 'instances');
        section.addItem(source);
        subscribe.mockClear();
        setEntryValue(source, 0, 'instanceName', 'Almaty');
        expect(entryValue(target, 0, 'copiedName')).toBe('Almaty');
        expect(vi.mocked(subscribe).mock.calls.length).toBe(1);
        setEntryValue(source, 0, 'instanceName', 'Updated');
        expect(entryValue(target, 0, 'copiedName')).toBe('Updated');
        form.removeGroup(item);
        form.addGroup(item);
        section = item.model;
        if (!(section instanceof FieldForm)) {
            throw new Error('Expected reopened section');
        }
        source = controlOf(section, 'locations');
        target = controlOf(section, 'instances');
        section.addItem(source);
        setEntryValue(source, 0, 'instanceName', 'Reopened');
        expect(entryValue(target, 0, 'copiedName')).toBe('Reopened');
    });

    it('uses the existing source subscription when an optional target section opens', () => {
        const document = documentOf([{ ...link, field: ['section', 'instances'] }]);
        const child = documentOf([]);
        child.$id = '#section';
        document.properties.section = { $ref: child.$id };
        document.$defs[child.$id] = child;
        form = buildForm(document);
        const source = controlOf(form, 'locations');
        form.addItem(source);
        setEntryValue(source, 0, 'instanceName', 'Before opening');
        const sectionControl = controlOf(form, 'section');
        form.addGroup(sectionControl);
        const section = sectionControl.model;
        if (!(section instanceof FieldForm)) {
            throw new Error('Expected section');
        }
        const target = controlOf(section, 'instances');
        expect(entryValue(target, 0, 'copiedName')).toBe('Before opening');
        setEntryValue(source, 0, 'instanceName', 'After opening');
        expect(entryValue(target, 0, 'copiedName')).toBe('After opening');
    });

    it('aligns existing source records when the parent form is opened', () => {
        form = buildForm(parentDocument(), { first: { locations: [{ instanceName: 'East' }] } });
        const first = controlOf(form, 'first').model;
        if (!(first instanceof FieldForm)) {
            throw new Error('Expected a sub-schema form');
        }
        const target = controlOf(first, 'instances');
        expect(target.list?.length).toBe(1);
        expect(entryValue(target, 0, 'copiedName')).toBe('East');
    });
});

for (const { mode, validateLikeDryRun } of [
    { mode: 'schema preview', validateLikeDryRun: false },
    { mode: 'Dry Run form', validateLikeDryRun: true },
]) describe(`FieldForm links with conditions in a non-repeatable sub-schema (${mode})`, () => {
    let form: FieldForm;
    afterEach(() => form?.destroy());

    const sectionDocument = (withCondition = true): any => {
        const section = documentOf([link]);
        section.required = ['locations', 'instances'];
        section.$defs['#loc'].properties.reference = { type: 'string' };
        section.$defs['#loc'].required = ['reference'];
        section.$defs['#inst'].properties.kind = { type: 'string' };
        if (withCondition) {
            section.allOf = [{
                if: {
                    properties: { instances: { properties: { kind: { const: 'full' } }, required: ['kind'] } },
                    required: ['instances'],
                },
                then: { properties: { locations: { required: ['reference'] } } },
                else: { properties: { locations: { properties: { reference: false } } } },
            }];
        }
        return section;
    };

    const build = (document: any, preset?: any): void => {
        form = new FieldForm(new UntypedFormGroup({}), 0, validateLikeDryRun);
        form.setData({ schema: new Schema({ iri: document.$id, document }), preset });
        form.build();
    };

    const buildParent = (withCondition = true, preset?: any): FieldForm => {
        const section = sectionDocument(withCondition);
        build({
            $id: '#parent', type: 'object',
            properties: { section: { $ref: section.$id } }, required: ['section'],
            $defs: { [section.$id]: section, ...section.$defs },
        }, preset);
        const child = controlOf(form, 'section').model;
        if (!(child instanceof FieldForm)) {
            throw new Error('Expected a sub-schema form');
        }
        return child;
    };

    for (const withCondition of [true, false]) it(`synchronizes additions and removal with child condition = ${withCondition}`, () => {
        const section = buildParent(withCondition);
        const locations = controlOf(section, 'locations');
        const instances = controlOf(section, 'instances');
        expect(locations.list?.length).toBe(1);
        expect(instances.list?.length).toBe(1);
        expect(form.isManagedArray(instances)).toBe(true);
        expect(form.isManagedArray(locations)).toBe(false);

        for (const name of ['North', 'South', 'East']) {
            section.addItem(locations);
            setEntryValue(locations, locations.list!.length - 1, 'instanceName', name);
        }
        expect(locations.list?.length).toBe(4);
        expect(instances.list?.length).toBe(4);
        expect(entryValue(instances, 2, 'copiedName')).toBe('South');
        expect(section.getEntryTitle(instances, instances.list![2])).toBe('South');

        section.removeItem(locations, locations.list![2]);
        expect(locations.list?.length).toBe(3);
        expect(instances.list?.length).toBe(3);
        expect(entryValue(instances, 2, 'copiedName')).toBe('East');
        expect(form.isManagedArray(instances)).toBe(true);
    });

    it('aligns missing dependent entries when a parent document is opened', () => {
        const section = buildParent(true, {
            section: {
                locations: ['North', 'South', 'East', 'West'].map(instanceName => ({ instanceName })),
                instances: [{ kind: 'other' }],
            },
        });
        const instances = controlOf(section, 'instances');
        expect(instances.list?.length).toBe(4);
        expect(instances.list?.map((_, index) => entryValue(instances, index, 'copiedName')))
            .toEqual(['North', 'South', 'East', 'West']);
        expect(entryValue(instances, 0, 'kind')).toBe('other');
        expect(form.isManagedArray(instances)).toBe(true);
    });

    it('keeps the condition scoped to the matching entry as linked entries change', () => {
        const section = buildParent();
        const locations = controlOf(section, 'locations');
        const instances = controlOf(section, 'instances');
        section.addItem(locations);
        expect(instances.list?.length).toBe(2);
        expect(locations.list![0].control.get('reference')).toBeNull();
        expect(locations.list![1].control.get('reference')).toBeNull();

        setEntryValue(instances, 1, 'kind', 'full');
        expect(locations.list![0].control.get('reference')).toBeNull();
        const reference = locations.list![1].control.get('reference');
        expect(reference?.errors?.['required']).toBe(true);
        reference!.setValue('ref');
        expect(reference!.valid).toBe(true);

        setEntryValue(instances, 1, 'kind', 'other');
        expect(locations.list![1].control.get('reference')).toBeNull();
        section.addItem(locations);
        expect(instances.list?.length).toBe(3);
        expect(form.isManagedArray(instances)).toBe(true);
    });

    it('keeps the same link and condition working in the standalone sub-schema', () => {
        build(sectionDocument());
        const locations = controlOf(form, 'locations');
        const instances = controlOf(form, 'instances');
        form.addItem(locations);
        expect(instances.list?.length).toBe(2);
        expect(form.isManagedArray(instances)).toBe(true);
        setEntryValue(instances, 1, 'kind', 'full');
        expect(locations.list![0].control.get('reference')).toBeNull();
        expect(locations.list![1].control.get('reference')?.errors?.['required']).toBe(true);
    });
});

describe('FieldForm — revealed errors', () => {
    const document: any = {
        $id: '#pf&1.0.0',
        $comment: JSON.stringify({ '@id': 'ctx:#pf&1.0.0', term: 'pf&1.0.0' }),
        title: 'Prefilled',
        description: 'Prefilled',
        type: 'object',
        properties: {
            amount: { type: 'number', title: 'amount', description: 'amount' },
            note: { type: 'string', title: 'note', description: 'note' },
            rate: { type: 'number', title: 'rate', description: 'rate', default: 7 },
        },
        required: ['amount'],
    };
    const build = (preset?: any): FieldForm => {
        const schema = new Schema({ iri: '#pf&1.0.0', document });
        const form = new FieldForm(new UntypedFormGroup({}));
        form.setData({ schema, preset });
        form.build();
        return form;
    };
    it('starts without revealed errors', () => {
        const form = build();
        expect(form.errorsRevealed).toBe(false);
        form.destroy();
    });
});

describe('FieldForm — pattern with a format', () => {
    it('applies the format validator on top of the pattern', () => {
        const document: any = {
            $id: '#pe&1.0.0',
            $comment: JSON.stringify({ '@id': 'ctx:#pe&1.0.0', term: 'pe&1.0.0' }),
            title: 'Pattern',
            description: 'Pattern',
            type: 'object',
            properties: {
                mail: { type: 'string', format: 'email', pattern: '^a', title: 'mail', description: 'mail' },
            },
        };
        const form = new FieldForm(new UntypedFormGroup({}));
        form.setData({ schema: new Schema({ iri: '#pe&1.0.0', document }) });
        form.build();
        const control = form.controls!.find((c) => c.name === 'mail')!.control!;
        control.setValue('a-not-mail');
        expect(control.errors?.['pattern']).toBeTruthy();
        control.setValue('a@b.co');
        expect(control.errors).toBeNull();
        control.setValue('b@b.co');
        expect(control.errors?.['pattern']).toBeTruthy();
        form.destroy();
    });
});

describe('FieldForm — a plain field governing a repeatable sub-schema', () => {
    let form: FieldForm;

    // if kind == 'full' then list[].detail is revealed
    const build = (): FieldForm => buildFieldsForm(
        [
            plainField('kind'),
            plainField('list', {
                type: '#sub',
                isArray: true,
                isRef: true,
                required: true,
                fields: [plainField('name')],
            }),
        ],
        [{
            ifCondition: { field: plainField('kind'), fieldValue: 'full' },
            thenFields: [],
            elseFields: [],
            thenTargets: [{ field: plainField('detail'), fieldPath: ['list', 'detail'] }],
        }]
    );

    const entry = (index: number) => controlOf(form, 'list').list![index].control;

    afterEach(() => form?.destroy());

    it('reveals the target in the existing entry when the condition holds', () => {
        form = build();
        expect(entry(0).get('detail')).toBeNull();
        answer(form, 'kind', 'full');
        expect(entry(0).get('detail')).not.toBeNull();
    });

    it('hides the target again when the condition stops holding', () => {
        form = build();
        answer(form, 'kind', 'full');
        answer(form, 'kind', 'other');
        expect(entry(0).get('detail')).toBeNull();
    });

    it('reveals the target in an entry added while the condition holds', () => {
        form = build();
        answer(form, 'kind', 'full');
        form.addItem(controlOf(form, 'list'));
        expect(entry(1).get('detail')).not.toBeNull();
    });
});

describe('FieldForm — a comparator on a repeatable trigger governing a plain sub-schema', () => {
    let form: FieldForm;

    // if list[].kind == 'go' then box.detail is revealed
    const build = (comparator?: 'equals' | 'contains'): FieldForm => buildFieldsForm(
        [
            plainField('list', {
                type: '#list',
                isArray: true,
                isRef: true,
                required: true,
                fields: [plainField('kind')],
            }),
            plainField('box', {
                type: '#box',
                isRef: true,
                required: true,
                fields: [plainField('name')],
            }),
        ],
        [{
            ifCondition: {
                field: plainField('kind'),
                fieldValue: 'go',
                fieldPath: ['list', 'kind'],
                ...(comparator ? { comparator } : {}),
            },
            thenFields: [],
            elseFields: [],
            thenTargets: [{ field: plainField('detail'), fieldPath: ['box', 'detail'] }],
        }]
    );

    const kindOf = (index: number) => controlOf(form, 'list').list![index].control.get('kind')!;
    const detail = () => (controlOf(form, 'box').model as FieldForm).form.get('detail');
    const withKinds = (...kinds: string[]): void => {
        while (controlOf(form, 'list').list!.length < kinds.length) {
            form.addItem(controlOf(form, 'list'));
        }
        kinds.forEach((kind, index) => kindOf(index).setValue(kind));
    };

    afterEach(() => form?.destroy());

    it('each reveals the target only when every entry matches', () => {
        form = build('equals');
        withKinds('go', 'other');
        expect(detail()).toBeNull();
        kindOf(1).setValue('go');
        expect(detail()).not.toBeNull();
    });

    it('contains reveals the target when one entry matches', () => {
        form = build('contains');
        withKinds('other', 'go');
        expect(detail()).not.toBeNull();
        kindOf(1).setValue('other');
        expect(detail()).toBeNull();
    });

    it('does not evaluate a condition without a comparator', () => {
        form = build();
        withKinds('go');
        expect(detail()).toBeNull();
    });
});

describe('FieldForm — a plain field governing nested repeatable sub-schemas', () => {
    let form: FieldForm;

    const comment = (id: string, links: any[] = []): string => JSON.stringify({
        '@id': `ctx:${id}`,
        term: id,
        ...(links.length ? { arrayDependencies: links } : {}),
    });

    // outer is linked to places (a group array), inner is an ordinary repeatable list inside it.
    // if kind == 'full' then outer[].inner[].leaf is revealed
    const nestedDocument = (): any => ({
        $id: '#u-1&1.0.0',
        $comment: comment('#u-1&1.0.0', [{ field: ['outer'], on: ['places'], kind: 'array' }]),
        title: 'Root',
        description: 'Root',
        type: 'object',
        properties: {
            kind: { type: 'string', title: 'kind', description: 'kind' },
            places: arrayOf('#place'),
            outer: arrayOf('#outer'),
        },
        required: [],
        allOf: [{
            if: { properties: { kind: { const: 'full' } }, required: ['kind'] },
            then: { properties: { outer: { items: { properties: { inner: { items: { required: ['leaf'] } } } } } } },
        }],
        $defs: {
            '#place': subSchema('#place', 'name'),
            '#inn': {
                ...subSchema('#inn', 'x'),
                properties: {
                    x: { type: 'string', title: 'x', description: 'x' },
                    leaf: { type: 'string', title: 'leaf', description: 'leaf' },
                },
            },
            '#outer': {
                $id: '#outer',
                $comment: comment('#outer'),
                title: 'outer',
                description: 'outer',
                type: 'object',
                properties: { inner: arrayOf('#inn') },
                required: [],
            },
        },
    });

    const innerEntries = (outerEntry: any): any[] =>
        (outerEntry.model.controls as IFieldControl<any>[]).find((c) => c.name === 'inner')!.list!;

    afterEach(() => form?.destroy());

    it('reveals the target in every inner entry of every outer entry', () => {
        form = buildForm(nestedDocument());
        const places = controlOf(form, 'places');
        form.addItem(places);
        form.addItem(places);
        const outer = controlOf(form, 'outer');
        for (const entry of outer.list!) {
            const inner = (entry.model.controls as IFieldControl<any>[]).find((c) => c.name === 'inner')!;
            entry.model.addItem(inner);
            entry.model.addItem(inner);
        }
        form.form.get('kind')?.setValue('full');

        expect(outer.list!.length).toBe(2);
        for (const entry of outer.list!) {
            expect(innerEntries(entry).length).toBe(2);
            for (const inner of innerEntries(entry)) {
                expect(inner.control.get('leaf')).not.toBeNull();
            }
        }
    });
});

describe('FieldForm — a list filled by readonly preset mappings', () => {
    let form: FieldForm;

    const document = (): any => ({
        $id: '#u-1&1.0.0',
        $comment: JSON.stringify({ '@id': 'ctx:#u-1&1.0.0', term: 'u-1&1.0.0' }),
        title: 'Root',
        description: 'Root',
        type: 'object',
        properties: {
            rows: arrayOf('#row'),
            free: arrayOf('#row'),
            tags: { type: 'array', items: { type: 'string' }, title: 'tags', description: 'tags' },
        },
        required: [],
        $defs: { '#row': subSchema('#row', 'name') },
    });

    const build = (readonlyFields: any[]): FieldForm => {
        const schema = new Schema({ iri: '#u-1&1.0.0', document: document() });
        const result = new FieldForm(new UntypedFormGroup({}));
        result.setData({ schema, readonlyFields } as any);
        result.build();
        return result;
    };

    const mapping = (over: any = {}) => ({ name: 'rows.name', value: 'src.name', readonly: true, nameLevel: 1, valueLevel: 1, ...over });

    afterEach(() => form?.destroy());

    it('can not get or lose entries', () => {
        form = build([mapping()]);
        expect(form.isManagedArray(controlOf(form, 'rows'))).toBe(true);
    });

    it('leaves the other lists alone', () => {
        form = build([mapping()]);
        expect(form.isManagedArray(controlOf(form, 'free'))).toBe(false);
        expect(form.isManagedArray(controlOf(form, 'tags'))).toBe(false);
    });

    it('is not locked without a readonly mapping into its entries', () => {
        form = build([]);
        expect(form.isManagedArray(controlOf(form, 'rows'))).toBe(false);
    });

    it('is not locked by a mapping the form does not fill', () => {
        form = build([mapping({ nameLevel: 1, valueLevel: 0 })]);
        expect(form.isManagedArray(controlOf(form, 'rows'))).toBe(false);
    });
});

describe('FieldForm — fields hidden by the preset conditions of the block', () => {
    let form: FieldForm;

    const document = (): any => ({
        $id: '#u-1&1.0.0',
        $comment: JSON.stringify({ '@id': 'ctx:#u-1&1.0.0', term: 'u-1&1.0.0' }),
        title: 'Root',
        description: 'Root',
        type: 'object',
        properties: { rows: arrayOf('#row') },
        required: [],
        $defs: {
            '#row': {
                $id: '#row', title: 'row', description: 'row', type: 'object',
                properties: {
                    name: { type: 'string', title: 'name', description: 'name' },
                    parameters: { $ref: '#params', title: 'parameters', description: 'parameters' },
                },
                required: ['parameters'],
            },
            '#params': {
                $id: '#params', title: 'params', description: 'params', type: 'object',
                properties: {
                    oy: { type: 'string', title: 'oy', description: 'oy' },
                    fy: { type: 'string', title: 'fy', description: 'fy' },
                },
                required: ['fy'],
            },
        },
    });

    const preset = { rows: [{ name: 'A', parameters: { oy: 'a' } }, { name: 'B', parameters: { oy: 'b' } }] };

    const build = (presetSource: any, presetConditions: any[]): FieldForm => {
        const schema = new Schema({ iri: '#u-1&1.0.0', document: document() });
        const result = new FieldForm(new UntypedFormGroup({}));
        result.setData({ schema, preset, presetSource, presetConditions } as any);
        result.build();
        return result;
    };

    const parametersOf = (entry: IFieldIndexControl<any>): string[] => {
        const parameters = (entry.model!.controls as IFieldControl<any>[]).find((item) => item.name === 'parameters')!;
        return (parameters.model!.controls as IFieldControl<any>[]).map((item) => item.name);
    };

    const flag = { source: 'q.flag', value: 'true', target: 'rows.parameters.fy' };
    const perRow = { source: 'rows.flag', value: 'true', target: 'rows.parameters.fy' };

    afterEach(() => form?.destroy());

    it('does not build a required field the condition hides, in any entry', () => {
        form = build({ q: { flag: false } }, [flag]);
        const rows = controlOf(form, 'rows');
        expect(rows.list!.length).toBe(2);
        for (const entry of rows.list!) {
            expect(parametersOf(entry)).toEqual(['oy']);
            expect(entry.control.get('parameters.fy')).toBeNull();
        }
    });

    it('builds the field where the condition shows it', () => {
        form = build({ q: { flag: true } }, [flag]);
        for (const entry of controlOf(form, 'rows').list!) {
            expect(parametersOf(entry)).toEqual(['oy', 'fy']);
        }
    });

    it('decides entry by entry when the source is inside an array', () => {
        form = build({ rows: [{ flag: true }, { flag: false }] }, [perRow]);
        const rows = controlOf(form, 'rows').list!;
        expect(parametersOf(rows[0])).toEqual(['oy', 'fy']);
        expect(parametersOf(rows[1])).toEqual(['oy']);
    });

    describe('nested lists outer[] > inner[]', () => {
        const nestedDocument = (): any => ({
            $id: '#u-1&1.0.0', title: 'Root', description: 'Root', type: 'object', required: [],
            properties: { outer: arrayOf('#out') },
            $defs: {
                '#out': {
                    ...subSchema('#out', 'name'),
                    properties: {
                        name: { type: 'string', title: 'name', description: 'name' },
                        inner: arrayOf('#in'),
                    },
                },
                '#in': subSchema('#in', 'x'),
            },
        });
        const preset = { outer: [{ name: 'a', inner: [{ x: '1' }] }] };
        const buildNested = (data: any): FieldForm => {
            const schema = new Schema({ iri: '#u-1&1.0.0', document: nestedDocument() });
            const result = new FieldForm(new UntypedFormGroup({}));
            result.setData({ schema, preset, ...data } as any);
            result.build();
            return result;
        };
        const innerOf = (model: FieldForm): IFieldControl<any> =>
            (controlOf(model, 'outer').list![0] as any).model.controls.find((item: IFieldControl<any>) => item.name === 'inner');

        it('a readonly mapping on the inner list locks both lists', () => {
            form = buildNested({
                readonlyFields: [{ name: 'outer.inner.x', value: 'src.x', readonly: true, nameLevel: 2, valueLevel: 2 }],
            });
            expect(form.isManagedArray(controlOf(form, 'outer'))).toBe(true);
            expect(form.isManagedArray(innerOf(form))).toBe(true);
        });

        it('without readonly mappings neither list is locked', () => {
            form = buildNested({ readonlyFields: [] });
            expect(form.isManagedArray(controlOf(form, 'outer'))).toBe(false);
            expect(form.isManagedArray(innerOf(form))).toBe(false);
        });

        it('a per-entry condition on the inner field locks removing from both lists', () => {
            form = buildNested({
                presetSource: { rows: [{ flag: true }] },
                presetConditions: [{ source: 'rows.flag', target: 'outer.inner.x', comparator: 'equals', value: 'true' }],
            });
            expect(form.isRemoveLockedArray(controlOf(form, 'outer'))).toBe(true);
            expect(form.isRemoveLockedArray(innerOf(form))).toBe(true);
            expect(form.isManagedArray(controlOf(form, 'outer'))).toBe(false);
        });

        it('a condition whose preset field is outside any list locks nothing', () => {
            form = buildNested({
                presetSource: { q: { flag: true } },
                presetConditions: [{ source: 'q.flag', target: 'outer.inner.x', comparator: 'equals', value: 'true' }],
            });
            expect(form.isRemoveLockedArray(controlOf(form, 'outer'))).toBe(false);
            expect(form.isRemoveLockedArray(innerOf(form))).toBe(false);
        });
    });

    describe('a single object holding a readonly mapping', () => {
        const objectDocument = (): any => ({
            $id: '#u-1&1.0.0', title: 'Root', description: 'Root', type: 'object', required: [],
            properties: { outer: { $ref: '#out' } },
            $defs: {
                '#out': {
                    ...subSchema('#out', 'name'),
                    properties: {
                        name: { type: 'string', title: 'name', description: 'name' },
                        inner: { $ref: '#in' },
                    },
                },
                '#in': subSchema('#in', 'x'),
            },
        });
        const buildObject = (readonlyFields: any[]): FieldForm => {
            const schema = new Schema({ iri: '#u-1&1.0.0', document: objectDocument() });
            const result = new FieldForm(new UntypedFormGroup({}));
            result.setData({ schema, readonlyFields } as any);
            result.build();
            return result;
        };

        it('can not be removed when a deep field is readonly', () => {
            form = buildObject([{ name: 'outer.inner.x', value: 'src.x', readonly: true, nameLevel: 0, valueLevel: 0 }]);
            expect(form.isPresetLockedGroup(controlOf(form, 'outer'))).toBe(true);
        });

        it('can be removed without readonly mappings', () => {
            form = buildObject([]);
            expect(form.isPresetLockedGroup(controlOf(form, 'outer'))).toBe(false);
        });
    });

    describe('a list governed by a per-entry condition', () => {
        const buildWith = (presetSource: any, presetConditions: any[]): FieldForm => {
            const schema = new Schema({ iri: '#u-1&1.0.0', document: document() });
            const result = new FieldForm(new UntypedFormGroup({}));
            result.setData({ schema, preset, presetSource, presetConditions } as any);
            result.build();
            return result;
        };

        it('can not lose entries when the preset field is inside a list, but can still gain them', () => {
            form = buildWith({ rows: [{ flag: true }, { flag: false }] }, [perRow]);
            expect(form.isRemoveLockedArray(controlOf(form, 'rows'))).toBe(true);
            expect(form.isManagedArray(controlOf(form, 'rows'))).toBe(false);
        });

        it('an added entry is judged by its own index, like the server does', () => {
            form = buildWith({ rows: [{ flag: true }, { flag: false }] }, [perRow]);
            const rows = controlOf(form, 'rows');
            form.addItem(rows);
            expect(rows.list!.length).toBe(3);
            expect(rows.list![0].control.get('parameters.fy')).not.toBeNull();
            expect(rows.list![1].control.get('parameters.fy')).toBeNull();
            expect(rows.list![2].control.get('parameters.fy')).toBeNull();
        });

        it('stays removable when the preset field is outside any list', () => {
            form = buildWith({ q: { flag: true } }, [flag]);
            expect(form.isRemoveLockedArray(controlOf(form, 'rows'))).toBe(false);
        });
    });

    describe('required by the condition', () => {
        const optionalDocument = () => {
            const doc = document();
            doc.$defs['#params'].required = [];
            return doc;
        };

        const buildOptional = (presetSource: any, presetConditions: any[]): FieldForm => {
            const schema = new Schema({ iri: '#u-1&1.0.0', document: optionalDocument() });
            const result = new FieldForm(new UntypedFormGroup({}));
            result.setData({ schema, preset, presetSource, presetConditions } as any);
            result.build();
            return result;
        };

        const fyOf = (entry: IFieldIndexControl<any>) => entry.control.get('parameters.fy');

        it('makes a shown optional field required', () => {
            form = buildOptional({ q: { flag: true } }, [{ ...flag, required: true }]);
            for (const entry of controlOf(form, 'rows').list!) {
                const fy = fyOf(entry)!;
                fy.setValue('');
                expect(fy.valid).toBe(false);
                fy.setValue('x');
                expect(fy.valid).toBe(true);
            }
        });

        it('leaves a shown optional field optional without the flag', () => {
            form = buildOptional({ q: { flag: true } }, [flag]);
            for (const entry of controlOf(form, 'rows').list!) {
                const fy = fyOf(entry)!;
                fy.setValue('');
                expect(fy.valid).toBe(true);
            }
        });

        it('requires the field only in the entries where it is shown', () => {
            form = buildOptional({ rows: [{ flag: true }, { flag: false }] }, [{ ...perRow, required: true }]);
            const rows = controlOf(form, 'rows').list!;
            fyOf(rows[0])!.setValue('');
            expect(fyOf(rows[0])!.valid).toBe(false);
            expect(fyOf(rows[1])).toBeNull();
        });

        it('does not build a hidden field, required or not', () => {
            form = buildOptional({ q: { flag: false } }, [{ ...flag, required: true }]);
            for (const entry of controlOf(form, 'rows').list!) {
                expect(fyOf(entry)).toBeNull();
            }
        });
    });

    it('leaves the form alone without conditions', () => {
        form = build({ q: { flag: false } }, []);
        for (const entry of controlOf(form, 'rows').list!) {
            expect(parametersOf(entry)).toEqual(['oy', 'fy']);
        }
    });
});

describe('FieldForm — required flag of a conditional field that keeps its own position', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    const comment = (extra: object): string => JSON.stringify({ '@id': 'https://www.schema.org/text', ...extra });

    // The child schema as a template stores it: the base copy has no required flag, only the copy inside `then` has it.
    const parentDocument = (): any => ({
        $id: '#parent&1.0.0',
        title: 'Parent',
        description: 'Parent',
        type: 'object',
        properties: { period: { $ref: '#child&1.0.0', title: 'period', description: 'Period', $comment: comment({ customType: 'subSchema' }) } },
        required: ['period'],
        $defs: {
            '#child&1.0.0': {
                $id: '#child&1.0.0',
                title: 'Child',
                description: 'Child',
                type: 'object',
                properties: {
                    kind: { type: 'string', title: 'kind', description: 'Kind', $comment: comment({ orderPosition: 0 }) },
                    years: { type: 'number', title: 'years', description: 'Years', $comment: comment({ conditionUserOrdered: true, orderPosition: 1 }) },
                },
                required: ['kind'],
                allOf: [{
                    if: { properties: { kind: { const: 'custom' } }, required: ['kind'] },
                    then: {
                        properties: {
                            years: { type: 'number', title: 'years', description: 'Years', $comment: comment({ conditionUserOrdered: true, conditionRequired: true, orderPosition: 0 }) },
                        },
                    },
                    else: { properties: { years: false } },
                }],
            },
        },
    });

    const buildParent = (): FieldForm => {
        const document = parentDocument();
        const schema = new Schema({ iri: document.$id, document });
        const built = new FieldForm(new UntypedFormGroup({}));
        built.setData({ schema });
        built.build();
        return built;
    };

    const yearsOf = (root: FieldForm): IFieldControl<any> =>
        ((controlOf(root, 'period').model as FieldForm).controls || []).find((item) => item.name === 'years') as IFieldControl<any>;

    it('marks the field required in a nested schema', () => {
        form = buildParent();
        expect(yearsOf(form).required).toBe(true);
    });

    it('does not block the form while the condition is not met', () => {
        form = buildParent();
        form.form.get('period.kind')!.setValue('standard');
        expect(form.form.get('period')!.valid).toBe(true);
    });

    it('requires a value once the condition is met', () => {
        form = buildParent();
        form.form.get('period.kind')!.setValue('custom');
        expect(form.form.get('period')!.valid).toBe(false);
        form.form.get('period.years')!.setValue(25);
        expect(form.form.get('period')!.valid).toBe(true);
    });

    const buildFrom = (document: any): FieldForm => {
        const schema = new Schema({ iri: document.$id, document });
        const built = new FieldForm(new UntypedFormGroup({}));
        built.setData({ schema });
        built.build();
        return built;
    };

    it('requires a value when only the else branch carries the required flag', () => {
        const document = parentDocument();
        const condition = document.$defs['#child&1.0.0'].allOf[0];
        const years = condition.then.properties.years;
        condition.then = { properties: { years: false } };
        condition.else = { properties: { years } };
        form = buildFrom(document);
        expect(yearsOf(form).required).toBe(true);
        form.form.get('period.kind')!.setValue('custom');
        expect(form.form.get('period')!.valid).toBe(true);
        form.form.get('period.kind')!.setValue('standard');
        expect(form.form.get('period')!.valid).toBe(false);
        form.form.get('period.years')!.setValue(25);
        expect(form.form.get('period')!.valid).toBe(true);
    });

    it('requires an item in a conditional array once the condition is met', () => {
        const document = parentDocument();
        const child = document.$defs['#child&1.0.0'];
        const array = (extra: object): any => ({
            type: 'array', items: { type: 'string' }, title: 'years', description: 'Years',
            $comment: comment({ conditionUserOrdered: true, ...extra }),
        });
        child.properties.years = array({ orderPosition: 1 });
        child.allOf[0].then.properties.years = array({ conditionRequired: true, orderPosition: 0 });
        form = buildFrom(document);
        const years = yearsOf(form);
        expect(years.required).toBe(true);
        expect(years.list?.length).toBe(1);
    });

    it('does not mark a conditional field required when no branch requires it', () => {
        const document = parentDocument();
        const child = document.$defs['#child&1.0.0'];
        child.allOf[0].then.properties.years.$comment = comment({ conditionUserOrdered: true, orderPosition: 0 });
        form = buildFrom(document);
        expect(yearsOf(form).required).toBe(false);
        form.form.get('period.kind')!.setValue('custom');
        expect(form.form.get('period')!.valid).toBe(true);
    });

    const buildWithSection = (): FieldForm => {
        const document = parentDocument();
        const child = document.$defs['#child&1.0.0'];
        document.$defs['#extra&1.0.0'] = {
            $id: '#extra&1.0.0', title: 'Extra', description: 'Extra', type: 'object',
            properties: { note: { type: 'string', title: 'note', description: 'Note' } }, required: [],
        };
        const section = { $ref: '#extra&1.0.0', title: 'section', description: 'Section' };
        child.properties.section = { ...section, $comment: comment({ customType: 'subSchema', conditionUserOrdered: true, orderPosition: 2 }) };
        child.allOf[0].then.properties.section = { ...section, $comment: comment({ customType: 'subSchema', conditionUserOrdered: true, conditionRequired: true, orderPosition: 1 }) };
        child.allOf[0].else.properties.section = false;
        const schema = new Schema({ iri: document.$id, document });
        const built = new FieldForm(new UntypedFormGroup({}));
        built.setData({ schema });
        built.build();
        return built;
    };

    const sectionOf = (root: FieldForm): IFieldControl<any> =>
        ((controlOf(root, 'period').model as FieldForm).controls || []).find((item) => item.name === 'section') as IFieldControl<any>;

    it('marks a conditional section as required and builds its fields', () => {
        form = buildWithSection();
        const section = sectionOf(form);
        expect(section.required).toBe(true);
        expect(section.control).toBeTruthy();
        expect(section.model instanceof FieldForm).toBe(true);
        expect(((section.model as FieldForm).controls || []).map((item) => item.name)).toEqual(['note']);
    });

    it('does not block the form with a required conditional section while the condition is not met', () => {
        form = buildWithSection();
        form.form.get('period.kind')!.setValue('standard');
        expect(sectionOf(form).visibility).toBe(false);
        expect(form.form.get('period')!.valid).toBe(true);
    });

    it('shows a required conditional section once the condition is met', () => {
        form = buildWithSection();
        form.form.get('period.kind')!.setValue('custom');
        expect(sectionOf(form).visibility).toBe(true);
        expect(form.form.get('period.section')).toBeTruthy();
    });
});

describe('FieldForm — conditions that read a value copied by a repeatable link', () => {
    let form: FieldForm;

    afterEach(() => form?.destroy());

    // The target schema reveals `note` when the copied `copiedName` is "North".
    const documentWithCondition = (): any => {
        const document = documentOf([link]);
        const target = document.$defs['#inst'];
        const note = (extra: object = {}): any => ({
            type: 'string', title: 'note', description: 'Note',
            $comment: JSON.stringify({ '@id': 'https://www.schema.org/text', ...extra }),
        });
        target.properties.note = note({ orderPosition: 1 });
        target.allOf = [{
            if: { properties: { copiedName: { const: 'North' } }, required: ['copiedName'] },
            then: { properties: { note: note({ orderPosition: 0 }) } },
            else: { properties: { note: false } },
        }];
        return document;
    };

    const noteOf = (root: FieldForm, index: number): IFieldControl<any> | undefined => {
        const entry = controlOf(root, 'instances').list?.[index]?.model as FieldForm | undefined;
        return (entry?.controls || []).find((item) => item.name === 'note');
    };

    it('shows the conditional field as soon as the copied value matches', () => {
        form = buildForm(documentWithCondition());
        const source = controlOf(form, 'locations');
        form.addItem(source);
        setEntryValue(source, 0, 'instanceName', 'North');
        expect(entryValue(controlOf(form, 'instances'), 0, 'copiedName')).toBe('North');
        expect(noteOf(form, 0)?.visibility).toBe(true);
    });

    it('hides it again when the copied value stops matching', () => {
        form = buildForm(documentWithCondition());
        const source = controlOf(form, 'locations');
        form.addItem(source);
        setEntryValue(source, 0, 'instanceName', 'North');
        setEntryValue(source, 0, 'instanceName', 'South');
        expect(noteOf(form, 0)?.visibility).toBeFalsy();
    });
});

describe('FieldForm — cross-schema conditions restored from a document', () => {
    let form: FieldForm;

    // if boundary == 'in' then emissions.source is revealed;
    // inside emissions: if source == 'yes' then option is revealed;
    // if emissions.option == 'monitored' then list[].param is revealed.
    // The condition reading emissions.option is declared first, before the field exists.
    const build = (preset?: any): FieldForm => {
        const result = new FieldForm(new UntypedFormGroup({}));
        result.setData({
            fields: [
                plainField('boundary'),
                plainField('emissions', {
                    type: '#emissions',
                    isRef: true,
                    required: true,
                    fields: [plainField('source'), plainField('option')],
                    conditions: [ifEquals('source', 'yes', [plainField('option')])],
                }),
                plainField('list', {
                    type: '#entry',
                    isArray: true,
                    isRef: true,
                    required: true,
                    fields: [plainField('name'), plainField('param')],
                }),
            ],
            conditions: [
                {
                    ifCondition: { field: plainField('option'), fieldValue: 'monitored', fieldPath: ['emissions', 'option'] },
                    thenFields: [],
                    elseFields: [],
                    thenTargets: [{ field: plainField('param'), fieldPath: ['list', 'param'] }],
                },
                {
                    ifCondition: { field: plainField('boundary'), fieldValue: 'in' },
                    thenFields: [],
                    elseFields: [],
                    thenTargets: [{ field: plainField('source'), fieldPath: ['emissions', 'source'] }],
                },
            ],
            preset,
        });
        result.build();
        return result;
    };

    const document = () => ({
        boundary: 'in',
        emissions: { source: 'yes', option: 'monitored' },
        list: [{ name: 'a', param: 'p0' }, { name: 'b', param: 'p1' }],
    });

    afterEach(() => form?.destroy());

    it('restores a field revealed by a condition that reads a field another schema reveals', () => {
        form = build(document());
        expect(form.form.get('emissions.source')?.value).toBe('yes');
        expect(form.form.get('emissions.option')?.value).toBe('monitored');
    });

    it('restores a target that a condition reveals from a field revealed after it was first checked', () => {
        form = build(document());
        expect(form.form.get('list.0.param')?.value).toBe('p0');
    });

    it('restores each entry of a list with its own value', () => {
        form = build(document());
        expect(form.form.get('list.1.param')?.value).toBe('p1');
    });

    it('removes the fields that depend on a field hidden from another schema', () => {
        form = build({ list: [{ name: 'a' }] });
        answer(form, 'boundary', 'in');
        form.form.get('emissions.source')?.setValue('yes');
        form.form.get('emissions.option')?.setValue('monitored');
        expect(form.form.get('list.0.param')).not.toBeNull();
        answer(form, 'boundary', 'out');
        expect(form.form.get('emissions.source')).toBeNull();
        expect(form.form.get('emissions.option')).toBeNull();
        expect(form.form.get('list.0.param')).toBeNull();
    });
});
