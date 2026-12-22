import { MathFormula } from './math-formula.js';
import { FieldLink } from './field-link.js';
import { getValueByPath, convertValue, createComputeEngine, getDocumentValueByPath, parseValue, EVALUATE_OPTIONS, evaluateNumeric } from './utils.js';
import { MathItemType } from './math-item.type.js';
import { IContext } from './math.interface.js';
import { DocumentMap } from './document-map.js';
import { ComputeEngine } from '@cortex-js/compute-engine';
import {
    getTableFormulaNumbers,
    getTableFormulaScalar,
    getTableFormulaValueByPath,
    getTableFormulaSources,
    isTableValue,
    ITableFormulaColumn,
    getTableFormulaEntryLeaves,
    ITableFormulaEntry,
    ITableFormulaEntryColumn,
    pickTableFormulaEntryLeaves,
    resolveTableFormulaEntries
} from '@guardian/interfaces';

type BoxedExpression = ReturnType<ComputeEngine['box']>;
type TableFormulaPack = Record<string, { rows: any[]; columnKeys: string[] }>;

export function getList(expr: any): any[] {
    if (!expr) { return []; }
    if (expr.ops) { return expr.ops; }
    if (expr.each) {
        const result = [];
        const iter = expr.each();
        if (iter) {
            let next = iter.next();
            while (next && !next.done) {
                result.push(next.value);
                next = iter.next();
            }
        }
        return result;
    }
    return [];
}

export function getString(expr: any): string | null {
    if (!expr) { return null; }
    if (typeof expr.string === 'string') { return expr.string; }
    if (typeof expr.value === 'string') { return expr.value; }
    const num = getNumberLiteral(expr);
    if (num !== null) { return String(num); }
    if (typeof expr.symbol === 'string') { return expr.symbol; }
    return null;
}

function getNumberLiteral(expr: any): number | null {
    if (!expr) { return null; }
    if (typeof expr.value === 'number') { return expr.value; }
    if (expr.isNumberLiteral && typeof expr.re === 'number') { return expr.re; }
    return null;
}

export function getNumber(expr: any): number {
    return getNumberLiteral(expr) ?? 0;
}

function lookupExtremum(
    ops: ReadonlyArray<BoxedExpression>,
    compare: (a: number, b: number) => boolean,
    seed: number,
    ce: ComputeEngine
): BoxedExpression {
    const vList = getList(ops[0]);
    const kList = getList(ops[1]);
    const sList = getList(ops[3]);

    if (vList.length !== kList.length || kList.length !== sList.length) {
        return ce.number(0);
    }

    const idVal = getString(ops[2]);

    let bestVal: BoxedExpression | null = null;
    let bestSort = seed;

    for (let n = 0; n < kList.length; n++) {
        if (getString(kList[n]) !== idVal) { continue; }
        const s = getNumber(sList[n]);
        if (compare(s, bestSort)) {
            bestSort = s;
            bestVal = vList[n];
        }
    }

    // Returns 0 on no-match (not NaN):
    // NaN * 0 = NaN which would corrupt downstream calculations
    if (bestVal === null) { return ce.number(0); }
    return ce.number(getNumber(bestVal));
}

function tableMarkerHasRows(
    value: unknown,
    columnKey: string,
    tablesPack?: TableFormulaPack
): boolean {
    const sources = getTableFormulaSources(value);
    for (const source of sources) {
        let marker: unknown = source;
        if (typeof source === 'string') {
            try {
                marker = JSON.parse(source);
            } catch {
                continue;
            }
        }
        if (!isTableValue(marker) ||
            !Array.isArray(marker.columnKeys) ||
            !marker.columnKeys.includes(columnKey)) {
            continue;
        }
        if (Array.isArray(marker.rows)) {
            continue;
        }
        if (typeof marker.fileId === 'string' && tablesPack?.[marker.fileId]) {
            continue;
        }
        return false;
    }
    return true;
}

function boxedScalar(value: unknown, ce: ComputeEngine): BoxedExpression {
    const scalar = getTableFormulaScalar(value);
    return typeof scalar === 'number' ? ce.number(scalar) : ce.string(scalar);
}

const TABLE_LOOKUP_FUNCTIONS = ['LookupTwo', 'LookupMin', 'LookupMax', 'EqualString'];

function isTableAtFormula(expression: any, tableColumns: Map<string, ITableFormulaColumn>): boolean {
    return Array.isArray(expression) && expression[0] === 'TableAt' &&
        typeof expression[1] === 'string' && tableColumns.has(expression[1]);
}

function rewriteTableFormula(
    expression: any,
    tableColumns: Map<string, ITableFormulaColumn>,
    getNumericAlias: (name: string) => string,
    getLookupAlias: (name: string) => string,
    inLookup: boolean = false
): { expression: any; changed: boolean } {
    if (inLookup && typeof expression === 'string' && tableColumns.has(expression)) {
        return { expression: getLookupAlias(expression), changed: true };
    }
    if (!Array.isArray(expression)) {
        return { expression, changed: false };
    }
    const operator = expression[0];
    const operands = expression.slice(1).map((operand, index) =>
        rewriteTableFormula(
            operand,
            tableColumns,
            getNumericAlias,
            getLookupAlias,
            inLookup || TABLE_LOOKUP_FUNCTIONS.includes(operator) ||
                (operator === 'Lookup' && (index === 2 || isTableAtFormula(operand, tableColumns)))
        )
    );
    if (operator === 'Sum' && expression.length === 2 &&
        typeof expression[1] === 'string' && tableColumns.has(expression[1])) {
        return {
            expression: ['Sum', getNumericAlias(expression[1])],
            changed: true
        };
    }
    if (operator === 'At' &&
        typeof expression[1] === 'string' && tableColumns.has(expression[1])) {
        return {
            expression: [
                'At',
                inLookup ? getLookupAlias(expression[1]) : getNumericAlias(expression[1]),
                ...operands.slice(1).map((operand) => operand.expression)
            ],
            changed: true
        };
    }
    if (operator === 'TableAt' &&
        typeof expression[1] === 'string' && tableColumns.has(expression[1])) {
        return {
            expression: [
                inLookup ? 'TableFormulaAtLookup' : 'TableAt',
                `'${expression[1]}'`,
                ...operands.slice(1).map((operand) => operand.expression)
            ],
            changed: true
        };
    }
    if (operator === 'Lookup' && [expression[1], expression[2]].some((operand) =>
        (typeof operand === 'string' && tableColumns.has(operand)) || isTableAtFormula(operand, tableColumns)
    )) {
        return {
            expression: [
                'TableFormulaLookup',
                ...operands.map((operand) => operand.expression)
            ],
            changed: true
        };
    }
    if (operands.some((operand) => operand.changed)) {
        return {
            expression: [operator, ...operands.map((operand) => operand.expression)],
            changed: true
        };
    }
    return { expression, changed: false };
}

let functionCallCounter = 0;

export function registerCEFunctions(
    ce: ComputeEngine,
    tableColumns: Map<string, ITableFormulaEntryColumn> = new Map(),
    onNonnumericTableCells?: (name: string, leaves: ITableFormulaEntry[]) => void
): void {
    const directTableName = (expression: BoxedExpression): string | null => {
        const name = (expression as any)?.symbol;
        return typeof name === 'string' && tableColumns.has(name) ? name : null;
    };
    const tableList = (name: string): BoxedExpression => {
        const values = tableColumns.get(name)?.values || [];
        return ce.box(['List', ...values.map((value) => boxedScalar(value, ce))]);
    };
    const tableAt = (
        ops: ReadonlyArray<BoxedExpression>
    ): { name: string; leaves: ITableFormulaEntry[]; values: unknown[] } | null => {
        const name = getString(ops[0]);
        const column = name === null ? undefined : tableColumns.get(name);
        if (name === null || !column) {
            return null;
        }
        const indices = ops.slice(1).map((operand) => getNumberLiteral(operand) ?? Number.NaN);
        const leaves = pickTableFormulaEntryLeaves(column.entries, indices);
        return leaves ? { name, leaves, values: leaves.flatMap((leaf) => leaf.values) } : null;
    };
    ce.declare('Lookup', {
        signature: '(value: list, keys: list, id: any) -> number',
        evaluate: (ops: ReadonlyArray<any>) => {
            const values = ops[0];
            const keys = ops[1];
            const id = ops[2];

            const vList = getList(values);
            const kList = getList(keys);
            if (vList.length !== kList.length) { return ce.number(0); }

            const idVal = getString(id);

            for (let n = 0; n < kList.length; n++) {
                const k = getString(kList[n]);
                if (k === idVal) {
                    const v = vList[n];
                    return ce.number(getNumber(v));
                }
            }

            // Returns 0 on no-match (not NaN):
            // NaN * 0 = NaN which would corrupt downstream calculations
            return ce.number(0);
        }
    });

    if (tableColumns.size > 0) {
        ce.declare('TableFormulaLookup', {
            signature: '(value: any, keys: any, id: any) -> unknown',
            lazy: true,
            evaluate: (ops: ReadonlyArray<BoxedExpression>) => {
                const valueName = directTableName(ops[0]);
                const keyName = directTableName(ops[1]);
                const values = valueName ? tableList(valueName) : ops[0].evaluate(EVALUATE_OPTIONS);
                const keys = keyName ? tableList(keyName) : ops[1].evaluate(EVALUATE_OPTIONS);
                const id = ops[2].evaluate(EVALUATE_OPTIONS);
                const valueList = getList(values);
                const keyList = getList(keys);
                if (valueList.length !== keyList.length) { return ce.number(0); }
                const idValue = getString(id);
                for (let n = 0; n < keyList.length; n++) {
                    if (getString(keyList[n]) === idValue) {
                        if (valueName) {
                            return boxedScalar(tableColumns.get(valueName)?.values[n], ce);
                        }
                        if (ops[0].operator === 'TableFormulaAtLookup') {
                            return valueList[n];
                        }
                        const value = valueList[n];
                        return ce.number(getNumber(value));
                    }
                }
                return ce.number(0);
            }
        });
        ce.declare('TableAt', {
            signature: '(value: any, index: any+) -> unknown',
            evaluate: (ops: ReadonlyArray<BoxedExpression>) => {
                const picked = tableAt(ops);
                if (!picked) { return ce.number(Number.NaN); }
                const converted = getTableFormulaNumbers(picked.values);
                if (converted.replacements > 0) {
                    onNonnumericTableCells?.(picked.name, picked.leaves);
                }
                return ce.box(['List', ...converted.values.map((value) => ce.number(value))]);
            }
        });
        ce.declare('TableFormulaAtLookup', {
            signature: '(value: any, index: any+) -> unknown',
            evaluate: (ops: ReadonlyArray<BoxedExpression>) => {
                const picked = tableAt(ops);
                if (!picked) { return ce.number(Number.NaN); }
                return ce.box(['List', ...picked.values.map((value) => boxedScalar(value, ce))]);
            }
        });
    }

    ce.declare('LookupTwo', {
        signature: '(value: list, keys1: list, id1: any, keys2: list, id2: any) -> number',
        evaluate: (ops: ReadonlyArray<any>) => {
            const values = ops[0];
            const keys1  = ops[1];
            const id1    = ops[2];
            const keys2  = ops[3];
            const id2    = ops[4];

            const vList  = getList(values);
            const k1List = getList(keys1);
            const k2List = getList(keys2);

            if (vList.length !== k1List.length || k1List.length !== k2List.length) {
                return ce.number(0);
            }

            const id1Val = getString(id1);
            const id2Val = getString(id2);

            for (let n = 0; n < k1List.length; n++) {
                if (getString(k1List[n]) !== id1Val) { continue; }
                if (getString(k2List[n]) !== id2Val) { continue; }
                const v = vList[n];
                return ce.number(getNumber(v));
            }

            // Returns 0 on no-match (not NaN):
            // NaN * 0 = NaN which would corrupt downstream calculations
            return ce.number(0);
        }
    });

    ce.declare('LookupMin', {
        signature: '(value: list, keys: list, id: any, sortKeys: list) -> number',
        evaluate: (ops) => lookupExtremum(ops, (a, b) => a < b, Infinity, ce)
    });

    ce.declare('LookupMax', {
        signature: '(value: list, keys: list, id: any, sortKeys: list) -> number',
        evaluate: (ops) => lookupExtremum(ops, (a, b) => a > b, -Infinity, ce)
    });

    ce.declare('EqualString', {
        signature: '(a: any, b: any) -> number',
        evaluate: (ops) => {
            return ce.number(getString(ops[0]) === getString(ops[1]) ? 1 : 0);
        }
    });
}

export class MathContext {
    private readonly list: (MathFormula | FieldLink)[];

    public valid: boolean = false;

    private getField: (path: string) => any;
    private variables: any = {};
    private formulas: any = {};
    private scope: any = {};
    private document: any | null = null;
    private relationships: any[] = [];
    private readonly tableColumns: Map<string, ITableFormulaEntryColumn> = new Map();
    private readonly tableColumnSources: Map<string, string> = new Map();
    private readonly numericTableAliases: Map<string, string> = new Map();
    private readonly lookupTableAliases: Map<string, string> = new Map();
    private readonly tableWarnings: Map<string, string> = new Map();
    private readonly tableWarningLeaves: Map<string, { used: Set<number>; replacements: number }> = new Map();
    private readonly tableLeafPositions: Map<string, Map<ITableFormulaEntry, number>> = new Map();

    constructor(list: (MathFormula | FieldLink)[]) {
        this.list = list;
        this.document = null;
        this.variables = {};
        this.formulas = {};
        this.scope = {};
        this.getField = this.__get.bind({});
    }

    public setDocument(documents: DocumentMap, tablesPack?: TableFormulaPack): IContext {
        this.valid = true;
        this.tableColumns.clear();
        this.tableColumnSources.clear();
        try {
            for (const item of this.list) {
                if (item.type === MathItemType.LINK) {
                    const document = documents.getDocument(item.schema);
                    const keys = item.path.split('.');
                    let column: ITableFormulaEntryColumn | null = null;
                    for (let index = 1; index < keys.length; index++) {
                        const tableValue = getTableFormulaValueByPath(document, keys.slice(0, index).join('.'));
                        const columnKey = keys.slice(index).join('.');
                        column = resolveTableFormulaEntries(tableValue, columnKey, tablesPack);
                        if (column) {
                            if (!tableMarkerHasRows(tableValue, columnKey, tablesPack)) {
                                throw new Error(`Table column "${column.name}" data is unavailable`);
                            }
                            this.tableColumns.set(item.name, column);
                            this.tableColumnSources.set(item.name, `${item.schema || ''}\u0000${item.path}`);
                            item.value = column.values;
                            break;
                        }
                    }
                    if (!column) {
                        item.value = getDocumentValueByPath(document, item.path);
                    }
                }
            }
        } catch (error) {
            this.valid = false;
            throw error;
        }
        this.document = documents.getCurrent();
        this.relationships = documents.getRelationships();
        this.calculate(this.document);
        return {
            variables: this.variables,
            formulas: this.formulas,
            scope: this.scope,
            document: this.document,
            relationships: this.relationships,
            getField: this.getField,
            user: null,
            result: null
        }
    }

    public getContext(): IContext {
        return {
            variables: this.variables,
            formulas: this.formulas,
            scope: this.scope,
            document: this.document,
            relationships: this.relationships,
            getField: this.getField,
            user: null,
            result: null
        }
    }

    public getWarnings(): string[] {
        return Array.from(this.tableWarnings.values());
    }

    public getComponents() {
        const components = [];
        const variableComponents: any[] = [];
        const functionComponents: any[] = [];
        for (const item of this.list) {
            if (item.type === MathItemType.LINK) {
                variableComponents.push({
                    type: MathItemType.LINK,
                    name: item.name,
                    value: `variables[${item.name}]`
                });
            }
            if (item.type === MathItemType.VARIABLE) {
                variableComponents.push({
                    type: MathItemType.VARIABLE,
                    name: item.functionName,
                    value: `variables['${item.functionName}']`
                });
            }
            if (item.type === MathItemType.FUNCTION) {
                const paramsNames = item.functionParams.map((name) => `_ /*${name}*/`).join(',');
                functionComponents.push({
                    type: MathItemType.FUNCTION,
                    name: `${item.functionName}(${item.functionParams.join(',')})`,
                    value: `formulas['${item.functionName}'](${paramsNames})`
                });
            }
        }

        if (variableComponents.length) {
            components.push({
                id: 'variables',
                name: 'Variables',
                components: variableComponents
            });
        }
        if (functionComponents.length) {
            components.push({
                id: 'formulas',
                name: 'Formulas',
                components: functionComponents
            });
        }
        return components;
    }

    private calculate(doc: any) {
        this.document = doc;
        this.variables = {};
        this.formulas = {};
        this.scope = {};
        this.getField = this.__get.bind(doc);
        this.numericTableAliases.clear();
        this.lookupTableAliases.clear();
        this.tableWarnings.clear();
        this.tableWarningLeaves.clear();
        this.tableLeafPositions.clear();
        try {
            const ce = createComputeEngine();

            const warnNonnumericCells = (name: string, leaves?: ITableFormulaEntry[]): void => {
                const column = this.tableColumns.get(name);
                if (!column) {
                    return;
                }
                const positions = this.tableLeafPositions.get(name) ||
                    new Map(getTableFormulaEntryLeaves(column.entries).map((leaf, index) => [leaf, index]));
                this.tableLeafPositions.set(name, positions);
                const key = this.tableColumnSources.get(name) || `${column.key}\u0000${column.name}`;
                const state = this.tableWarningLeaves.get(key) || { used: new Set<number>(), replacements: 0 };
                this.tableWarningLeaves.set(key, state);
                for (const leaf of leaves || positions.keys()) {
                    const index = positions.get(leaf);
                    if (index === undefined || state.used.has(index)) {
                        continue;
                    }
                    state.used.add(index);
                    state.replacements += getTableFormulaNumbers(leaf.values).replacements;
                }
                const replacements = state.replacements;
                if (replacements > 0) {
                    this.tableWarnings.set(
                        key,
                        `Table column "${column.name}" replaced ${replacements} nonnumeric cells with 0.`
                    );
                }
            };
            registerCEFunctions(ce, this.tableColumns, warnNonnumericCells);
            const getNumericAlias = (name: string): string => {
                const cached = this.numericTableAliases.get(name);
                if (cached) { return cached; }
                const alias = `__table_formula_numeric_${this.numericTableAliases.size}`;
                const column = this.tableColumns.get(name);
                const converted = getTableFormulaNumbers(column?.values || []);
                this.numericTableAliases.set(name, alias);
                ce.assign(alias, ce.box(['List', ...converted.values] as any));
                if (converted.replacements > 0) {
                    warnNonnumericCells(name);
                }
                return alias;
            };
            const getLookupAlias = (name: string): string => {
                const cached = this.lookupTableAliases.get(name);
                if (cached) { return cached; }
                const alias = `__table_formula_lookup_${this.lookupTableAliases.size}`;
                const values = this.tableColumns.get(name)?.values || [];
                this.lookupTableAliases.set(name, alias);
                ce.assign(alias, ce.box(['List', ...values.map((value) => boxedScalar(value, ce))]));
                return alias;
            };
            const parseFormula = (latex: string): BoxedExpression => {
                //Table references are rewritten on the raw form and canonicalized afterwards
                const rewritten = rewriteTableFormula(
                    ce.parse(latex, { form: 'raw' }).json,
                    this.tableColumns,
                    getNumericAlias,
                    getLookupAlias
                );
                return rewritten.changed ? ce.box(rewritten.expression as any) : ce.parse(latex);
            };

            const systemFunctions = MathFormula.createSystemFunctions();
            for (const systemFunction of systemFunctions) {
                const latex = systemFunction.getLatex();
                if (latex) {
                    ce.assign(systemFunction.functionName, ce.parse(latex));
                    this.formulas[systemFunction.functionName] = this.__evaluate.bind({
                        ce,
                        name: systemFunction.functionName,
                        params: systemFunction.functionParams
                    });
                    this.scope[systemFunction.functionName] = 'Function';
                }
            }
            for (const item of this.list) {
                if (item.type === MathItemType.LINK) {
                    const value = item.value;
                    if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'string') {
                        const ceList = ['List', ...value.map((s: string) => `'${s}'`)];
                        ce.assign(item.name, ce.box(ceList as any)); // CE types don't accept string[] directly
                    } else if (typeof value === 'number') {
                        ce.assign(item.name, ce.number(value));
                    } else if (value !== null && value !== undefined && !Array.isArray(value)) {
                        if (typeof value === 'string') {
                            ce.assign(item.name, ce.string(value));
                        } else {
                            const num = Number(value);
                            if (!isNaN(num)) {
                                ce.assign(item.name, ce.number(num));
                            }
                        }
                    } else {
                        const latex = item.getLatex();
                        if (latex) {
                            if (typeof latex === 'string') {
                                ce.assign(item.name, ce.parse(latex));
                            } else if (Array.isArray(latex)) {
                                ce.assign(item.name, ce.box(latex as any));
                            }
                        }
                    }
                    this.variables[item.name] = item.value;
                    this.scope[item.name] = item.value;
                }
                if (item.type === MathItemType.VARIABLE) {
                    const latex = item.getLatex();
                    if (latex) {
                        const result = evaluateNumeric(parseFormula(latex));
                        item.value = parseValue(result);
                        this.variables[item.functionName] = item.value;
                        this.scope[item.functionName] = item.value;
                        if (item.value !== null && item.value !== undefined) {
                            const converted = convertValue(item.value);
                            if (typeof converted === 'number') {
                                ce.assign(item.functionName, ce.number(converted));
                            } else if (Array.isArray(converted)) {
                                ce.assign(item.functionName, ce.box(converted as any));
                            }
                        }
                    }
                }
                if (item.type === MathItemType.FUNCTION) {
                    const latex = item.getLatex();
                    if (latex) {
                        ce.assign(item.functionName, parseFormula(latex));
                        this.formulas[item.functionName] = this.__evaluate.bind({
                            ce,
                            name: item.functionName,
                            params: item.functionParams
                        });
                        this.scope[item.functionName] = 'Function';
                    }
                }
            }
        } catch (error) {
            this.valid = false;
        }
    }

    private __get(path: string): any {
        try {
            const doc: any = this;
            if (!doc || !path) {
                return null;
            }
            const keys = path.split('.');
            return getValueByPath(doc, keys, 0);
        } catch (error) {
            return null;
        }
    }

    private __evaluate(...arg: any[]): any {
        try {
            const context: any = this;
            if (context.params.length !== arg.length) {
                return NaN;
            }
            const list = new Array(arg.length);
            // tslint:disable-next-line: variable-name
            const __getValue = (value: any): any => {
                if (Array.isArray(value)) {
                    const items = value.map((v) => __getValue(v));
                    return context.ce.box(['List', ...items]);
                } else if (typeof value === 'string') {
                    return context.ce.box(['String', value]);
                } else {
                    return value;
                }
            }
            for (let i = 0; i < arg.length; i++) {
                //A fresh symbol per call: the engine infers a symbol's type from its first value and rejects a later value of another type
                const pName = `evaluateFunctionParameter${++functionCallCounter}_${i}`;
                context.ce.assign(pName, __getValue(arg[i]));
                list[i] = `\\operatorname{${pName}}`;
            }
            const latex = `\\operatorname{${context.name}}(${list.join(',')})`;
            const result = evaluateNumeric(context.ce.parse(latex));
            return parseValue(result);
        } catch (error) {
            return NaN;
        }
    }
}
