import assert from 'node:assert/strict';
import { Schema, validateChildReferences } from '@guardian/interfaces';
import { VCJS } from '@guardian/hedera';
import { PolicyUtils } from '../../../dist/policy-engine/helpers/utils.js';

const field = (name, options = {}) => ({ name, type: 'string', ...options });
const subSchema = (name, schema, options = {}) => ({
    name, type: schema.document.$id, isRef: true, fields: schema.fields, conditions: schema.conditions, ...options
});

function build(name, fields, conditions = [], links = [], previous) {
    const schema = new Schema();
    schema.name = name;
    if (previous) {
        schema.uuid = previous.uuid;
        schema.version = previous.version;
    }
    schema.arrayDependencies = links;
    schema.update(fields, conditions, true);
    return schema;
}

const resolved = (schema, ...children) => ({
    ...schema.document,
    $defs: Object.fromEntries(children.map(child => [child.document.$id, child.document]))
});

async function verify(document, input) {
    const data = structuredClone(input);
    const schema = Schema.fromDocument(document);
    PolicyUtils.setReadOnlyDefaultFields(schema.fields, data, schema.conditions, schema)?.finish();
    const vcjs = new VCJS();
    vcjs.schemaLoader = async () => structuredClone(document);
    const result = await vcjs.verifySubject({
        '@context': ['https://www.w3.org/2018/credentials/v1'], type: ['Project'], ...data
    });
    return result.ok ? [] : result.error.details.map(error => error.keyword);
}

const findings = document => validateChildReferences({ document }).map(({ level, reason }) => [level, reason]);

describe('Schema reference warnings and Guardian submission', () => {
    const label = field('label', { required: true });
    const country = field('country', { required: true });
    const address = build('Address', [label, country]);
    const editedAddress = build('Address', [label], [], [], address);

    function conditional(mode, required) {
        return build('Project', [mode, subSchema('address', address, { required })], [{
            ifCondition: { field: mode, fieldValue: 'Forest' },
            thenFields: [], elseFields: [],
            thenTargets: [{ field: country, fieldPath: ['address', 'country'] }], elseTargets: []
        }]);
    }

    const filled = { mode: 'Forest', address: { label: 'Site', country: 'Estonia' } };
    const changed = { mode: 'Forest', address: { label: 'Site' } };

    it('warns when the only allowed choice requires a deleted field in a mandatory object', async () => {
        const mode = field('mode', { required: true, enum: ['Forest'] });
        const root = conditional(mode, true);
        const before = resolved(root, address);
        const after = resolved(root, editedAddress);
        assert.deepEqual(findings(before), []);
        assert.deepEqual(await verify(before, filled), []);
        assert.deepEqual(findings(after), [['warning', 'missing-condition-target']]);
        assert.deepEqual(await verify(after, changed), ['required']);
        assert.deepEqual(await verify(after, { ...changed, mode: 'Other' }), ['enum']);
        assert.deepEqual(await verify(after, { mode: 'Forest' }), ['required']);
        assert.deepEqual(await verify(after, filled), ['additionalProperties']);
    });

    it('warns when the same missing field can be avoided by leaving the object out', async () => {
        const mode = field('mode', { required: true, enum: ['Forest'] });
        const after = resolved(conditional(mode, false), editedAddress);
        assert.deepEqual(findings(after), [['warning', 'missing-condition-target']]);
        assert.deepEqual(await verify(after, changed), ['required']);
        assert.deepEqual(await verify(after, { mode: 'Forest' }), []);
    });

    it('warns with either an editable or a fixed schema default', async () => {
        for (const [defaultReadOnly, alternative] of [
            [false, []],
            [true, ['required']]
        ]) {
            const mode = field('mode', { required: true, enum: ['Forest', 'Other'], default: 'Forest', defaultReadOnly });
            const root = conditional(mode, true);
            assert.deepEqual(await verify(resolved(root, address), filled), []);
            const after = resolved(root, editedAddress);
            assert.deepEqual(findings(after), [['warning', 'missing-condition-target']]);
            assert.deepEqual(await verify(after, { ...changed, mode: 'Other' }), alternative);
        }
    });

    it('warns about lost mapped row fields while the empty lists can be submitted', async () => {
        const code = field('code', { required: true, enum: ['Forest', 'Field'] });
        const plot = build('Plot', [code]);
        const report = build('Report', [code]);
        const site = build('Site', [subSchema('plots', plot, { isArray: true })]);
        const editedSite = build('Site', [field('plots', { isArray: true })], [], [], site);
        const root = build('Project', [subSchema('site', site), subSchema('reports', report, { isArray: true })], [], [{
            kind: 'array', on: ['site', 'plots'], field: ['reports'], title: ['code'],
            valueMappings: [{ source: ['code'], target: ['code'] }]
        }]);
        const before = resolved(root, site, plot, report);
        const after = resolved(root, editedSite, plot, report);
        const reports = [{ code: 'Forest' }];
        assert.deepEqual(findings(before), []);
        assert.deepEqual(await verify(before, { site: { plots: reports }, reports }), []);
        assert.deepEqual(findings(after), [['warning', 'unusable-linked-list']]);
        for (const code of ['Forest', 'Field']) {
            assert.deepEqual(await verify(after, { site: { plots: ['Forest'] }, reports: [{ code }] }), ['arrayGroupMapping']);
        }
        assert.deepEqual(await verify(after, { site: { plots: [] }, reports: [] }), []);
    });

    it('warns when a linked target is locked to a value outside the source choices', async () => {
        const sourceCode = field('code', { required: true, enum: ['Forest', 'Field'] });
        const targetCode = field('code', { required: true });
        const plot = build('Plot', [sourceCode]);
        const report = build('Report', [targetCode]);
        const lockedReport = build('Report', [{ ...targetCode, default: 'Other', defaultReadOnly: true }], [], [], report);
        const site = build('Site', [subSchema('plots', plot, { isArray: true })]);
        const root = build('Project', [subSchema('site', site), subSchema('reports', report, { isArray: true })], [], [{
            kind: 'array', on: ['site', 'plots'], field: ['reports'], title: [],
            valueMappings: [{ source: ['code'], target: ['code'] }]
        }]);
        const before = resolved(root, site, plot, report);
        const after = resolved(root, site, plot, lockedReport);
        const plots = [{ code: 'Forest' }];
        assert.deepEqual(findings(before), []);
        assert.deepEqual(await verify(before, { site: { plots }, reports: [{ code: 'Forest' }] }), []);
        assert.deepEqual(findings(after), [['warning', 'read-only-copy-target']]);
        assert.deepEqual(await verify(after, { site: { plots }, reports: [{ code: 'Forest' }] }), ['arrayGroupMapping']);
        assert.deepEqual(await verify(after, { site: { plots: [] }, reports: [] }), []);
    });

    it('warns about a count-only link whose list no longer holds sub-schema rows', async () => {
        const code = field('code');
        const plot = build('Plot', [code]);
        const site = build('Site', [subSchema('plots', plot, { isArray: true })]);
        const editedSite = build('Site', [field('plots', { isArray: true })], [], [], site);
        const root = build('Project', [subSchema('site', site), subSchema('reports', plot, { isArray: true })], [], [{
            kind: 'array', on: ['site', 'plots'], field: ['reports'], title: [], valueMappings: []
        }]);
        const after = resolved(root, editedSite, plot);
        assert.deepEqual(findings(resolved(root, site, plot)), []);
        assert.deepEqual(findings(after), [['warning', 'unusable-linked-list']]);
        assert.deepEqual(await verify(after, { site: { plots: ['Forest'] }, reports: [{ code: 'Field' }] }), []);
        assert.deepEqual(await verify(after, { site: { plots: ['Forest'] }, reports: [] }), ['arrayGroupLength']);
    });
});
