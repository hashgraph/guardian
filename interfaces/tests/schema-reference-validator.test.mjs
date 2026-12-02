import assert from 'node:assert/strict';
import { schemaFieldDefinitionsChanged, validateChildReferences } from '../dist/helpers/schema-reference-validator.js';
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
const report = (schema, replacements = {}, compare = false) =>
    validateChildReferences(schema, iri => replacements[iri], compare ? schema.document : undefined);
const summary = findings => findings.map(({ level, reason, path }) => [level, reason, path.join('.')]);
const code = kind => doc({ code: kind, country: text }, ['country']);

describe('saved schema conditions', () => {
    for (const [name, action, props] of [
        ['deletes a required THEN field', 'then', { code: text }],
        ['renames a required THEN field', 'then', { code: text, state: text }],
        ['deletes a required ELSE field', 'else', { code: text }]
    ]) {
        it(name, () => assert.deepEqual(summary(report(parent({ if: rootTrigger, [action]: requiredCountry }),
            { '#address': doc(props) })), [['error', 'missing-condition-target', 'address.country']]));
    }

    it('warns when the target becomes optional', () => {
        assert.deepEqual(summary(report(parent({ if: rootTrigger, then: requiredCountry }),
            { '#address': doc({ code: text, country: text }) })), [['warning', 'optional-condition-target', 'address.country']]);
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

    it('names the parent rule, the child schema and what to do in each message', () => {
        const titled = props => ({ ...doc(props), title: 'Address' });
        const message = (rule, address) => report(parent(rule), { '#address': address })[0].message;
        assert.equal(message({ if: rootTrigger, then: requiredCountry }, titled({ code: text })),
            'Schema "Project", condition "choice = \'Forest\'": the condition requires "address → country", but this field no longer exists in schema "Address". Update the condition or restore the field.');
        assert.equal(message({ if: rootTrigger, then: requiredCountry }, titled({ code: text, country: text })),
            'Schema "Project", condition "choice = \'Forest\'": the condition requires "address → country", but this field is no longer required in schema "Address". Update the condition or make the field required again.');
        assert.equal(message({ if: rootTrigger, else: hideCountry }, titled({ code: text })),
            'Schema "Project", condition "choice = \'Forest\'": the condition shows or hides "address → country", but this field no longer exists in schema "Address". Update the condition or restore the field.');
    });

    it('keeps special characters of schema names in messages as they are', () => {
        const address = { ...doc({ code: text }), title: 'Address $& $1' };
        const [finding] = report({ ...parent({ if: rootTrigger, then: requiredCountry }), name: 'Project $&' }, { '#address': address });
        assert.match(finding.message, /^Schema "Project \$&", /);
        assert.match(finding.message, /in schema "Address \$& \$1"\./);
    });

    it('keeps literal braces and dollar signs in schema names in a list switch message', () => {
        const schema = { ...parent({ if: childTrigger, then: localTarget }), name: 'Project $1 {schema}' };
        const address = { ...code(list(text)), title: 'Address $& {parent}' };
        const [finding] = report(schema, { '#address': address }, true);

        assert.equal(finding.message,
            'Schema "Project $1 {schema}", condition "code = \'Forest\'": "address → code" in schema "Address $& {parent}" became a list (was one value). Open schema "Project $1 {schema}" and save it again to update the condition.');
    });

    it('keeps literal braces and dollar signs in a comparison value removed from the list of values', () => {
        const literal = '{parent} {schema} $& $1';
        const schema = parent({
            if: predicate(['address', 'code'], { const: literal }), then: localTarget
        }, code({ ...text, enum: [literal, 'Forest'] }));
        const [finding] = report(schema, { '#address': code({ ...text, enum: ['Forest'] }) });

        assert.equal(finding.reason, 'invalid-condition-value');
        assert.ok(finding.message.includes(`can no longer hold the value "${literal}"`), finding.message);
    });

    it('does not claim an OR condition can never match when one part breaks', () => {
        const either = { anyOf: [predicate(['address', 'code'], { const: 'Forest' }), predicate(['choice'], { const: 'Yes' })] };
        const [finding] = report(parent({ if: either, then: localTarget }), { '#address': doc({ country: text }) });
        assert.equal(finding.reason, 'missing-condition-predicate');
        assert.match(finding.message, /This part of the condition can never match\./);
        assert.doesNotMatch(finding.message, /The condition can never match/);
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

    it('warns about a missing required target when the IF literal became invalid too', () => {
        assert.deepEqual(summary(report(parent({ if: childTrigger, then: requiredCountry }),
            { '#address': doc({ code: { type: 'string', format: 'date' } }) })), [
            ['warning', 'invalid-condition-value', 'address.code'],
            ['warning', 'missing-condition-target', 'address.country']
        ]);
    });

    it('names a compared field that switched between a single value and a list', () => {
        const schema = parent({ if: childTrigger, then: localTarget });
        assert.deepEqual(summary(report(schema, { '#address': code(list(text)) }, true)),
            [['warning', 'changed-cardinality', 'address.code']]);
        const stored = parent({ if: predicate(['address', 'code'], { contains: { const: 'Forest' } }), then: localTarget }, code(list(text)));
        assert.deepEqual(summary(report(stored, { '#address': code(text) })),
            [['warning', 'changed-cardinality', 'address.code']]);
    });

    for (const [name, trigger] of [
        ['single comparison', childTrigger],
        ['OR condition', { anyOf: [childTrigger, rootTrigger] }]
    ]) {
        it(`warns when a field in a ${name} becomes a list and the only required target is removed`, () => {
            const schema = parent({ if: trigger, then: requiredCountry, else: hideCountry });
            assert.deepEqual(summary(report(schema, { '#address': doc({ code: list(text) }) }, true)), [
                ['warning', 'changed-cardinality', 'address.code'],
                ['warning', 'missing-condition-target', 'address.country']
            ]);
        });
    }

    it('warns about the new list on a target path when the only IF field was also removed', () => {
        const group = doc({ country: text }, ['country']);
        const then = { properties: { address: { properties: { reports: { required: ['country'] } } } } };
        const otherwise = { properties: { address: { properties: { reports: { properties: { country: false } } } } } };
        const schema = parent({ if: childTrigger, then, else: otherwise },
            doc({ code: text, reports: ref('#group') }), { '#group': group });
        assert.deepEqual(summary(report(schema, { '#address': doc({ reports: list(ref('#group')) }) }, true)), [
            ['warning', 'missing-condition-predicate', 'address.code'],
            ['warning', 'changed-cardinality', 'address.reports']
        ]);
    });

    it('uses the old field model to warn about an intermediate compared hop only before the copy refresh', () => {
        const schema = parent({ if: predicate(['address', 'group', 'code'], { const: 'Forest' }), then: localTarget },
            doc({ group: ref('#group') }), { '#group': code(text) });
        const after = doc({ group: list(ref('#group')) });
        assert.deepEqual(summary(report(schema, { '#address': after }, true)),
            [['warning', 'changed-cardinality', 'address.group']]);
        schema.document.$defs['#address'] = after;
        assert.deepEqual(report(schema), []);
    });

    it('keeps a saved items wrapper as evidence and clears it after the rule is rebuilt', () => {
        const group = doc({ country: text }, ['country']);
        const then = { properties: { address: { properties: { reports: { items: { required: ['country'] } } } } } };
        const schema = parent({ if: rootTrigger, then }, doc({ reports: list(ref('#group')) }), { '#group': group });
        assert.deepEqual(report(schema), []);
        const after = doc({ reports: ref('#group') });
        const changed = summary(report(schema, { '#address': after }, true));
        assert.deepEqual(changed, [['warning', 'changed-cardinality', 'address.reports']]);
        schema.document.$defs['#address'] = after;
        assert.deepEqual(summary(report(schema)), changed);
        const rebuilt = Schema.fromDocument(schema.document);
        rebuilt.update(rebuilt.fields, rebuilt.conditions, true);
        rebuilt.document.$defs = schema.document.$defs;
        assert.deepEqual(report(rebuilt), []);
    });

    it('warns at save for the opposite target hop change and accepts an indistinguishable legacy wrapper after refresh', () => {
        const group = doc({ country: text }, ['country']);
        const then = { properties: { address: { properties: { reports: { required: ['country'] } } } } };
        const schema = parent({ if: rootTrigger, then }, doc({ reports: ref('#group') }), { '#group': group });
        const after = doc({ reports: list(ref('#group')) });
        const [finding] = report(schema, { '#address': after }, true);
        assert.equal(finding.level, 'warning');
        assert.equal(finding.path.join('.'), 'address.reports');
        assert.match(finding.message, /became a list \(was one value\)/);
        schema.document.$defs['#address'] = after;
        assert.deepEqual(report(schema), []);
    });

    it('leaves a presence-only target quiet when its own value becomes a list', () => {
        assert.deepEqual(report(parent({ if: rootTrigger, then: requiredCountry }),
            { '#address': doc({ country: list(text) }, ['country']) }, true), []);
    });

    it('keeps a condition reading through an existing list quiet without a change', () => {
        const schema = parent({ if: predicate(['address', 'group', 'code'], { const: 'Forest' }), then: requiredCountry },
            doc({ group: list(ref('#group')), country: text }, ['country']), { '#group': code(text) });
        assert.deepEqual(report(schema, {}, true), []);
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
            { '#site': empty })), [['error', 'missing-condition-target', fields.join('.')]]);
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

    it('checks a scalar literal against the field after it became a sub-schema', () => {
        const schema = parent({ if: childTrigger, then: localTarget });
        const next = doc({ code: ref('#code') }, [], { $defs: { '#code': empty } });
        assert.deepEqual(summary(report(schema, { '#address': next })), [['warning', 'invalid-condition-value', 'address.code']]);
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
        ['one missing list', { reports: rows }, ['error']],
        ['both missing lists', {}, ['warning', 'warning']],
        ['missing list and a terminal single field', { reports: oneValue }, ['warning', 'warning']],
        ['one terminal single field and a list', { plots: oneValue, reports: rows }, ['warning']]
    ]) {
        it(`reports ${name}`, () => assert.deepEqual(report(linkParent(), { '#group': doc(fields) }).map(f => f.level), levels));
    }

    it('reports a linked list below a container that became repeatable', () => {
        const schema = linkParent();
        schema.document.properties.group = list(ref('#group'));
        schema.document.properties.other = ref('#group');
        const link = { ...relationship, field: ['other', 'reports'] };
        schema.document.$comment = JSON.stringify({ arrayDependencies: [link] });
        const findings = report(schema);
        assert.deepEqual(summary(findings), [['error', 'missing-linked-list', 'group.plots']]);
        assert.match(findings[0].message, /the list "group → plots" is now inside another list/);
        assert.doesNotMatch(findings[0].message, /no longer exists/);
    });

    for (const [scenario, reports, expected] of [
        ['still works', { reports: list(ref('#report')) }, [['error', 'missing-linked-list', 'group.address.plots']]],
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
        ['missing target', record, rowWithoutCode, ['error']],
        ['missing source with an optional target', rowWithoutCode, record, ['warning']],
        ['missing source with a required target', rowWithoutCode, doc({ code: text }, ['code']), ['error']],
        ['both missing mapped fields', rowWithoutCode, rowWithoutCode, ['warning']],
        ['target became a list', record, rowWithList, ['error']],
        ['target became a sub-schema', record, rowWithReference, ['error']],
        ['source became a sub-schema', rowWithReference, record, ['error']],
        ['source missing and target became a list', rowWithoutCode, rowWithList, ['error']],
        ['Read-only target', record, locked, ['error']],
        ['Read-only target with the source missing', rowWithoutCode, locked, ['warning', 'error']],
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
            [['error', 'missing-copy-source']]);
    });

    it('reports both copy fields switched to lists by editing their shared child', () => {
        const schema = linkParent(rows, rows);
        assert.deepEqual(report(schema, { '#row': rowWithList }).map(f => f.level), ['error', 'error']);
    });

    it('describes the numbered fallback without assuming a list title', () => {
        const [finding] = report(linkParent(), { '#row': doc({ code: text }) });

        assert.equal(finding.level, 'warning');
        assert.equal(finding.reason, 'missing-link-title');
        assert.match(finding.message, /rows use the default numbered titles/);
        assert.doesNotMatch(finding.message, /List #1/);
    });

    it('leaves legacy conflict handling to the editor', () => {
        const schema = linkParent();
        schema.document.$comment = JSON.stringify({
            arrayDependencies: [relationship, { ...relationship, title: [] }]
        });
        assert.deepEqual(report(schema), []);
    });
});
