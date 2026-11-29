import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { Schema, SchemaCategory, SchemaEntity, SchemaHelper, IwaVersion } from '@guardian/interfaces';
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

    it('warns and ignores Yes on a sub-schema', async () => {
        const { workbook, worksheet, table } = write({ isRef: true, type: '#Child', customType: 'subSchema', default: { name: 'A' },
            fields: [{ name: 'name', description: 'Name', type: 'string', isRef: false, isArray: false }], conditions: [] });
        worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const { field, errors } = await read(workbook);
        assert.equal(field.defaultReadOnly, undefined);
        assert.ok(errors.some(error => error.type === 'warning' && /Read-only Default/.test(error.text)));
    });

    it('keeps an explicit empty list Default and warns about its Yes cell', async () => {
        const { workbook, worksheet, table } = write({ isArray: true, default: [] });
        worksheet.setValue('[]', table.getCol(Dictionary.DEFAULT), 7);
        worksheet.setValue('Yes', table.getCol(Dictionary.READ_ONLY_DEFAULT), 7);
        const { field, errors } = await read(workbook);
        assert.deepEqual(field.default, []);
        assert.equal(field.defaultReadOnly, undefined);
        assert.ok(errors.some(error => error.type === 'warning' && /Read-only Default.*ignored/.test(error.text)));
    });

    it('reads an auto calculated multiple-answer row without the flag as before', async () => {
        const { workbook } = write({ autocalculate: true, expression: '"x"', isArray: true, default: ['A', 'B'], defaultReadOnly: false });
        const { field } = await read(workbook);
        assert.equal(field.isArray, false);
        assert.equal(field.default, 'A,B');
        assert.equal(field.defaultReadOnly, undefined);
    });

    for (const customType of ['geo', 'sentinel']) {
        for (const isArray of [false, true]) {
            it(`keeps a ${customType} ${isArray ? 'array' : 'object'} Default and flag`, async () => {
                const value = customType === 'geo' ? { type: 'Point', coordinates: [1, 2] }
                    : { layers: 'NATURAL-COLOR', format: 'image/jpeg', maxcc: 30, width: 100, height: 100, bbox: '1,2,3,4', time: '2026-01-01/2026-02-01' };
                const preset = isArray ? [value] : value;
                const { workbook } = write({ isRef: true, type: customType === 'geo' ? '#GeoJSON' : '#SentinelHUB', customType, isArray, default: preset });
                const { field, errors } = await read(workbook);
                assert.deepEqual(errors, []);
                assert.equal(field.defaultReadOnly, true);
                assert.deepEqual(field.default, preset);
            });
        }
    }

    it('keeps a simple array Default and flag', async () => {
        const { workbook } = write({ isArray: true, default: ['A', 'B'] });
        const { field, errors } = await read(workbook);
        assert.deepEqual(errors, []);
        assert.equal(field.defaultReadOnly, true);
        assert.deepEqual(field.default, ['A', 'B']);
    });
});

function sentinelSchema(defaultReadOnly, isArray = false, nested = false) {
    const value = { layers: 'NATURAL-COLOR', format: 'image/jpeg', maxcc: 30, width: 100, height: 100,
        bbox: '1,2,3,4', time: '2026-01-01/2026-02-01' };
    const fields = [{ name: 'image', description: 'Satellite image', type: '#SentinelHUB', isRef: true,
        customType: 'sentinel', isArray, required: false, default: isArray ? [value] : value, defaultReadOnly },
    { name: 'following', description: 'Following field', type: 'string', required: false, isRef: false,
        isArray: false, default: 'kept' }];
    const schema = new Schema();
    schema.name = 'SentinelDefaults';
    schema.description = 'Satellite defaults';
    schema.entity = SchemaEntity.VC;
    schema.category = SchemaCategory.POLICY;
    schema.iwaVersion = IwaVersion.V1;
    const referenced = [];
    if (nested) {
        const section = new Schema();
        section.name = 'Section';
        section.update(fields, []);
        SchemaHelper.updateIRI(section);
        section.updateRefs([]);
        referenced.push(section);
    }
    schema.update(nested ? [{ name: 'section', description: 'Section', type: referenced[0].iri, isRef: true,
        isArray: false, required: false, customType: 'subSchema', fields, conditions: [] }] : fields, []);
    SchemaHelper.updateIRI(schema);
    schema.updateRefs(referenced);
    const parsed = new Schema(schema);
    const level = nested ? parsed.fields.find(field => field.name === 'section').fields : parsed.fields;
    const image = level.find(field => field.name === 'image');
    assert.ok(image.fields.some(field => field.name === 'layers'), 'use a fully resolved built-in schema');
    return { schema: parsed, image, value: isArray ? [value] : value };
}

function sentinelWorkbook(defaultReadOnly, { legacy = false, isArray = false, nested = false } = {}) {
    const { schema, image, value } = sentinelSchema(defaultReadOnly, isArray, nested);
    const workbook = new Workbook();
    const worksheet = workbook.createWorksheet(schema.name);
    const table = new Table({ c: 1, r: 1 });
    table.setDefault(false);
    const fieldCache = new Map();
    if (!legacy) {
        JsonToXlsx.writeSchema(worksheet, schema, null, new Map(), new Map(), new Map());
        return { workbook, worksheet, table, schema, value };
    }
    JsonToXlsx.writeSchema(worksheet, { ...schema, fields: [] }, null, new Map(), new Map(), new Map());
    let row = 7;
    const writeRow = (field, level) => {
        JsonToXlsx.writeField(worksheet, table, { ...field, enum: undefined }, new Map(), new Map(), fieldCache, row);
        worksheet.getRow(row).setOutline(level);
        return row++;
    };
    if (nested) {
        writeRow(schema.fields.find(field => field.name === 'section'), 0);
    }
    const imageRow = writeRow(image, nested ? 1 : 0);
    const innerRows = image.fields.map(field => writeRow(field, nested ? 2 : 1));
    const level = nested ? schema.fields.find(field => field.name === 'section').fields : schema.fields;
    writeRow(level.find(field => field.name === 'following'), nested ? 1 : 0);
    return { workbook, worksheet, table, schema, imageRow, innerRows, value };
}

async function importWorkbook(workbook) {
    const result = await XlsxToJson.parse(await workbook.write(), { preview: true });
    result.updateSchemas();
    assert.deepEqual(result.toJson().errors, []);
    return new Schema(result.schemas.find(schema => schema.name === 'SentinelDefaults'));
}

describe('SentinelHUB survives complete Excel import', () => {
    for (const defaultReadOnly of [false, true]) {
        for (const isArray of [false, true]) {
            for (const legacy of [false, true]) {
                it(`keeps the built-in type and Default with flag ${defaultReadOnly}, array ${isArray}, inner rows ${legacy}`, async () => {
                    const { workbook, worksheet, table, value } = sentinelWorkbook(defaultReadOnly, { legacy, isArray });
                    if (!legacy) {
                        assert.equal(worksheet.getValue(table.getCol(Dictionary.KEY), 8), 'following');
                        assert.equal(worksheet.getRow(8).getOutline() || 0, 0);
                    }
                    const schema = await importWorkbook(workbook);
                    const image = schema.fields.find(field => field.name === 'image');
                    assert.equal(image.type, '#SentinelHUB');
                    assert.equal(image.customType, 'sentinel');
                    assert.equal(image.isArray, isArray);
                    assert.deepEqual(image.default, value);
                    assert.equal(image.defaultReadOnly, defaultReadOnly ? true : undefined);
                    assert.equal(schema.fields.find(field => field.name === 'following').default, 'kept');
                });
            }
        }
    }

    it('skips old internal rows in conditions, expressions and repeatable links', async () => {
        const { workbook, worksheet, table, innerRows, value } = sentinelWorkbook(true, { legacy: true });
        worksheet.getCell(table.getCol(Dictionary.VISIBILITY), innerRows[0]).setFormulae('UNSUPPORTED(A999)');
        worksheet.getCell(table.getCol(Dictionary.REPEATABLE_LINKS), innerRows[1]).setFormulae('A999');
        const schema = await importWorkbook(workbook);
        const image = schema.fields.find(field => field.name === 'image');
        assert.deepEqual(image.default, value);
        assert.equal(image.defaultReadOnly, true);
        assert.equal(image.fields.length, 7);
        assert.deepEqual(schema.conditions, []);
        assert.deepEqual(schema.arrayDependencies || [], []);
    });

    it('resumes normal nested fields after old built-in rows inside a sub-schema', async () => {
        const { workbook, value } = sentinelWorkbook(true, { legacy: true, nested: true });
        const schema = await importWorkbook(workbook);
        const fields = schema.fields.find(field => field.name === 'section').fields;
        const image = fields.find(field => field.name === 'image');
        assert.equal(image.type, '#SentinelHUB');
        assert.deepEqual(image.default, value);
        assert.equal(image.defaultReadOnly, true);
        assert.equal(fields.find(field => field.name === 'following').default, 'kept');
    });

    it('keeps ordinary sub-schema rows with the same inner field names', async () => {
        const { workbook, worksheet, table, imageRow, value } = sentinelWorkbook(false, { legacy: true });
        worksheet.setValue('Sub-Schema', table.getCol(Dictionary.FIELD_TYPE), imageRow);
        worksheet.setValue('Satellite settings', table.getCol(Dictionary.PARAMETER), imageRow);
        const schema = await importWorkbook(workbook);
        const field = schema.fields.find(field => field.name === 'image');
        assert.equal(field.customType, 'subSchema');
        assert.notEqual(field.type, '#SentinelHUB');
        assert.deepEqual(field.default, value);
        assert.equal(field.fields.length, 7);
        assert.ok(field.fields.some(child => child.name === 'bbox'));
    });
});
