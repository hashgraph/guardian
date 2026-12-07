import assert from 'node:assert/strict';
import { createSchemaReferenceValidator, schemaFieldDefinitionsChanged, validateChildReferences } from '../dist/helpers/schema-reference-validator.js';
import { Schema } from '../dist/models/schema.js';

const text = { type: 'string' };
const empty = { type: 'object', properties: {} };
const ref = $ref => ({ $ref });
const list = items => ({ type: 'array', items });
const doc = (properties, required = [], extra = {}) => ({ type: 'object', properties, required, ...extra });
const predicate = (keys, node) => keys.reduceRight((child, key) =>
    ({ properties: { [key]: child }, required: [key] }), node);
const rootTrigger = predicate(['choice'], { const: 'Forest' });
const childTrigger = predicate(['address', 'code'], { const: 'Forest' });
const requiredCountry = { properties: { address: { required: ['country'] } } };
const hideCountry = { properties: { address: { properties: { country: false } } } };
const localTarget = { properties: { taxNumber: text } };
const child = doc({ code: text, country: text }, ['country']);
const parent = (rule, address = child, definitions = {}) => ({
    name: 'Project',
    iri: '#project',
    document: doc({ address: ref('#address'), choice: text, taxNumber: text }, [], {
        $defs: { '#address': address, ...definitions }, allOf: rule ? [rule] : []
    })
});
const report = (schema, replacements = {}) => validateChildReferences(schema, iri => replacements[iri]);
const summary = findings => findings.map(({ level, reason, path }) => [level, reason, path.join('.')]);
const code = kind => doc({ code: kind, country: text }, ['country']);

describe('saved schema conditions', () => {
    for (const [name, action, props] of [
        ['deletes a required THEN field', 'then', { code: text }],
        ['renames a required THEN field', 'then', { code: text, state: text }],
        ['deletes a required ELSE field', 'else', { code: text }]
    ]) {
        it(name, () => assert.deepEqual(summary(report(parent({ if: rootTrigger, [action]: requiredCountry }),
            { '#address': doc(props) })), [['warning', 'missing-condition-target', 'address.country']]));
    }

    it('warns when the target becomes optional', () => {
        assert.deepEqual(summary(report(parent({ if: rootTrigger, then: requiredCountry }),
            { '#address': doc({ code: text, country: text }) })), [['warning', 'changed-condition-rule', 'address.country']]);
    });

    it('warns when a target becomes a field the editor does not offer as a target', () => {
        assert.deepEqual(report(parent({ if: rootTrigger, then: requiredCountry })), []);
        const address = doc({ code: text, country: ref('#empty') }, ['country'], { $defs: { '#empty': empty } });
        assert.deepEqual(summary(report(parent({ if: rootTrigger, then: requiredCountry }), { '#address': address })),
            [['warning', 'unusable-condition-field', 'address.country']]);
    });

    for (const order of [['first', 'second'], ['second', 'first']]) {
        it(`names the grandchild when a reused child holds the removed field, fields ${order.join(' then ')}`, () => {
            const leaf = doc({ code: text }, [], { title: 'Leaf' });
            const middle = doc({ nested: ref('#leaf') }, [], { title: 'Middle' });
            const reused = {
                name: 'Project', iri: '#project',
                document: doc(Object.fromEntries([...order.map(name => [name, ref('#middle')]), ['taxNumber', text]]), [], {
                    $defs: { '#middle': middle, '#leaf': leaf },
                    allOf: [{ if: predicate(['first', 'nested', 'code'], { const: 'Forest' }), then: localTarget }]
                })
            };
            assert.deepEqual(report(reused), []);
            const findings = report(reused, { '#leaf': doc({}, [], { title: 'Leaf' }) });
            assert.deepEqual(summary(findings), [['warning', 'missing-condition-predicate', 'first.nested.code']]);
            assert.ok(findings[0].relatedIris.includes('#leaf'));
            assert.match(findings[0].message, /in schema "Leaf"/);
        });
    }

    it('keeps a target that became a sub-schema quiet because the editor offers it as a target', () => {
        const address = doc({ code: text, country: ref('#name') }, ['country'], { $defs: { '#name': doc({ name: text }) } });
        assert.deepEqual(report(parent({ if: rootTrigger, then: requiredCountry }), { '#address': address }), []);
    });

    it('keeps an unchanged target quiet when its own child condition requires it', () => {
        const address = Schema.fromDocument(child);
        const mode = address.fields.find(field => field.name === 'code');
        const country = address.fields.find(field => field.name === 'country');
        address.update(address.fields, [{
            ifCondition: { field: mode, fieldValue: 'Forest' },
            thenFields: [country], elseFields: []
        }], true);
        const schema = parent({ if: childTrigger, then: requiredCountry, else: hideCountry }, address.document);

        assert.deepEqual(report(schema), []);
    });

    it('names the parent rule, the child schema and what to do in each message, each on its own line', () => {
        const titled = props => ({ ...doc(props), title: 'Address' });
        const message = (rule, address) => report(parent(rule), { '#address': address })[0].message;
        assert.equal(message({ if: rootTrigger, then: requiredCountry }, titled({ code: text })),
            'Schema "Project"\nCondition "choice = \'Forest\'"\nThe condition requires "address → country", but this path does not resolve to a field in schema "Address".\nUpdate the condition or add the field.');
        assert.equal(message({ if: rootTrigger, then: requiredCountry }, titled({ code: text, country: text })),
            'Schema "Project"\nCondition "choice = \'Forest\'"\nThe condition requires "address → country", but this field is optional in schema "Address".\nCheck the condition in schema "Project" and save it again.');
        assert.equal(message({ if: rootTrigger, else: hideCountry }, titled({ code: text })),
            'Schema "Project"\nCondition "choice = \'Forest\'"\nThe condition shows or hides "address → country", but this path does not resolve to a field in schema "Address".\nUpdate the condition or add the field.');
    });

    it('keeps special characters of schema names in messages as they are', () => {
        const address = { ...doc({ code: text }), title: 'Address $& $1' };
        const [finding] = report({ ...parent({ if: rootTrigger, then: requiredCountry }), name: 'Project $&' }, { '#address': address });
        assert.match(finding.message, /^Schema "Project \$&"\n/);
        assert.match(finding.message, /in schema "Address \$& \$1"\./);
    });

    it('keeps literal braces and dollar signs in schema names in a list switch message', () => {
        const schema = { ...parent({ if: childTrigger, then: localTarget }), name: 'Project $1 {schema}' };
        const address = { ...code(list(text)), title: 'Address $& {parent}' };
        const [finding] = report(schema, { '#address': address });

        assert.equal(finding.message,
            'Schema "Project $1 {schema}"\nCondition "code = \'Forest\'"\nThe condition compares "address → code" as one value, but in schema "Address $& {parent}" this field holds a list.\nCheck the condition in schema "Project $1 {schema}" and save it again.');
    });

    it('keeps literal braces and dollar signs in a comparison value removed from the list of values', () => {
        const literal = '{parent} {schema} $& $1';
        const schema = parent({
            if: predicate(['address', 'code'], { const: literal }), then: localTarget
        }, code({ ...text, enum: [literal, 'Forest'] }));
        const [finding] = report(schema, { '#address': code({ ...text, enum: ['Forest'] }) });

        assert.equal(finding.reason, 'invalid-condition-value');
        assert.ok(finding.message.includes(`does not accept the value "${literal}"`), finding.message);
    });

    it('describes the missing comparison path when one OR predicate breaks', () => {
        const either = { anyOf: [predicate(['address', 'code'], { const: 'Forest' }), predicate(['choice'], { const: 'Yes' })] };
        const [finding] = report(parent({ if: either, then: localTarget }), { '#address': doc({ country: text }) });
        assert.equal(finding.reason, 'missing-condition-predicate');
        assert.match(finding.message, /this path does not resolve to a field/);
        assert.doesNotMatch(finding.message, /never match/);
    });

    it('warns when a hide-only target disappears', () => {
        assert.deepEqual(summary(report(parent({ if: rootTrigger, else: hideCountry }),
            { '#address': doc({ code: text }) })), [['warning', 'missing-condition-target', 'address.country']]);
    });

    it('warns when a predicate disappears but its target remains', () => {
        assert.deepEqual(summary(report(parent({ if: childTrigger, then: localTarget }),
            { '#address': doc({ country: text }) })), [['warning', 'missing-condition-predicate', 'address.code']]);
    });

    for (const [name, condition] of [
        ['single predicate', childTrigger],
        ['OR condition', { anyOf: [childTrigger, rootTrigger] }],
        ['AND condition', { allOf: [childTrigger, rootTrigger] }]
    ]) {
        it(`warns on both missing ends of a ${name}`, () => {
            assert.deepEqual(summary(report(parent({ if: condition, then: requiredCountry }),
                { '#address': empty })), [
                ['warning', 'missing-condition-predicate', 'address.code'],
                ['warning', 'missing-condition-target', 'address.country']
            ]);
        });
    }

    for (const [name, field] of [
        ['impossible number', { type: 'number' }],
        ['removed enum option', { type: 'string', enum: ['Water'] }],
        ['invalid date', { type: 'string', format: 'date' }]
    ]) {
        it(`warns for an ${name}`, () => assert.deepEqual(
            summary(report(parent({ if: childTrigger, then: localTarget }), { '#address': code(field) })),
            [['warning', 'invalid-condition-value', 'address.code']]
        ));
    }

    for (const [name, type, value] of [['number', 'number', '12'], ['Boolean', 'boolean', 'true']]) {
        it(`accepts a working ${name} literal stored as a string`, () => assert.deepEqual(
            report(parent({ if: predicate(['address', 'code'], { const: value }), then: localTarget }, code({ type }))), []
        ));
    }

    const country = (value, readOnly = true) => ({ ...text, default: value, ...(readOnly ? { $comment: '{"defaultReadOnly":true}' } : {}) });
    const countryIs = (node) => parent({ if: predicate(['address', 'code'], node), then: localTarget });

    it('warns when the compared field is locked to a different Read-only Default', () => {
        const findings = report(countryIs({ const: 'EE' }), { '#address': code(country('DE')) });
        assert.deepEqual(summary(findings), [['warning', 'invalid-condition-value', 'address.code']]);
        assert.match(findings[0].message,
            /\nThe condition compares "address → code" with "EE", but in schema "[^"]+" this field has the Read-only Default "DE"\.\nUpdate the condition or remove the Read-only Default\.$/);
    });

    for (const [name, field] of [
        ['the Read-only Default is the compared value', country('EE')],
        ['the field keeps an editable Default', country('DE', false)]
    ]) {
        it(`stays quiet when ${name}`, () => assert.deepEqual(
            report(countryIs({ const: 'EE' }), { '#address': code(field) }), []));
    }

    it('compares a locked number with the condition value the way Guardian compares conditions', () => {
        const lockedNumber = { type: 'number', default: 1, $comment: '{"defaultReadOnly":true}' };
        assert.deepEqual(report(countryIs({ const: '1' }), { '#address': code(lockedNumber) }), []);
    });

    it('compares a locked list with the list comparator', () => {
        const locked = { type: 'array', items: text, default: ['DE'], $comment: '{"defaultReadOnly":true}' };
        assert.deepEqual(summary(report(countryIs({ contains: { const: 'EE' } }), { '#address': code(locked) })),
            [['warning', 'invalid-condition-value', 'address.code']]);
        assert.deepEqual(report(countryIs({ contains: { const: 'DE' } }), { '#address': code(locked) }), []);
    });

    it('warns about a locked field two levels down', () => {
        const leaf = value => doc({ code: country(value) }, [], { title: 'Leaf' });
        const schema = {
            name: 'Project', iri: '#project',
            document: doc({ site: ref('#middle'), taxNumber: text }, [], {
                $defs: { '#middle': doc({ address: ref('#leaf') }, [], { title: 'Middle' }), '#leaf': leaf('EE') },
                allOf: [{ if: predicate(['site', 'address', 'code'], { const: 'EE' }), then: localTarget }]
            })
        };
        assert.deepEqual(report(schema), []);
        assert.deepEqual(summary(report(schema, { '#leaf': leaf('DE') })),
            [['warning', 'invalid-condition-value', 'site.address.code']]);
    });

    it('warns about a missing required target when the IF literal became invalid too', () => {
        assert.deepEqual(summary(report(parent({ if: childTrigger, then: requiredCountry }),
            { '#address': doc({ code: { type: 'string', format: 'date' } }) })), [
            ['warning', 'invalid-condition-value', 'address.code'],
            ['warning', 'missing-condition-target', 'address.country']
        ]);
    });

    it('names a compared field that switched between a single value and a list', () => {
        const schema = parent({ if: childTrigger, then: localTarget });
        assert.deepEqual(summary(report(schema, { '#address': code(list(text)) })),
            [['warning', 'changed-condition-rule', 'address.code']]);
        const stored = parent({ if: predicate(['address', 'code'], { contains: { const: 'Forest' } }), then: localTarget }, code(list(text)));
        assert.deepEqual(report(stored), []);
        assert.deepEqual(summary(report(stored, { '#address': code(text) })),
            [['warning', 'changed-condition-rule', 'address.code']]);
    });

    for (const [name, trigger] of [
        ['single comparison', childTrigger],
        ['OR condition', { anyOf: [childTrigger, rootTrigger] }]
    ]) {
        it(`reports both the list comparison and the removed target when a field in a ${name} becomes a list and the only required target is removed`, () => {
            const schema = parent({ if: trigger, then: requiredCountry, else: hideCountry });
            assert.deepEqual(summary(report(schema, { '#address': doc({ code: list(text) }) })), [
                ['warning', 'changed-condition-rule', 'address.code'],
                ['warning', 'missing-condition-target', 'address.country']
            ]);
            assert.deepEqual(summary(report(schema, { '#address': doc({ code: text }) })), [
                ['warning', 'missing-condition-target', 'address.country']
            ]);
        });
    }

    it('reports both the removed IF field and the target path that became a list', () => {
        const group = doc({ country: text }, ['country']);
        const then = { properties: { address: { properties: { reports: { required: ['country'] } } } } };
        const otherwise = { properties: { address: { properties: { reports: { properties: { country: false } } } } } };
        const schema = parent({ if: childTrigger, then, else: otherwise },
            doc({ code: text, reports: ref('#group') }), { '#group': group });
        assert.deepEqual(summary(report(schema, { '#address': doc({ reports: list(ref('#group')) }) })), [
            ['warning', 'missing-condition-predicate', 'address.code'],
            ['warning', 'changed-condition-rule', 'address.reports']
        ]);
        assert.deepEqual(summary(report(schema, { '#address': doc({ reports: ref('#group') }) })), [
            ['warning', 'missing-condition-predicate', 'address.code']
        ]);
    });

    it('keeps a compared hop that became a list quiet because Guardian writes the same condition', () => {
        const schema = parent({ if: predicate(['address', 'group', 'code'], { const: 'Forest' }), then: localTarget },
            doc({ group: ref('#group') }), { '#group': code(text) });
        assert.deepEqual(report(schema, { '#address': doc({ group: list(ref('#group')) }) }), []);
    });

    it('keeps a saved items wrapper as evidence and clears it after the rule is rebuilt', () => {
        const group = doc({ country: text }, ['country']);
        const then = { properties: { address: { properties: { reports: { items: { required: ['country'] } } } } } };
        const schema = parent({ if: rootTrigger, then }, doc({ reports: list(ref('#group')) }), { '#group': group });
        assert.deepEqual(report(schema), []);
        const after = doc({ reports: ref('#group') });
        const changed = summary(report(schema, { '#address': after }));
        assert.deepEqual(changed, [['warning', 'changed-condition-rule', 'address.reports']]);
        schema.document.$defs['#address'] = after;
        assert.deepEqual(summary(report(schema)), changed);
        const rebuilt = Schema.fromDocument(schema.document);
        rebuilt.update(rebuilt.fields, rebuilt.conditions, true);
        rebuilt.document.$defs = schema.document.$defs;
        assert.deepEqual(report(rebuilt), []);
    });

    it('warns about a target hop that became a list while the condition is written without the list wrapper', () => {
        const group = doc({ country: text }, ['country']);
        const then = { properties: { address: { properties: { reports: { required: ['country'] } } } } };
        const schema = parent({ if: rootTrigger, then }, doc({ reports: ref('#group') }), { '#group': group });
        const after = doc({ reports: list(ref('#group')) });
        const [finding] = report(schema, { '#address': after });
        assert.equal(finding.level, 'warning');
        assert.equal(finding.path.join('.'), 'address.reports');
        assert.match(finding.message, /The condition requires "address → reports → country", but "address → reports" in schema "address" holds a list and the condition is written for one value there\./);
        assert.ok(finding.relatedIris.includes('#address'));
        assert.deepEqual(report(schema, { '#address': doc({ reports: ref('#group') }) }), []);
        schema.document.$defs['#address'] = after;
        assert.deepEqual(summary(report(schema)), [['warning', 'changed-condition-rule', 'address.reports']]);
    });

    it('does not blame a list target that is still written for its rows when the IF path starts to cross a list', () => {
        const site = doc({ address: ref('#place'), reports: list(ref('#entry')) });
        const hide = { properties: { site: { properties: { reports: { items: { properties: { country: false } } } } } } };
        const schema = {
            name: 'Project', iri: '#project',
            document: doc({ site: ref('#site') }, [], {
                $defs: { '#site': site, '#place': doc({ mode: text }), '#entry': doc({ country: text }) },
                allOf: [{ if: predicate(['site', 'address', 'mode'], { const: 'Forest' }), else: hide }]
            })
        };
        assert.deepEqual(report(schema), []);
        const findings = report(schema, { '#site': doc({ address: list(ref('#place')), reports: list(ref('#entry')) }) });
        assert.deepEqual(summary(findings), [['warning', 'changed-condition-rule', 'site.reports.country']]);
        assert.doesNotMatch(findings[0].message, /written for one value/);
        assert.match(findings[0].message, /The stored condition differs from how Guardian writes it for "site → reports → country"/);
    });

    it('explains a stored list comparison or list wrapper on a field that now holds one value', () => {
        const listed = parent({ if: predicate(['address', 'code'], { contains: { const: 'Forest' } }), then: localTarget }, code(text));
        assert.match(report(listed)[0].message, /The condition compares "address → code" as a list, but in schema "address" this field holds one value\./);
        const wrapped = parent({ if: rootTrigger, then: { properties: { address: { properties: { reports: { items: { required: ['country'] } } } } } } },
            doc({ reports: ref('#group') }), { '#group': doc({ country: text }, ['country']) });
        assert.match(report(wrapped)[0].message, /"address → reports" in schema "address" holds one value and the condition is written for a list there\./);
    });

    it('leaves a presence-only target quiet when its own value becomes a list', () => {
        assert.deepEqual(report(parent({ if: rootTrigger, then: requiredCountry }),
            { '#address': doc({ country: list(text) }, ['country']) }), []);
    });

    it('keeps a condition reading through an existing list quiet without a change', () => {
        const schema = parent({ if: predicate(['address', 'group', 'code'], { const: 'Forest' }), then: requiredCountry },
            doc({ group: list(ref('#group')), country: text }, ['country']), { '#group': code(text) });
        assert.deepEqual(report(schema), []);
    });

    it('finds a missing required target at six levels', () => {
        const fields = ['address', 'district', 'unit', 'plot', 'site', 'country'];
        const leaves = fields.slice(1, -1);
        const definitions = Object.fromEntries(leaves.map((name, i) => [
            '#' + name, i < leaves.length - 1 ? doc({ [leaves[i + 1]]: ref('#' + leaves[i + 1]) }) : child
        ]));
        const then = fields.slice(0, -1).reduceRight((part, name) => ({ properties: { [name]: part } }),
            { required: ['country'] });
        assert.deepEqual(summary(report(parent({ if: rootTrigger, then }, doc({ district: ref('#district') }), definitions),
            { '#site': empty })), [['warning', 'missing-condition-target', fields.join('.')]]);
    });

    it('parses each shared child once and still reports a break below it', () => {
        const depth = 10;
        const definitions = Object.fromEntries(Array.from({ length: depth }, (_, i) => [`#level${i}`,
            i < depth - 1 ? doc({ left: ref(`#level${i + 1}`), right: ref(`#level${i + 1}`) }) : child]));
        const path = ['address', ...Array(depth).fill('left'), 'country'];
        const then = path.slice(0, -1).reduceRight((part, name) => ({ properties: { [name]: part } }),
            { required: ['country'] });
        const schema = parent({ if: rootTrigger, then }, doc({ left: ref('#level0'), right: ref('#level0') }), definitions);
        const fromDocument = Schema.fromDocument;
        let calls = 0;
        Schema.fromDocument = document => { calls++; return fromDocument.call(Schema, document); };
        try {
            assert.deepEqual(report(schema), []);
            assert.ok(calls <= depth + 2, `parsed ${calls} times`);
            calls = 0;
            assert.deepEqual(summary(report(schema, { [`#level${depth - 1}`]: doc({ code: text }) })),
                [['warning', 'missing-condition-target', path.join('.')]]);
            assert.ok(calls <= depth + 2, `parsed ${calls} times`);
        } finally {
            Schema.fromDocument = fromDocument;
        }
    });

    it('reads a child shared by several parents once per request', () => {
        const current = { '#address': child };
        const parents = ['first', 'second', 'third'].map(name => ({
            ...parent({ if: rootTrigger, then: requiredCountry }), name, iri: '#' + name
        }));
        const fromDocument = Schema.fromDocument;
        const parsed = [];
        Schema.fromDocument = document => { parsed.push(document.title ?? document.$id); return fromDocument.call(Schema, document); };
        try {
            const check = createSchemaReferenceValidator();
            for (const item of parents) {
                assert.deepEqual(check(item, iri => current[iri]), []);
            }
        } finally {
            Schema.fromDocument = fromDocument;
        }
        assert.equal(parsed.length, parents.length + 1, `parsed ${parsed.length} times`);
    });

    it('uses each parent\'s own stored child copy when nothing replaces it within one request', () => {
        const check = createSchemaReferenceValidator();
        const rule = { if: rootTrigger, then: requiredCountry };
        assert.deepEqual(check(parent(rule)), []);
        assert.deepEqual(summary(check(parent(rule, doc({ code: text })))),
            [['warning', 'missing-condition-target', 'address.country']]);
        assert.deepEqual(check(parent(rule)), []);
    });

    it('checks a deep shared hierarchy in time close to Guardian parsing it', () => {
        const depth = 10;
        const definitions = Object.fromEntries(Array.from({ length: depth }, (_, i) => [`#level${i}`,
            i < depth - 1 ? doc({ left: ref(`#level${i + 1}`), right: ref(`#level${i + 1}`) }) : child]));
        const path = ['address', ...Array(depth).fill('left'), 'country'];
        const then = path.slice(0, -1).reduceRight((part, name) => ({ properties: { [name]: part } }),
            { required: ['country'] });
        const schema = parent({ if: rootTrigger, then }, doc({ left: ref('#level0'), right: ref('#level0') }), definitions);
        const fastest = run => Math.min(...Array.from({ length: 3 }, () => {
            const start = performance.now();
            run();
            return performance.now() - start;
        }));
        const parse = fastest(() => Schema.fromDocument(structuredClone(schema.document)));
        let findings;
        const check = fastest(() => { findings = report(schema); });
        assert.deepEqual(findings, []);
        assert.ok(check < parse * 5 + 50, `check ${Math.round(check)} ms, Guardian parse ${Math.round(parse)} ms`);
    });

    it('clears the diagnostic once the editor saves the parent without the broken rule', () => {
        const schema = parent({ if: childTrigger, then: localTarget }, doc({ country: text }));
        assert.equal(report(schema)[0].reason, 'missing-condition-predicate');
        const editor = Schema.fromDocument(schema.document);
        editor.update(editor.fields, editor.conditions, true);
        editor.document.$defs = schema.document.$defs;
        assert.deepEqual(report(editor), []);
    });

    for (const [operator, label] of [['contains', /contains/], ['items', /every element of/]]) {
        it(`uses the stored ${operator} comparator in the diagnostic`, () => {
            const schema = parent({ if: predicate(['address', 'code'], { [operator]: { const: 'Forest' } }),
                then: localTarget }, code(list(text)));
            const [finding] = report(schema, { '#address': empty });
            assert.match(finding.ruleText, label);
        });
    }

    it('warns when a compared field becomes a sub-schema the editor does not offer in a condition', () => {
        const schema = parent({ if: childTrigger, then: localTarget });
        assert.deepEqual(report(schema), []);
        const next = doc({ code: ref('#code') }, [], { $defs: { '#code': doc({ name: text }) } });
        assert.deepEqual(summary(report(schema, { '#address': next })), [['warning', 'unusable-condition-field', 'address.code']]);
    });

    it('treats formats as field changes and ignores schema and field display edits', () => {
        assert.equal(schemaFieldDefinitionsChanged(code(text), code({ ...text, format: 'date' })), true);
        assert.equal(schemaFieldDefinitionsChanged(code(text), { ...code({ ...text, title: 'New' }), title: 'New' }), false);
    });

    it('ignores the field order the editor writes on save', () => {
        const at = extra => doc({ country: { ...text, $comment: JSON.stringify({ term: 'country', ...extra }) } });
        assert.equal(schemaFieldDefinitionsChanged(at({}), at({ orderPosition: 0 })), false);
        assert.equal(schemaFieldDefinitionsChanged(at({ orderPosition: 2 }), at({ orderPosition: 0 })), false);
        assert.equal(schemaFieldDefinitionsChanged(at({ orderPosition: 0 }), at({ orderPosition: 0, unit: 'ha' })), true);
    });
});

const record = doc({ code: text, label: text });
const oneValue = ref('#row');
const rows = list(oneValue);
const relationship = {
    kind: 'array', on: ['group', 'plots'], field: ['group', 'reports'], title: ['label'],
    valueMappings: [{ source: ['code'], target: ['code'] }]
};
const linkParent = (plots = rows, reports = list(ref('#report')), reportRow = record, sourceRow = record) => ({
    name: 'Project', iri: '#project',
    document: doc({ group: ref('#group') }, [], {
        $comment: JSON.stringify({ arrayDependencies: [relationship] }),
        $defs: { '#group': doc({ plots, reports }), '#row': sourceRow, '#report': reportRow }
    })
});

describe('saved Repeatable Links', () => {
    for (const [name, fields, levels] of [
        ['one missing list', { reports: rows }, ['warning']],
        ['both missing lists', {}, ['warning', 'warning']],
        ['missing list and a terminal single field', { reports: oneValue }, ['warning', 'warning']],
        ['one terminal single field and a list', { plots: oneValue, reports: rows }, ['warning']]
    ]) {
        it(`reports ${name}`, () => assert.deepEqual(report(linkParent(), { '#group': doc(fields) }).map(f => f.level), levels));
    }

    it('reports a known list of text at an endpoint that used to supply mapped row fields', () => {
        const schema = linkParent();
        const edited = doc({ plots: list(text), reports: list(ref('#report')) });
        const expected = [['warning', 'unusable-linked-list', 'group.plots']];
        assert.deepEqual(summary(report(schema, { '#group': edited })), expected);
        schema.document.$defs['#group'] = edited;
        assert.deepEqual(summary(report(schema)), expected);
    });

    it('reports a removed copy target in a working list when the other list became text', () => {
        const schema = linkParent();
        const replacements = { '#group': doc({ plots: list(text), reports: list(ref('#report')) }) };
        assert.deepEqual(summary(report(schema, { ...replacements, '#report': doc({ label: text }) })), [
            ['warning', 'unusable-linked-list', 'group.plots'],
            ['warning', 'missing-copy-target', 'group.reports.code']
        ]);
        assert.deepEqual(summary(report(schema, replacements)), [['warning', 'unusable-linked-list', 'group.plots']]);
    });

    it('reports a list of text that the editor does not offer as a linked list, also without mappings', () => {
        const schema = linkParent();
        schema.document.$comment = JSON.stringify({ arrayDependencies: [{ kind: 'array', on: ['group', 'plots'], field: ['group', 'reports'] }] });
        assert.deepEqual(report(schema), []);
        assert.deepEqual(summary(report(schema, { '#group': doc({ plots: list(text), reports: list(ref('#report')) }) })),
            [['warning', 'unusable-linked-list', 'group.plots']]);
    });

    it('reports a linked list below a container that became repeatable', () => {
        const schema = linkParent();
        schema.document.properties.group = list(ref('#group'));
        schema.document.properties.other = ref('#group');
        const link = { ...relationship, field: ['other', 'reports'] };
        schema.document.$comment = JSON.stringify({ arrayDependencies: [link] });
        const findings = report(schema);
        assert.deepEqual(summary(findings), [['warning', 'unusable-linked-list', 'group']]);
        assert.match(findings[0].message, /The Repeatable Link editor does not offer "group → plots" as a list, because the path goes through the list "group" in schema "Project"/);
        assert.doesNotMatch(findings[0].message, /does not exist/);
    });

    for (const [scenario, reports, expected] of [
        ['still works', { reports: list(ref('#report')) }, [['warning', 'missing-linked-list', 'group.address.plots']]],
        ['was removed', {}, [
            ['warning', 'missing-linked-list', 'group.address.plots'],
            ['warning', 'missing-linked-list', 'group.reports']
        ]]
    ]) {
        it(`reports a list behind a scalar hop when the other list ${scenario}`, () => {
            const schema = linkParent();
            schema.document.$defs['#group'] = doc({ address: ref('#nested-address'), reports: list(ref('#report')) });
            schema.document.$defs['#nested-address'] = doc({ plots: rows });
            const link = { ...relationship, on: ['group', 'address', 'plots'] };
            schema.document.$comment = JSON.stringify({ arrayDependencies: [link] });

            assert.deepEqual(report(schema), []);
            assert.deepEqual(summary(report(schema, { '#group': doc({ address: text, ...reports }) })), expected);
        });
    }

    const rowWithoutCode = doc({ label: text });
    const rowWithList = doc({ label: text, code: list(text) });
    const rowWithReference = doc({ label: text, code: ref('#code') }, [], { $defs: { '#code': empty } });
    const locked = doc({ code: { ...text, default: 'Forest', $comment: '{"defaultReadOnly":true}' } });
    for (const [name, from, to, result] of [
        ['missing target', record, rowWithoutCode, ['warning']],
        ['missing source with an optional target', rowWithoutCode, record, ['warning']],
        ['missing source with a required target', rowWithoutCode, doc({ code: text }, ['code']), ['warning']],
        ['both missing mapped fields', rowWithoutCode, rowWithoutCode, ['warning', 'warning']],
        ['target became a list', record, rowWithList, ['warning']],
        ['target became a sub-schema', record, rowWithReference, ['warning']],
        ['source became a sub-schema', rowWithReference, record, ['warning']],
        ['source missing and target became a list', rowWithoutCode, rowWithList, ['warning', 'warning']],
        ['Read-only target', record, locked, ['warning']],
        ['Read-only target with the source missing', rowWithoutCode, locked, ['warning', 'warning']],
        ['missing title', doc({ code: text }), record, ['warning']],
        ['eligible fields of different scalar types', record, doc({ code: { type: 'number' } }), []]
    ]) {
        it(`checks ${name}`, () => assert.deepEqual(report(linkParent(rows, list(ref('#report')), to, from)).map(f => f.level), result));
    }

    it('checks missing source with a target required by its own row condition', () => {
        const row = Schema.fromDocument(record);
        const label = row.fields.find(field => field.name === 'label');
        const target = row.fields.find(field => field.name === 'code');
        target.required = true;
        row.update(row.fields, [{ ifCondition: { field: label, fieldValue: 'Forest' }, thenFields: [target], elseFields: [] }], true);
        const { $id, ...conditional } = row.document;
        assert.deepEqual(report(linkParent(rows, list(ref('#report')), conditional, rowWithoutCode)).map(f => [f.level, f.reason]),
            [['warning', 'missing-copy-source']]);
    });

    it('reports both copy fields switched to lists by editing their shared child', () => {
        const schema = linkParent(rows, rows);
        assert.deepEqual(report(schema, { '#row': rowWithList }).map(f => f.level), ['warning', 'warning']);
    });

    it('names a missing row title field without describing what the form shows', () => {
        const [finding] = report(linkParent(), { '#row': doc({ code: text }) });

        assert.equal(finding.level, 'warning');
        assert.equal(finding.reason, 'missing-link-title');
        assert.match(finding.message, /The row title field "group → plots → label" does not exist in schema "plots"\.\nUpdate the link or add the field\./);
        assert.doesNotMatch(finding.message, /numbered|List #1/);
    });

    it('warns when the row title field becomes a sub-schema', () => {
        assert.deepEqual(summary(report(linkParent())), []);
        const findings = report(linkParent(), { '#row': doc({ code: text, label: ref('#name') }), '#name': doc({ name: text }) });

        assert.deepEqual(summary(findings), [['warning', 'unusable-link-title', 'group.plots.label']]);
        assert.match(findings[0].message, /The Repeatable Link editor does not offer "group → plots → label" in schema "plots" as a row title field\./);
        assert.doesNotMatch(findings[0].message, /cannot/);
    });

    it('names the field locked by Read-only Default without calling it a copy target', () => {
        const locked = doc({ code: { ...text, default: 'Forest', $comment: '{"defaultReadOnly":true}' } });
        const [finding] = report(linkParent(rows, list(ref('#report')), locked));
        assert.equal(finding.reason, 'read-only-copy-target');
        assert.match(finding.message, /The field "group → reports → code" in schema "[^"]+" has a Read-only Default that conflicts with this Repeatable Link\.\nRemove the Repeatable Link or Read-only Default\./);
        assert.doesNotMatch(finding.message, /copy target/);
    });

    it('checks a deep hierarchy with Repeatable Links inside shared children in time close to the same hierarchy without them', () => {
        const depth = 10;
        const lockedLabel = { ...text, default: 'North', $comment: '{"defaultReadOnly":true}' };
        const childLink = { kind: 'array', on: ['left'], field: ['right'], valueMappings: [{ source: ['code'], target: ['code'] }] };
        const build = withChildLinks => {
            const definitions = {
                '#row': doc({ label: lockedLabel, code: text }),
                '#lists': doc({ left: list(ref('#row')), right: list(ref('#row')) }, [],
                    withChildLinks ? { $comment: JSON.stringify({ arrayDependencies: [childLink] }) } : {})
            };
            for (let level = 0; level < depth; level++) {
                const next = level < depth - 1 ? `#level${level + 1}` : '#lists';
                definitions[`#level${level}`] = doc({ left: ref(next), right: ref(next) });
            }
            return {
                name: 'Project', iri: '#project',
                document: doc({
                    source: list(ref('#level0')), target: list(ref('#level0')),
                    plots: list(ref('#row')), reports: list(ref('#row'))
                }, [], {
                    $comment: JSON.stringify({ arrayDependencies: [
                        { kind: 'array', on: ['source'], field: ['target'] },
                        { kind: 'array', on: ['plots'], field: ['reports'], valueMappings: [{ source: ['code'], target: ['label'] }] }
                    ] }),
                    $defs: definitions
                })
            };
        };
        const fastest = run => Math.min(...Array.from({ length: 3 }, () => {
            const start = performance.now();
            run();
            return performance.now() - start;
        }));
        const withLinks = build(true);
        let findings;
        const plain = fastest(() => report(build(false)));
        const check = fastest(() => { findings = report(withLinks); });
        assert.deepEqual(summary(findings), [['warning', 'read-only-copy-target', 'reports.label']]);
        assert.deepEqual(JSON.parse(withLinks.document.$defs['#lists'].$comment).arrayDependencies, [childLink]);
        assert.ok(check < plain * 3 + 50, `check ${Math.round(check)} ms, without child links ${Math.round(plain)} ms`);
    });

    it('leaves legacy conflict handling to the editor', () => {
        const schema = linkParent();
        schema.document.$comment = JSON.stringify({
            arrayDependencies: [relationship, { ...relationship, title: [] }]
        });
        assert.deepEqual(report(schema), []);
    });
});
