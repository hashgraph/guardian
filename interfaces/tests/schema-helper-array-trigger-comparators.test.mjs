import assert from 'node:assert/strict';
import { SchemaHelper } from '../dist/helpers/schema-helper.js';

const field = (name, over = {}) => ({
    name, title: name, description: name, type: 'string',
    required: false, isArray: false, isRef: false, readOnly: false, ...over,
});
const baseSchema = () => ({ uuid: 'u-1', version: '1.0.0', name: 'N', description: 'D', contextURL: 'ctx:' });

const flag = field('flag', { type: 'boolean' });
const quantification = field('quantification', { isRef: true, isArray: true, type: '#Q', fields: [flag] });
const inner = field('inner', { isRef: true, type: '#I', fields: [flag] });
const outer = field('outer', { isRef: true, isArray: true, type: '#O', fields: [inner] });
const target = field('target');

describe('SchemaHelper.getConditionPathArrays', () => {
    it('lists repeatable ancestors, leaf excluded', () => {
        assert.deepEqual(SchemaHelper.getConditionPathArrays([quantification], ['quantification', 'flag']), [['quantification']]);
        assert.deepEqual(SchemaHelper.getConditionPathArrays([outer], ['outer', 'inner', 'flag']), [['outer']]);
        assert.deepEqual(SchemaHelper.getConditionPathArrays([flag], ['flag']), []);
    });
});

describe('SchemaHelper.isLinkedArrayPair', () => {
    const deps = [
        { field: ['dataParameters'], on: ['projectLocations'] },
        { field: ['quantification'], on: ['projectLocations'] },
    ];
    it('is linked through a shared group', () => {
        assert.equal(SchemaHelper.isLinkedArrayPair(deps, [['quantification']], [['dataParameters']]), true);
    });
    it('is not linked when the target array is outside the group', () => {
        assert.equal(SchemaHelper.isLinkedArrayPair(deps, [['quantification']], [['other']]), false);
        assert.equal(SchemaHelper.isLinkedArrayPair([], [['quantification']], [['dataParameters']]), false);
        assert.equal(SchemaHelper.isLinkedArrayPair(deps, [['quantification']], []), false);
    });
});

describe('SchemaHelper.evaluateIfCondition through repeatable fields', () => {
    const predicate = (comparator) => ({
        field: flag, fieldValue: true, fieldPath: ['quantification', 'flag'],
        ...(comparator ? { comparator } : {}),
    });
    const data = (...values) => ({ quantification: values.map((v) => ({ flag: v })) });

    it('keeps the legacy result when no comparator is stored', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(predicate(), data(true, true)), false);
    });
    it('each needs every entry to match and at least one entry', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('equals'), data(true, true)), true);
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('equals'), data(true, false)), false);
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('equals'), data()), false);
    });
    it('contains needs one matching entry', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('contains'), data(false, true)), true);
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('contains'), data(false, false)), false);
    });
    it('flattens several repeatable levels', () => {
        const p = { field: flag, fieldValue: true, fieldPath: ['outer', 'inner', 'flag'], comparator: 'contains' };
        assert.equal(SchemaHelper.evaluateIfCondition(p, { outer: [{ inner: { flag: false } }, { inner: { flag: true } }] }), true);
    });
    it('an entry scope keeps the per entry meaning', () => {
        const p = predicate('equals');
        const doc = data(true, false);
        assert.equal(SchemaHelper.evaluateIfCondition(p, doc, undefined, { entries: { quantification: 0 } }), true);
        assert.equal(SchemaHelper.evaluateIfCondition(p, doc, undefined, { entries: { quantification: 1 } }), false);
    });
});

describe('SchemaHelper.buildDocument through repeatable fields', () => {
    const fields = [quantification, target];
    const condition = (comparator) => ({
        ifCondition: { field: flag, fieldValue: true, fieldPath: ['quantification', 'flag'], ...(comparator ? { comparator } : {}) },
        thenFields: [], elseFields: [],
        thenTargets: [{ field: target, fieldPath: ['quantification', 'x'] }], elseTargets: [],
    });
    const ifNode = (comparator) => SchemaHelper.buildDocument(baseSchema(), fields, [condition(comparator)]).allOf?.[0]?.if;

    it('keeps the vacuous export without a comparator', () => {
        assert.deepEqual(ifNode(undefined).properties.quantification.properties.flag, { const: true });
    });
    it('exports each as items', () => {
        const node = ifNode('equals').properties.quantification;
        assert.equal(node.minItems, 1);
        assert.deepEqual(node.items.properties.flag, { const: true });
    });
    it('exports contains as contains', () => {
        const node = ifNode('contains').properties.quantification;
        assert.deepEqual(node.contains.properties.flag, { const: true });
    });
    for (const comparator of ['equals', 'contains']) {
        it(`reads ${comparator} back`, () => {
            const document = SchemaHelper.buildDocument(baseSchema(), fields, [condition(comparator)]);
            const [parsed] = SchemaHelper.parseConditions(document, 'ctx:', fields, new Map());
            assert.equal(parsed.ifCondition.comparator, comparator);
            assert.deepEqual(parsed.ifCondition.fieldPath, ['quantification', 'flag']);
            assert.equal(parsed.ifCondition.fieldValue, true);
        });
    }
});
