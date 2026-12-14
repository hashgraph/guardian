import assert from 'node:assert/strict';
import {
    getTableFormulaEntryLeaves,
    getTableFormulaNumbers,
    getTableFormulaScalar,
    getTableFormulaSources,
    getTableFormulaValueByPath,
    pickTableFormulaEntries,
    pickTableFormulaEntryLeaves,
    resolveTableFormulaColumn,
    resolveTableFormulaEntries,
    TABLE_FORMULA_MAX_ROWS
} from '../dist/helpers/table-field-core.js';

const declaredTable = (overrides = {}) => ({
    type: 'table',
    fileId: 'table-file',
    columnKeys: ['year', 'area.total', 'device'],
    columnNames: ['Year', 'Area', 'Device'],
    ...overrides
});

describe('Table columns in General formulas', () => {
    describe('resolveTableFormulaColumn', () => {
        it('reads a declared column from tablesPack without changing the Table marker', () => {
            const table = declaredTable();
            const original = structuredClone(table);
            const column = resolveTableFormulaColumn(table, 'area.total', {
                'table-file': {
                    columnKeys: ['year', 'area.total', 'device'],
                    rows: [
                        { year: '2020', 'area.total': '10', device: 'A' },
                        { year: '2021', 'area.total': '20', device: 'B' }
                    ]
                }
            });

            assert.deepEqual(column, {
                key: 'area.total',
                name: 'Area',
                values: ['10', '20']
            });
            assert.deepEqual(table, original);
        });

        it('reads the stored JSON-string Table marker from tablesPack', () => {
            const column = resolveTableFormulaColumn(JSON.stringify(declaredTable()), 'year', {
                'table-file': {
                    columnKeys: ['year'],
                    rows: [{ year: '2020' }, { year: '2021' }]
                }
            });

            assert.deepEqual(column, {
                key: 'year',
                name: 'Year',
                values: ['2020', '2021']
            });
        });

        it('reads inline rows in the browser shape', () => {
            const column = resolveTableFormulaColumn(declaredTable({
                rows: [
                    { year: '2020', 'area.total': '10', device: 'A' },
                    { year: '2021', 'area.total': '20', device: 'B' }
                ]
            }), 'device');

            assert.deepEqual(column, {
                key: 'device',
                name: 'Device',
                values: ['A', 'B']
            });
        });

        it('flattens the same declared column across repeatable Table fields', () => {
            const column = resolveTableFormulaColumn([
                declaredTable({ rows: [{ year: '2020' }] }),
                declaredTable({ rows: [{ year: '2021' }] })
            ], 'year');

            assert.deepEqual(column?.values, ['2020', '2021']);
        });

        it('does not expose a Table whose schema did not declare columns', () => {
            const column = resolveTableFormulaColumn({
                type: 'table',
                fileId: 'legacy-file'
            }, 'Year', {
                'legacy-file': {
                    columnKeys: ['Year'],
                    rows: [{ Year: '2020' }]
                }
            });

            assert.equal(column, null);
        });

        it('returns null for a key the declared Table does not carry', () => {
            assert.equal(resolveTableFormulaColumn(declaredTable(), 'missing'), null);
        });

        it('rejects a column above the General-formula row limit', () => {
            assert.throws(
                () => resolveTableFormulaColumn(declaredTable({
                    rows: [{ year: '2020' }, { year: '2021' }, { year: '2022' }]
                }), 'year', undefined, 2),
                /Table column "Year" has 3 rows; General formulas are limited to 2/
            );
            assert.equal(TABLE_FORMULA_MAX_ROWS, 10000);
        });
    });

    describe('table of one entry', () => {
        const valueTable = (values) => declaredTable({
            columnKeys: ['value'],
            columnNames: ['Value'],
            rows: values.map((value) => ({ value }))
        });

        it('keeps the joined column of one level of repeat exactly as before', () => {
            const value = [JSON.stringify(valueTable(['10', '20'])), undefined, valueTable(['30'])];

            const column = resolveTableFormulaEntries(value, 'value');

            assert.deepEqual(resolveTableFormulaColumn(value, 'value'), {
                key: 'value',
                name: 'Value',
                values: ['10', '20', '30']
            });
            assert.deepEqual(column?.values, ['10', '20', '30']);
            assert.deepEqual(column?.entries, [
                { values: ['10', '20'] },
                { values: [] },
                { values: ['30'] }
            ]);
        });

        it('keeps a table outside a repeat as one entry', () => {
            const column = resolveTableFormulaEntries(valueTable(['10', '20']), 'value');

            assert.deepEqual(column?.values, ['10', '20']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [1]), ['10', '20']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [-1]), ['10', '20']);
            assert.equal(pickTableFormulaEntries(column.entries, [2]), null);
        });

        it('picks an entry like At: 1-based, negative from the end, no entry gives null', () => {
            const column = resolveTableFormulaEntries([
                valueTable(['10', '20', '30']),
                valueTable(['1', '2']),
                valueTable(['5'])
            ], 'value');

            assert.deepEqual(pickTableFormulaEntries(column.entries, [1]), ['10', '20', '30']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [2]), ['1', '2']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [-1]), ['5']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [-3]), ['10', '20', '30']);
            assert.equal(pickTableFormulaEntries(column.entries, [0]), null);
            assert.equal(pickTableFormulaEntries(column.entries, [4]), null);
            assert.equal(pickTableFormulaEntries(column.entries, [-4]), null);
            assert.equal(pickTableFormulaEntries(column.entries, [1.5]), null);
            assert.equal(pickTableFormulaEntries(column.entries, [Number.NaN]), null);
            assert.equal(pickTableFormulaEntries(column.entries, [1, 1]), null);
        });

        it('names the tables an entry pick takes, in form order, as the leaves of the entry tree', () => {
            const column = resolveTableFormulaEntries([
                [valueTable(['1']), valueTable(['2', '3'])],
                [valueTable(['4'])]
            ], 'value');
            const leaves = getTableFormulaEntryLeaves(column.entries);

            assert.deepEqual(leaves.map((leaf) => leaf.values), [['1'], ['2', '3'], ['4']]);
            assert.deepEqual(pickTableFormulaEntryLeaves(column.entries, [1]), [leaves[0], leaves[1]]);
            assert.equal(pickTableFormulaEntryLeaves(column.entries, [1, 2])[0], leaves[1]);
            assert.equal(pickTableFormulaEntryLeaves(column.entries, [3]), null);
        });

        it('keeps the place of an entry without a table, so later entries do not shift', () => {
            const column = resolveTableFormulaEntries([valueTable(['1', '2', '3']), undefined], 'value');

            assert.deepEqual(column?.values, ['1', '2', '3']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [1]), ['1', '2', '3']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [2]), []);
            assert.equal(pickTableFormulaEntries(column.entries, [3]), null);
        });

        it('reads tables two levels deep: joined in form order, one number per level', () => {
            const value = [
                [valueTable(['1']), valueTable(['2', '3'])],
                [JSON.stringify(valueTable(['4'])), undefined]
            ];

            const column = resolveTableFormulaEntries(value, 'value');

            assert.deepEqual(resolveTableFormulaColumn(value, 'value')?.values, ['1', '2', '3', '4']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [1, 2]), ['2', '3']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [1]), ['1', '2', '3']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [2]), ['4']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [2, 2]), []);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [-1, 1]), ['4']);
            assert.equal(pickTableFormulaEntries(column.entries, [1, 3]), null);
            assert.equal(pickTableFormulaEntries(column.entries, [1, 2, 1]), null);
        });

        it('applies the row limit to tables at any depth', () => {
            assert.throws(
                () => resolveTableFormulaEntries([[valueTable(['1', '2'])], [valueTable(['3'])]], 'value', undefined, 2),
                /Table column "Value" has 3 rows; General formulas are limited to 2/
            );
        });

        it('reads a table path through entries that miss an object in the middle, keeping every place', () => {
            const tableA = valueTable(['1', '2', '3']);
            const document = {
                entries: [
                    { params: { dataParameterQ: { valueAppliedFor: tableA } } },
                    { params: {} },
                    {},
                    { params: { dataParameterQ: null } }
                ]
            };

            const value = getTableFormulaValueByPath(document, 'entries.params.dataParameterQ.valueAppliedFor');
            const column = resolveTableFormulaEntries(value, 'value');

            assert.deepEqual(value, [tableA, undefined, undefined, undefined]);
            assert.deepEqual(column?.values, ['1', '2', '3']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [1]), ['1', '2', '3']);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [2]), []);
            assert.deepEqual(pickTableFormulaEntries(column.entries, [4]), []);
            assert.equal(pickTableFormulaEntries(column.entries, [5]), null);
        });

        it('reads a table path two levels deep when an inner entry misses its object', () => {
            const document = {
                outer: [
                    { inner: [{ q: { table: 'A' } }, { other: 1 }] },
                    { noInner: true },
                    { inner: [] }
                ]
            };

            assert.deepEqual(getTableFormulaValueByPath(document, 'outer.inner.q.table'), [
                ['A', undefined],
                undefined,
                []
            ]);
            assert.equal(getTableFormulaValueByPath(null, 'outer.inner'), undefined);
            assert.equal(getTableFormulaValueByPath({ a: 'text' }, 'a.b'), undefined);
        });

        it('lists every table under a value at any depth in form order', () => {
            assert.deepEqual(getTableFormulaSources('a'), ['a']);
            assert.deepEqual(getTableFormulaSources(['a', 'b']), ['a', 'b']);
            assert.deepEqual(getTableFormulaSources([['a', 'b'], ['c'], 'd']), ['a', 'b', 'c', 'd']);
        });
    });

    describe('getTableFormulaScalar', () => {
        it('recognizes unambiguous numbers', () => {
            assert.equal(getTableFormulaScalar('20'), 20);
            assert.equal(getTableFormulaScalar('-3.5'), -3.5);
            assert.equal(getTableFormulaScalar('1,5'), 1.5);
            assert.equal(getTableFormulaScalar(' 2e3 '), 2000);
        });

        it('keeps text and significant leading zeroes as text', () => {
            assert.equal(getTableFormulaScalar('A'), 'A');
            assert.equal(getTableFormulaScalar('00123'), '00123');
            assert.equal(getTableFormulaScalar('-00123'), '-00123');
            assert.equal(getTableFormulaScalar('10 ha'), '10 ha');
        });
    });

    describe('getTableFormulaNumbers', () => {
        it('replaces nonnumeric cells with zero without changing row positions', () => {
            assert.deepEqual(
                getTableFormulaNumbers(['10', 'n/a', '30', '', '1,5']),
                {
                    values: [10, 0, 30, 0, 1.5],
                    replacements: 2
                }
            );
        });

        it('counts leading-zero identifiers as replacements in a numeric function', () => {
            assert.deepEqual(
                getTableFormulaNumbers(['00123', '5']),
                {
                    values: [0, 5],
                    replacements: 1
                }
            );
        });
    });
});
