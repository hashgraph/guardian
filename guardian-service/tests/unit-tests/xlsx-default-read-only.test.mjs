import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { SchemaEntity, IwaVersion } from '@guardian/interfaces';
import { JsonToXlsx } from '../../dist/xlsx/json-to-xlsx.js';
import { XlsxToJson } from '../../dist/xlsx/xlsx-to-json.js';
import { XlsxResult } from '../../dist/xlsx/models/xlsx-result.js';
import { Workbook } from '../../dist/xlsx/models/workbook.js';
import { Table } from '../../dist/xlsx/models/table.js';
import { Dictionary } from '../../dist/xlsx/models/dictionary.js';

function write(extra = {}) {
    const workbook = new Workbook();
    const worksheet = workbook.createWorksheet('Defaults');
    const schema = { name: 'Defaults', description: 'Example', entity: SchemaEntity.VC, iwaVersion: IwaVersion.V1,
        conditions: [], fields: [{ name: 'project', title: 'Project', description: 'Project', type: 'string',
            required: false, isArray: false, isRef: false, order: 1, default: 'Verra', defaultReadOnly: true, ...extra }] };
    JsonToXlsx.writeSchema(worksheet, schema, null, new Map(), new Map(), new Map());
    const table = new Table({ c: 1, r: 1 });
    table.setDefault(false);
    return { workbook, worksheet, table };
}

async function read(workbook) {
    const imported = new Workbook();
    await imported.read(await workbook.write());
    const result = new XlsxResult();
    const schema = await XlsxToJson.readSchemaSheet(imported.getWorksheet('Defaults'), result, new Map());
    return { field: schema.fields.find(f => f.name === 'project'), errors: result.toJson().errors };
}

describe('Read-only Default workbook column', () => {
    it('exports Yes in the last optional column and restores the flag', async () => {
        const { workbook, worksheet, table } = write();
        assert.equal(table.getCol(Dictionary.READ_ONLY_DEFAULT), table.getCol(Dictionary.ADVISORY_TEXT) + 1);
        assert.equal(worksheet.getValue(table.getCol(Dictionary.READ_ONLY_DEFAULT), 7), 'Yes');
        const { field, errors } = await read(workbook);
        assert.deepEqual(errors, []);
        assert.equal(field.defaultReadOnly, true);
        assert.equal(field.default, 'Verra');
    });

    it('exports the Read-only Default column at width 25', async () => {
        const { workbook, table } = write();
        const raw = new ExcelJS.Workbook();
        await raw.xlsx.load(await workbook.write());
        const sheet = raw.getWorksheet('Defaults');
        assert.equal(sheet.getColumn(table.getCol(Dictionary.READ_ONLY_DEFAULT)).width, 25);
        assert.equal(sheet.getColumn(table.getCol(Dictionary.SUGGEST)).width, 50);
    });

    it('exports No when the flag is off', async () => {
        const { workbook, worksheet, table } = write({ defaultReadOnly: false });
        assert.equal(worksheet.getValue(table.getCol(Dictionary.READ_ONLY_DEFAULT), 7), 'No');
        assert.equal((await read(workbook)).field.defaultReadOnly, undefined);
    });

    for (const value of ['No', '', 'yes', 'true', '1']) {
        it(`imports ${JSON.stringify(value)} as off`, async () => {
            const { workbook, worksheet, table } = write();
            worksheet.setValue(value, table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
            const { field, errors } = await read(workbook);
            assert.deepEqual(errors, []);
            assert.equal(field.defaultReadOnly, undefined);
        });
    }

    it('accepts an old workbook without the column', async () => {
        const { workbook, worksheet, table } = write();
        worksheet.setValue('', table.getCol(Dictionary.READ_ONLY_DEFAULT), 6);
        worksheet.setValue('', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const { field, errors } = await read(workbook);
        assert.deepEqual(errors, []);
        assert.equal(field.default, 'Verra');
        assert.equal(field.defaultReadOnly, undefined);
    });

    it('warns and ignores Yes without a saved Default', async () => {
        const { workbook, worksheet, table } = write({ default: undefined });
        worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const { field, errors } = await read(workbook);
        assert.equal(field.defaultReadOnly, undefined);
        assert.equal(errors.length, 1);
        assert.equal(errors[0].type, 'warning');
        assert.match(errors[0].text, /Read-only Default.*ignored/);
    });

    it('reads an auto calculated multiple-answer row without the flag as before', async () => {
        const { workbook } = write({ autocalculate: true, expression: '"x"', isArray: true, default: ['A', 'B'], defaultReadOnly: false });
        const { field } = await read(workbook);
        assert.equal(field.isArray, false);
        assert.equal(field.default, 'A,B');
        assert.equal(field.defaultReadOnly, undefined);
    });

    it('keeps a simple array Default and flag', async () => {
        const { workbook } = write({ isArray: true, default: ['A', 'B'] });
        const { field, errors } = await read(workbook);
        assert.deepEqual(errors, []);
        assert.equal(field.defaultReadOnly, true);
        assert.deepEqual(field.default, ['A', 'B']);
    });
});

describe('Read-only Default import restrictions', () => {
    for (const [type, visibility] of [['Auto-Calculate', 'Auto'], ['Auto-Calculate', ''], ['String', 'Hidden']]) {
        it(`ignores the lock and Default on a ${type} row with visibility ${JSON.stringify(visibility)}`, async () => {
            const { workbook, worksheet, table } = write({ default: 12 });
            worksheet.setValue(type, table.getCol(Dictionary.FIELD_TYPE), 7);
            worksheet.setValue(visibility, table.getCol(Dictionary.VISIBILITY), 7);
            worksheet.setValue('3 + 4', table.getCol(Dictionary.PARAMETER), 7);
            worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
            const { field, errors } = await read(workbook);
            assert.equal(field.default, undefined);
            assert.equal(field.defaultReadOnly, undefined);
            assert.ok(!errors.some(error => /Read-only Default/.test(error.text)));
        });
    }

    it('reads a list cell exactly as it did before the Read-only column', async () => {
        const { workbook, worksheet, table } = write({ isArray: true, default: undefined });
        worksheet.setValue('[]', table.getCol(Dictionary.DEFAULT), 7);
        worksheet.setValue('No', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const withoutLock = (await read(workbook)).field;
        worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const withLock = (await read(workbook)).field;
        assert.deepEqual(withLock.default, withoutLock.default);
    });

    for (const type of ['number', 'boolean']) {
        it(`does not lock a blank ${type} Default cell`, async () => {
            const { workbook, worksheet, table } = write({ type, default: undefined });
            worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
            const { field, errors } = await read(workbook);
            assert.equal(field.defaultReadOnly, undefined);
            assert.ok(errors.some(error => error.type === 'warning' && /Read-only Default/.test(error.text)));
        });
    }

    it('imports a Table with a blank Default and warns that its lock was ignored', async () => {
        const { workbook, worksheet, table } = write({ customType: 'table', default: undefined });
        worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const buffer = await workbook.write();
        const result = await XlsxToJson.parse(buffer);
        const preview = await XlsxToJson.parse(buffer, { preview: true });
        for (const parsed of [result, preview]) {
            assert.deepEqual(parsed.toJson().errors.map(({ type }) => type), ['warning']);
            assert.match(parsed.toJson().errors[0].text, /Read-only Default is ignored/);
        }
        const { field } = await read(workbook);
        assert.equal(field.customType, 'table');
        assert.equal(field.defaultReadOnly, undefined);
    });

    const unsupported = [
        ['Table', { customType: 'table', default: 'example' }],
        ['GeoJSON', { isRef: true, type: '#GeoJSON', customType: 'geo', default: { type: 'Point', coordinates: [1, 2] } }],
        ['SentinelHUB', { isRef: true, type: '#SentinelHUB', customType: 'sentinel', default: { layers: 'NATURAL-COLOR' } }],
        ['Rich Text with a file', { customType: 'richText', default: '![image](ipfs://example)' }],
    ];
    for (const [type, options] of unsupported) {
        it(`rejects Yes for ${type} with the field name`, async () => {
            const { workbook, worksheet, table } = write(options);
            assert.equal(worksheet.getValue(table.getCol(Dictionary.READ_ONLY_DEFAULT), 7), 'No');
            worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
            const buffer = await workbook.write();
            await assert.rejects(() => XlsxToJson.parse(buffer),
                /Field "project": Read-only Default is not supported for this field type/);
        });
    }

    for (const [type, value] of [['number', 'abc'], ['integer', '12.5']]) {
        it(`rejects a ${type} Default ${JSON.stringify(value)} with Yes and reads it as before with No`, async () => {
            const { workbook, worksheet, table } = write({ type, default: 1 });
            worksheet.setValue(value, table.getCol(Dictionary.DEFAULT), 7);
            worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
            const buffer = await workbook.write();
            await assert.rejects(() => XlsxToJson.parse(buffer),
                /Field "project": the Read-only Default does not match the field's format/);
            const preview = await XlsxToJson.parse(buffer, { preview: true });
            assert.ok(preview.toJson().errors.some(error => /Field "project": the Read-only Default does not match the field's format/.test(error.text)));

            worksheet.setValue('No', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
            const { field, errors } = await read(workbook);
            assert.ok(!errors.some(error => /Read-only Default/.test(error.text)));
            assert.equal(field.defaultReadOnly, undefined);
            assert.equal(field.default, '');
        });
    }

    it('reads a locked String list with an empty answer as before', async () => {
        const { workbook, worksheet, table } = write({ isArray: true, default: undefined });
        worksheet.setValue('A,""', table.getCol(Dictionary.DEFAULT), 7);
        worksheet.setValue('No', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const withoutLock = (await read(workbook)).field;
        worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        await XlsxToJson.parse(await workbook.write());
        const { field, errors } = await read(workbook);
        assert.ok(!errors.some(error => /does not match the field's format/.test(error.text)));
        assert.deepEqual(field.default, withoutLock.default);
        assert.deepEqual(field.default, ['A', '']);
        assert.equal(field.defaultReadOnly, true);
    });

    it('keeps the flag on a Rich Text Default with formatting and no file', async () => {
        const { workbook } = write({ customType: 'richText', default: '**Example**' });
        const { field, errors } = await read(workbook);
        assert.deepEqual(errors, []);
        assert.equal(field.default, '**Example**');
        assert.equal(field.defaultReadOnly, true);
    });

    it('silently ignores a lock on the subject identifier', async () => {
        const { workbook, worksheet, table } = write({ name: 'id' });
        worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const result = await XlsxToJson.parse(await workbook.write(), { preview: true });
        assert.ok(!result.toJson().errors.some(error => /Read-only Default/.test(error.text)));
    });

    it('keeps the existing GeoJSON list export and reimport behavior', async () => {
        const points = [{ type: 'Point', coordinates: [1, 2] }, { type: 'Point', coordinates: [3, 4] }];
        const { workbook, worksheet, table } = write({
            isRef: true, isArray: true, type: '#GeoJSON', customType: 'geo', default: points,
        });
        assert.equal(worksheet.getValue(table.getCol(Dictionary.DEFAULT), 7),
            points.map(point => JSON.stringify(point)).join(','));
        const { field } = await read(workbook);
        assert.equal(field.default, '');
        assert.equal(field.defaultReadOnly, undefined);
    });
});

describe('SentinelHUB workbook compatibility', () => {
    it('writes inline child rows and imports a condition and a Repeatable Link that use them', async () => {
        const workbook = new Workbook();
        const worksheet = workbook.createWorksheet('Defaults');
        const table = new Table({ c: 1, r: 1 });
        table.setDefault(false);
        const field = (name, extra = {}) => ({
            name, title: name, description: name, type: 'string', isArray: false, isRef: false, conditions: [], ...extra,
        });
        const layers = field('layers', { required: true });
        const gate = field('gate');
        const link = { on: ['images'], field: ['copies'], kind: 'array',
            valueMappings: [{ source: ['layers'], target: ['label'] }] };
        const schema = {
            name: 'Defaults', entity: SchemaEntity.NONE, iwaVersion: IwaVersion.V1,
            arrayDependencies: [link],
            fields: [
                gate,
                field('images', { type: '#SentinelHUB', isArray: true, isRef: true, customType: 'sentinel', fields: [layers] }),
                field('copies', { type: '#Copy', isArray: true, isRef: true, customType: 'subSchema', fields: [field('label')] }),
            ],
            conditions: [{
                ifCondition: { field: gate, fieldValue: 'open' }, thenFields: [], elseFields: [],
                thenTargets: [{ field: layers, fieldPath: ['images', 'layers'] }],
            }],
        };
        JsonToXlsx.writeSchema(worksheet, schema, null, new Map(), new Map(), new Map());
        assert.equal(worksheet.getValue(table.getCol(Dictionary.FIELD_TYPE), 8), 'Sub-Schema');
        assert.equal(worksheet.getValue(table.getCol(Dictionary.KEY), 9), 'layers');
        assert.ok(worksheet.getCell(table.getCol(Dictionary.VISIBILITY), 9).isFormulae());
        assert.ok(worksheet.getCell(table.getCol(Dictionary.REPEATABLE_LINKS), 11).isFormulae());
        for (let row = 6; row <= 11; row++) {
            worksheet.setValue('', table.getCol(Dictionary.READ_ONLY_DEFAULT), row);
        }
        const result = new XlsxResult();
        const loaded = new Workbook();
        await loaded.read(await workbook.write());
        const imported = await XlsxToJson.readSchemaSheet(loaded.getWorksheet('Defaults'), result, new Map());
        assert.deepEqual(result.toJson().errors, []);
        assert.deepEqual(imported.schema.conditions[0].thenTargets.map(target => target.fieldPath), [['images', 'layers']]);
        assert.deepEqual(imported.schema.arrayDependencies, [link]);
    });
});
