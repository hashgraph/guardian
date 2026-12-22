import assert from 'node:assert/strict';
import { SchemaEntity, IwaVersion } from '@guardian/interfaces';
import { JsonToXlsx } from '../../dist/xlsx/json-to-xlsx.js';
import { XlsxToJson } from '../../dist/xlsx/xlsx-to-json.js';
import { XlsxResult } from '../../dist/xlsx/models/xlsx-result.js';
import { Workbook } from '../../dist/xlsx/models/workbook.js';

async function roundTrip(font) {
    const workbook = new Workbook();
    const worksheet = workbook.createWorksheet('Italic');
    const schema = { name: 'Italic', description: 'Example', entity: SchemaEntity.VC, iwaVersion: IwaVersion.V1, conditions: [], fields: [{
        name: 'note', title: 'Note', description: 'Note', type: 'null', required: false, isArray: false, isRef: false,
        order: 1, font,
    }] };
    JsonToXlsx.writeSchema(worksheet, schema, null, new Map(), new Map(), new Map());
    const imported = new Workbook();
    await imported.read(await workbook.write());
    const result = new XlsxResult();
    const read = await XlsxToJson.readSchemaSheet(imported.getWorksheet('Italic'), result, new Map());
    assert.deepEqual(result.toJson().errors, []);
    return read.fields.find(f => f.name === 'note');
}

describe('Help Text italic in the workbook', () => {
    it('keeps the italic option through export and import', async () => {
        const field = await roundTrip({ bold: false, italic: true, size: '18px', color: '#000000' });
        assert.equal(field.textItalic, true);
        assert.equal(field.font.italic, true);
    });

    it('imports a font without the option as not italic', async () => {
        const field = await roundTrip({ bold: true, size: '18px', color: '#000000' });
        assert.equal(field.textBold, true);
        assert.ok(!field.textItalic);
    });
});
