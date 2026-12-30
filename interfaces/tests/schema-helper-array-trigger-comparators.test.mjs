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

describe('SchemaHelper.getConditionPathArrays with a hop whose fields are missing', () => {
    const bare = field('holder', { isRef: true, type: '#H' });
    const deep = field('list', { isRef: true, isArray: true, type: '#L', fields: [flag] });

    it('counts a hop that cannot be resolved as repeatable', () => {
        assert.deepEqual(SchemaHelper.getConditionPathArrays([], ['holder', 'list', 'flag']), [['holder']]);
    });
    it('looks the fields of a bare reference up through the resolver', () => {
        const resolve = (hop) => (hop.name === 'holder' ? [deep] : undefined);
        assert.deepEqual(SchemaHelper.getConditionPathArrays([bare], ['holder', 'list', 'flag'], resolve), [['holder', 'list']]);
    });
    it('finds no array behind a plain reference that resolves', () => {
        const plain = field('holder', { isRef: true, type: '#H', fields: [flag] });
        assert.deepEqual(SchemaHelper.getConditionPathArrays([plain], ['holder', 'flag']), []);
    });
});

describe('SchemaHelper.evaluateIfCondition each over a list inside repeatable entries', () => {
    const tags = field('tags', { isArray: true });
    const predicate = (comparator) => ({ field: tags, fieldValue: 'a', fieldPath: ['rows', 'tags'], comparator });
    const rowsOf = (...lists) => ({ rows: lists.map((list) => ({ tags: list })) });

    it('ignores an entry that holds no values, as the exported schema does', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('equals'), rowsOf(['a'], [])), true);
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('equals'), rowsOf([])), true);
    });
    it('needs at least one entry', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('equals'), { rows: [] }), false);
    });
    it('still fails when a value differs', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(predicate('equals'), rowsOf(['a'], ['b'])), false);
    });
    it('exports no minItems on the list under a repeatable entry, and keeps it on a flat list', () => {
        const rows = field('rows', { isRef: true, isArray: true, type: '#R', fields: [tags] });
        const build = (fields, path) => SchemaHelper.buildDocument(baseSchema(), fields, [{
            ifCondition: { field: tags, fieldValue: 'a', fieldPath: path, comparator: 'equals' },
            thenFields: [field('revealed')], elseFields: [], thenTargets: [], elseTargets: [],
        }]).allOf?.[0]?.if;
        const nested = build([rows, target], ['rows', 'tags']);
        assert.deepEqual(nested.properties.rows.items.properties.tags, { items: { const: 'a' } });
        const flat = build([tags], undefined);
        assert.equal(flat.properties.tags.minItems, 1);
    });
});

describe('SchemaHelper.describeIfCondition through repeatable fields', () => {
    it('names an each condition', () => {
        const node = { properties: { quantification: { items: { properties: { flag: { const: true } }, required: ['flag'] }, minItems: 1 } } };
        assert.equal(SchemaHelper.describeIfCondition(node), "each entry of quantification: flag = 'true'");
    });
    it('names a contains condition', () => {
        const node = { properties: { quantification: { contains: { properties: { flag: { const: true } }, required: ['flag'] } } } };
        assert.equal(SchemaHelper.describeIfCondition(node), "some entry of quantification: flag = 'true'");
    });
    it('names a nested repeatable path', () => {
        const node = { properties: { outer: { items: { properties: { inner: { properties: { flag: { const: 'x' } } } } } } } };
        assert.equal(SchemaHelper.describeIfCondition(node), "each entry of outer: flag = 'x'");
    });
});

describe('each through two repeatable levels with an empty inner list', () => {
    const x = field('x');
    const mid = field('mid', { isRef: true, isArray: true, type: '#M', fields: [x] });
    const outerList = field('outerList', { isRef: true, isArray: true, type: '#OL', fields: [mid] });
    const p = (comparator) => ({ field: x, fieldValue: 'a', fieldPath: ['outerList', 'mid', 'x'], comparator });
    const doc = (...mids) => ({ outerList: mids.map((list) => ({ mid: list.map((v) => ({ x: v })) })) });

    it('fails each when one outer entry has an empty inner list', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(p('equals'), doc([], ['a'])), false);
    });
    it('fails each when every inner list is empty', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(p('equals'), doc([], [])), false);
    });
    it('passes each when every inner list holds only matching values', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(p('equals'), doc(['a'], ['a', 'a'])), true);
    });
    it('still lets contains match past an empty inner list', () => {
        assert.equal(SchemaHelper.evaluateIfCondition(p('contains'), doc([], ['a'])), true);
    });
    it('exports minItems on every repeatable hop, as the evaluator requires an entry on each', () => {
        const target = field('target');
        const document = SchemaHelper.buildDocument(baseSchema(), [outerList, target], [{
            ifCondition: p('equals'),
            thenFields: [], elseFields: [],
            thenTargets: [{ field: target, fieldPath: ['outerList', 'target'] }], elseTargets: [],
        }]);
        const outerNode = document.allOf[0].if.properties.outerList;
        assert.equal(outerNode.minItems, 1);
        assert.equal(outerNode.items.properties.mid.minItems, 1);
    });
});

describe('SchemaHelper.resetStaleComparators', () => {
    const list = (name, fields) => field(name, { isRef: true, isArray: true, type: `#${name}`, fields });
    const single = (name, fields) => field(name, { isRef: true, type: `#${name}`, fields });
    const answer = field('answer');
    const tags = field('tags', { isArray: true });
    const value = field('value');
    const link = (on, target) => ({ on: on.split('.'), field: target.split('.'), kind: 'array' });
    const row = (path, leaf, comparator) => ({
        field: leaf, fieldValue: 'Yes', fieldPath: path.split('.'), ...(comparator ? { comparator } : {}),
    });
    const lists = () => [list('groups', [answer]), list('answers', [answer, tags]), list('params', [value]), list('other', [answer])];
    const links = [link('groups', 'answers'), link('groups', 'params')];
    const run = (ifCondition, over = {}, resolve) => {
        const target = over.target ?? 'params.value';
        const targets = target ? [{ field: value, fieldPath: target.split('.') }] : [];
        const schema = {
            fields: over.fields ?? lists(), arrayDependencies: over.links ?? links,
            conditions: [{
                ifCondition, thenFields: [], elseFields: [],
                thenTargets: over.inElse ? [] : targets, elseTargets: over.inElse ? targets : [],
            }],
        };
        SchemaHelper.resetStaleComparators(schema, resolve);
        return SchemaHelper.getConditionTriggerPredicates(ifCondition).map((predicate) => predicate.comparator);
    };
    const cleaned = [undefined];

    for (const comparator of ['contains', 'equals']) {
        it(`drops ${comparator} when a link ties the trigger list to the target list`, () => {
            assert.deepEqual(run(row('answers.answer', answer, comparator)), cleaned);
            assert.deepEqual(run(row('answers.answer', answer, comparator), { inElse: true }), cleaned);
        });
        it(`keeps ${comparator} without a link, with an unlinked target or without cross targets`, () => {
            const kept = [comparator];
            assert.deepEqual(run(row('answers.answer', answer, comparator), { links: [] }), kept);
            assert.deepEqual(run(row('answers.answer', answer, comparator), { target: 'other.answer' }), kept);
            assert.deepEqual(run(row('answers.answer', answer, comparator), { target: '' }), kept);
        });
        it(`drops ${comparator} on a plain field that no list holds`, () => {
            assert.deepEqual(run({ field: answer, fieldValue: 'Yes', comparator }, { fields: [answer] }), cleaned);
        });
    }
    it('drops the comparator from a list that is the source of the link', () => {
        assert.deepEqual(run(row('groups.answer', answer, 'contains')), cleaned);
    });
    it('follows a chain of links', () => {
        const chain = [link('groups', 'answers'), link('answers', 'params')];
        assert.deepEqual(run(row('groups.answer', answer, 'contains'), { links: chain }), cleaned);
    });
    it('decides every row of an AND or OR on its own', () => {
        for (const operator of ['AND', 'OR']) {
            const rows = [row('answers.answer', answer, 'contains'), row('other.answer', answer, 'contains')];
            assert.deepEqual(run({ [operator]: rows }), [undefined, 'contains']);
        }
    });
    it('drops contains from a field with several answers inside a linked list', () => {
        assert.deepEqual(run(row('answers.tags', tags, 'contains')), cleaned);
    });
    it('keeps contains and drops each on a field with several answers outside lists', () => {
        const several = (comparator) => ({ field: tags, fieldValue: 'Yes', comparator });
        assert.deepEqual(run(several('contains'), { fields: [tags] }), ['contains']);
        assert.deepEqual(run(several('equals'), { fields: [tags] }), cleaned);
    });
    it('uses only the links of the schema itself', () => {
        const box = { ...single('box', lists()), arrayDependencies: links };
        const over = { fields: [box], links: [], target: 'box.params.value' };
        assert.deepEqual(run(row('box.answers.answer', answer, 'contains'), over), ['contains']);
    });
    it('reads the fields of a reference through the resolver', () => {
        const box = single('box', []);
        const over = { fields: [box], links: [link('box.answers', 'box.params')], target: 'box.params.value' };
        const resolve = (hop) => hop.type === '#box' ? lists() : undefined;
        assert.deepEqual(run(row('box.answers.answer', answer, 'contains'), over, resolve), cleaned);
    });
    it('skips a broken link and still uses the correct ones', () => {
        const broken = [null, 'groups', ...['groups', 5, true, { 0: 'groups' }].flatMap((value) => [
            { ...links[0], on: value }, { ...links[0], field: value }
        ])];
        for (const item of broken) {
            assert.deepEqual(run(row('answers.answer', answer, 'contains'), { links: [item, links[1]] }), ['contains']);
            assert.deepEqual(run(row('answers.answer', answer, 'contains'), { links: [item, ...links] }), cleaned);
        }
    });
    it('changes nothing when there is no comparator or no condition', () => {
        assert.deepEqual(run(row('answers.answer', answer)), [undefined]);
        for (const conditions of [undefined, [], [{ ifCondition: null }]]) {
            const schema = { fields: [], conditions };
            SchemaHelper.resetStaleComparators(schema);
            assert.deepEqual(schema, { fields: [], conditions });
        }
    });
});
