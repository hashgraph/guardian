import { UntypedFormGroup } from '@angular/forms';
import { Schema, SchemaDataTypes } from '@guardian/interfaces';
import { FieldForm, IFieldControl } from './field-form';

const AUTHOR_TABLE = JSON.stringify({
    type: 'table', columnKeys: ['v'], columnNames: ['V'], rows: [{ v: '1' }], idbKey: 'p__b__author'
});
const DOCUMENT_TABLE = JSON.stringify({ type: 'table', columnKeys: ['v'], columnNames: ['V'], fileId: 'stored-file' });
const ROOT = '#root&1.0.0';
const ENTRY = '#entry&1.0.0';
const BLOCK = '#block&1.0.0';

const tableProperty = (extra: any = {}): any => ({
    type: SchemaDataTypes.string, title: 'T', description: 'T',
    $comment: JSON.stringify({ customType: 'table', tableColumns: [{ key: 'v', name: 'V' }] }),
    ...extra,
});

const blockDef = (): any => ({
    $id: BLOCK, type: 'object', properties: {
        label: { type: SchemaDataTypes.string, title: 'Label', description: 'Label' },
        tbl: tableProperty(),
    }
});

function buildForm(properties: any, defs: any, data: any = {}): { model: FieldForm; group: UntypedFormGroup } {
    const schema = new Schema({ iri: ROOT, document: { $id: ROOT, type: SchemaDataTypes.object, properties, $defs: defs } });
    const group = new UntypedFormGroup({});
    const model = new FieldForm(group);
    model.setData({ schema, preset: {}, ...data });
    model.build();
    return { model, group };
}

const controlOf = (model: FieldForm, name: string): IFieldControl<any> =>
    (model.controls || []).find((item) => item.name === name) as IFieldControl<any>;

describe('FieldForm — table values from the schema', () => {
    it('gives every new entry the sub-schema default without its table', () => {
        const { model, group } = buildForm(
            { entries: { title: 'Entries', description: 'Entries', type: 'array', items: { $ref: ENTRY } } },
            {
                [ENTRY]: { $id: ENTRY, type: 'object', properties: {
                    q: { title: 'Q', description: 'Q', $ref: BLOCK, default: { label: 'L', tbl: AUTHOR_TABLE } }
                } },
                [BLOCK]: blockDef(),
            }
        );
        const entries = controlOf(model, 'entries');

        model.addItem(entries);
        model.addItem(entries);

        const values = group.getRawValue().entries;
        expect(values.length).toBe(2);
        expect(values.map((entry: any) => entry.q.label)).toEqual(['L', 'L']);
        expect(values.every((entry: any) => !entry.q.tbl)).toBe(true);
    });

    it('does not read a default written into the table field itself', () => {
        const { group } = buildForm({ tbl: tableProperty({ default: AUTHOR_TABLE }) }, {});

        expect(group.getRawValue().tbl).toBeFalsy();
    });

    it('offers and applies the sub-schema suggestion without its table', () => {
        const { model, group } = buildForm(
            {
                q: {
                    title: 'Q', description: 'Q', $ref: BLOCK,
                    $comment: JSON.stringify({ suggest: { label: 'S', tbl: AUTHOR_TABLE } })
                }
            },
            { [BLOCK]: blockDef() }
        );
        const q = controlOf(model, 'q');

        expect(q.suggest).toEqual({ label: 'S' });
        model.patchSuggestValue(q);

        expect(group.getRawValue().q.label).toBe('S');
        expect(group.getRawValue().q.tbl).toBeFalsy();
    });

    it('does not offer a suggestion written into the table field itself', () => {
        const { model } = buildForm({
            tbl: tableProperty({
                $comment: JSON.stringify({
                    customType: 'table', tableColumns: [{ key: 'v', name: 'V' }], suggest: AUTHOR_TABLE
                })
            })
        }, {});

        expect(controlOf(model, 'tbl').suggest).toBeUndefined();
    });

    it('keeps the table of a preset from a saved document', () => {
        const { group } = buildForm(
            { q: { title: 'Q', description: 'Q', $ref: BLOCK } },
            { [BLOCK]: blockDef() },
            { preset: { q: { label: 'P', tbl: DOCUMENT_TABLE } } }
        );

        expect(group.getRawValue().q.label).toBe('P');
        expect(group.getRawValue().q.tbl).toBe(DOCUMENT_TABLE);
    });

    it('hides tables only in the form that edits the values of a schema', () => {
        const properties = { q: { title: 'Q', description: 'Q', $ref: BLOCK } };
        const visibleIn = (editPresets: boolean): Record<string, boolean> => {
            const { model } = buildForm(properties, { [BLOCK]: blockDef() }, { editPresets, preset: { q: { label: 'P' } } });
            const inner: FieldForm = controlOf(model, 'q').model;
            return {
                label: controlOf(inner, 'label').visibility,
                tbl: controlOf(inner, 'tbl').visibility,
            };
        };

        expect(visibleIn(true)).toEqual({ label: true, tbl: false });
        expect(visibleIn(false)).toEqual({ label: true, tbl: true });
    });

    describe('tables that a condition shows', () => {
        const conditionalDef = (): any => ({
            $id: BLOCK, type: 'object',
            properties: { label: { type: SchemaDataTypes.string, title: 'Label', description: 'Label' } },
            allOf: [{
                if: { properties: { label: { const: 'x' } }, required: ['label'] },
                then: { properties: { thenTbl: tableProperty() } },
                else: { properties: { elseTbl: tableProperty() } },
            }],
        });
        const build = (editPresets: boolean, q: any): { inner: FieldForm; group: UntypedFormGroup } => {
            const properties = { q: { title: 'Q', description: 'Q', $ref: BLOCK } };
            const { model, group } = buildForm(properties, { [BLOCK]: conditionalDef() }, { editPresets, preset: { q } });
            return { inner: controlOf(model, 'q').model, group };
        };
        const shownTables = (inner: FieldForm): string[] => (inner.controls || [])
            .filter((item) => item.customType === 'table' && item.visibility && !item.valuesHidden)
            .map((item) => item.name);

        it('never shows a table of a then or an else branch in the form that edits schema values', () => {
            const { inner, group } = build(true, { label: 'x' });
            expect(shownTables(inner)).toEqual([]);

            (group.get('q') as UntypedFormGroup).get('label')?.setValue('y');
            expect(shownTables(inner)).toEqual([]);
        });

        it('keeps a stored table of the active branch when another field of the schema values is edited', () => {
            const { group } = build(true, { label: 'x', thenTbl: AUTHOR_TABLE });

            (group.get('q') as UntypedFormGroup).get('label')?.setValue('x');

            expect(group.getRawValue().q).toEqual({ label: 'x', thenTbl: AUTHOR_TABLE });
        });

        it('still shows the table of the active branch in a normal form', () => {
            const { inner, group } = build(false, { label: 'x' });
            expect(shownTables(inner)).toEqual(['thenTbl']);

            (group.get('q') as UntypedFormGroup).get('label')?.setValue('y');
            expect(shownTables(inner)).toEqual(['elseTbl']);
        });

        it('drops a sub-schema default for a table of a branch and keeps the other fields', () => {
            const { model, group } = buildForm(
                { entries: { title: 'Entries', description: 'Entries', type: 'array', items: { $ref: ENTRY } } },
                {
                    [ENTRY]: { $id: ENTRY, type: 'object', properties: {
                        q: { title: 'Q', description: 'Q', $ref: BLOCK, default: { label: 'x', thenTbl: AUTHOR_TABLE } }
                    } },
                    [BLOCK]: conditionalDef(),
                }
            );

            model.addItem(controlOf(model, 'entries'));

            const value = group.getRawValue().entries[0].q;
            expect(value.label).toBe('x');
            expect('thenTbl' in value).toBe(true);
            expect(value.thenTbl || '').toBe('');
        });

        it('handles a table of a nested condition in both forms, active and inactive', () => {
            const INNER = '#inner&1.0.0';
            const innerDef = (): any => ({
                $id: INNER, type: 'object',
                properties: { mode: { type: SchemaDataTypes.string, title: 'Mode', description: 'Mode' } },
                allOf: [{
                    if: { properties: { mode: { const: 'on' } }, required: ['mode'] },
                    then: { properties: { deepTbl: tableProperty() } },
                }],
            });
            const outerDef = (): any => ({
                $id: BLOCK, type: 'object',
                properties: { label: { type: SchemaDataTypes.string, title: 'Label', description: 'Label' } },
                allOf: [{
                    if: { properties: { label: { const: 'x' } }, required: ['label'] },
                    then: { properties: { inner: { title: 'Inner', description: 'Inner', $ref: INNER } } },
                }],
            });
            const build = (editPresets: boolean, q: any) => {
                const properties = { q: { title: 'Q', description: 'Q', $ref: BLOCK } };
                const { model, group } = buildForm(properties, { [BLOCK]: outerDef(), [INNER]: innerDef() }, { editPresets, preset: { q } });
                const inner: FieldForm | undefined = controlOf(controlOf(model, 'q').model, 'inner')?.model;
                return { inner, group };
            };
            const stored = { label: 'x', inner: { mode: 'on', deepTbl: AUTHOR_TABLE } };

            const values = build(true, stored);
            expect(values.inner).toBeTruthy();
            expect((values.inner!.controls || []).filter((item) => item.customType === 'table' && item.visibility && !item.valuesHidden)).toEqual([]);
            expect(values.group.getRawValue().q).toEqual(stored);

            const normal = build(false, { label: 'x', inner: { mode: 'on' } });
            expect((normal.inner!.controls || []).filter((item) => item.visibility).map((item) => item.name)).toContain('deepTbl');
            (normal.group.get('q.inner') as UntypedFormGroup).get('mode')?.setValue('off');
            expect((normal.inner!.controls || []).filter((item) => item.visibility).map((item) => item.name)).not.toContain('deepTbl');
        });
    });
});
