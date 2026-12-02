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
        assert.deepEqual(findings.map(f => [f.level, f.path]), [['error', ['address', 'country']]]);
    });

    it('uses the parent and child from the same batch when they are repaired together', async () => {
        const { store } = fixture();
        const repaired = structuredClone(parent);
        repaired.document.allOf[0].then.properties.address.required = ['state'];
        assert.deepEqual(await checkSchemaReferences({
            schemas: [repaired, { ...child, document: state }]
        }, owner, store), []);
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
            ['warning', 'optional-condition-target', ['address', 'country']]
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

    it('reports existing damage on the published path and ignores damage through a sibling', async () => {
        const sibling = { ...child, id: 'report', iri: '#report', document: state };
        const both = structuredClone(parent);
        both.document.properties.report = { $ref: sibling.iri };
        both.document.$defs[sibling.iri] = state;
        both.document.allOf[0].then.properties.report = { required: ['country'] };

        const clean = fixture([child, sibling, both]);
        assert.deepEqual(await checkSchemaReferences({ schemaId: child.id, action: 'publish' }, owner, clean.store), []);

        both.document.$defs[child.iri] = state;
        const broken = fixture([{ ...child, document: state }, sibling, both]);
        const findings = await checkSchemaReferences({ schemaId: child.id, action: 'publish' }, owner, broken.store);
        assert.deepEqual(findings.map(f => f.path), [['address', 'country']]);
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
        assert.ok(findings.some(finding => finding.level === 'error'));

        let read = false;
        const denied = fixture([broken, parent], {
            canAccessPolicy: async () => false,
            findPackage: async () => { read = true; return { topicId: 'topic', schemas: [broken, parent] }; }
        });
        await assert.rejects(checkSchemaReferences({ policyId: 'policy' }, owner, denied.store), /Policy or tool not found/);
        assert.equal(read, false);
    });
});
