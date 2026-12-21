/**
 * Native MathBlock companion for VM0010 Eqs. (40)-(41) — reintroduced
 * 2026-12-13 after the C1 removal, now against the packaged subject schema.
 *
 * Why this validates offline where the first attempt did not (live Guardian
 * import/publication remains pending - see P0 register D3): Guardian's
 * MathBlock validator (block-validators/blocks/math-block.ts,
 * validateSchemaPaths) resolves variable paths against the input schema's
 * deep-field map. With inputSchema = '#vm0010-project-description-subject'
 * (packaged by the parity-fixed builder, review M1) the deep fields are the
 * bare subject-relative paths the runtime also resolves against the
 * extracted credentialSubject. The second test proves every companion field
 * exists in that deep-field map; the third proves numerical equivalence to
 * the authoritative customLogic module. Authoritative logic remains in
 * charge: the companion is defaultActive:false and writes no outputs.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SLICE_DIR, loadSlicePolicy, walkBlocks, runExpression, asDocument } from './_artifact.mjs';

const TAG = 'vm0010_mathblock_net_benefits_84';
const SUBJECT_IRI = '#vm0010-project-description-subject';
const EXPECTED_FIELDS = ['cFuel', 'dcNetBsl', 'dcNetPrj', 'lfMe', 'uTotal'];

function findByTag(root, tag) {
    let found = null;
    walkBlocks(root, (n) => { if (n.tag === tag) found = n; });
    return found;
}

function companion() {
    const config = JSON.parse(readFileSync(join(SLICE_DIR, 'policy.config.json'), 'utf8'));
    const block = findByTag(config.policy.config, TAG);
    assert.ok(block, `${TAG} must exist in policy.config.json`);
    return block;
}

function deepPaths(document) {
    const paths = new Set();
    (function walkProps(props, prefix) {
        for (const [key, value] of Object.entries(props || {})) {
            const path = prefix ? `${prefix}.${key}` : key;
            paths.add(path);
            if (value && typeof value === 'object') {
                if (value.properties) walkProps(value.properties, path);
                if (value.items && typeof value.items === 'object' && value.items.properties) {
                    walkProps(value.items.properties, path);
                }
            }
        }
    })(document.properties, '');
    return paths;
}

function resolveByPath(subject, field) {
    return field.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), subject);
}

test('companion structure: subject inputSchema, inactive, no outputs', () => {
    const block = companion();
    assert.equal(block.blockType, 'mathBlock');
    assert.equal(block.defaultActive, false);
    assert.equal(block.inputSchema, SUBJECT_IRI);
    assert.equal(block.outputSchema, SUBJECT_IRI);
    assert.deepEqual(block.expression.outputs, []);
    assert.deepEqual(block.expression.variables.map((v) => v.field), EXPECTED_FIELDS);
    assert.deepEqual(block.expression.variables.map((v) => v.name),
        ['CFuel', 'DCNetBsl', 'DCNetPrj', 'LFMe', 'UTotal']);
    assert.deepEqual(block.expression.formulas.map((f) => f.name), ['ER', 'CR']);
    // Review M3 (2026-12-13): pin the exact bodies and relationships so a
    // wrong operator or swapped input cannot pass on substring checks alone.
    const [er, cr] = block.expression.formulas;
    assert.equal(er.body, '\\left(\\operatorname{CFuel}-\\min\\left(0,\\operatorname{DCNetBsl}\\right)+\\min\\left(0,\\operatorname{DCNetPrj}\\right)\\right)\\times\\left(1-\\operatorname{LFMe}\\right)\\times\\left(1-\\operatorname{UTotal}\\right)');
    assert.equal(cr.body, '\\left(\\max\\left(0,\\operatorname{DCNetPrj}\\right)-\\max\\left(0,\\operatorname{DCNetBsl}\\right)\\right)\\times\\left(1-\\operatorname{UTotal}\\right)');
    assert.deepEqual(er.relationships, ['CFuel', 'DCNetBsl', 'DCNetPrj', 'LFMe', 'UTotal']);
    assert.deepEqual(cr.relationships, ['DCNetBsl', 'DCNetPrj', 'UTotal']);
    const varNames = block.expression.variables.map((v) => v.name);
    for (const formula of block.expression.formulas) {
        const operatorNames = [...formula.body.matchAll(/\\operatorname\{([^}]+)\}/g)].map((m) => m[1]);
        assert.deepEqual(new Set(operatorNames), new Set(formula.relationships), `${formula.name}: operatorname names must equal relationships`);
        for (const name of formula.relationships) {
            assert.ok(varNames.includes(name), `${formula.name}: relationship ${name} must be a declared variable`);
        }
    }
});

test('every companion field exists in the packaged subject deep-field map (publish gate)', () => {
    const { schemas } = loadSlicePolicy();
    const subject = schemas.get(SUBJECT_IRI);
    assert.ok(subject, `packaged ${SUBJECT_IRI} must exist (builder parity)`);
    const paths = deepPaths(subject.document);
    for (const field of EXPECTED_FIELDS) {
        assert.ok(paths.has(field), `${field} must be a deep field of ${SUBJECT_IRI}`);
    }
});

test('numerical equivalence to calculate-net-benefits-84.js (Eqs. 40-41)', () => {
    const block = companion();
    const { policy } = loadSlicePolicy();
    const logicBlock = findByTag(policy.config, 'vm0010_calculate_net_benefits_84');
    assert.ok(logicBlock && typeof logicBlock.expression === 'string', 'packaged logic expression must exist');

    const cases = [
        { subject: { id: 'p1', monitoringYear: 2026, cFuel: 100, dcNetBsl: -20, dcNetPrj: -10, lfMe: 0.1, uTotal: 0.2 }, er: 79.2, cr: 0 },
        { subject: { id: 'p2', monitoringYear: 2026, cFuel: 50, dcNetBsl: 30, dcNetPrj: 80, lfMe: 0, uTotal: 0.5 }, er: 25, cr: 25 },
    ];
    for (const { subject, er, cr } of cases) {
        // Values the runtime would resolve from the companion's linked fields.
        const v = Object.fromEntries(block.expression.variables.map((link) => [link.name, resolveByPath(subject, link.field)]));
        const companionEr = (v.CFuel - Math.min(0, v.DCNetBsl) + Math.min(0, v.DCNetPrj)) * (1 - v.LFMe) * (1 - v.UTotal);
        const companionCr = (Math.max(0, v.DCNetPrj) - Math.max(0, v.DCNetBsl)) * (1 - v.UTotal);
        assert.ok(Math.abs(companionEr - er) < 1e-9, `ER anchor ${er}, got ${companionEr}`);
        assert.ok(Math.abs(companionCr - cr) < 1e-9, `CR anchor ${cr}, got ${companionCr}`);

        // Authoritative module on the same subject must agree exactly.
        const moduleOut = runExpression(logicBlock.expression, { documents: [asDocument(subject)] });
        assert.ok(Math.abs(moduleOut.erTco2e - companionEr) < 1e-9, `module ER ${moduleOut.erTco2e} != companion ${companionEr}`);
        assert.ok(Math.abs(moduleOut.crTco2e - companionCr) < 1e-9, `module CR ${moduleOut.crTco2e} != companion ${companionCr}`);
    }
});

test('documented precondition: module treats missing lfMe/uTotal as no multiplier', () => {
    const { policy } = loadSlicePolicy();
    const logicBlock = findByTag(policy.config, 'vm0010_calculate_net_benefits_84');
    const subject = { id: 'p3', monitoringYear: 2026, cFuel: 10, dcNetBsl: 0, dcNetPrj: 0 };
    const moduleOut = runExpression(logicBlock.expression, { documents: [asDocument(subject)] });
    assert.equal(moduleOut.erTco2e, 10);
    assert.equal(moduleOut.crTco2e, 0);
});
