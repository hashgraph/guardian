import assert from 'node:assert/strict';
import { XlsxToJson } from '../../dist/xlsx/xlsx-to-json.js';
import { XlsxResult } from '../../dist/xlsx/models/xlsx-result.js';
import { Table } from '../../dist/xlsx/models/table.js';
import { Dictionary } from '../../dist/xlsx/models/dictionary.js';
import { Workbook } from '../../dist/xlsx/models/workbook.js';

const ROW = 9;

function readAutoCalculateRow(expression) {
    const workbook = new Workbook();
    const worksheet = workbook.createWorksheet('Calc');
    const table = new Table({ c: 1, r: 1 });
    table.setDefault(false);

    worksheet.setValue('total', table.getCol(Dictionary.KEY), ROW);
    worksheet.setValue('Total', table.getCol(Dictionary.QUESTION), ROW);
    worksheet.setValue('Number', table.getCol(Dictionary.FIELD_TYPE), ROW);
    worksheet.setValue('Auto', table.getCol(Dictionary.VISIBILITY), ROW);
    worksheet.setValue(expression, table.getCol(Dictionary.PARAMETER), ROW);

    const result = new XlsxResult();
    const field = XlsxToJson.readField(worksheet, table, ROW, result);
    const errors = result.toJson().errors
        .filter((error) => error.text === 'Auto-Calculate field is missing an expression.');
    return { field, errors };
}

describe('XlsxToJson Auto-Calculate missing expression message', () => {
    it('asks for an expression built from field keys', () => {
        const { errors } = readAutoCalculateRow('');
        assert.equal(errors.length, 1);
        assert.equal(
            errors[0].message,
            `Row ${ROW}: Auto-Calculate field "Total" has no expression in the Parameter column. `
            + 'Enter an expression that uses the keys of other fields, e.g. "fieldA + fieldB".'
        );
    });

    it('accepts the key expression the message suggests', () => {
        const { field, errors } = readAutoCalculateRow('fieldA + fieldB');
        assert.deepEqual(errors, []);
        assert.equal(field.autocalculate, true);
        assert.equal(field.expression, 'fieldA + fieldB');
    });
});
