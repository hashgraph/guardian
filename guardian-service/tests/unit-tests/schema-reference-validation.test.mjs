import assert from 'node:assert/strict';
import { Schema } from '@guardian/interfaces';
import { checkSchemaReferences } from '../../dist/helpers/import-helpers/schema/schema-reference-validation.js';

const owner = { owner: 'registry', creator: 'did:creator', username: 'author' };
const text = { type: 'string' };
const country = { properties: { country: text }, required: ['country'] };
const state = { properties: { state: text }, required: ['state'] };
const child = { id: 'child', iri: '#address', owner: owner.owner, name: 'Address', document: country };
const parent = {
    id: 'parent', iri: '#project', owner: owner.owner, name: 'Project',
    document: {
        properties: { choice: text, address: { $ref: child.iri } },
        $defs: { [child.iri]: country },
        allOf: [{
            if: { properties: { choice: { const: 'Forest' } }, required: ['choice'] },
            then: { properties: { address: { required: ['country'] } } }
        }]
    }
};

function fixture(rows = [child, parent], other = {}) {
    const calls = [];
    return {
        calls,
        store: {
            findSchemasByIds: async ids => rows.filter(row => ids.includes(row.id)),
            findDraftParents: async iris => {
                calls.push(iris);
                return rows.filter(row => iris.some(iri => row.document.$defs?.[iri]));
            },
            findDraftChildren: async iris => rows.filter(row => iris.includes(row.iri) && row.status !== 'PUBLISHED'),
            findPackage: async () => ({ topicId: 'topic', schemas: rows }),
            findPackageChildren: async () => [],
            canAccessPolicy: async () => true,
            ...other
        }
    };
}

describe('schema reference request state', () => {
    it('checks edited drafts with their existing outside parents', async () => {
        const { calls, store } = fixture();
        const findings = await checkSchemaReferences({ schemas: [{ ...child, document: state }] }, owner, store);
        assert.deepEqual(calls, [[child.iri]]);
        assert.deepEqual(findings.map(f => [f.level, f.path]), [['warning', ['address', 'country']]]);
    });

    it('warns even when the only allowed choice requires the missing field', async () => {
        const requiredParent = structuredClone(parent);
        requiredParent.document.type = 'object';
        requiredParent.document.required = ['choice', 'address'];
        requiredParent.document.properties.choice = { ...text, enum: ['Forest'] };
        const edited = { ...child, document: { ...state, type: 'object', additionalProperties: false } };
        const { store } = fixture([child, requiredParent]);
        const findings = await checkSchemaReferences({ schemas: [edited] }, owner, store);
        assert.deepEqual(findings.map(f => [f.level, f.path]), [['warning', ['address', 'country']]]);
    });

    it('warns about a list whose current schema no longer provides mapped row fields in every request shape', async () => {
        const fields = { code: text };
        const list = items => ({ type: 'array', items });
        const plot = { iri: '#plot', document: { properties: fields } };
        const report = { iri: '#report', document: { properties: fields } };
        const old = { ...child, document: { properties: { plots: list({ $ref: plot.iri }) } } };
        const edited = { ...child, document: { properties: { plots: list(text) } } };
        const root = {
            ...parent,
            document: {
                properties: { site: { $ref: child.iri }, reports: list({ $ref: report.iri }) },
                $defs: { [child.iri]: old.document, [plot.iri]: plot.document, [report.iri]: report.document },
                $comment: JSON.stringify({ arrayDependencies: [{
                    kind: 'array', on: ['site', 'plots'], field: ['reports'], title: ['code'],
                    valueMappings: [{ source: ['code'], target: ['code'] }]
                }] })
            }
        };
        const save = fixture([old, root]);
        const saved = fixture([edited, root]);
        for (const [request, store] of [
            [{ schemas: [edited] }, save.store],
            [{ schemaId: edited.id }, saved.store],
            [{ policyId: 'policy' }, saved.store],
            [{ toolId: 'tool' }, saved.store]
        ]) {
            assert.deepEqual((await checkSchemaReferences(request, owner, store))
                .map(({ level, reason, path }) => [level, reason, path]), [
                ['warning', 'unusable-linked-list', ['site', 'plots']]
            ]);
        }
    });

    for (const order of [['first', 'second'], ['second', 'first']]) {
        it(`keeps the grandchild warning when the parent reuses its child, fields ${order.join(' then ')}`, async () => {
            const leafDocument = { title: 'Leaf', properties: { code: text } };
            const leaf = { id: 'leaf', iri: '#leaf', owner: owner.owner, name: 'Leaf', document: leafDocument };
            const middleDocument = { title: 'Middle', properties: { nested: { $ref: leaf.iri } }, $defs: { [leaf.iri]: leafDocument } };
            const middle = { id: 'middle', iri: '#middle', owner: owner.owner, name: 'Middle', document: middleDocument };
            const root = {
                ...parent,
                document: {
                    properties: Object.fromEntries([...order.map(name => [name, { $ref: middle.iri }]), ['taxNumber', text]]),
                    $defs: { [middle.iri]: middleDocument, [leaf.iri]: leafDocument },
                    allOf: [{
                        if: { properties: { first: { properties: { nested: { properties: { code: { const: 'Forest' } }, required: ['code'] } }, required: ['nested'] } }, required: ['first'] },
                        then: { properties: { taxNumber: text } }
                    }]
                }
            };
            const edited = { ...leaf, document: { title: 'Leaf', properties: {} } };
            for (const [request, rows] of [
                [{ schemas: [edited] }, [leaf, middle, root]],
                [{ schemaId: leaf.id }, [edited, middle, root]]
            ]) {
                const findings = await checkSchemaReferences(request, owner, fixture(rows).store);
                assert.deepEqual(findings.map(({ reason, path }) => [reason, path]),
                    [['missing-condition-predicate', ['first', 'nested', 'code']]]);
                assert.match(findings[0].message, /in schema "Leaf"/);
            }
        });
    }

    it('names the intermediate field that became a list on Save all', async () => {
        const reportDocument = { title: 'Report', properties: { country: text } };
        const report = { id: 'report', iri: '#report', owner: owner.owner, name: 'Report', document: reportDocument };
        const single = { title: 'Address', properties: { code: text, reports: { $ref: report.iri } }, $defs: { [report.iri]: reportDocument } };
        const address = { ...child, document: single };
        const root = {
            ...parent,
            document: {
                properties: { address: { $ref: address.iri } },
                $defs: { [address.iri]: single, [report.iri]: reportDocument },
                allOf: [{
                    if: { properties: { address: { properties: { code: { const: 'Forest' } }, required: ['code'] } }, required: ['address'] },
                    else: { properties: { address: { properties: { reports: { properties: { country: false } } } } } }
                }]
            }
        };
        const rows = [report, address, root];
        const repeatable = { ...address, document: { ...single, properties: { ...single.properties, reports: { type: 'array', items: { $ref: report.iri } } } } };
        const findings = await checkSchemaReferences({ schemas: [repeatable] }, owner, fixture(rows).store);
        assert.deepEqual(findings.map(({ reason, path }) => [reason, path]), [['changed-condition-rule', ['address', 'reports']]]);
        assert.match(findings[0].message, /"address → reports" in schema "Address" holds a list and the condition is written for one value there/);
        assert.deepEqual(await checkSchemaReferences({ schemas: [{ ...address, document: { ...single, description: 'Edited' } }] }, owner, fixture(rows).store), []);
    });

    it('keeps the general text when a list target is still written for its rows and the IF path starts to cross a list', async () => {
        const place = { title: 'Place', properties: { mode: text } };
        const entry = { title: 'Entry', properties: { country: text } };
        const single = { title: 'Site', properties: { address: { $ref: '#place' }, reports: { type: 'array', items: { $ref: '#entry' } } }, $defs: { '#place': place, '#entry': entry } };
        const site = { id: 'site', iri: '#site', owner: owner.owner, name: 'Site', document: single };
        const root = {
            ...parent,
            document: {
                properties: { site: { $ref: site.iri } },
                $defs: { [site.iri]: single, '#place': place, '#entry': entry },
                allOf: [{
                    if: { properties: { site: { properties: { address: { properties: { mode: { const: 'Forest' } }, required: ['mode'] } }, required: ['address'] } }, required: ['site'] },
                    else: { properties: { site: { properties: { reports: { items: { properties: { country: false } } } } } } }
                }]
            }
        };
        const repeated = { ...site, document: { ...single, properties: { ...single.properties, address: { type: 'array', items: { $ref: '#place' } } } } };
        const findings = await checkSchemaReferences({ schemas: [repeated] }, owner, fixture([site, root]).store);
        assert.deepEqual(findings.map(({ reason, path }) => [reason, path]), [['changed-condition-rule', ['site', 'reports', 'country']]]);
        assert.doesNotMatch(findings[0].message, /written for one value/);
        assert.deepEqual(await checkSchemaReferences({ schemas: [{ ...site, document: { ...single, description: 'Edited' } }] }, owner, fixture([site, root]).store), []);
    });

    it('uses the parent and child from the same batch when they are repaired together', async () => {
        const { store } = fixture();
        const repaired = structuredClone(parent);
        repaired.document.allOf[0].then.properties.address.required = ['state'];
        assert.deepEqual(await checkSchemaReferences({
            schemas: [repaired, { ...child, document: state }]
        }, owner, store), []);
    });

    it('shows every warning of an outside parent it reads on Save all', async () => {
        const report = { id: 'report', iri: '#report', owner: owner.owner, name: 'Report', document: state };
        const both = structuredClone(parent);
        both.document.properties.report = { $ref: report.iri };
        both.document.$defs[report.iri] = state;
        both.document.allOf[0].then.properties.report = { required: ['country'] };
        const findings = await checkSchemaReferences({ schemas: [{ ...child, document: state }] }, owner,
            fixture([child, report, both]).store);
        assert.deepEqual(findings.map(({ reason, path }) => [reason, path.join('.')]).sort(), [
            ['missing-condition-target', 'address.country'],
            ['missing-condition-target', 'report.country']
        ]);
    });

    it('matches a sent schema ID to its stored record regardless of letter case', async () => {
        const stored = { ...child, id: '64aa00000000000000000abc' };
        const { calls, store } = fixture([stored, parent]);
        const findings = await checkSchemaReferences({
            schemas: [{ ...stored, id: stored.id.toUpperCase(), document: state }]
        }, owner, store);
        assert.deepEqual(calls, [[child.iri]]);
        assert.deepEqual(findings.map(f => f.path), [['address', 'country']]);
    });

    it('skips parent reads for clean metadata edits', async () => {
        const { calls, store } = fixture();
        assert.deepEqual(await checkSchemaReferences({
            schemas: [{ ...child, name: 'Renamed', document: { ...country, description: 'New description' } }]
        }, owner, store), []);
        assert.deepEqual(calls, []);
    });

    it('skips parent reads when the editor rewrites the field order of an older schema', async () => {
        const legacy = { properties: { country: { ...text, $comment: '{"term":"country"}' } }, required: ['country'] };
        const edited = { ...legacy, description: 'New description',
            properties: { country: { ...text, $comment: '{"term":"country","orderPosition":0}' } } };
        const { calls, store } = fixture([{ ...child, document: legacy }, parent]);
        assert.deepEqual(await checkSchemaReferences({ schemas: [{ ...child, document: edited }] }, owner, store), []);
        assert.deepEqual(calls, []);
    });

    it('includes parents when only the comparison field format changes', async () => {
        const withComparison = structuredClone(parent);
        withComparison.document.allOf[0].if = {
            properties: { address: { properties: { country: { const: 'Forest' } }, required: ['country'] } },
            required: ['address']
        };
        const { calls, store } = fixture([child, withComparison]);
        const changed = { ...country, properties: { country: { ...text, format: 'date' } } };
        assert.deepEqual((await checkSchemaReferences({ schemas: [{ ...child, document: changed }] }, owner, store))
            .map(f => f.reason), ['invalid-condition-value']);
        assert.deepEqual(calls, [[child.iri]]);
    });

    it('warns after making a target required by its own child condition truly optional', async () => {
        const address = Schema.fromDocument({ ...country, properties: { ...country.properties, mode: text } });
        const mode = address.fields.find(field => field.name === 'mode');
        const countryField = address.fields.find(field => field.name === 'country');
        address.update(address.fields, [{
            ifCondition: { field: mode, fieldValue: 'Forest' },
            thenFields: [countryField], elseFields: []
        }], true);
        const storedAddress = { ...child, document: address.document };
        const storedParent = structuredClone(parent);
        storedParent.document.$defs[child.iri] = storedAddress.document;
        storedParent.document.allOf[0].if = {
            properties: { address: { properties: { mode: { const: 'Forest' } }, required: ['mode'] } },
            required: ['address']
        };
        const { calls, store } = fixture([storedAddress, storedParent]);

        assert.deepEqual(await checkSchemaReferences({ schemaId: child.id }, owner, store), []);
        countryField.required = false;
        address.update(address.fields, address.conditions, true);
        const findings = await checkSchemaReferences({ schemas: [{ ...child, document: address.document }] }, owner, store);

        assert.deepEqual(findings.map(finding => [finding.level, finding.reason, finding.path]), [
            ['warning', 'changed-condition-rule', ['address', 'country']]
        ]);
        assert.deepEqual(calls, [[child.iri], [child.iri]]);
    });

    it('does not replace the published IRI or write unsent draft updates in a version batch', async () => {
        const { calls, store } = fixture([{ ...child, status: 'PUBLISHED' }, parent]);
        const draft = { iri: '#copied', document: structuredClone(parent.document) };
        assert.deepEqual(await checkSchemaReferences({ schemas: [
            draft, { ...parent, name: 'Edited' }, { ...child, document: state }
        ] }, owner, store), []);
        assert.deepEqual(calls, []);
    });

    it('checks current saved parent rules without requiring a pending change', async () => {
        const { calls, store } = fixture([{ ...child, document: state }, parent]);
        const findings = await checkSchemaReferences({ schemaId: child.id }, owner, store);
        assert.equal(findings[0].reason, 'missing-condition-target');
        assert.deepEqual(calls, [[child.iri]]);
    });

    it('batches package dependency reads and checks only candidate package drafts', async () => {
        const calls = [];
        const findPackageChildren = async (iris, topic) => {
            calls.push([iris, topic]);
            return [{ ...child, status: 'PUBLISHED', document: state }];
        };
        const { store } = fixture([parent], { findPackageChildren });
        for (const request of [{ policyId: 'policy' }, { toolId: 'tool' }]) {
            assert.deepEqual((await checkSchemaReferences(request, owner, store)).map(f => f.path), [['address', 'country']]);
        }
        assert.deepEqual(calls, [[[child.iri], 'topic'], [[child.iri], 'topic']]);
    });

    it('reads a public published schema or an active system schema without revealing a private parent', async () => {
        for (const visibility of [{ status: 'PUBLISHED', owner: 'other' }, { system: true, active: true, owner: undefined }]) {
            const hiddenParent = { ...parent, owner: 'other' };
            const { store } = fixture([{ ...child, ...visibility, document: state }, hiddenParent]);
            assert.deepEqual(await checkSchemaReferences({ schemaId: child.id }, owner, store), []);
        }
        const { store } = fixture([{ ...child, owner: 'other' }]);
        await assert.rejects(checkSchemaReferences({ schemaId: child.id }, owner, store), /Schema not found/);
    });

    it('returns no diagnostics for a working package', async () => {
        assert.deepEqual(await checkSchemaReferences({ toolId: 'tool' }, owner, fixture().store), []);
    });

    it('checks a policy only for a user Guardian lets open it', async () => {
        const broken = { ...child, document: state };
        const asked = [];
        const allowed = fixture([broken, parent], { canAccessPolicy: async id => { asked.push(id); return true; } });
        const findings = await checkSchemaReferences({ policyId: 'policy' }, owner, allowed.store);
        assert.deepEqual(asked, ['policy']);
        assert.ok(findings.some(finding => finding.level === 'warning'));

        let read = false;
        const denied = fixture([broken, parent], {
            canAccessPolicy: async () => false,
            findPackage: async () => { read = true; return { topicId: 'topic', schemas: [broken, parent] }; }
        });
        await assert.rejects(checkSchemaReferences({ policyId: 'policy' }, owner, denied.store), /Policy or tool not found/);
        assert.equal(read, false);
    });
});
