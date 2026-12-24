import { ComputeEngine } from '@cortex-js/compute-engine';
import { getList, getString, getNumber, MathContext, registerCEFunctions } from './math-context';
import { DocumentMap } from './document-map';
import { FieldLink } from './field-link';
import { MathFormula } from './math-formula';

function makeTestCe(): ComputeEngine {
    const ce = new ComputeEngine();
    registerCEFunctions(ce);
    return ce;
}

// ─── getList ──────────────────────────────────────────────────────────────────
describe('getList', () => {
    it('returns [] for undefined', () => {
        expect(getList(undefined)).toEqual([]);
    });

    it('returns [] for null', () => {
        expect(getList(null)).toEqual([]);
    });

    it('returns expr.ops when present', () => {
        const ops = [1, 2, 3];
        expect(getList({ ops })).toBe(ops);
    });

    it('collects items via expr.each() when ops is absent', () => {
        const items = [10, 20, 30];
        let i = 0;
        const mock = {
            each: () => ({
                next: () => i < items.length
                    ? { done: false as const, value: items[i++] }
                    : { done: true  as const, value: undefined }
            })
        };
        expect(getList(mock)).toEqual([10, 20, 30]);
    });

    it('returns [] when each() returns null', () => {
        expect(getList({ each: () => null })).toEqual([]);
    });
});

// ─── getString ────────────────────────────────────────────────────────────────
describe('getString', () => {
    it('returns null for undefined', () => {
        expect(getString(undefined)).toBeNull();
    });

    it('returns expr.string when present', () => {
        expect(getString({ string: 'hello' })).toBe('hello');
    });

    it('returns expr.value when it is a string', () => {
        expect(getString({ value: 'world' })).toBe('world');
    });

    it('coerces numeric value to string', () => {
        expect(getString({ value: 5 })).toBe('5');
    });

    it('returns expr.symbol when present', () => {
        expect(getString({ symbol: 'x' })).toBe('x');
    });

    it('returns null when no recognised field', () => {
        expect(getString({ ops: [] })).toBeNull();
    });

    it('string field takes precedence over value', () => {
        expect(getString({ string: 'from-string', value: 'from-value' })).toBe('from-string');
    });
});

// ─── getNumber ────────────────────────────────────────────────────────────────
describe('getNumber', () => {
    it('returns expr.value when numeric', () => {
        expect(getNumber({ value: 42 })).toBe(42);
    });

    it('returns 0 for undefined', () => {
        expect(getNumber(undefined)).toBe(0);
    });

    it('returns 0 when value is not a number', () => {
        expect(getNumber({ value: 'text' })).toBe(0);
    });

    it('returns 0 for null', () => {
        expect(getNumber(null)).toBe(0);
    });
});

// ─── CE integration helpers ───────────────────────────────────────────────────
function numList(ce: ComputeEngine, nums: number[]) {
    return ce.box(['List', ...nums.map(n => ce.number(n))]);
}
function strList(ce: ComputeEngine, strs: string[]) {
    return ce.box(['List', ...strs.map(s => ce.string(s))]);
}
function call(ce: ComputeEngine, name: string, ...args: any[]) {
    return ce.box([name, ...args]).evaluate();
}

// ─── Lookup ───────────────────────────────────────────────────────────────────
describe('Lookup (CE integration)', () => {
    let ce: ComputeEngine;
    beforeEach(() => { ce = makeTestCe(); });

    it('returns the value at the matching key position', () => {
        const result = call(ce, 'Lookup',
            numList(ce, [10, 20, 30]),
            strList(ce, ['a', 'b', 'c']),
            ce.string('b'));
        expect(result.re).toBe(20);
    });

    it('returns 0 when key is not found', () => {
        const result = call(ce, 'Lookup',
            numList(ce, [10, 20]),
            strList(ce, ['a', 'b']),
            ce.string('z'));
        expect(result.re).toBe(0);
    });

    it('returns 0 when matched value is not numeric', () => {
        const result = call(ce, 'Lookup',
            ce.box(['List', ce.string('not-a-number')]),
            strList(ce, ['k']),
            ce.string('k'));
        expect(result.re).toBe(0);
    });

    it('matches via numeric coercion: key 5 matches id "5"', () => {
        const result = call(ce, 'Lookup',
            numList(ce, [99]),
            ce.box(['List', ce.number(5)]),
            ce.string('5'));
        expect(result.re).toBe(99);
    });
});

// ─── LookupTwo ────────────────────────────────────────────────────────────────
describe('LookupTwo (CE integration)', () => {
    let ce: ComputeEngine;
    beforeEach(() => { ce = makeTestCe(); });

    it('returns value when both keys match', () => {
        const result = call(ce, 'LookupTwo',
            numList(ce, [10, 20, 30]),
            strList(ce, ['a', 'a', 'b']), ce.string('a'),
            strList(ce, ['x', 'y', 'y']), ce.string('y'));
        expect(result.re).toBe(20);
    });

    it('returns 0 when first key matches but second does not', () => {
        const result = call(ce, 'LookupTwo',
            numList(ce, [10, 20]),
            strList(ce, ['a', 'a']), ce.string('a'),
            strList(ce, ['x', 'x']), ce.string('y'));
        expect(result.re).toBe(0);
    });

    it('returns 0 when value and key array lengths differ', () => {
        const result = call(ce, 'LookupTwo',
            numList(ce, [10, 20]),
            strList(ce, ['a']),       ce.string('a'),
            strList(ce, ['x', 'y']), ce.string('x'));
        expect(result.re).toBe(0);
    });
});

// ─── LookupMin ────────────────────────────────────────────────────────────────
describe('LookupMin (CE integration)', () => {
    let ce: ComputeEngine;
    beforeEach(() => { ce = makeTestCe(); });

    it('returns the value whose sortKey is smallest', () => {
        // values [10,20,30], all keys 'a', sortKeys [3,1,2] → min sort=1 at index 1 → value 20
        const result = call(ce, 'LookupMin',
            numList(ce, [10, 20, 30]),
            strList(ce, ['a', 'a', 'a']),
            ce.string('a'),
            numList(ce, [3, 1, 2]));
        expect(result.re).toBe(20);
    });

    it('returns 0 when no key matches', () => {
        const result = call(ce, 'LookupMin',
            numList(ce, [10]),
            strList(ce, ['a']),
            ce.string('z'),
            numList(ce, [1]));
        expect(result.re).toBe(0);
    });
});

// ─── LookupMax ────────────────────────────────────────────────────────────────
describe('LookupMax (CE integration)', () => {
    let ce: ComputeEngine;
    beforeEach(() => { ce = makeTestCe(); });

    it('returns the value whose sortKey is largest', () => {
        // values [10,20,30], all keys 'a', sortKeys [3,1,2] → max sort=3 at index 0 → value 10
        const result = call(ce, 'LookupMax',
            numList(ce, [10, 20, 30]),
            strList(ce, ['a', 'a', 'a']),
            ce.string('a'),
            numList(ce, [3, 1, 2]));
        expect(result.re).toBe(10);
    });

    it('returns 0 when no key matches', () => {
        const result = call(ce, 'LookupMax',
            numList(ce, [10]),
            strList(ce, ['a']),
            ce.string('z'),
            numList(ce, [1]));
        expect(result.re).toBe(0);
    });
});

// ─── EqualString ─────────────────────────────────────────────────────────────
describe('EqualString (CE integration)', () => {
    let ce: ComputeEngine;
    beforeEach(() => { ce = makeTestCe(); });

    it('returns 1 for equal strings', () => {
        expect(call(ce, 'EqualString', ce.string('hello'), ce.string('hello')).re).toBe(1);
    });

    it('returns 0 for unequal strings', () => {
        expect(call(ce, 'EqualString', ce.string('foo'), ce.string('bar')).re).toBe(0);
    });

    it('coerces numeric 5 to "5" and matches string "5"', () => {
        expect(call(ce, 'EqualString', ce.number(5), ce.string('5')).re).toBe(1);
    });

    it('returns 0 when one side has no string representation', () => {
        // An empty List has no string/value/symbol → getString returns null
        expect(call(ce, 'EqualString', ce.box(['List']), ce.string('a')).re).toBe(0);
    });
});

describe('MathContext Table columns', () => {
    function link(name: string, path: string): FieldLink {
        const item = new FieldLink(name, path);
        item.schema = 'schema';
        item.update();
        return item;
    }

    function formula(name: string, body: string): MathFormula {
        const item = new MathFormula(name, body);
        item.update();
        return item;
    }

    function documents(document: any): DocumentMap {
        const result = new DocumentMap();
        result.addDocument({ schema: 'schema', document });
        return result;
    }

    function cohortTable(): any {
        return {
            type: 'table',
            columnKeys: ['instanceId', 'year', 'delta'],
            columnNames: ['Cohort', 'Year', 'Delta'],
            rows: [
                { instanceId: 'C1', year: '2020', delta: '100' },
                { instanceId: 'C1', year: '2021', delta: '150' },
                { instanceId: 'C2', year: '2021', delta: '80' }
            ]
        };
    }

    function cohortLinks(): FieldLink[] {
        return [link('inst', 'area.instanceId'), link('year', 'area.year'), link('delta', 'area.delta')];
    }

    function table(): any {
        return {
            type: 'table',
            columnKeys: ['year', 'area.total', 'factor', 'device'],
            columnNames: ['Year', 'Area', 'Factor', 'Device'],
            rows: [
                { year: '2020', 'area.total': '10', factor: '2', device: 'A' },
                { year: '2021', 'area.total': 'n/a', factor: '3', device: 'B' },
                { year: '2024', 'area.total': '50', factor: '2', device: 'C' }
            ]
        };
    }

    it('sums a declared column and reports numeric replacements', () => {
        const context = new MathContext([
            link('area', 'siteTable.area.total'),
            formula('total', '\\sum{\\operatorname{area}}')
        ]);

        const result = context.setDocument(documents({ siteTable: table() }));

        expect(result.scope.total).toBe(60);
        expect(result.scope.area).toEqual(['10', 'n/a', '50']);
        expect(context.getWarnings()).toEqual([
            'Table column "Area" replaced 1 nonnumeric cells with 0.'
        ]);
    });

    it('keeps one replacement warning for each physical Table column', () => {
        const otherTable = {
            type: 'table',
            columnKeys: ['area.total'],
            columnNames: ['Area'],
            rows: [
                { 'area.total': 'n/a' },
                { 'area.total': 'x' },
                { 'area.total': '5' }
            ]
        };
        const context = new MathContext([
            link('areaA', 'siteTable.area.total'),
            link('areaB', 'otherTable.area.total'),
            formula('totalA', '\\sum{\\operatorname{areaA}}'),
            formula('totalB', '\\sum{\\operatorname{areaB}}')
        ]);

        const result = context.setDocument(documents({ siteTable: table(), otherTable }));
        const warnings = context.getWarnings();

        expect(result.scope.totalA).toBe(60);
        expect(result.scope.totalB).toBe(5);
        expect(warnings.length).toBe(2);
        expect(warnings).toContain('Table column "Area" replaced 1 nonnumeric cells with 0.');
        expect(warnings).toContain('Table column "Area" replaced 2 nonnumeric cells with 0.');
    });

    it('keeps one warning when two variables read the same Table column', () => {
        const context = new MathContext([
            link('areaA', 'siteTable.area.total'),
            link('areaB', 'siteTable.area.total'),
            formula('totalA', '\\sum{\\operatorname{areaA}}'),
            formula('totalB', '\\sum{\\operatorname{areaB}}')
        ]);

        const result = context.setDocument(documents({ siteTable: table() }));

        expect(result.scope.totalA).toBe(60);
        expect(result.scope.totalB).toBe(60);
        expect(context.getWarnings()).toEqual([
            'Table column "Area" replaced 1 nonnumeric cells with 0.'
        ]);
    });

    it('returns numbers and text from Table-only Lookup', () => {
        const context = new MathContext([
            link('area', 'siteTable.area.total'),
            link('year', 'siteTable.year'),
            link('device', 'siteTable.device'),
            formula('combined', '\\mathrm{Lookup}\\left(\\operatorname{area},\\operatorname{year},\\text{2020}\\right) + \\mathrm{Lookup}\\left(\\operatorname{area},\\operatorname{year},\\text{2024}\\right)'),
            formula('selected', '\\mathrm{Lookup}\\left(\\operatorname{device},\\operatorname{year},\\text{2021}\\right)')
        ]);

        const result = context.setDocument(documents({ siteTable: table() }));

        expect(result.scope.combined).toBe(60);
        expect(result.scope.selected).toBe('B');
        expect(context.getWarnings()).toEqual([]);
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

        const result = context.setDocument(documents({ siteTable: table() }));

        expect(result.scope.total).toBe(120);
        expect(result.scope.area.length).toBe(3);
        expect(context.getWarnings()).toEqual([
            'Table column "Area" replaced 1 nonnumeric cells with 0.'
        ]);
    });

    it('uses Table columns inside function formulas', () => {
        const context = new MathContext([
            link('area', 'siteTable.area.total'),
            link('year', 'siteTable.year'),
            formula('scaled(k)', 'k \\cdot \\sum{\\operatorname{area}}'),
            formula('pick(y)', '\\mathrm{Lookup}\\left(\\operatorname{area},\\operatorname{year},y\\right)')
        ]);

        context.setDocument(documents({ siteTable: table() }));
        const formulas = context.getContext().formulas;

        expect(formulas.scaled(2)).toBe(120);
        expect(formulas.pick('2024')).toBe(50);
        expect(context.getWarnings()).toEqual([
            'Table column "Area" replaced 1 nonnumeric cells with 0.'
        ]);
    });

    it('calls a function formula with arguments of different types', () => {
        const context = new MathContext([
            formula('twice(k)', 'k \\cdot 2'),
            formula('same(y)', 'y')
        ]);

        context.setDocument(documents({}));
        const formulas = context.getContext().formulas;

        expect(formulas.twice(3)).toBe(6);
        expect(formulas.same('2024')).toBe('2024');
        expect(formulas.twice(4)).toBe(8);
    });

    it('keeps ordinary formula behavior when a Table column is present', () => {
        const context = new MathContext([
            link('year', 'siteTable.year'),
            link('ordinary', 'ordinary'),
            link('keys', 'keys'),
            formula('total', '\\sum{\\operatorname{ordinary}}'),
            formula('matched', '\\mathrm{Lookup}\\left(\\operatorname{ordinary},\\operatorname{keys},\\text{b}\\right)')
        ]);

        const result = context.setDocument(documents({
            siteTable: table(),
            ordinary: [4, 5],
            keys: ['a', 'b']
        }));

        expect(result.scope.total).toBe(9);
        expect(result.scope.matched).toBe(5);
        expect(context.getWarnings()).toEqual([]);
    });

    it('rejects a declared column above the shared row limit', () => {
        const context = new MathContext([link('area', 'siteTable.area.total')]);
        const value = table();
        value.rows = Array.from({ length: 10001 }, (_, index) => ({
            'area.total': String(index)
        }));

        expect(() => context.setDocument(documents({ siteTable: value }))).toThrowError(
            /Table column "Area" has 10001 rows; General formulas are limited to 10000/
        );
    });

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

        const result = context.setDocument(documents({ area: cohortTable() }));

        expect(result.scope.prevYear).toEqual([2019, 2020, 2020]);
        expect(result.scope.deltaPrev).toEqual([0, 100, 0]);
        expect(context.getWarnings()).toEqual([]);
    });

    it('keeps a text key read with At inside Lookup', () => {
        const context = new MathContext([
            ...cohortLinks(),
            formula(
                'firstDelta',
                '\\mathrm{Lookup}\\left(\\mathrm{delta},\\ \\mathrm{inst},\\ \\mathrm{At}\\left(\\mathrm{inst},\\ 3\\right)\\right)'
            )
        ]);

        const result = context.setDocument(documents({ area: cohortTable() }));

        expect(result.scope.firstDelta).toBe(80);
        expect(context.getWarnings()).toEqual([]);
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

        const result = context.setDocument(documents({ area: cohortTable() }));

        expect(result.scope.firstC1).toBe(100);
        expect(result.scope.lastC1).toBe(150);
        expect(result.scope.isC2).toBe(1);
    });

    it('still turns text into 0 with a warning when At is used in arithmetic', () => {
        const context = new MathContext([
            ...cohortLinks(),
            formula('wrong', '\\mathrm{At}\\left(\\mathrm{inst},\\ 1\\right) + 1')
        ]);

        const result = context.setDocument(documents({ area: cohortTable() }));

        expect(result.scope.wrong).toBe(1);
        expect(context.getWarnings()).toEqual([
            'Table column "Cohort" replaced 3 nonnumeric cells with 0.'
        ]);
    });
});

describe('MathContext table of one entry', () => {
    function link(name: string, path: string): FieldLink {
        const item = new FieldLink(name, path);
        item.schema = 'schema';
        item.update();
        return item;
    }

    function formula(name: string, body: string): MathFormula {
        const item = new MathFormula(name, body);
        item.update();
        return item;
    }

    function documents(document: any): DocumentMap {
        const result = new DocumentMap();
        result.addDocument({ schema: 'schema', document });
        return result;
    }

    function valueTable(values: string[]): any {
        return {
            type: 'table',
            columnKeys: ['value'],
            columnNames: ['Value'],
            rows: values.map((value) => ({ value }))
        };
    }

    function tableAt(name: string, ...indices: (number | string)[]): string {
        return `\\operatorname{TableAt}\\left(\\operatorname{${name}},${indices.join(',')}\\right)`;
    }

    it('takes the table of one entry the same way as the running policy', () => {
        const context = new MathContext([
            link('vP', 'entries.P.value'),
            formula('second', `\\sum{${tableAt('vP', 2)}}`),
            formula('perEntry', `\\sum_{n=1}^{2}\\sum{${tableAt('vP', 'n')}}`),
            formula('joined', '\\sum{\\operatorname{vP}}')
        ]);

        const result = context.setDocument(documents({
            entries: [{ P: valueTable(['10', '20', '30']) }, { P: valueTable(['10', '20', '30']) }]
        }));

        expect(result.scope.second).toBe(60);
        expect(result.scope.perEntry).toBe(120);
        expect(result.scope.joined).toBe(120);
        expect(context.getWarnings()).toEqual([]);
    });

    it('keeps entry numbers when a table is missing in one entry, and gives NaN for no such entry', () => {
        const context = new MathContext([
            link('vQ', 'entries.Q.value'),
            formula('first', `\\sum{${tableAt('vQ', 1)}}`),
            formula('second', `\\sum{${tableAt('vQ', 2)}}`),
            formula('third', `\\sum{${tableAt('vQ', 3)}}`)
        ]);

        const result = context.setDocument(documents({
            entries: [{ Q: valueTable(['1', '2', '3']) }, { P: valueTable(['5']) }]
        }));

        expect(result.scope.first).toBe(6);
        expect(result.scope.second).toBe(0);
        expect(Number.isNaN(result.scope.third)).toBe(true);
    });

    it('reads a table two levels deep, one number per level', () => {
        const context = new MathContext([
            link('vP', 'outer.inner.P.value'),
            formula('joined', '\\sum{\\operatorname{vP}}'),
            formula('innerTwo', `\\sum{${tableAt('vP', 1, 2)}}`),
            formula('outerOne', `\\sum{${tableAt('vP', 1)}}`)
        ]);

        const result = context.setDocument(documents({
            outer: [
                { inner: [{ P: valueTable(['1']) }, { P: valueTable(['2', '3']) }] },
                { inner: [{ P: valueTable(['4']) }] }
            ]
        }));

        expect(result.scope.joined).toBe(10);
        expect(result.scope.innerTwo).toBe(5);
        expect(result.scope.outerOne).toBe(6);
    });

    it('finds a text key with Lookup over the tables of one entry the same way as the running policy', () => {
        const labelTable = (values: string[]): any => ({
            type: 'table',
            columnKeys: ['value', 'label'],
            columnNames: ['Value', 'Label'],
            rows: values.map((value) => ({ value, label: `L${value}` }))
        });
        const context = new MathContext([
            link('vL', 'entries.P.label'),
            link('vP', 'entries.P.value'),
            formula('value', `\\mathrm{Lookup}\\left(${tableAt('vP', 2)},${tableAt('vL', 2)},\\text{L20}\\right)`),
            formula('label', `\\mathrm{Lookup}\\left(${tableAt('vL', 2)},${tableAt('vP', 2)},\\text{10}\\right)`),
            formula('otherEntry', `\\mathrm{Lookup}\\left(${tableAt('vP', 1)},${tableAt('vL', 1)},\\text{L20}\\right)`)
        ]);

        const result = context.setDocument(documents({
            entries: [{ P: labelTable(['1', '2']) }, { P: labelTable(['10', '20']) }]
        }));

        expect(result.scope.value).toBe(20);
        expect(result.scope.label).toBe('L10');
        expect(result.scope.otherEntry).toBe(0);
        expect(context.getWarnings()).toEqual([]);
    });

    it('counts in the warning only the cells of the tables the formulas took, the same way as the running policy', () => {
        const textTable = (values: string[]): any => ({
            type: 'table',
            columnKeys: ['label'],
            columnNames: ['Label'],
            rows: values.map((value) => ({ label: `L${value}` }))
        });
        const warningFor = (...bodies: string[]): string[] => {
            const context = new MathContext([
                link('vL', 'entries.P.label'),
                ...bodies.map((body, index) => formula(`f${index}`, body))
            ]);
            context.setDocument(documents({
                entries: [{ P: textTable(['1', '2']) }, { P: textTable(['3', '4', '5']) }]
            }));
            return context.getWarnings();
        };
        const sumAt = (index: number): string => `\\sum{${tableAt('vL', index)}}`;
        const warning = (count: number): string[] => [`Table column "Label" replaced ${count} nonnumeric cells with 0.`];

        expect(warningFor(sumAt(1))).toEqual(warning(2));
        expect(warningFor(`${sumAt(1)}+${sumAt(2)}`)).toEqual(warning(5));
        expect(warningFor(sumAt(1), sumAt(1))).toEqual(warning(2));
        expect(warningFor('\\sum{\\operatorname{vL}}')).toEqual(warning(5));
    });
});

describe('MathContext table of one entry when an entry misses the whole object', () => {
    it('keeps the table of entry A when entry B has no dataParameterQ object', () => {
        const link = new FieldLink('vQ', 'entries.params.dataParameterQ.valueAppliedFor.value');
        link.schema = 'schema';
        link.update();
        const first = new MathFormula('first', '\\sum{\\operatorname{TableAt}\\left(\\operatorname{vQ},1\\right)}');
        first.update();
        const second = new MathFormula('second', '\\sum{\\operatorname{TableAt}\\left(\\operatorname{vQ},2\\right)}');
        second.update();
        const documents = new DocumentMap();
        documents.addDocument({
            schema: 'schema',
            document: {
                entries: [
                    {
                        params: {
                            dataParameterQ: {
                                valueAppliedFor: {
                                    type: 'table',
                                    columnKeys: ['value'],
                                    columnNames: ['Value'],
                                    rows: [{ value: '1' }, { value: '2' }, { value: '3' }]
                                }
                            }
                        }
                    },
                    { params: {} }
                ]
            }
        });

        const result = new MathContext([link, first, second]).setDocument(documents);

        expect(result.scope.first).toBe(6);
        expect(result.scope.second).toBe(0);
    });
});
