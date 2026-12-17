/**
 * Native MathBlock companion for ACM0010 Eq. (35) — reintroduced
 * 2026-12-13 after the C1 removal, now against the packaged subject schema.
 *
 * Why this validates offline where the first attempt did not (live Guardian
 * import/publication remains pending - see P0 register D3): Guardian's
 * MathBlock validator (block-validators/blocks/math-block.ts,
 * validateSchemaPaths) resolves variable paths against the input schema's
 * deep-field map. With inputSchema = '#acm0010-project-description-subject'
 * the deep fields are the bare subject-relative paths the runtime also
 * resolves against the extracted credentialSubject. The parity test proves
 * every companion field exists in that map. Equivalence is proven against
 * the Eq. (35) expression as implemented at calculate-er.js:579
 * (mdTCo2e = bgBurnt * wCh4 * 0.00067 * gwpCh4); calculate-er.js as a whole
 * is not a pure Eq. (35) module (it recomputes BE/PE/LE), so no full-module
 * run is attempted here. The companion is defaultActive:false, writes no
 * outputs, and the customLogic block remains authoritative.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SLICE_DIR, loadSlicePolicy } from './_artifact.mjs';

const TAG = 'acm0010_mathblock_md_eq35';
const SUBJECT_IRI = '#acm0010-project-description-subject';
const EXPECTED_FIELDS = [
    'methaneCapture.biogasVolumeM3PerYear',
    'methaneCapture.methaneVolumeFraction',
    'parameters.globalWarmingPotentialCh4',
];

function findByTag(node, tag) {
    let found = null;
    (function walk(n) {
        if (Array.isArray(n)) n.forEach(walk);
        else if (n && typeof n === 'object') {
            if (n.tag === tag) found = n;
            Object.values(n).forEach(walk);
        }
    })(node);
    return found;
}

function companion() {
    const config = JSON.parse(readFileSync(join(SLICE_DIR, 'policy.config.json'), 'utf8'));
    const block = findByTag(config.policy.config, TAG);
    assert.ok(block, `${TAG} must exist in policy.config.json`);
    return block;
}

function deepPaths(document) {
    // Mirrors Guardian Schema.getDeepFields(): nested objects are reached
    // through $ref -> $defs resolution (the companion embeds $defs; see
    // build-policy.mjs), inline objects/arrays are walked directly.
    const paths = new Set();
    const defs = document.$defs || {};
    (function walkProps(props, prefix) {
        for (const [key, value] of Object.entries(props || {})) {
            const path = prefix ? `${prefix}.${key}` : key;
            paths.add(path);
            if (value && typeof value === 'object') {
                const target = value.$ref ? defs[value.$ref] : value;
                if (target && target.properties) walkProps(target.properties, path);
                if (value.items && typeof value.items === 'object') {
                    const item = value.items.$ref ? defs[value.items.$ref] : value.items;
                    if (item && item.properties) walkProps(item.properties, path);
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
    assert.deepEqual(block.expression.variables.map((v) => v.name), ['BGBurnt', 'WCH4', 'GWPCH4']);
    assert.deepEqual(block.expression.formulas.map((f) => f.name), ['MDY']);
    // Review M3 (2026-12-13): pin the exact body and its relationships so a
    // wrong operator or swapped input cannot pass on substring checks alone.
    const formula = block.expression.formulas[0];
    assert.equal(formula.body, '\\operatorname{BGBurnt}\\times \\operatorname{WCH4}\\times 0.00067\\times \\operatorname{GWPCH4}');
    assert.deepEqual(formula.relationships, ['BGBurnt', 'WCH4', 'GWPCH4']);
    const operatorNames = [...formula.body.matchAll(/\\operatorname\{([^}]+)\}/g)].map((m) => m[1]);
    assert.deepEqual(new Set(operatorNames), new Set(formula.relationships), 'operatorname names must equal relationships');
    for (const name of formula.relationships) {
        assert.ok(block.expression.variables.some((v) => v.name === name), `relationship ${name} must be a declared variable`);
    }
});

test('every companion field exists in the packaged subject deep-field map (publish gate)', () => {
    const { schemas } = loadSlicePolicy();
    const subject = schemas.get(SUBJECT_IRI);
    assert.ok(subject, `packaged ${SUBJECT_IRI} must exist`);
    const paths = deepPaths(subject.document);
    for (const field of EXPECTED_FIELDS) {
        assert.ok(paths.has(field), `${field} must be a deep field of ${SUBJECT_IRI}`);
    }
});

test('Eq. (35) equivalence anchors (calculate-er.js:579 transcription)', () => {
    const block = companion();
    const cases = [
        { subject: { methaneCapture: { biogasVolumeM3PerYear: 1000, methaneVolumeFraction: 0.6 }, parameters: { globalWarmingPotentialCh4: 28 } }, expected: 11.256 },
        { subject: { methaneCapture: { biogasVolumeM3PerYear: 0, methaneVolumeFraction: 0.5 }, parameters: { globalWarmingPotentialCh4: 28 } }, expected: 0 },
        { subject: { methaneCapture: { biogasVolumeM3PerYear: 2500, methaneVolumeFraction: 0.75 }, parameters: { globalWarmingPotentialCh4: 25 } }, expected: 31.40625 },
    ];
    for (const { subject, expected } of cases) {
        const v = Object.fromEntries(block.expression.variables.map((link) => [link.name, resolveByPath(subject, link.field)]));
        const mdy = v.BGBurnt * v.WCH4 * 0.00067 * v.GWPCH4;
        assert.ok(Math.abs(mdy - expected) < 1e-12, `MDY anchor ${expected}, got ${mdy}`);
    }
});
