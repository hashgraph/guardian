import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CALCULATION_SCRIPT, DOCUMENTATION_ENTRIES, ROLES, buildConfig, buildFormulaConfig } from './docs-demo-policy.mjs';
import { policiesToDelete } from './docs-demo-cleanup.mjs';

const schemas = Object.fromEntries(['contact', 'site', 'details', 'emissions', 'report', 'calculation', 'estimate', 'verification']
    .map((name) => [name, { iri: `#${name}` }]));

const blocksOf = (block) => [block, ...(block.children ?? []).flatMap(blocksOf)];
const config = buildConfig(schemas);
const blocks = blocksOf(config);
const blockByTag = (tag) => blocks.find((block) => block.tag === tag);

// Runs the Custom Logic script of the demo chain the way the block does: `documents` in, `done` out.
const runCalculation = (emissions) => {
    let result;
    const documents = [{ document: { credentialSubject: [{ details: { project_name: 'Riverside' }, emissions }] } }];
    new Function('documents', 'done', CALCULATION_SCRIPT)(documents, (output) => { result = output; });
    return result;
};

describe('the Custom Logic script of the demo chain', () => {
    it('deducts the leakage from the net reductions', () => {
        assert.deepEqual(runCalculation({ baseline_emissions: 1200, project_emissions: 200, leakage_rate: 5 }), {
            project_name: 'Riverside', net_reductions: 1000, leakage_deduction: 50, adjusted_reductions: 950,
        });
    });

    it('fails on a leakage above 100%, which is what makes the preview incomplete', () => {
        assert.throws(() => runCalculation({ baseline_emissions: 1200, project_emissions: 200, leakage_rate: 120 }), /cannot be more than 100%/);
    });
});

describe('the demo policy blocks', () => {
    it('have unique tags, which the API and the documentation entries address them by', () => {
        const tags = blocks.map((block) => block.tag).filter(Boolean);
        assert.deepEqual(tags.filter((tag, index) => tags.indexOf(tag) !== index), []);
    });

    it('use only the schemas of the demo and only the roles of the policy', () => {
        const iris = new Set(Object.values(schemas).map((schema) => schema.iri));
        const used = blocks.flatMap((block) => [block.schema, block.inputSchema, block.outputSchema, block.presetSchema]).filter(Boolean);
        assert.ok(used.length > 0);
        assert.deepEqual(used.filter((iri) => !iris.has(iri)), []);
        const roles = new Set([...Object.values(ROLES), 'NO_ROLE', 'ANY_ROLE']);
        assert.deepEqual(blocks.flatMap((block) => block.permissions).filter((role) => !roles.has(role)), []);
    });

    it('chain the report form to the calculation and the estimate, in this order', () => {
        const proponentChain = config.children.find((block) => block.tag === 'proponent_page').children.map((block) => block.tag);
        assert.deepEqual(proponentChain.filter((tag) => ['submit_report', 'calculate_reductions', 'estimate_credits', 'save_estimate'].includes(tag)),
            ['submit_report', 'calculate_reductions', 'estimate_credits', 'save_estimate']);
    });

    it('preset the Verify form from the report, with one read-only mapping', () => {
        const verify = blockByTag('verify_report');
        assert.equal(verify.presetSchema, schemas.report.iri);
        assert.deepEqual(verify.presetFields.filter((mapping) => mapping.readonly).map((mapping) => mapping.name), ['project_name']);
    });
});

describe('the documentation entries', () => {
    it('point at the blocks of the policy, but one: the broken alias of the screenshot', () => {
        const missing = DOCUMENTATION_ENTRIES.filter((entry) => !blockByTag(entry.target)).map((entry) => entry.alias);
        assert.deepEqual(missing, ['legacy-report']);
    });

    it('name the real type of each existing block, so that only the missing one is reported', () => {
        for (const entry of DOCUMENTATION_ENTRIES.filter((item) => blockByTag(item.target))) {
            assert.equal(blockByTag(entry.target).blockType, entry.blockType, entry.alias);
        }
    });

    it('use valid, distinct aliases', () => {
        const aliases = DOCUMENTATION_ENTRIES.map((entry) => entry.alias);
        assert.ok(aliases.every((alias) => /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(alias)));
        assert.equal(new Set(aliases).size, aliases.length);
    });
});

describe('the demo formula', () => {
    const { formulas } = buildFormulaConfig(schemas);

    it('relates items that exist and keeps the first link where the editor expects it', () => {
        const uuids = new Set(formulas.map((item) => item.uuid));
        assert.equal(uuids.size, formulas.length);
        for (const item of formulas) {
            assert.deepEqual((item.relationships ?? []).filter((uuid) => !uuids.has(uuid)), [], item.name);
            assert.deepEqual(item.link, item.links?.[0], item.name);
        }
    });

    it('has an item of each of the four types, so every type chip of the editor has a count', () => {
        assert.deepEqual([...new Set(formulas.map((item) => item.type))].sort(), ['constant', 'formula', 'text', 'variable']);
    });

    it('covers a field link, a table column link, a display condition and a source', () => {
        const links = formulas.flatMap((item) => item.links ?? []);
        assert.ok(links.some((link) => link.columnKey === 'quantity'), 'table column');
        assert.ok(links.some((link) => link.condition), 'display condition');
        assert.ok(formulas.some((item) => item.source?.methodology), 'source');
        assert.ok(links.every((link) => link.entityId === schemas.report.iri));
    });
});

describe('policiesToDelete', () => {
    const policies = [{ name: 'Docs 3.8 demo 123' }, { name: 'Docs 3.8 demo' }, { name: 'Other policy' }, { name: 'My Docs 3.8 demo' }];

    it('selects the policies whose name starts with a prefix, and no other', () => {
        assert.deepEqual(policiesToDelete(policies, ['Docs 3.8 demo']).map((policy) => policy.name), ['Docs 3.8 demo 123', 'Docs 3.8 demo']);
    });

    it('selects nothing without prefixes', () => {
        assert.deepEqual(policiesToDelete(policies, []), []);
    });

    it('leaves a published policy alone, because the product cannot delete it', () => {
        const withPublished = [{ name: 'Docs 3.8 demo 1', status: 'PUBLISH' }, { name: 'Docs 3.8 demo 2', status: 'DRAFT' }];
        assert.deepEqual(policiesToDelete(withPublished, ['Docs 3.8 demo']).map((policy) => policy.name), ['Docs 3.8 demo 2']);
    });
});
