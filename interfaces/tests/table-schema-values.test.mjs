import assert from 'node:assert/strict';
import { DocumentGenerator } from '../dist/helpers/generate-document.js';
import { withoutSchemaTableValues } from '../dist/helpers/table-field-core.js';

const PLACEHOLDER = '{"type":"table", "cid":"bafkreiaeu4w7oayfsp6oq3tuomb5tk2rkvb2bibhnxxwo4er6mls2jagay"}';
const AUTHOR_TABLE = '{"type":"table","columnKeys":["value"],"idbKey":"policy__block__author"}';
const DOCUMENT_TABLE = '{"type":"table","columnKeys":["value"],"fileId":"stored-file"}';

const tableField = (extra = {}) => ({ name: 'tbl', type: 'string', customType: 'table', ...extra });

const paramsField = (extra = {}) => ({
    name: 'params',
    type: '#Params&1.0.0',
    isRef: true,
    fields: [
        { name: 'label', type: 'string' },
        tableField(),
        {
            name: 'inner',
            type: '#Inner&1.0.0',
            isRef: true,
            fields: [{ name: 'note', type: 'string' }, tableField({ name: 'deepTable' })]
        }
    ],
    ...extra,
});

describe('withoutSchemaTableValues', () => {
    it('drops the value of a table field', () => {
        assert.equal(withoutSchemaTableValues(tableField(), AUTHOR_TABLE), undefined);
        assert.equal(withoutSchemaTableValues(tableField({ isArray: true }), [AUTHOR_TABLE]), undefined);
    });

    it('drops tables at any depth of a sub-schema value and keeps every other field', () => {
        const value = { label: 'L', tbl: AUTHOR_TABLE, inner: { note: 'N', deepTable: AUTHOR_TABLE } };

        const result = withoutSchemaTableValues(paramsField(), value);

        assert.deepEqual(result, { label: 'L', inner: { note: 'N' } });
        assert.equal(value.tbl, AUTHOR_TABLE);
        assert.equal(value.inner.deepTable, AUTHOR_TABLE);
    });

    it('cleans every row of a repeatable sub-schema value', () => {
        const rows = [{ label: 'A', tbl: AUTHOR_TABLE }, { label: 'B' }];

        const result = withoutSchemaTableValues(paramsField({ isArray: true }), rows);

        assert.deepEqual(result, [{ label: 'A' }, { label: 'B' }]);
    });

    it('drops tables of then and else branches, also inside a nested sub-schema', () => {
        const conditional = paramsField({
            conditions: [{
                thenFields: [tableField({ name: 'thenTable' })],
                elseFields: [
                    tableField({ name: 'elseTable' }),
                    { name: 'nested', type: '#Nested&1.0.0', isRef: true, fields: [],
                        conditions: [{ thenFields: [tableField({ name: 'deepThen' })], elseFields: [] }] }
                ]
            }]
        });
        const value = { label: 'L', thenTable: AUTHOR_TABLE, elseTable: AUTHOR_TABLE, nested: { deepThen: AUTHOR_TABLE } };

        assert.deepEqual(withoutSchemaTableValues(conditional, value), { label: 'L', nested: {} });
        assert.deepEqual(
            withoutSchemaTableValues({ ...conditional, isArray: true }, [value]),
            [{ label: 'L', nested: {} }]
        );
    });

    it('returns the same value when there is no table in it', () => {
        const value = { label: 'L', inner: { note: 'N' } };
        const rows = [value];

        assert.equal(withoutSchemaTableValues(paramsField(), value), value);
        assert.equal(withoutSchemaTableValues(paramsField({ isArray: true }), rows), rows);
        assert.equal(withoutSchemaTableValues({ name: 'n', type: 'number' }, 5), 5);
    });
});

describe('DocumentGenerator ignores table values of the schema', () => {
    it('gives the usual placeholder to a table with a test value or a default', () => {
        const value = DocumentGenerator.generateField(
            tableField({ examples: [AUTHOR_TABLE], default: AUTHOR_TABLE }), ['iri'], null, {}
        );

        assert.equal(value, PLACEHOLDER);
    });

    it('leaves the table out of a sub-schema test value and keeps its other fields', () => {
        const value = DocumentGenerator.generateField(
            paramsField({ examples: [{ label: 'L', tbl: AUTHOR_TABLE }] }), ['iri'], null, {}
        );

        assert.equal(value.label, 'L');
        assert.equal('tbl' in value, false);
    });

    it('gives the placeholder to the table of every test value row of a repeatable sub-schema', () => {
        const value = DocumentGenerator.generateField(
            paramsField({ isArray: true, examples: [[{ label: 'A', tbl: AUTHOR_TABLE }, { label: 'B', tbl: AUTHOR_TABLE }]] }),
            ['iri'], null, {}
        );

        assert.equal(value.length, 2);
        assert.equal(value[0].label, 'A');
        assert.equal(value[0].tbl, PLACEHOLDER);
        assert.equal(value[1].tbl, PLACEHOLDER);
    });

    it('keeps the table of a preset from a document', () => {
        const value = DocumentGenerator.generateField(
            paramsField({ isArray: true, examples: [[{ label: 'A', tbl: AUTHOR_TABLE }]] }), ['iri'], null,
            { params: [{ label: 'P', tbl: DOCUMENT_TABLE }] }
        );

        assert.equal(value.length, 1);
        assert.equal(value[0].label, 'P');
        assert.equal(value[0].tbl, DOCUMENT_TABLE);
    });
});
