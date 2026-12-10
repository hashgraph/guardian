import { describe, expect, it } from 'vitest';
import { Schema } from '@guardian/interfaces';
import { RequestConfigComponent } from './request-config.component';

const field = (name: string, over: any = {}) => ({
    name, title: name, description: name, type: 'string', required: false,
    isArray: false, isRef: false, readOnly: false, fields: null, conditions: null, ...over
});

const makeSchema = (iri: string, fields: any[]) => {
    const schema: any = new Schema();
    schema.uuid = iri;
    schema.name = iri;
    schema.iri = iri;
    schema.contextURL = `ctx:${iri}`;
    schema.update(fields, []);
    return schema;
};

// block form: title, projectLocations[] { location, details { code } }
const blockFields = () => [
    field('title', { required: true }),
    field('owner'),
    field('projectLocations', {
        isRef: true, isArray: true, type: '#Loc&1',
        fields: [field('location'), field('details', { isRef: true, type: '#Det&1', fields: [field('code')] })]
    })
];
// preset document: title, name, places[] { title, groups[] { tag } }
const presetFields = () => [
    field('title'),
    field('name', { description: 'owner' }),
    field('places', {
        isRef: true, isArray: true, type: '#Place&1',
        fields: [field('title'), field('groups', { isRef: true, isArray: true, type: '#Grp&1', fields: [field('tag')] })]
    })
];

function create(properties: any = {}, presetExtra: any[] = []) {
    const component = new RequestConfigComponent(null as any);
    const block: any = {
        moduleVariables: {
            schemas: [
                { value: '#Block', data: makeSchema('#Block', blockFields()) },
                { value: '#Preset', data: makeSchema('#Preset', [...presetFields(), ...presetExtra]) }
            ]
        },
        properties: { schema: '#Block', presetSchema: '#Preset', ...properties },
        changed: false
    };
    (component as any).currentBlock = block;
    component.ngOnInit();
    return { component, block };
}

const names = (component: RequestConfigComponent) => component.rows.map((row) => row.name);

describe('RequestConfigComponent presets', () => {
    it('shows only mapped root fields of an old policy and keeps the others in the picker', () => {
        const { component } = create({
            presetFields: [
                { name: 'title', title: 'title', value: 'title', readonly: true },
                { name: 'owner', title: 'owner', value: '', readonly: false },
                { name: 'projectLocations', title: 'projectLocations', value: '', readonly: false }
            ]
        });
        expect(names(component)).toEqual(['title']);
        expect(component.mappedCount).toBe(1);
        const pickerValues = component.nestedTargetGroups.flatMap((g) => g.items.map((i) => i.value));
        expect(pickerValues).toContain('owner');
        expect(pickerValues).toContain('projectLocations');
        expect(pickerValues).toContain('projectLocations.location');
        expect(pickerValues).not.toContain('title');
    });

    it('does not change a plain mapping when saving', () => {
        const { component, block } = create({
            presetFields: [{ name: 'title', title: 'title', value: 'title', readonly: true }]
        });
        component.setReadonly(component.rows[0], false);
        expect(block.properties.presetFields).toEqual([{ name: 'title', title: 'title', value: 'title', readonly: false }]);
        expect(block.changed).toBe(true);
    });

    it('drops old entries without a source on the next change', () => {
        const { component, block } = create({
            presetFields: [
                { name: 'title', title: 'title', value: 'title', readonly: false },
                { name: 'owner', title: 'owner', value: '', readonly: false }
            ]
        });
        component.setSource(component.rows[0], 'name');
        expect(block.properties.presetFields.map((e: any) => e.name)).toEqual(['title']);
    });

    it('auto maps root fields by title when the preset schema is selected', () => {
        const { component, block } = create({ presetFields: [] });
        component.onSelectInput();
        expect(block.properties.presetFields).toEqual([
            { name: 'title', title: 'title', value: 'title', readonly: false },
            { name: 'owner', title: 'owner', value: 'name', readonly: false }
        ]);
        expect(names(component)).toEqual(['title', 'owner']);
    });

    it('adds an unmapped root field from the picker, then maps it', () => {
        const { component, block } = create({ presetFields: [] });
        component.addNestedTarget('owner');
        expect(names(component)).toEqual(['owner']);
        expect(block.properties.presetFields).toEqual([]);
        component.setSource(component.rows[0], 'name');
        expect(block.properties.presetFields[0]).toEqual({ name: 'owner', title: 'owner', value: 'name', readonly: false });
        expect(component.nestedTargetGroups.flatMap((g) => g.items.map((i) => i.value))).not.toContain('owner');
    });

    it('removing a mapped root field puts it back in the picker', () => {
        const { component, block } = create({
            presetFields: [{ name: 'title', title: 'title', value: 'title', readonly: false }]
        });
        component.clearSource(component.rows[0]);
        expect(block.properties.presetFields).toEqual([]);
        expect(component.rows).toEqual([]);
        expect(component.nestedTargetGroups.flatMap((g) => g.items.map((i) => i.value))).toContain('title');
    });

    it('stores array levels only for nested mappings', () => {
        const { component, block } = create({ presetFields: [] });
        component.addNestedTarget('projectLocations.location');
        const row = component.rows[0];
        expect(row.level).toBe(1);
        component.setSource(row, 'places.title');
        expect(block.properties.presetFields[0]).toEqual({
            name: 'projectLocations.location', title: 'location', value: 'places.title',
            readonly: false, nameLevel: 1, valueLevel: 1
        });
        component.addNestedTarget('title');
        component.setSource(component.rows.find((r) => r.name === 'title')!, 'title');
        const plain = block.properties.presetFields.find((e: any) => e.name === 'title');
        expect(plain.nameLevel).toBeUndefined();
        expect(plain.valueLevel).toBeUndefined();
    });

    it('offers only sources with at least as many arrays as the target', () => {
        const { component } = create({ presetFields: [] });
        component.addNestedTarget('projectLocations.location');
        const row = component.rows[0];
        const values = component.getSourceOptions(row).flatMap((g) => g.items.map((i) => i.value));
        expect(values).toContain('places.title');
        expect(values).toContain('places.groups.tag');
        expect(values).not.toContain('title');
        const rootRow = { ...row, level: 0 };
        expect(component.getSourceOptions(rootRow).length).toBeGreaterThan(0);
    });

    it('offers only array free sources to a target without arrays', () => {
        const { component } = create({ presetFields: [] });
        component.addNestedTarget('projectLocations.details.code');
        const nestedTarget = component.rows[0];
        expect(nestedTarget.level).toBe(1);
        const scalar = { ...nestedTarget, level: 0 };
        const values = component.getSourceOptions(scalar).flatMap((g) => g.items.map((i) => i.value));
        expect(values).toContain('title');
        expect(values).not.toContain('places.title');
        expect(values).not.toContain('places.groups.tag');
    });

    it('forgets picked fields when another block or other schemas are loaded', () => {
        const { component, block } = create({ presetFields: [] });
        component.addNestedTarget('owner');
        expect(names(component)).toEqual(['owner']);
        const other: any = { ...block, properties: { ...block.properties, presetFields: [] } };
        component.load(other);
        expect(names(component)).toEqual([]);
        component.addNestedTarget('owner');
        component.load(other);
        expect(names(component)).toEqual(['owner']);
        other.properties.presetSchema = '#Block';
        component.load(other);
        expect(names(component)).toEqual([]);
    });

    it('lists rows in the order of the saved mappings, picked fields last', () => {
        const { component } = create({
            presetFields: [
                { name: 'projectLocations.location', title: 'location', value: 'places.title', readonly: false, nameLevel: 1, valueLevel: 1 },
                { name: 'title', title: 'title', value: 'title', readonly: false }
            ]
        });
        expect(names(component)).toEqual(['projectLocations.location', 'title']);
        component.addNestedTarget('owner');
        component.addNestedTarget('projectLocations.details.code');
        expect(names(component)).toEqual(['projectLocations.location', 'title', 'owner', 'projectLocations.details.code']);
        component.setSource(component.rows.find((r) => r.name === 'owner')!, 'name');
        expect(names(component)).toEqual(['projectLocations.location', 'title', 'owner', 'projectLocations.details.code']);
        const saved = component.rows.filter((r) => component.isMapped(r)).map((r) => r.name);
        expect(saved).toEqual(['projectLocations.location', 'title', 'owner']);
    });

    it('flags a source of another type but still allows selecting it', () => {
        const { component, block } = create({ presetFields: [] });
        component.addNestedTarget('title');
        const row = component.rows[0];
        const options = component.getSourceOptions(row).flatMap((g) => g.items);
        // a string target takes strings, an object (places) does not fit
        expect(options.find((o) => o.value === 'title')!.mismatch).toBe(false);
        expect(options.find((o) => o.value === 'places')!.mismatch).toBe(true);
        expect(component.typeIssue(row)).toBeNull();

        component.setSource(row, 'places');
        expect(block.properties.presetFields[0].value).toBe('places');
        expect(component.typeIssue(row)).toContain('Type mismatch');

        component.setSource(row, 'name');
        expect(component.typeIssue(row)).toBeNull();
    });

    it('flags a plain source for an object target', () => {
        const { component } = create({ presetFields: [] });
        component.addNestedTarget('projectLocations.details');
        const row = component.rows[0];
        component.setSource(row, 'places.title');
        expect(component.typeIssue(row)).toContain('Type mismatch');
        expect(component.getSourceOptions(row).flatMap((g) => g.items).find((o) => o.value === 'places.title')!.mismatch).toBe(true);
    });

    it('hides an old root entry without a source but keeps it in the JSON until the next change', () => {
        const { component, block } = create({
            presetFields: [
                { name: 'owner', title: 'owner', value: '', readonly: false },
                { name: 'title', title: 'title', value: 'title', readonly: false }
            ]
        });
        expect(names(component)).toEqual(['title']);
        expect(block.properties.presetFields.map((e: any) => e.name)).toEqual(['owner', 'title']);
        component.setReadonly(component.rows[0], true);
        component.setSource(component.rows[0], 'title');
        expect(block.properties.presetFields.map((e: any) => e.name)).toEqual(['title']);
    });

    it('shows a nested entry without a source and ignores entries with a broken name', () => {
        const { component } = create({
            presetFields: [
                { name: 'projectLocations.location', title: 'location', value: '', readonly: false },
                { name: 42, title: 'broken', value: 'title', readonly: false },
                { name: 'title', title: 'title', value: 'title', readonly: false }
            ]
        });
        expect(names(component)).toEqual(['projectLocations.location', 'title']);
    });

    it('does not list a field twice when it is both saved and picked', () => {
        const { component } = create({
            presetFields: [{ name: 'title', title: 'title', value: 'title', readonly: false }]
        });
        component.addNestedTarget('title');
        expect(names(component)).toEqual(['title']);
    });

    it('keeps a mapping whose target left the schema as a stale row', () => {
        const { component } = create({
            presetFields: [{ name: 'gone', title: 'Gone', value: 'title', readonly: false }]
        });
        const row = component.rows.find((r) => r.name === 'gone')!;
        expect(row.stale).toBe(true);
        expect(row.title).toBe('Gone');
    });

    it('keeps the whole path of a nested row for its tooltip, without shortening', () => {
        const { component } = create({
            presetFields: [{ name: 'a.b.c.d.e.f', title: 'f', value: 'title', readonly: false }]
        });
        const row = component.rows.find((r) => r.name === 'a.b.c.d.e.f')!;
        expect(row.nested).toBe(true);
        expect(row.fullPath).toBe('a \u203a b \u203a c \u203a d \u203a e \u203a f');
        const root = create({ presetFields: [{ name: 'title', title: 'title', value: 'title', readonly: false }] });
        expect(root.component.rows[0].nested).toBe(false);
    });

    it('clear preset removes the schema and every mapping', () => {
        const { component, block } = create({
            presetFields: [{ name: 'title', title: 'title', value: 'title', readonly: true }]
        });
        component.clearPreset();
        expect(block.properties.presetSchema).toBeUndefined();
        expect(block.properties.presetFields).toEqual([]);
        expect(component.rows).toEqual([]);
    });
});

describe('RequestConfigComponent visibility conditions', () => {
    const values = (groups: any[]) => groups.flatMap((group) => group.items.map((item: any) => item.value));

    it('offers value fields as sources and every field as a target', () => {
        const { component } = create();
        expect(values(component.conditionSources())).toContain('places.title');
        expect(values(component.conditionSources())).not.toContain('places');
        expect(values(component.conditionTargets())).toContain('projectLocations.details');
        expect(values(component.conditionTargets())).toContain('projectLocations.details.code');
    });

    it('starts incomplete and stores the array levels of the chosen fields', () => {
        const { component, block } = create();
        component.addCondition();
        const [condition] = component.conditions;
        expect(component.conditionIssue(condition)).toMatch(/Choose both fields/);
        component.setConditionField(condition, 'target', 'projectLocations.details');
        component.setConditionField(condition, 'source', 'places.title');
        expect(block.properties.presetConditions[0]).toEqual({
            source: 'places.title', target: 'projectLocations.details', comparator: 'equals', value: ''
        });
        // like a schema condition, an empty value is a value: it compares to an empty string
        expect(component.conditionIssue(condition)).toBeNull();
    });

    describe('comparator', () => {
        const withTags = () => create({}, [field('tags', { isArray: true })]);

        it('offers only "=" for a source that is not a list of plain values', () => {
            const { component } = withTags();
            component.addCondition();
            const [condition] = component.conditions;
            component.setConditionField(condition, 'source', 'title');
            expect(component.conditionComparatorOptions(condition)).toEqual([{ label: '=', value: 'equals' }]);
            component.setConditionField(condition, 'source', 'places.title');
            expect(component.conditionComparatorOptions(condition).map((o) => o.value)).toEqual(['equals']);
        });

        it('offers "each" and "contains" for a list of plain values', () => {
            const { component } = withTags();
            component.addCondition();
            const [condition] = component.conditions;
            component.setConditionField(condition, 'source', 'tags');
            expect(component.conditionComparatorOptions(condition)).toEqual([
                { label: 'each', value: 'equals' },
                { label: 'contains', value: 'contains' }
            ]);
        });

        it('stores the chosen comparator and reads equals when none is stored', () => {
            const { component, block } = withTags();
            component.addCondition();
            const [condition] = component.conditions;
            component.setConditionField(condition, 'source', 'tags');
            component.setConditionComparator(condition, 'contains');
            expect(block.properties.presetConditions[0].comparator).toBe('contains');
            expect(component.conditionComparator(condition)).toBe('contains');
            component.setConditionComparator(condition, 'equals');
            expect(block.properties.presetConditions[0].comparator).toBe('equals');
            delete condition.comparator;
            expect(component.conditionComparator(condition)).toBe('equals');
        });

        it('falls back to equals when the source changes to a field that has no contains', () => {
            const { component, block } = withTags();
            component.addCondition();
            const [condition] = component.conditions;
            component.setConditionField(condition, 'source', 'tags');
            component.setConditionComparator(condition, 'contains');
            component.setConditionField(condition, 'source', 'title');
            expect(block.properties.presetConditions[0].comparator).toBe('equals');
            component.setConditionField(condition, 'source', 'tags');
            expect(block.properties.presetConditions[0].comparator).toBe('equals');
        });

        it('keeps a contains that is already saved while the source is still a list of values', () => {
            const { component, block } = create(
                { presetConditions: [{ source: 'tags', target: 'owner', comparator: 'contains', value: 'a' }] },
                [field('tags', { isArray: true })]
            );
            const [condition] = component.conditions;
            component.setConditionRequired(condition, true);
            expect(block.properties.presetConditions[0].comparator).toBe('contains');
        });
    });

    it('warns, without blocking, when the target field is required', () => {
        const { component } = create();
        component.addCondition();
        const [condition] = component.conditions;
        component.setConditionField(condition, 'source', 'places.title');
        component.setConditionField(condition, 'target', 'title');
        expect(component.conditionWarning(condition)).toMatch(/Change it to optional/);
        component.setConditionField(condition, 'target', 'owner');
        expect(component.conditionWarning(condition)).toBeNull();
        const flags = component.conditionTargets().flatMap((g) => g.items).filter((i) => i.required).map((i) => i.value);
        expect(flags).toEqual(['title']);
    });

    it('stores the required toggle on the condition and drops it when off', () => {
        const { component, block } = create();
        component.addCondition();
        const [condition] = component.conditions;
        component.setConditionField(condition, 'target', 'owner');
        component.setConditionField(condition, 'source', 'title');
        expect(component.isTargetRequired(condition)).toBe(false);
        component.setConditionRequired(condition, true);
        expect(block.properties.presetConditions[0].required).toBe(true);
        component.setConditionRequired(condition, false);
        expect('required' in block.properties.presetConditions[0]).toBe(false);
        component.setConditionField(condition, 'target', 'title');
        expect(component.isTargetRequired(condition)).toBe(true);
    });

    it('keeps the conditions when a schema is missing from the list, and flags them', () => {
        const { component, block } = create({
            presetConditions: [{ source: 'places.title', target: 'title', value: 'x' }]
        });
        block.moduleVariables.schemas = block.moduleVariables.schemas.filter((e: any) => e.value !== '#Preset');
        component.load(block);
        expect(block.properties.presetConditions).toHaveLength(1);
        expect(component.conditionIssue(block.properties.presetConditions[0])).toMatch(/not in its schema/);
    });

    it('a source outside lists governs a target inside a list', () => {
        const { component } = create();
        component.addCondition();
        const [condition] = component.conditions;
        component.setConditionField(condition, 'target', 'projectLocations.details');
        component.setConditionField(condition, 'source', 'title');
        condition.value = 'true';
        expect(component.conditionIssue(condition)).toBeNull();
    });

    it('flags a source inside a list for a target outside of lists', () => {
        const { component } = create();
        component.addCondition();
        const [condition] = component.conditions;
        component.setConditionField(condition, 'target', 'title');
        component.setConditionField(condition, 'source', 'places.title');
        condition.value = 'true';
        expect(component.conditionIssue(condition)).toMatch(/inside as many lists/);
    });

    it('removing the last condition leaves no empty property, clearing the preset drops them', () => {
        const { component, block } = create();
        component.addCondition();
        component.removeCondition(0);
        expect(block.properties.presetConditions).toBeUndefined();
        component.addCondition();
        component.clearPreset();
        expect(block.properties.presetConditions).toBeUndefined();
    });
});

describe('RequestConfigComponent edit mode', () => {
    const load = (properties: any) => {
        const component = new RequestConfigComponent(null as any);
        component.currentBlock = { properties, moduleVariables: { schemas: [] } } as any;
        component.ngOnInit();
        return component;
    };

    it('conditions are off in Edit mode', () => {
        expect(load({ editType: 'edit' }).isEditMode).toBe(true);
        expect(load({ editType: 'new' }).isEditMode).toBe(false);
    });
});
