import assert from 'node:assert/strict';
import {
    DocumentMap,
    FieldLink,
    MathContext,
    MathEngine,
    MathFormula
} from '../../../../dist/policy-engine/helpers/math-model/index.js';

const marker = (overrides = {}) => ({
    type: 'table',
    fileId: 'table-file',
    columnKeys: ['year', 'area.total', 'factor', 'device'],
    columnNames: ['Year', 'Area', 'Factor', 'Device'],
    ...overrides
});

const rows = [
    { year: '2020', 'area.total': '10', factor: '2', device: 'A' },
    { year: '2021', 'area.total': 'n/a', factor: '3', device: 'B' },
    { year: '2022', 'area.total': '30', factor: '4', device: 'C' },
    { year: '2023', 'area.total': '', factor: '1.5', device: 'D' },
    { year: '2024', 'area.total': '50', factor: '2', device: 'E' },
    { year: '2025', 'area.total': '60', factor: '0.5', device: 'F' }
];

const tablePack = {
    'table-file': {
        columnKeys: ['year', 'area.total', 'factor', 'device'],
        rows
    }
};

function link(name, path, schema = 'schema') {
    const item = new FieldLink(name, path);
    item.schema = schema;
    item.update();
    return item;
}

function formula(name, body) {
    const item = new MathFormula(name, body);
    item.update();
    return item;
}

function documentMap(document) {
    const documents = new DocumentMap();
    documents.addDocument({ schema: 'schema', document });
    return documents;
}

describe('MathContext Table columns', () => {
    it('sums a dotted-key column and reports numeric replacements', () => {
        const table = JSON.stringify(marker());
        const context = new MathContext([
            link('area', 'siteTable.area.total'),
            formula('total', '\\sum{\\operatorname{area}}')
        ]);

        const result = context.setDocument(documentMap({ siteTable: table }), tablePack);

        assert.equal(result.scope.total, 150);
        assert.deepEqual(result.scope.area, ['10', 'n/a', '30', '', '50', '60']);
        assert.deepEqual(context.getWarnings(), [
            'Table column "Area" replaced 2 nonnumeric cells with 0.'
        ]);
        assert.equal(JSON.parse(table).rows, undefined);
    });

    it('keeps one replacement warning for each physical Table column', () => {
        const otherPack = {
            ...tablePack,
            'other-file': {
                columnKeys: ['area.total'],
                rows: [
                    { 'area.total': 'n/a' },
                    { 'area.total': '5' }
                ]
            }
        };
        const context = new MathContext([
            link('areaA', 'siteTable.area.total'),
            link('areaB', 'otherTable.area.total'),
            formula('totalA', '\\sum{\\operatorname{areaA}}'),
            formula('totalB', '\\sum{\\operatorname{areaB}}')
        ]);

        const result = context.setDocument(documentMap({
            siteTable: JSON.stringify(marker()),
            otherTable: JSON.stringify(marker({
                fileId: 'other-file',
                columnKeys: ['area.total'],
                columnNames: ['Area']
            }))
        }), otherPack);
        const warnings = context.getWarnings();

        assert.equal(result.scope.totalA, 150);
        assert.equal(result.scope.totalB, 5);
        assert.equal(warnings.length, 2);
        assert.ok(warnings.includes('Table column "Area" replaced 2 nonnumeric cells with 0.'));
        assert.ok(warnings.includes('Table column "Area" replaced 1 nonnumeric cells with 0.'));
    });

    it('keeps one warning when two variables read the same Table column', () => {
        const context = new MathContext([
            link('areaA', 'siteTable.area.total'),
            link('areaB', 'siteTable.area.total'),
            formula('totalA', '\\sum{\\operatorname{areaA}}'),
            formula('totalB', '\\sum{\\operatorname{areaB}}')
        ]);

        const result = context.setDocument(
            documentMap({ siteTable: JSON.stringify(marker()) }),
            tablePack
        );

        assert.equal(result.scope.totalA, 150);
        assert.equal(result.scope.totalB, 150);
        assert.deepEqual(context.getWarnings(), [
            'Table column "Area" replaced 2 nonnumeric cells with 0.'
        ]);
    });

    it('returns numbers and text from Table-only Lookup', () => {
        const context = new MathContext([
            link('area', 'siteTable.area.total'),
            link('year', 'siteTable.year'),
            link('device', 'siteTable.device'),
            formula('areaResult', '\\mathrm{Lookup}\\left(\\operatorname{area},\\operatorname{year},\\text{2024}\\right)'),
            formula('combinedResult', '\\mathrm{Lookup}\\left(\\operatorname{area},\\operatorname{year},\\text{2020}\\right) + \\mathrm{Lookup}\\left(\\operatorname{area},\\operatorname{year},\\text{2024}\\right)'),
            formula('deviceResult', '\\mathrm{Lookup}\\left(\\operatorname{device},\\operatorname{year},\\text{2021}\\right)')
        ]);

        const result = context.setDocument(
            documentMap({ siteTable: JSON.stringify(marker()) }),
            tablePack
        );

        assert.equal(result.scope.areaResult, 50);
        assert.equal(result.scope.combinedResult, 60);
        assert.equal(result.scope.deviceResult, 'B');
        assert.deepEqual(context.getWarnings(), []);
    });

    it('uses numeric Table values through At without losing row alignment', () => {
        const context = new MathContext([
            link('area', 'siteTable.area.total'),
            link('factor', 'siteTable.factor'),
            formula(
                'total',
                '\\sum_{i=1}^{\\operatorname{Length}\\left(\\operatorname{area}\\right)} '
                + '\\operatorname{At}\\left(\\operatorname{area},i\\right) '
                + '\\cdot \\operatorname{At}\\left(\\operatorname{factor},i\\right)'
            )
        ]);

        const result = context.setDocument(
            documentMap({ siteTable: JSON.stringify(marker()) }),
            tablePack
        );

        assert.equal(result.scope.total, 270);
        assert.equal(result.scope.area.length, 6);
        assert.deepEqual(context.getWarnings(), [
            'Table column "Area" replaced 2 nonnumeric cells with 0.'
        ]);
    });

    it('keeps every tested non-Table result after a Table column is added', () => {
        const run = (withTableColumn) => {
            const items = [
                link('ordinary', 'ordinary'),
                link('ordinaryKeys', 'ordinaryKeys'),
                link('ordinaryText', 'ordinaryText'),
                formula('total', '\\sum{\\operatorname{ordinary}}'),
                formula(
                    'indexedTotal',
                    '\\sum_{i=1}^{2} \\operatorname{At}\\left(\\operatorname{ordinary},i\\right)'
                ),
                formula('selected', '\\operatorname{At}\\left(\\operatorname{ordinary},2\\right)'),
                formula('matched', '\\mathrm{Lookup}\\left(\\operatorname{ordinary},\\operatorname{ordinaryKeys},\\text{b}\\right)'),
                formula('missing', '\\mathrm{Lookup}\\left(\\operatorname{ordinary},\\operatorname{ordinaryKeys},\\text{z}\\right)'),
                formula('textValue', '\\mathrm{Lookup}\\left(\\operatorname{ordinaryText},\\operatorname{ordinaryKeys},\\text{b}\\right)')
            ];
            if (withTableColumn) {
                items.unshift(link('year', 'siteTable.year'));
            }
            const context = new MathContext(items);
            const result = context.setDocument(documentMap({
                siteTable: JSON.stringify(marker()),
                ordinary: [4, 5],
                ordinaryKeys: ['a', 'b'],
                ordinaryText: ['x', 'y']
            }), tablePack);
            return {
                values: {
                    total: result.scope.total,
                    indexedTotal: result.scope.indexedTotal,
                    selected: result.scope.selected,
                    matched: result.scope.matched,
                    missing: result.scope.missing,
                    textValue: result.scope.textValue
                },
                warnings: context.getWarnings()
            };
        };

        const withoutTable = run(false);
        const withTable = run(true);

        assert.deepEqual(withoutTable.values, {
            total: 9,
            indexedTotal: 9,
            selected: 5,
            matched: 5,
            missing: 0,
            textValue: 0
        });
        assert.deepEqual(withTable, withoutTable);
        assert.deepEqual(withTable.warnings, []);
    });

    it('leaves a Table without declared columns on the old path', () => {
        const stored = JSON.stringify({ type: 'table', fileId: 'legacy-file' });
        const context = new MathContext([link('legacy', 'siteTable')]);

        const result = context.setDocument(documentMap({ siteTable: stored }), {
            'legacy-file': { columnKeys: ['Year'], rows: [{ Year: '2020' }] }
        });

        assert.equal(result.scope.legacy, stored);
        assert.deepEqual(context.getWarnings(), []);
    });

    it('rejects a declared column when its packed rows are missing', () => {
        const context = new MathContext([link('area', 'siteTable.area.total')]);

        assert.throws(
            () => context.setDocument(
                documentMap({ siteTable: JSON.stringify(marker()) }),
                {}
            ),
            /Table column "Area" data is unavailable/
        );
    });

    const cohortMarker = JSON.stringify({
        type: 'table',
        fileId: 'cohort-file',
        columnKeys: ['instanceId', 'year', 'delta'],
        columnNames: ['Cohort', 'Year', 'Delta']
    });
    const cohortPack = {
        'cohort-file': {
            columnKeys: ['instanceId', 'year', 'delta'],
            rows: [
                { instanceId: 'C1', year: '2020', delta: '100' },
                { instanceId: 'C1', year: '2021', delta: '150' },
                { instanceId: 'C2', year: '2021', delta: '80' }
            ]
        }
    };
    const cohortLinks = () => [
        link('inst', 'area.instanceId'),
        link('year', 'area.year'),
        link('delta', 'area.delta')
    ];

    it('finds the previous-year value with LookupTwo over Table columns', () => {
        const context = new MathContext([
            ...cohortLinks(),
            formula(
                'prevYear',
                '\\mathrm{Map}\\left(1..\\mathrm{Length}\\left(\\mathrm{year}\\right),\\ \\mathrm{i} \\mapsto '
                + '\\mathrm{At}\\left(\\mathrm{year},\\ \\mathrm{i}\\right) - 1\\right)'
            ),
            formula(
                'deltaPrev',
                '\\mathrm{Map}\\left(1..\\mathrm{Length}\\left(\\mathrm{year}\\right),\\ \\mathrm{i} \\mapsto '
                + '\\mathrm{LookupTwo}\\left(\\mathrm{delta},\\ \\mathrm{inst},\\ \\mathrm{At}\\left(\\mathrm{inst},\\ \\mathrm{i}\\right),'
                + '\\ \\mathrm{year},\\ \\mathrm{At}\\left(\\mathrm{prevYear},\\ \\mathrm{i}\\right)\\right)\\right)'
            )
        ]);

        const result = context.setDocument(documentMap({ area: cohortMarker }), cohortPack);

        assert.deepEqual(result.scope.prevYear, [2019, 2020, 2020]);
        assert.deepEqual(result.scope.deltaPrev, [0, 100, 0]);
        assert.deepEqual(context.getWarnings(), []);
    });

    it('keeps a text key read with At inside Lookup', () => {
        const context = new MathContext([
            ...cohortLinks(),
            formula(
                'firstDelta',
                '\\mathrm{Lookup}\\left(\\mathrm{delta},\\ \\mathrm{inst},\\ \\mathrm{At}\\left(\\mathrm{inst},\\ 3\\right)\\right)'
            )
        ]);

        const result = context.setDocument(documentMap({ area: cohortMarker }), cohortPack);

        assert.equal(result.scope.firstDelta, 80);
        assert.deepEqual(context.getWarnings(), []);
    });

    it('reads Table columns as numbers and text in LookupMin, LookupMax and EqualString', () => {
        const context = new MathContext([
            ...cohortLinks(),
            formula(
                'firstC1',
                '\\mathrm{LookupMin}\\left(\\mathrm{delta},\\ \\mathrm{inst},\\ \\mathrm{At}\\left(\\mathrm{inst},\\ 1\\right),\\ \\mathrm{year}\\right)'
            ),
            formula(
                'lastC1',
                '\\mathrm{LookupMax}\\left(\\mathrm{delta},\\ \\mathrm{inst},\\ \\mathrm{At}\\left(\\mathrm{inst},\\ 1\\right),\\ \\mathrm{year}\\right)'
            ),
            formula(
                'isC2',
                '\\mathrm{EqualString}\\left(\\mathrm{At}\\left(\\mathrm{inst},\\ 3\\right),\\ \\text{C2}\\right)'
            )
        ]);

        const result = context.setDocument(documentMap({ area: cohortMarker }), cohortPack);

        assert.equal(result.scope.firstC1, 100);
        assert.equal(result.scope.lastC1, 150);
        assert.equal(result.scope.isC2, 1);
    });

    it('still turns text into 0 with a warning when At is used in arithmetic', () => {
        const context = new MathContext([
            ...cohortLinks(),
            formula('wrong', '\\mathrm{At}\\left(\\mathrm{inst},\\ 1\\right) + 1')
        ]);

        const result = context.setDocument(documentMap({ area: cohortMarker }), cohortPack);

        assert.equal(result.scope.wrong, 1);
        assert.deepEqual(context.getWarnings(), [
            'Table column "Cohort" replaced 3 nonnumeric cells with 0.'
        ]);
    });

    it('rejects a declared column above the shared row limit', () => {
        const context = new MathContext([link('area', 'siteTable.area.total')]);
        const largeRows = Array.from({ length: 10001 }, (_, index) => ({
            'area.total': String(index)
        }));

        assert.throws(
            () => context.setDocument(
                documentMap({ siteTable: JSON.stringify(marker()) }),
                {
                    'table-file': {
                        columnKeys: ['area.total'],
                        rows: largeRows
                    }
                }
            ),
            /Table column "Area" has 10001 rows; General formulas are limited to 10000/
        );
    });
});

describe('MathContext table of one entry', () => {
    const valueTable = (values) => JSON.stringify({
        type: 'table',
        columnKeys: ['value', 'label'],
        columnNames: ['Value', 'Label'],
        rows: values.map((value) => ({ value, label: `L${value}` }))
    });
    const tableAt = (name, ...indices) =>
        `\\operatorname{TableAt}\\left(\\operatorname{${name}},${indices.join(',')}\\right)`;

    it('takes the table of one entry, and every entry adds up to the joined column', () => {
        const context = new MathContext([
            link('vP', 'entries.P.value'),
            formula('first', `\\sum{${tableAt('vP', 1)}}`),
            formula('second', `\\sum{${tableAt('vP', 2)}}`),
            formula('last', `\\sum{${tableAt('vP', -1)}}`),
            formula('perEntry', `\\sum_{n=1}^{2}\\sum{${tableAt('vP', 'n')}}`),
            formula('joined', '\\sum{\\operatorname{vP}}')
        ]);

        const result = context.setDocument(documentMap({
            entries: [
                { P: valueTable(['10', '20', '30']) },
                { P: valueTable(['10', '20', '30', '60']) }
            ]
        }), {});

        assert.equal(result.scope.first, 60);
        assert.equal(result.scope.second, 120);
        assert.equal(result.scope.last, 120);
        assert.equal(result.scope.perEntry, 180);
        assert.equal(result.scope.joined, 180);
        assert.deepEqual(result.scope.vP, ['10', '20', '30', '10', '20', '30', '60']);
        assert.deepEqual(context.getWarnings(), []);
    });

    it('gives 120 for two entries with P = 10, 20, 30 in both', () => {
        const context = new MathContext([
            link('vP', 'entries.P.value'),
            formula('total', `\\sum_{n=1}^{2}\\sum{${tableAt('vP', 'n')}}`)
        ]);

        const result = context.setDocument(documentMap({
            entries: [{ P: valueTable(['10', '20', '30']) }, { P: valueTable(['10', '20', '30']) }]
        }), {});

        assert.equal(result.scope.total, 120);
    });

    it('keeps entry numbers when a table is missing in one entry, and gives NaN for no such entry', () => {
        const context = new MathContext([
            link('vQ', 'entries.Q.value'),
            formula('joined', '\\sum{\\operatorname{vQ}}'),
            formula('first', `\\sum{${tableAt('vQ', 1)}}`),
            formula('second', `\\sum{${tableAt('vQ', 2)}}`),
            formula('perEntry', `\\sum_{n=1}^{2}\\sum{${tableAt('vQ', 'n')}}`),
            formula('third', `\\sum{${tableAt('vQ', 3)}}`),
            formula('zero', `\\sum{${tableAt('vQ', 0)}}`)
        ]);

        const result = context.setDocument(documentMap({
            entries: [{ Q: valueTable(['1', '2', '3']) }, { P: valueTable(['5']) }]
        }), {});

        assert.equal(result.scope.joined, 6);
        assert.equal(result.scope.first, 6);
        assert.equal(result.scope.second, 0);
        assert.equal(result.scope.perEntry, 6);
        assert.ok(Number.isNaN(result.scope.third));
        assert.ok(Number.isNaN(result.scope.zero));
    });

    it('reads a table two levels deep, one number per level, and joins it in form order', () => {
        const context = new MathContext([
            link('vP', 'outer.inner.P.value'),
            formula('joined', '\\sum{\\operatorname{vP}}'),
            formula('innerTwo', `\\sum{${tableAt('vP', 1, 2)}}`),
            formula('outerOne', `\\sum{${tableAt('vP', 1)}}`),
            formula('outerTwo', `\\sum{${tableAt('vP', 2, 1)}}`)
        ]);

        const result = context.setDocument(documentMap({
            outer: [
                { inner: [{ P: valueTable(['1']) }, { P: valueTable(['2', '3']) }] },
                { inner: [{ P: valueTable(['4']) }] }
            ]
        }), {});

        assert.equal(result.scope.joined, 10);
        assert.equal(result.scope.innerTwo, 5);
        assert.equal(result.scope.outerOne, 6);
        assert.equal(result.scope.outerTwo, 4);
        assert.deepEqual(result.scope.vP, ['1', '2', '3', '4']);
    });

    it('turns text into 0 with the column warning, and keeps text inside a lookup', () => {
        const context = new MathContext([
            link('vL', 'entries.P.label'),
            link('vP', 'entries.P.value'),
            formula('wrong', `\\sum{${tableAt('vL', 1)}}`),
            formula(
                'isSecond',
                `\\mathrm{EqualString}\\left(\\mathrm{At}\\left(${tableAt('vL', 2)},1\\right),\\text{L7}\\right)`
            )
        ]);

        const result = context.setDocument(documentMap({
            entries: [{ P: valueTable(['5', '6']) }, { P: valueTable(['7']) }]
        }), {});

        assert.equal(result.scope.wrong, 0);
        assert.equal(result.scope.isSecond, 1);
        assert.deepEqual(context.getWarnings(), [
            'Table column "Label" replaced 2 nonnumeric cells with 0.'
        ]);
    });

    describe('counts in the warning only the cells of the tables the formulas took, each table once', () => {
        const warningFor = (...bodies) => {
            const context = new MathContext([
                link('vL', 'entries.P.label'),
                link('vL2', 'entries.P.label'),
                ...bodies.map((body, index) => formula(`f${index}`, body))
            ]);
            context.setDocument(documentMap({
                entries: [{ P: valueTable(['1', '2']) }, { P: valueTable(['3', '4', '5']) }]
            }), {});
            return context.getWarnings();
        };
        const sumAt = (name, index) => `\\sum{${tableAt(name, index)}}`;
        const warning = (count) => [`Table column "Label" replaced ${count} nonnumeric cells with 0.`];
        const cases = [
            ['the first entry', [sumAt('vL', 1)], 2],
            ['the second entry', [sumAt('vL', 2)], 3],
            ['both entries in one formula', [`${sumAt('vL', 1)}+${sumAt('vL', 2)}`], 5],
            ['the same entry in two formulas', [sumAt('vL', 1), sumAt('vL', 1)], 2],
            ['the same entry through two variables', [sumAt('vL', 1), sumAt('vL2', 1)], 2],
            ['different entries through two variables', [sumAt('vL', 1), sumAt('vL2', 2)], 5],
            ['one entry and the joined column', [sumAt('vL', 1), '\\sum{\\operatorname{vL}}'], 5],
            ['the joined column', ['\\sum{\\operatorname{vL}}'], 5]
        ];

        for (const [name, bodies, count] of cases) {
            it(name, () => {
                assert.deepEqual(warningFor(...bodies), warning(count));
            });
        }
    });

    it('finds a text key with Lookup over the tables of one entry, and returns a text value as text', () => {
        const context = new MathContext([
            link('vL', 'entries.P.label'),
            link('vP', 'entries.P.value'),
            formula('value', `\\mathrm{Lookup}\\left(${tableAt('vP', 2)},${tableAt('vL', 2)},\\text{L20}\\right)`),
            formula('label', `\\mathrm{Lookup}\\left(${tableAt('vL', 2)},${tableAt('vP', 2)},\\text{10}\\right)`),
            formula('otherEntry', `\\mathrm{Lookup}\\left(${tableAt('vP', 1)},${tableAt('vL', 1)},\\text{L20}\\right)`)
        ]);

        const result = context.setDocument(documentMap({
            entries: [{ P: valueTable(['1', '2']) }, { P: valueTable(['10', '20']) }]
        }), {});

        assert.equal(result.scope.value, 20);
        assert.equal(result.scope.label, 'L10');
        assert.equal(result.scope.otherEntry, 0);
        assert.deepEqual(context.getWarnings(), []);
    });

    it('still rejects a table without rows inside a nested repeat', () => {
        const context = new MathContext([link('vP', 'outer.inner.P.value')]);
        const marker = JSON.stringify({
            type: 'table',
            fileId: 'missing-file',
            columnKeys: ['value'],
            columnNames: ['Value']
        });

        assert.throws(
            () => context.setDocument(documentMap({
                outer: [{ inner: [{ P: valueTable(['1']) }, { P: marker }] }]
            }), {}),
            /Table column "Value" data is unavailable/
        );
    });
});

describe('MathEngine table of one entry', () => {
    it('accepts a formula with TableAt and calculates it through the created context', () => {
        const engine = new MathEngine();
        const variable = engine.addVariable('vP', 'entries.P.value');
        variable.schema = 'schema';
        variable.update();
        engine.addFormula(
            'total',
            '\\sum_{n=1}^{2}\\sum{\\operatorname{TableAt}\\left(\\operatorname{vP},n\\right)}'
        ).update();
        const table = (values) => JSON.stringify({
            type: 'table',
            columnKeys: ['value'],
            columnNames: ['Value'],
            rows: values.map((value) => ({ value }))
        });

        assert.equal(engine.validate(), null);
        const context = engine.createContext();
        const result = context.setDocument(documentMap({
            entries: [{ P: table(['10', '20', '30']) }, { P: table(['10', '20', '30']) }]
        }), {});

        assert.equal(result.scope.total, 120);
    });

    it('refuses a variable or a formula named TableAt like any other built-in name', () => {
        const withVariable = new MathEngine();
        const variable = withVariable.addVariable('TableAt', 'entries.P.value');
        variable.update();
        assert.notEqual(withVariable.validate(), null);
        assert.equal(variable.error, 'Duplicate name');

        const withFormula = new MathEngine();
        const formula = withFormula.addFormula('TableAt', '1');
        formula.update();
        assert.notEqual(withFormula.validate(), null);
        assert.equal(formula.error, 'Duplicate name');
    });
});

describe('MathContext table of one entry when an entry misses the whole object', () => {
    const valueTable = (values) => JSON.stringify({
        type: 'table',
        columnKeys: ['value'],
        columnNames: ['Value'],
        rows: values.map((value) => ({ value }))
    });
    const tableAt = (name, ...indices) =>
        `\\operatorname{TableAt}\\left(\\operatorname{${name}},${indices.join(',')}\\right)`;
    const formulas = () => [
        formula('joined', '\\sum{\\operatorname{vQ}}'),
        formula('first', `\\sum{${tableAt('vQ', 1)}}`),
        formula('second', `\\sum{${tableAt('vQ', 2)}}`),
        formula('perEntry', `\\sum_{n=1}^{2}\\sum{${tableAt('vQ', 'n')}}`),
        formula('third', `\\sum{${tableAt('vQ', 3)}}`)
    ];

    it('keeps the table of entry A when entry B has no dataParameterQ object', () => {
        const context = new MathContext([
            link('vQ', 'entries.params.dataParameterQ.valueAppliedFor.value'),
            ...formulas()
        ]);

        const result = context.setDocument(documentMap({
            entries: [
                { params: { dataParameterQ: { valueAppliedFor: valueTable(['1', '2', '3']) } } },
                { params: { dataParameterP: { valueAppliedFor: valueTable(['10']) } } }
            ]
        }), {});

        assert.equal(result.scope.joined, 6);
        assert.equal(result.scope.first, 6);
        assert.equal(result.scope.second, 0);
        assert.equal(result.scope.perEntry, 6);
        assert.ok(Number.isNaN(result.scope.third));
        assert.deepEqual(context.getWarnings(), []);
    });

    it('keeps the table of entry A when entry B has no params at all', () => {
        const context = new MathContext([
            link('vQ', 'entries.params.dataParameterQ.valueAppliedFor.value'),
            ...formulas()
        ]);

        const result = context.setDocument(documentMap({
            entries: [
                { params: { dataParameterQ: { valueAppliedFor: valueTable(['1', '2', '3']) } } },
                { name: 'B' }
            ]
        }), {});

        assert.equal(result.scope.first, 6);
        assert.equal(result.scope.second, 0);
        assert.equal(result.scope.perEntry, 6);
    });

    it('keeps every place two levels deep when an inner entry has no object', () => {
        const context = new MathContext([
            link('vQ', 'outer.inner.q.table.value'),
            formula('joined', '\\sum{\\operatorname{vQ}}'),
            formula('innerOne', `\\sum{${tableAt('vQ', 1, 1)}}`),
            formula('innerTwo', `\\sum{${tableAt('vQ', 1, 2)}}`),
            formula('outerTwo', `\\sum{${tableAt('vQ', 2)}}`)
        ]);

        const result = context.setDocument(documentMap({
            outer: [
                { inner: [{ q: { table: valueTable(['4', '5']) } }, { other: 1 }] },
                { inner: [{ q: { table: valueTable(['7']) } }] }
            ]
        }), {});

        assert.equal(result.scope.joined, 16);
        assert.equal(result.scope.innerOne, 9);
        assert.equal(result.scope.innerTwo, 0);
        assert.equal(result.scope.outerTwo, 7);
    });

    it('leaves a number variable on the same broken path as it is today', () => {
        const context = new MathContext([link('vN', 'entries.params.dataParameterQ.count')]);

        const result = context.setDocument(documentMap({
            entries: [
                { params: { dataParameterQ: { count: 5 } } },
                { params: {} }
            ]
        }), {});

        assert.equal(result.scope.vN, null);
    });
});
