import assert from 'node:assert/strict';
import { SchemaHelper } from '../dist/helpers/schema-helper.js';
import {
    collectArrayDependencyFieldGroups,
    getArrayDependencyValueField,
    resolveArrayDependencyItemFields
} from '../dist/helpers/schema-array-link-fields.js';
import { coerceConditionValue } from '../dist/helpers/schema-field-value.js';

describe('shared schema reference facts', () => {
    it('reports missing IF predicates and targets without changing the parsed rule', () => {
        const child = { properties: { country: { type: 'string' } } };
        const document = {
            properties: { address: { $ref: '#Address' } },
            $defs: { '#Address': child },
            allOf: [{
                if: { properties: { address: { properties: { type: { const: 'Forest' } } } } },
                then: { properties: { address: { required: ['code'] } } },
                else: { properties: { address: { properties: { country: false } } } }
            }]
        };
        const cache = new Map();
        const fields = SchemaHelper.parseFields(document, '', cache);
        const evidence = [];
        const parsed = SchemaHelper.parseConditions(document, '', fields, cache, null, evidence);

        assert.deepEqual(parsed, SchemaHelper.parseConditions(document, '', fields, cache));
        assert.deepEqual(evidence[0].references.map(ref => [
            ref.branch, ref.path, ref.field?.name, ref.required
        ]), [
            ['if', ['address', 'type'], undefined, undefined],
            ['then', ['address', 'code'], undefined, true],
            ['else', ['address', 'country'], 'country', false]
        ]);
    });

    it('retains picker order and distinguishes list and mapping path states', () => {
        const code = { name: 'code' };
        const rows = { name: 'rows', type: '#Row', isRef: true, isArray: true, fields: [code] };
        const group = { name: 'group', type: '#Group', isRef: true, fields: [rows] };
        const resolve = () => undefined;

        assert.deepEqual(collectArrayDependencyFieldGroups([group, rows], resolve, field => field.name, [], 'Root'), [
            { label: 'Root', items: [{ pathStr: 'rows', label: 'rows' }] },
            { label: 'Root > group', items: [{ pathStr: 'group.rows', label: 'rows' }] }
        ]);
        assert.equal(resolveArrayDependencyItemFields([group], ['group'], resolve).state, 'terminal-single');
        assert.equal(resolveArrayDependencyItemFields([{ ...group, isArray: true }], ['group', 'rows'], resolve).state, 'through-list');
        assert.equal(resolveArrayDependencyItemFields([group], ['group', 'missing'], resolve).state, 'missing');
        assert.equal(getArrayDependencyValueField([code], ['code']).state, 'ok');
        assert.equal(getArrayDependencyValueField([{ ...code, isRef: true }], ['code']).state, 'changed');
    });

    it('distinguishes a scalar hop from an unloaded child definition', () => {
        const path = ['address', 'plots'];
        const resolve = () => undefined;
        const address = { name: 'address', type: 'string' };
        const child = { ...address, type: '#Address', isRef: true };

        assert.equal(resolveArrayDependencyItemFields([address], path, resolve).state, 'missing');
        assert.equal(resolveArrayDependencyItemFields([child], path, resolve).state, 'unresolved');
        assert.equal(resolveArrayDependencyItemFields([address], ['address'], resolve).state, 'terminal-single');
    });

    it('keeps the credential condition conversion and comparator labels', () => {
        assert.equal(coerceConditionValue('12', 'number'), 12);
        assert.equal(coerceConditionValue('true', 'boolean'), true);
        assert.equal(coerceConditionValue('Forest', 'number'), 'Forest');
        assert.equal(SchemaHelper.describeIfCondition({ properties: { code: { contains: { const: 'Forest' } } } }),
            "code contains 'Forest'");
    });

    it('uses the legacy cross-schema Read-only conflict without mutating the document', () => {
        const rows = { type: 'array', items: { $ref: '#Row' } };
        const link = { kind: 'array', on: ['from'], field: ['to'], valueMappings: [{ source: ['code'], target: ['code'] }] };
        const document = {
            $comment: JSON.stringify({ arrayDependencies: [link] }),
            properties: { from: rows, to: rows },
            $defs: { '#Row': { properties: {
                code: { type: 'string', default: 'Forest', $comment: '{"defaultReadOnly":true}' }
            } } }
        };
        const before = structuredClone(document);
        assert.deepEqual(SchemaHelper.readOnlyDefaultLinkConflicts(document), [{ scope: [], link, path: ['to', 'code'] }]);
        assert.deepEqual(document, before);
        assert.throws(() => SchemaHelper.validateReadOnlyDefaults({ document }), /Field "to.code".*Repeatable Link/);
    });
});
