import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { XlsxToJson } from '../../dist/xlsx/xlsx-to-json.js';
import { Workbook } from '../../dist/xlsx/models/workbook.js';
import ExcelJS from 'exceljs';

const TEMPLATE = fileURLToPath(
    new URL('../../../guardian-service/artifacts/template.xlsx', import.meta.url)
);

function findByCustomType(fields, customType) {
    return fields.find((field) => field.customType === customType);
}

describe('Schema template artifact', () => {
    let result;
    let fields;
    let workbook;

    before(async () => {
        const template = await readFile(TEMPLATE);
        result = await XlsxToJson.parse(template);
        fields = result.xlsxSchemas.flatMap((schema) => schema.fields);
        workbook = new Workbook();
        await workbook.read(template);
    });

    it('parses with no errors', () => {
        assert.deepEqual(result.toJson().errors, []);
    });

    it('shows a Table field with its declared columns', () => {
        const field = findByCustomType(fields, 'table');
        assert.ok(field, 'the template has no Table example');
        assert.deepEqual(field.tableColumns, [
            { name: 'Year', key: 'year' },
            { name: 'Amount', key: 'amount' }
        ]);
    });

    it('shows a Rich Text field', () => {
        assert.ok(
            findByCustomType(fields, 'richText'),
            'the template has no Rich Text example'
        );
    });

    it('shows the geographic chain, linked parent to child', () => {
        const continent = findByCustomType(fields, 'continent');
        const country = findByCustomType(fields, 'country');
        const state = findByCustomType(fields, 'state');

        assert.ok(continent, 'the template has no Continent example');
        assert.ok(country, 'the template has no Country example');
        assert.ok(state, 'the template has no State/Province example');

        assert.deepEqual(country.dependency, { on: continent.name, kind: 'geo' });
        assert.deepEqual(state.dependency, { on: country.name, kind: 'geo' });
    });

    it('keeps the Prefix and Postfix units, which live in the cell format', () => {
        const units = fields.map((field) => field.unit).filter(Boolean);
        assert.ok(units.includes('$'), 'the Prefix unit was lost');
        assert.ok(units.includes('kg'), 'the Postfix unit was lost');
    });

    it('keeps two levels of sub-schema nesting, which live in the row grouping', () => {
        const nested = fields.filter(
            (field) => field.isRef && Array.isArray(field.fields) && field.fields.length
        );
        assert.ok(nested.length, 'no nested sub-schema fields — the row grouping was lost');

        const twoLevels = nested.some((field) =>
            field.fields.some(
                (child) =>
                    child.isRef && Array.isArray(child.fields) && child.fields.length
            )
        );
        assert.ok(twoLevels, 'the second level of sub-schema nesting was lost');
    });

    it('keeps the Enums tab to the three columns the parser reads', () => {
        const enums = workbook.getWorksheet('Enums');
        assert.equal(enums.getValue(1, 1), 'Enum Name');
        assert.equal(enums.getValue(2, 1), 'Loaded to IPFS');
        assert.equal(enums.getValue(3, 1), 'Value');
        assert.ok(
            !enums.getValue(4, 1),
            'a fourth Enums column is back — the parser reads three headers only'
        );
    });

    it('still resolves both example enums after the column was dropped', () => {
        const options = fields
            .filter((field) => Array.isArray(field.enum) && field.enum.length)
            .map((field) => field.enum);
        assert.equal(options.length, 2, 'the template no longer has two Enum examples');
        assert.deepEqual(
            options.map((list) => [...list].sort()).sort((a, b) => a.length - b.length),
            [
                ['Option 1', 'Option 2'],
                ['Option 1', 'Option 2', 'Option 3']
            ]
        );
    });

    it('uses IWA V3 with a V3-only version dropdown', async () => {
        assert.equal(result.xlsxSchemas[0].iwaVersion, '3.0.0');
        const sheet = workbook.getWorksheet('Schema name');
        assert.equal(sheet.getValue(1, 5), 'IWA Version');
        assert.equal(sheet.getValue(2, 5), 'V3');
        assert.deepEqual(sheet.getCell(2, 5).getList(), ['V3']);
    });

    it('has an IWA Property column fed by the hidden IWA Properties sheet', async () => {
        const sheet = workbook.getWorksheet('Schema name');
        assert.equal(sheet.getValue(13, 6), 'IWA Property');

        const raw = new ExcelJS.Workbook();
        await raw.xlsx.load(await readFile(TEMPLATE));
        const iwa = raw.getWorksheet('IWA Properties');
        assert.ok(iwa, 'the IWA Properties sheet is missing');
        assert.equal(iwa.state, 'hidden');
        assert.deepEqual(iwa.getRow(1).values.slice(1), ['Path', 'Name', 'Description', 'Version']);
        const versions = new Set();
        let lastDataRow = 1;
        iwa.eachRow((row, r) => {
            if (r > 1 && row.getCell(1).value) {
                versions.add(row.getCell(4).value);
                lastDataRow = r;
            }
        });
        assert.deepEqual([...versions], ['V3']);

        const validation = raw.getWorksheet('Schema name').getCell('M7').dataValidation;
        assert.equal(validation.type, 'list');
        assert.equal(validation.formulae[0], `'IWA Properties'!$A$2:$A$${lastDataRow}`);
    });

    it('documents SentinelHUB immediately after GeoJSON in Supported Field Types', async () => {
        const raw = new ExcelJS.Workbook();
        await raw.xlsx.readFile(TEMPLATE);
        const readme = raw.getWorksheet('README');
        const rows = [];
        readme.eachRow(row => rows.push(row));
        const start = rows.find(row => row.getCell(1).text.trim() === 'SUPPORTED FIELD TYPES');
        assert.ok(start, 'Supported Field Types section is missing');
        const end = rows.find(row => row.number > start.number && row.getCell(1).text.trim() === 'ENUMS TAB');
        assert.ok(end, 'Enums section following the supported types is missing');
        const types = rows.filter(row => row.number > start.number && row.number < end.number);
        const geo = types.find(row => row.getCell(1).text === 'GeoJSON');
        const sentinel = types.filter(row => row.getCell(1).text === 'SentinelHUB');
        assert.ok(geo, 'GeoJSON documentation is missing');
        assert.equal(sentinel.length, 1, 'SentinelHUB must appear exactly once in Supported Field Types');
        assert.equal(sentinel[0].number, geo.number + 1);
        assert.deepEqual([1, 2, 3].map(col => sentinel[0].getCell(col).text), [
            'SentinelHUB',
            'Satellite image request (layers, format, cloud cover, size, time range, area).',
            '—',
        ]);
        for (const col of [1, 2, 3]) {
            assert.deepEqual(sentinel[0].getCell(col).style, geo.getCell(col).style);
        }
    });

    it('lists the IWA warnings right after the other common errors', () => {
        const readme = workbook.getWorksheet('README');
        let row = 1;
        while (row < 200 && !String(readme.getValue(2, row) || '').startsWith('An unrecognized "IWA Version"')) {
            row++;
        }
        assert.ok(row < 200, 'the IWA Version warning is missing');
        assert.equal(readme.getValue(1, row), '⚠');
        assert.equal(readme.getValue(1, row - 1), '⚠', 'a gap sits before the IWA warnings');
        assert.ok(String(readme.getValue(2, row + 1)).startsWith('An "IWA Property" path'));
    });
});

describe('Schema template artifact column layout', () => {
    it('matches the export layout, which follows the schema editor order', async () => {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(TEMPLATE);
        const sheet = workbook.getWorksheet('Schema name');
        const headers = [];
        sheet.getRow(6).eachCell((cell) => headers.push(String(cell.value)));
        assert.deepEqual(headers, [
            'Key', 'Description', 'Type', 'Required Field', 'Visibility', 'Parameter',
            'Allow Multiple Answers', 'Updatable Field', 'Private Field',
            'Default Value', 'Suggest Value', 'Test Value', 'IWA Property',
            'Repeatable Links', 'Advisory Text', 'Read-only Default'
        ]);
        assert.deepEqual(sheet.getCell('N6').style, sheet.getCell('M6').style);
        assert.deepEqual(sheet.getCell('O6').style, sheet.getCell('M6').style);
        assert.deepEqual(sheet.getCell('P6').style, sheet.getCell('M6').style);
        assert.equal(sheet.getColumn('P').width, 25);
        assert.equal(sheet.getColumn('K').width, 15);
        for (let row = 7; row <= 46; row++) {
            assert.deepEqual(sheet.getCell(row, 14).style, sheet.getCell(row, 13).style);
            assert.deepEqual(sheet.getCell(row, 15).style, sheet.getCell(row, 13).style);
            assert.equal(sheet.getCell(row, 14).value, null);
            assert.equal(sheet.getCell(row, 15).value, null);
            assert.deepEqual(sheet.getCell(row, 16).style, sheet.getCell(row, 13).style);
            assert.equal(sheet.getCell(row, 16).value, null);
        }
        assert.ok(sheet.model.merges.includes('A1:P1'));
    });

    it('documents every field column in the README, in the same order', async () => {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(TEMPLATE);
        const readme = workbook.getWorksheet('README');
        const names = [];
        for (let row = 21; row <= 36; row++) {
            names.push(String(readme.getCell(row, 1).value));
        }
        assert.deepEqual(names, [
            'Key', 'Description', 'Type', 'Required Field', 'Visibility', 'Parameter',
            'Allow Multiple Answers', 'Updatable Field', 'Private Field',
            'Default Value', 'Suggest Value', 'Test Value', 'IWA Property',
            'Repeatable Links', 'Advisory Text', 'Read-only Default'
        ]);
    });

    it('marks Repeatable Links, Advisory Text and Read-only Default as optional in the README', async () => {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(TEMPLATE);
        const readme = workbook.getWorksheet('README');
        for (const row of [34, 35, 36]) {
            const cell = readme.getCell(row, 3);
            assert.equal(cell.value, 'Optional', `Required column, row ${row}`);
            assert.deepEqual(cell.style, readme.getCell('C33').style, `Required column style, row ${row}`);
        }
    });

    it('shows No in the Updatable and Private example cells, like Allow Multiple Answers', async () => {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(TEMPLATE);
        const sheet = workbook.getWorksheet('Schema name');
        for (let row = 7; row <= 46; row++) {
            assert.equal(sheet.getCell(row, 8).value, 'No', `Updatable Field, row ${row}`);
            assert.equal(sheet.getCell(row, 9).value, 'No', `Private Field, row ${row}`);
        }
    });

    it('adds two numeric rows in the Auto-Calculate example', async () => {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(TEMPLATE);
        const sheet = workbook.getWorksheet('Schema name');
        assert.equal(sheet.getCell('F34').value, 'L8 + L9');
        assert.equal(typeof sheet.getCell('L8').value, 'number');
        assert.equal(typeof sheet.getCell('L9').value, 'number');
    });
});
