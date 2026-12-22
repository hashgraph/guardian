import assert from 'node:assert/strict';
import { IwaVersion, SchemaEntity } from '@guardian/interfaces';
import { SchemaHelper } from '../../../interfaces/dist/helpers/schema-helper.js';
import { JsonToXlsx } from '../../dist/xlsx/json-to-xlsx.js';
import { XlsxToJson } from '../../dist/xlsx/xlsx-to-json.js';
import { XlsxResult } from '../../dist/xlsx/models/xlsx-result.js';
import { Workbook } from '../../dist/xlsx/models/workbook.js';
import { Dictionary } from '../../dist/xlsx/models/dictionary.js';
import { Table } from '../../dist/xlsx/models/table.js';

const readSchemaSheet = (...args) => XlsxToJson['readSchemaSheet'](...args);

const table = new Table({ c: 1, r: 1 });
table.setDefault(false);
const KEY = table.getCol(Dictionary.KEY);
const VISIBILITY = table.getCol(Dictionary.VISIBILITY);

function field(name, extra = {}) {
    return {
        name, title: name, description: name, required: false, isArray: false, isRef: false,
        readOnly: false, hidden: false, isUpdatable: false, type: 'string', format: undefined,
        pattern: undefined, unit: undefined, unitSystem: undefined, customType: undefined,
        property: undefined, order: 1, ...extra
    };
}


// A condition that reads a field inside a repeatable sub-schema and reveals a plain field.
const flag = () => field('flag', { type: 'boolean' });
const rowsField = () => field('rows', {
    isRef: true, isArray: true, type: '#row', customType: 'subSchema', fields: [flag()], conditions: []
});

function makeSchema(comparator) {
    const inner = flag();
    return {
        name: 'Rows', description: 'd', entity: SchemaEntity.NONE, iwaVersion: IwaVersion.V1,
        arrayDependencies: [],
        fields: [rowsField(), field('detail')],
        conditions: [{
            ifCondition: { field: inner, fieldValue: true, fieldPath: ['rows', 'flag'], ...(comparator ? { comparator } : {}) },
            thenFields: [field('detail')],
            elseFields: [],
        }],
        document: {}
    };
}

function write(schema) {
    const workbook = new Workbook();
    const worksheet = workbook.createWorksheet('Rows');
    JsonToXlsx.writeSchema(worksheet, schema, null, new Map(), new Map(), new Map());
    return { workbook, worksheet };
}

async function read(workbook) {
    const buffer = await workbook.write();
    const readWorkbook = new Workbook();
    await readWorkbook.read(buffer);
    const xlsxResult = new XlsxResult();
    const result = await readSchemaSheet(readWorkbook.getWorksheet('Rows'), xlsxResult, new Map());
    return { result, errors: xlsxResult.toJson().errors };
}

const visibilityOf = (worksheet, name) => {
    const range = worksheet.getRange();
    for (let row = 7; row < range.e.r; row++) {
        if (worksheet.getValue(KEY, row) === name) {
            return worksheet.getCell(VISIBILITY, row).getFormulae();
        }
    }
    return undefined;
};

describe('Excel schema sheet: comparators on a path through a repeatable sub-schema', () => {
    it('writes contains as the list formula', () => {
        const { worksheet } = write(makeSchema('contains'));
        assert.match(visibilityOf(worksheet, 'detail'), /^ISNUMBER\(FIND\(/);
    });

    it('writes each as a plain comparison', () => {
        const { worksheet } = write(makeSchema('equals'));
        assert.match(visibilityOf(worksheet, 'detail'), /^EXACT\(/);
    });

    it('reads contains back as contains', async () => {
        const { workbook } = write(makeSchema('contains'));
        const { result, errors } = await read(workbook);
        assert.deepEqual(errors, []);
        const { ifCondition } = result.schema.conditions[0];
        assert.equal(ifCondition.comparator, 'contains');
        assert.deepEqual(ifCondition.fieldPath, ['rows', 'flag']);
    });

    it('reads each back as each, not as an inactive condition', async () => {
        const { workbook } = write(makeSchema('equals'));
        const { result, errors } = await read(workbook);
        assert.deepEqual(errors, []);
        const { ifCondition } = result.schema.conditions[0];
        assert.equal(ifCondition.comparator, 'equals');
        assert.deepEqual(ifCondition.fieldPath, ['rows', 'flag']);
    });

    it('keeps a condition on a plain field without a comparator', async () => {
        const plain = field('kind');
        const schema = {
            name: 'Plain', description: 'd', entity: SchemaEntity.NONE, iwaVersion: IwaVersion.V1,
            arrayDependencies: [], fields: [plain, field('detail')],
            conditions: [{ ifCondition: { field: plain, fieldValue: 'x' }, thenFields: [field('detail')], elseFields: [] }],
            document: {}
        };
        const workbook = new Workbook();
        const worksheet = workbook.createWorksheet('Rows');
        JsonToXlsx.writeSchema(worksheet, schema, null, new Map(), new Map(), new Map());
        const { result } = await read(workbook);
        assert.equal(result.schema.conditions[0].ifCondition.comparator, undefined);
    });
});

describe('Excel schema sheet: repeatable links on a condition through repeatable sub-schemas', () => {
    function linkedSchema(linked) {
        const kind = field('kind');
        const detail = field('detail');
        const source = field('source', {
            isRef: true, isArray: true, type: '#source', customType: 'subSchema', fields: [kind], conditions: []
        });
        const target = field('target', {
            isRef: true, isArray: true, type: '#target', customType: 'subSchema', fields: [detail], conditions: []
        });
        return {
            name: 'Rows', description: 'd', entity: SchemaEntity.NONE, iwaVersion: IwaVersion.V1,
            arrayDependencies: linked ? [{ on: ['source'], field: ['target'], kind: 'array' }] : [],
            fields: [source, target],
            conditions: [{
                ifCondition: { field: kind, fieldValue: 'x', fieldPath: ['source', 'kind'] },
                thenFields: [],
                elseFields: [],
                thenTargets: [{ field: detail, fieldPath: ['target', 'detail'] }],
            }],
            document: {}
        };
    }

    it('reads an unlinked pair as each', async () => {
        const { workbook } = write(linkedSchema(false));
        const { result } = await read(workbook);
        assert.equal(result.schema.conditions[0].ifCondition.comparator, 'equals');
    });

    it('leaves a linked pair without a comparator, so it is decided entry by entry', async () => {
        const { workbook } = write(linkedSchema(true));
        const { result, errors } = await read(workbook);
        assert.deepEqual(errors, []);
        assert.equal(result.schema.arrayDependencies.length, 1);
        assert.equal(result.schema.conditions[0].ifCondition.comparator, undefined);
    });
});

describe('Excel schema sheet: conditions of an inline sub-schema', () => {
    const subSchemaField = (isArray, conditions) => {
        const kind = field('kind');
        const detail = field('detail');
        const box = field('box', {
            isRef: true, isArray, type: '#box', customType: 'subSchema',
            fields: [kind, detail],
            conditions: conditions(kind, detail),
        });
        return { box, kind, detail };
    };

    const roundTrip = async (schemaFields, conditions) => {
        const schema = {
            name: 'Root', description: 'd', entity: SchemaEntity.NONE, iwaVersion: IwaVersion.V1,
            arrayDependencies: [], fields: schemaFields, conditions, document: {}
        };
        const workbook = new Workbook();
        const worksheet = workbook.createWorksheet('Root');
        JsonToXlsx.writeSchema(worksheet, schema, null, new Map(), new Map(), new Map());
        const buffer = await workbook.write();
        const readWorkbook = new Workbook();
        await readWorkbook.read(buffer);
        const xlsxResult = new XlsxResult();
        const result = await readSchemaSheet(readWorkbook.getWorksheet('Root'), xlsxResult, new Map());
        const inline = xlsxResult.schemas.find((item) => item.name === 'box');
        return { root: result.schema.conditions, inline: (inline?.schema ?? inline)?.conditions, errors: xlsxResult.toJson().errors };
    };

    for (const isArray of [false, true]) {
        const label = isArray ? 'repeatable' : 'single';

        it(`gives the condition of a ${label} sub-schema back to the sub-schema`, async () => {
            const { box } = subSchemaField(isArray, (kind, detail) => [
                { ifCondition: { field: kind, fieldValue: 'x' }, thenFields: [detail], elseFields: [] },
            ]);
            const { root, inline, errors } = await roundTrip([box], []);
            assert.deepEqual(errors, []);
            assert.equal(root.length, 0);
            assert.equal(inline.length, 1);
            assert.equal(inline[0].ifCondition.field.name, 'kind');
            assert.equal(inline[0].ifCondition.fieldPath, undefined);
            assert.deepEqual(inline[0].thenFields.map((item) => item.name), ['detail']);
        });
    }

    it('keeps a condition that reads the root and reveals a field of the sub-schema at the root', async () => {
        const { box } = subSchemaField(false, () => []);
        const trigger = field('trigger');
        const { root, inline } = await roundTrip([trigger, box], [{
            ifCondition: { field: trigger, fieldValue: 'x' },
            thenFields: [],
            elseFields: [],
            thenTargets: [{ field: field('detail'), fieldPath: ['box', 'detail'] }],
        }]);
        assert.equal(root.length, 1);
        assert.equal(inline.length, 0);
    });

    it('moves a condition whose trigger and target sit at different depths of one sub-schema', async () => {
        const flagField = field('flag', { type: 'boolean' });
        const rows = field('rows', {
            isRef: true, isArray: true, type: '#rows', customType: 'subSchema', fields: [flagField], conditions: []
        });
        const leaf = field('leaf');
        const other = field('other', {
            isRef: true, type: '#other', customType: 'subSchema', fields: [leaf], conditions: []
        });
        const holder = field('holder', {
            isRef: true, type: '#holder', customType: 'subSchema', fields: [rows, other],
            conditions: [{
                ifCondition: { field: flagField, fieldValue: true, fieldPath: ['rows', 'flag'], comparator: 'contains' },
                thenFields: [], elseFields: [],
                thenTargets: [{ field: leaf, fieldPath: ['other', 'leaf'] }],
            }],
        });
        const workbook = new Workbook();
        const worksheet = workbook.createWorksheet('Root');
        JsonToXlsx.writeSchema(worksheet, {
            name: 'Root', description: 'd', entity: SchemaEntity.NONE, iwaVersion: IwaVersion.V1,
            arrayDependencies: [], fields: [holder], conditions: [], document: {}
        }, null, new Map(), new Map(), new Map());
        const readWorkbook = new Workbook();
        await readWorkbook.read(await workbook.write());
        const xlsxResult = new XlsxResult();
        const result = await readSchemaSheet(readWorkbook.getWorksheet('Root'), xlsxResult, new Map());
        const home = xlsxResult.schemas.find((item) => item.name === 'holder');
        assert.deepEqual(xlsxResult.toJson().errors, []);
        assert.equal(result.schema.conditions.length, 0);
        assert.equal(home.conditions.length, 1);
        assert.deepEqual(home.conditions[0].ifCondition.fieldPath, ['rows', 'flag']);
        assert.equal(home.conditions[0].ifCondition.comparator, 'contains');
        assert.deepEqual(home.conditions[0].thenTargets.map((item) => item.fieldPath), [['other', 'leaf']]);
    });

    it('moves a condition whose target is nested deeper in the sub-schema as a relative target', async () => {
        const leaf = field('leaf');
        const inner = field('inner', {
            isRef: true, type: '#inner', customType: 'subSchema', fields: [leaf], conditions: []
        });
        const kind = field('kind');
        const box = field('box', {
            isRef: true, type: '#box', customType: 'subSchema', fields: [kind, inner],
            conditions: [{
                ifCondition: { field: kind, fieldValue: 'x' },
                thenFields: [], elseFields: [],
                thenTargets: [{ field: leaf, fieldPath: ['inner', 'leaf'] }],
            }],
        });
        const { root, inline, errors } = await roundTrip([box], []);
        assert.deepEqual(errors, []);
        assert.equal(root.length, 0);
        assert.equal(inline.length, 1);
        assert.deepEqual(inline[0].thenTargets.map((item) => item.fieldPath), [['inner', 'leaf']]);
    });
});
