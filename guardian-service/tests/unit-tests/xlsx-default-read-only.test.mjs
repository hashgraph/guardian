import assert from 'node:assert/strict';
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
