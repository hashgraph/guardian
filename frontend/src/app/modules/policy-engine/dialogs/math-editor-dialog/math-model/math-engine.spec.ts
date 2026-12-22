import { MathEngine } from './math-engine';

describe('MathEngine table output validation', () => {
    function engineWith(rows: Record<string, string>[]): MathEngine {
        const engine = new MathEngine();
        engine.addVariable('x', 'doc.a').update();
        const output = engine.addOutput();
        output.field = 'results';
        output.rows = rows;
        output.update();
        return engine;
    }

    it('accepts cells that name known variables', () => {
        expect(engineWith([{ a: 'x', b: '' }]).validate()).toBeNull();
    });

    it('rejects a cell that names an unknown variable', () => {
        const engine = engineWith([{ a: 'missing' }]);
        expect(engine.validate()).toEqual(['outputs', engine.outputs.pages[0].id]);
        expect(engine.outputs.getItems()[0].error).toBe('Unknown variable: missing');
    });

    it('rejects a cell that names a function', () => {
        const engine = engineWith([{ a: 'size' }]);
        expect(engine.validate()).toEqual(['outputs', engine.outputs.pages[0].id]);
        expect(engine.outputs.getItems()[0].error).toBe('Invalid value');
    });

    it('rejects a cell that is not a variable name', () => {
        const engine = engineWith([{ a: '1x' }]);
        expect(engine.validate()).toEqual(['outputs', engine.outputs.pages[0].id]);
    });

    it('rejects an unknown variable in any table of a table list', () => {
        const engine = new MathEngine();
        engine.addVariable('x', 'doc.a').update();
        const output = engine.addOutput();
        output.field = 'sites.results';
        output.tables = [[{ a: 'x' }], [{ a: 'missing' }]];
        output.update();

        expect(engine.validate()).toEqual(['outputs', engine.outputs.pages[0].id]);
        expect(output.error).toBe('Unknown variable: missing');
    });

    it('rejects a column table output whose column names an unknown variable', () => {
        const engine = new MathEngine();
        engine.addVariable('x', 'doc.a').update();
        const output = engine.addOutput();
        output.field = 'results';
        output.columns = { year: 'x', co2: 'missing' };
        output.update();

        expect(engine.validate()).toEqual(['outputs', engine.outputs.pages[0].id]);
        expect(output.error).toBe('Unknown variable: missing');
    });

    it('accepts a column table output whose columns name known variables', () => {
        const engine = new MathEngine();
        engine.addVariable('x', 'doc.a').update();
        const output = engine.addOutput();
        output.field = 'results';
        output.columns = { year: 'x', co2: '' };
        output.update();

        expect(engine.validate()).toBeNull();
    });
});

describe('MathEngine table of one entry', () => {
    it('accepts a formula with TableAt', () => {
        const engine = new MathEngine();
        engine.addVariable('vP', 'entries.P.value').update();
        const formula = engine.addFormula(
            'total',
            '\\sum_{n=1}^{2}\\sum{\\operatorname{TableAt}\\left(\\operatorname{vP},n\\right)}'
        );
        formula.update();

        expect(engine.validate()).toBeNull();
        expect(formula.error).toBeFalsy();
    });

    it('refuses a variable or a formula named TableAt like any other built-in name', () => {
        const withVariable = new MathEngine();
        const variable = withVariable.addVariable('TableAt', 'entries.P.value');
        variable.update();
        expect(withVariable.validate()).not.toBeNull();
        expect(variable.error).toBe('Duplicate name');

        const withFormula = new MathEngine();
        const formula = withFormula.addFormula('TableAt', '1');
        formula.update();
        expect(withFormula.validate()).not.toBeNull();
        expect(formula.error).toBe('Duplicate name');
    });
});
