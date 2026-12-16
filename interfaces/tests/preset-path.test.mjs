import assert from 'node:assert/strict';
import { PresetPath } from '../dist/helpers/preset-path.js';

// Target schema fields: dataAndParameters[] { location, values[] { v } }, owner { name }
const targetFields = [
    { name: 'dataAndParameters', isRef: true, isArray: true, fields: [
        { name: 'location', isRef: false, isArray: false },
        { name: 'values', isRef: true, isArray: true, fields: [{ name: 'v', isRef: false, isArray: false }] },
    ] },
    { name: 'owner', isRef: true, isArray: false, fields: [{ name: 'name', isRef: false, isArray: false }] },
    { name: 'tags', isRef: false, isArray: true },
];

const source = {
    projectLocations: [
        { location: 'A', measurements: [{ s: 'a1' }, { s: 'a2' }] },
        { location: 'B', measurements: [{ s: 'b1' }] },
    ],
    company: { name: 'ACME', address: { city: 'Rome' } },
};

describe('PresetPath', () => {
    it('detects nested mappings; plain names stay on the old path', () => {
        assert.equal(PresetPath.isNested({ name: 'a', value: 'b' }), false);
        assert.equal(PresetPath.isNested({ name: 'a', value: 'b.c' }), true);
        assert.equal(PresetPath.isNested({ name: 'a.b', value: 'c' }), true);
        assert.equal(PresetPath.root('a.b.c'), 'a');
    });

    it('reads nested objects', () => {
        assert.equal(PresetPath.read(source, 'company.address.city'), 'Rome');
        assert.equal(PresetPath.read(source, 'company.missing.city'), undefined);
        assert.equal(PresetPath.read(null, 'a.b'), undefined);
    });

    it('reads through arrays, one nesting level per array', () => {
        assert.deepEqual(PresetPath.read(source, 'projectLocations.location'), ['A', 'B']);
        assert.deepEqual(PresetPath.read(source, 'projectLocations.measurements.s'), [['a1', 'a2'], ['b1']]);
    });

    it('flattens a deeper source to a shallower target ([][].s to [].s)', () => {
        const m = { name: 'tags', value: 'projectLocations.measurements.s', nameLevel: 1, valueLevel: 2 };
        assert.deepEqual(PresetPath.sourceValue(source, m), ['a1', 'a2', 'b1']);
        // equal levels keep the shape, missing levels never flatten
        assert.deepEqual(
            PresetPath.sourceValue(source, { name: 'x.y', value: 'projectLocations.measurements.s', nameLevel: 2, valueLevel: 2 }),
            [['a1', 'a2'], ['b1']]
        );
        assert.deepEqual(
            PresetPath.sourceValue(source, { name: 'x.y', value: 'projectLocations.measurements.s' }),
            [['a1', 'a2'], ['b1']]
        );
    });

    it('rejects a source with fewer arrays than the target', () => {
        assert.equal(PresetPath.isCompatible({ name: 'a.b', value: 'c.d', nameLevel: 1, valueLevel: 0 }), false);
        assert.equal(PresetPath.isCompatible({ name: 'a.b', value: 'c.d', nameLevel: 1, valueLevel: 2 }), true);
        assert.equal(PresetPath.isCompatible({ name: 'a.b', value: 'c.d' }), true);
    });

    it('rejects an array source for a target without arrays', () => {
        assert.equal(PresetPath.isCompatible({ name: 'a.b', value: 'c.d', nameLevel: 0, valueLevel: 1 }), false);
        assert.equal(PresetPath.isCompatible({ name: 'a.b', value: 'c.d', nameLevel: 0, valueLevel: 0 }), true);
    });

    it('writes into array entries by index, creating them from the value', () => {
        const doc = {};
        const m = { name: 'dataAndParameters.location', value: 'projectLocations.location', nameLevel: 1, valueLevel: 1 };
        assert.equal(PresetPath.write(doc, targetFields, m.name, PresetPath.sourceValue(source, m)), true);
        assert.deepEqual(doc, { dataAndParameters: [{ location: 'A' }, { location: 'B' }] });
    });

    it('writes nested arrays and merges several mappings into the same entries', () => {
        const doc = {};
        PresetPath.write(doc, targetFields, 'dataAndParameters.location', ['A', 'B']);
        PresetPath.write(doc, targetFields, 'dataAndParameters.values.v', [['a1', 'a2'], ['b1']]);
        assert.deepEqual(doc, {
            dataAndParameters: [
                { location: 'A', values: [{ v: 'a1' }, { v: 'a2' }] },
                { location: 'B', values: [{ v: 'b1' }] },
            ],
        });
    });

    it('writes nested objects and rejects paths that do not fit the schema', () => {
        const doc = {};
        assert.equal(PresetPath.write(doc, targetFields, 'owner.name', 'ACME'), true);
        assert.deepEqual(doc, { owner: { name: 'ACME' } });
        assert.equal(PresetPath.write({}, targetFields, 'tags.x', 1), false);
        assert.equal(PresetPath.write({}, targetFields, 'unknown.x', 1), false);
        assert.equal(PresetPath.write({}, targetFields, 'dataAndParameters.location', 'not-an-array'), false);
    });

    it('readonly round trip: what the form fills reads back equal to the source', () => {
        const m = { name: 'dataAndParameters.location', value: 'projectLocations.location', nameLevel: 1, valueLevel: 1, readonly: true };
        const filled = {};
        PresetPath.write(filled, targetFields, m.name, PresetPath.sourceValue(source, m));
        assert.deepEqual(PresetPath.read(filled, m.name), PresetPath.sourceValue(source, m));
        // an entry added or removed by the user no longer matches
        const tampered = { dataAndParameters: [{ location: 'A' }] };
        assert.notDeepEqual(PresetPath.read(tampered, m.name), PresetPath.sourceValue(source, m));
    });
});

describe('PresetPath.withoutSystemKeys', () => {
    const field = {
        name: 'projectLocations', isRef: true, isArray: true, context: { type: 'Loc' },
        fields: [{ name: 'location', isRef: false }, { name: 'area', isRef: true, context: { type: 'Area' }, fields: [{ name: 'size', isRef: false }] }],
    };

    it('makes a stamped submitted document equal to the stored preset', () => {
        const submitted = [{ location: 'A', type: 'NewLoc', '@context': ['ctx:new'], area: { size: 1, type: 'NewArea', '@context': ['x'] } }];
        const preset = [{ location: 'A', type: 'OldLoc', area: { size: 1, type: 'OldArea' } }];
        assert.deepEqual(PresetPath.withoutSystemKeys(submitted, field), PresetPath.withoutSystemKeys(preset, field));
    });

    it('still detects a changed data value', () => {
        const submitted = [{ location: 'B', type: 'NewLoc', '@context': ['ctx:new'] }];
        const preset = [{ location: 'A', type: 'OldLoc' }];
        assert.notDeepEqual(PresetPath.withoutSystemKeys(submitted, field), PresetPath.withoutSystemKeys(preset, field));
    });

    it('keeps a type the sub-schema declares as its own field, and GeoJSON type', () => {
        const own = { name: 'x', isRef: true, fields: [{ name: 'type', isRef: false }] };
        assert.deepEqual(PresetPath.withoutSystemKeys({ type: 'k', '@context': ['c'] }, own), { type: 'k' });
        const geo = { name: 'g', isRef: true, context: { type: 'GeoJSON' }, fields: [] };
        assert.deepEqual(PresetPath.withoutSystemKeys({ type: 'Point', '@context': 'c' }, geo), { type: 'Point' });
    });

    it('leaves primitives and unknown fields untouched', () => {
        assert.equal(PresetPath.withoutSystemKeys('a', { name: 'a', isRef: false }), 'a');
        assert.deepEqual(PresetPath.withoutSystemKeys({ a: 1 }, null), { a: 1 });
    });

    it('finds a field by dotted path', () => {
        assert.equal(PresetPath.findField([field], 'projectLocations.area.size').name, 'size');
        assert.equal(PresetPath.findField([field], 'projectLocations.nope'), null);
    });
});

describe('PresetPath type compatibility', () => {
    const f = (over) => ({ name: 'x', type: 'string', isRef: false, ...over });
    const ok = (to, from) => PresetPath.isTypeCompatible(to, from);

    it('names the kind of a field', () => {
        assert.equal(PresetPath.fieldKind(f({})), 'string');
        assert.equal(PresetPath.fieldKind(f({ type: 'integer' })), 'integer');
        assert.equal(PresetPath.fieldKind(f({ isRef: true, type: '#Loc&1' })), 'object');
        assert.equal(PresetPath.fieldKind(f({ isRef: true, type: '#GeoJSON' })), 'geojson');
        assert.equal(PresetPath.fieldKind(f({ customType: 'enum' })), 'enum');
        assert.equal(PresetPath.fieldKind(f({ enum: ['a'] })), 'enum');
        assert.equal(PresetPath.fieldKind(f({ customType: 'file' })), 'file');
        assert.equal(PresetPath.fieldKind(null), '');
    });

    it('same kind fits, an integer fits a number, plain values fit a string', () => {
        assert.equal(ok(f({}), f({})), true);
        assert.equal(ok(f({ type: 'number' }), f({ type: 'integer' })), true);
        assert.equal(ok(f({}), f({ type: 'integer' })), true);
        assert.equal(ok(f({}), f({ type: 'boolean' })), true);
        assert.equal(ok(f({}), f({ customType: 'enum' })), true);
        assert.equal(ok(f({ isRef: true, type: '#A&1' }), f({ isRef: true, type: '#B&1' })), true);
    });

    it('flags objects, GeoJSON and unrelated types', () => {
        assert.equal(ok(f({ isRef: true, type: '#A&1' }), f({})), false);
        assert.equal(ok(f({}), f({ isRef: true, type: '#A&1' })), false);
        assert.equal(ok(f({}), f({ isRef: true, type: '#GeoJSON' })), false);
        assert.equal(ok(f({ type: 'integer' }), f({})), false);
        assert.equal(ok(f({ type: 'integer' }), f({ type: 'number' })), false);
        assert.equal(ok(f({ type: 'boolean' }), f({})), false);
        assert.equal(ok(f({ customType: 'file' }), f({})), false);
    });

    it('does not flag when a field is unknown', () => {
        assert.equal(ok(null, f({})), true);
        assert.equal(ok(f({}), undefined), true);
    });
});

describe('PresetPath.fill', () => {
    const user = { username: 'alice', hederaAccountId: '0.0.7' };
    const f = (name, over = {}) => ({ name, isRef: false, isArray: false, fields: null, ...over });
    const fields = [
        f('title'),
        f('locs', { isRef: true, isArray: true, fields: [f('name')] }),
    ];

    it('copies plain mappings and the user values as before', () => {
        const json = PresetPath.fill({ a: 'x' }, [
            { name: 'title', value: 'a' },
            { name: 'owner', value: 'username' },
            { name: 'acc', value: 'hederaAccountId' },
        ], fields, user);
        assert.deepEqual(json, { title: 'x', owner: 'alice', acc: '0.0.7' });
    });

    it('fills nested array targets from the preset document', () => {
        const json = PresetPath.fill({ places: [{ t: 'A' }, { t: 'B' }] }, [
            { name: 'locs.name', value: 'places.t', nameLevel: 1, valueLevel: 1 },
        ], fields, user);
        assert.deepEqual(json, { locs: [{ name: 'A' }, { name: 'B' }] });
    });

    it('skips an incompatible mapping', () => {
        const json = PresetPath.fill({ places: [{ t: 'A' }] }, [
            { name: 'locs.name', value: 'places.t', nameLevel: 0, valueLevel: 1 },
        ], fields, user);
        assert.deepEqual(json, {});
    });

    it('a plain mapping into a root does not wipe a nested mapping written before it', () => {
        const source = { places: [{ t: 'A' }], whole: [{ name: 'old' }] };
        const nestedFirst = [
            { name: 'locs.name', value: 'places.t', nameLevel: 1, valueLevel: 1 },
            { name: 'locs', value: 'whole' },
        ];
        const plainFirst = [...nestedFirst].reverse();
        const expected = { locs: [{ name: 'A' }] };
        assert.deepEqual(PresetPath.fill(source, nestedFirst, fields, user), expected);
        assert.deepEqual(PresetPath.fill(source, plainFirst, fields, user), expected);
    });

    describe('an object the source has no value for', () => {
        const sub = (name) => f(name, { isRef: true, fields: [f('dataParameter'), f('dataUnit')] });
        const target = [
            f('rows', {
                isRef: true, isArray: true,
                fields: [f('name'), f('parameters', { isRef: true, fields: [sub('oy'), sub('fy'), sub('ox')] })],
            }),
        ];
        const maps = (...objects) => [
            { name: 'rows.name', value: 'rows.name', nameLevel: 1, valueLevel: 1 },
            ...objects.flatMap((o) => ['dataParameter', 'dataUnit'].map((k) => ({
                name: `rows.parameters.${o}.${k}`, value: `rows.parameters.${o}.${k}`, nameLevel: 1, valueLevel: 1,
            }))),
        ];
        const row = (name, parameters) => ({ name, parameters });
        const oy = { dataParameter: 'p', dataUnit: 'u' };

        it('is not created, so the form does not show it', () => {
            const source = { rows: [row('A', { oy, ox: oy }), row('B', { oy, ox: oy })] };
            const json = PresetPath.fill(source, maps('oy', 'fy', 'ox'), target, user);
            assert.deepEqual(json, {
                rows: [
                    { name: 'A', parameters: { oy, ox: oy } },
                    { name: 'B', parameters: { oy, ox: oy } },
                ],
            });
            assert.equal('fy' in json.rows[0].parameters, false);
        });

        it('is created for the entries that have it and skipped for the others', () => {
            const source = { rows: [row('A', { oy }), row('B', { fy: oy })] };
            const json = PresetPath.fill(source, maps('oy', 'fy'), target, user);
            assert.deepEqual(json, {
                rows: [
                    { name: 'A', parameters: { oy } },
                    { name: 'B', parameters: { fy: oy } },
                ],
            });
        });

        it('keeps the array entries even when none of their objects is filled', () => {
            const json = PresetPath.fill({ rows: [row('A', {}), row('B', {})] }, maps('oy'), target, user);
            assert.deepEqual(json, { rows: [{ name: 'A' }, { name: 'B' }] });
        });

        it('keeps an object written by an earlier mapping', () => {
            const source = { rows: [row('A', { oy: { dataParameter: 'p' } })] };
            const json = PresetPath.fill(source, maps('oy'), target, user);
            assert.deepEqual(json, { rows: [{ name: 'A', parameters: { oy: { dataParameter: 'p' } } }] });
        });
    });

    it('throws for a missing source, so the caller keeps its old catch', () => {
        assert.throws(() => PresetPath.fill(undefined, [{ name: 'a', value: 'b' }], fields, user));
    });
});


describe('PresetPath conditions', () => {
    const cond = (over = {}) => ({ source: 'q.flag', target: 'rows.fy', value: 'true', ...over });

    it('splits entry indexes from a path', () => {
        assert.deepEqual(PresetPath.splitIndexes('rows.0.parameters.fy'), { name: 'rows.parameters.fy', indexes: [0] });
        assert.deepEqual(PresetPath.splitIndexes('a.1.b.2.c'), { name: 'a.b.c', indexes: [1, 2] });
        assert.deepEqual(PresetPath.splitIndexes('plain'), { name: 'plain', indexes: [] });
    });

    it('matches loosely and never on an empty value', () => {
        assert.equal(PresetPath.conditionMatches(cond(), true), true);
        assert.equal(PresetPath.conditionMatches(cond(), 'true'), true);
        assert.equal(PresetPath.conditionMatches(cond(), false), false);
        assert.equal(PresetPath.conditionMatches(cond(), undefined), false);
        assert.equal(PresetPath.conditionMatches(cond(), null), false);
    });

    it('compares to an empty string like a schema condition: only a present empty field matches', () => {
        const empty = cond({ value: '' });
        assert.equal(PresetPath.conditionMatches(empty, ''), true);
        assert.equal(PresetPath.conditionMatches(empty, undefined), false);
        assert.equal(PresetPath.conditionMatches(empty, null), false);
        assert.equal(PresetPath.conditionMatches(empty, 'true'), false);
        assert.equal(PresetPath.conditionMatches(cond(), ''), false);
    });

    it('numbers are compared as numbers, like in schema conditions', () => {
        assert.equal(PresetPath.conditionMatches(cond({ value: '5' }), 5), true);
        assert.equal(PresetPath.conditionMatches(cond({ value: 5 }), '5.0'), true);
        assert.equal(PresetPath.conditionMatches(cond({ value: '0' }), ''), false);
    });

    it('arrays: equals means each entry, contains means some entry', () => {
        assert.equal(PresetPath.conditionMatches(cond(), [true, true]), true);
        assert.equal(PresetPath.conditionMatches(cond(), [true, false]), false);
        assert.equal(PresetPath.conditionMatches(cond(), []), false);
        assert.equal(PresetPath.conditionMatches(cond({ comparator: 'contains' }), [false, true]), true);
    });

    it('a source outside arrays governs every entry of the target', () => {
        const on = { q: { flag: true } };
        const off = { q: { flag: false } };
        assert.equal(PresetPath.hiddenBy(on, [cond()], 'rows.0.fy'), null);
        assert.equal(PresetPath.hiddenBy(on, [cond()], 'rows.5.fy'), null);
        assert.notEqual(PresetPath.hiddenBy(off, [cond()], 'rows.0.fy'), null);
        assert.notEqual(PresetPath.hiddenBy({}, [cond()], 'rows.0.fy'), null);
    });

    it('a source in more lists than the target hides the field when no nested entry matches', () => {
        const c = cond({ source: 'a.b.flag', target: 'fy' });
        const none = { a: [{ b: [{ flag: false }, { flag: false }] }] };
        const some = { a: [{ b: [{ flag: false }, { flag: true }] }] };
        assert.notEqual(PresetPath.hiddenBy(none, [c], 'fy'), null);
        assert.equal(PresetPath.hiddenBy(some, [c], 'fy'), null);
    });

    it('a source inside an array governs the entry with the same index', () => {
        const c = cond({ source: 'rows.flag' });
        const source = { rows: [{ flag: true }, { flag: false }, {}] };
        assert.equal(PresetPath.hiddenBy(source, [c], 'rows.0.fy'), null);
        assert.equal(PresetPath.hiddenBy(source, [c], 'rows.1.fy'), c);
        assert.equal(PresetPath.hiddenBy(source, [c], 'rows.2.fy'), c);
        assert.equal(PresetPath.hiddenBy(source, [c], 'rows.9.fy'), c);
    });

    it('ignores a condition that lacks a field or a value, an empty string is a value', () => {
        const source = { q: { flag: false } };
        assert.equal(PresetPath.isCondition(cond()), true);
        assert.equal(PresetPath.isCondition(cond({ value: '' })), true);
        assert.equal(PresetPath.isCondition(cond({ value: false })), true);
        assert.equal(PresetPath.isCondition(cond({ value: undefined })), false);
        assert.equal(PresetPath.isCondition(cond({ value: null })), false);
        assert.equal(PresetPath.isCondition(cond({ source: '' })), false);
        assert.equal(PresetPath.isCondition(cond({ target: '' })), false);
        assert.notEqual(PresetPath.hiddenBy(source, [cond({ value: '' })], 'rows.0.fy'), null);
        assert.equal(PresetPath.hiddenBy(source, [cond({ value: undefined })], 'rows.0.fy'), null);
    });

    it('reads the array levels from the document', () => {
        const source = { quantification: [{ flag: true }, { flag: false }, { flag: true }] };
        const c = cond({ source: 'quantification.flag' });
        assert.equal(PresetPath.sourceDepth(source, 'quantification.flag'), 1);
        assert.deepEqual(PresetPath.conditionResult(source, c), [true, false, true]);
        assert.equal(PresetPath.hiddenBy(source, [c], 'rows.0.fy'), null);
        assert.equal(PresetPath.hiddenBy(source, [c], 'rows.1.fy'), c);
        // a single object governs every entry of the target
        const single = { q: { flag: true } };
        assert.equal(PresetPath.sourceDepth(single, 'q.flag'), 0);
        assert.equal(PresetPath.hiddenBy(single, [cond()], 'rows.3.fy'), null);
    });

    it('counts nested arrays and treats an array at the end as a list of values', () => {
        assert.equal(PresetPath.sourceDepth({ a: [{ b: [{ c: 1 }] }] }, 'a.b.c'), 2);
    });

    it('sourceDepth handles a very large array', () => {
        const big = Array.from({ length: 300000 }, () => ({ b: 1 }));
        assert.equal(PresetPath.sourceDepth({ a: big }, 'a.b'), 1);
        assert.equal(PresetPath.sourceDepth({ a: [] }, 'a.b'), 1);
        assert.equal(PresetPath.sourceDepth({ tags: ['x', 'y'] }, 'tags'), 0);
        assert.equal(PresetPath.sourceDepth({ a: { b: 1 } }, 'a.b'), 0);
        assert.equal(PresetPath.sourceDepth({}, 'a.b.c'), 0);
    });

    it('a hidden object hides the fields inside it', () => {
        const source = { q: { flag: false } };
        const c = cond();
        assert.equal(PresetPath.hiddenBy(source, [c], 'rows.0.fy.v'), c);
        assert.equal(PresetPath.hiddenBy(source, [c], 'rows.0.fyx'), null);
        assert.equal(PresetPath.hiddenBy({ q: { flag: true } }, [c], 'rows.0.fy.v'), null);
    });

    it('ignores other targets and every condition must hold', () => {
        const source = { q: { flag: true, other: false } };
        const a = cond();
        const b = cond({ source: 'q.other' });
        assert.equal(PresetPath.hiddenBy(source, [a], 'rows.0.title'), null);
        assert.equal(PresetPath.hiddenBy(source, [a, b], 'rows.0.fy'), b);
        assert.equal(PresetPath.hiddenBy(source, null, 'rows.0.fy'), null);
    });
});
