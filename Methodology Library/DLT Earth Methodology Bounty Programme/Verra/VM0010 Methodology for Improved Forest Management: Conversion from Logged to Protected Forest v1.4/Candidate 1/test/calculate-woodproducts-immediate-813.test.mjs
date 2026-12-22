/**
 * Tests for VM0010 v1.4 Section 8.1.3, Equation (9) - immediate wood-product
 * emissions (explicit-input kernel; B01 volume-to-class allocation NOT done):
 *
 *   DC_WP0,i|BSL = SUM_k ( C_EX,i,k|BSL * (WW_k + SLF_k) )                (9)
 *
 * Source: PHASE3-CALCULATION-SPEC.md, Equation (9) (S1 p.25). Class carbon
 * C_EX,i,k|BSL is an explicitly verified input; it must reconcile to the
 * total extracted carbon (Eq (8) sum). No factor defaults are invented:
 * missing WW/SLF (in particular for an "other" class row) must reject.
 *
 * Independent test (spec): classes 20 and 10 tC/ha, WW 0.19, SLF 0.12 and
 * 0.06 -> 20*0.31 + 10*0.25 = 8.7 tC/ha.
 *
 * The expression executed here is read back out of the built VM0010.policy.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadSlicePolicy, walkBlocks, runExpression, asDocument } from './_artifact.mjs';

const { policy } = loadSlicePolicy();

function immediateExpression() {
    let found = null;
    walkBlocks(policy.config, (node) => {
        if (node.blockType === 'customLogicBlock' && node.outputSchema === '#wood-products-immediate-813-subject') {
            found = node.expression;
        }
    });
    assert.ok(found, 'the Section 8.1.3 Eq (9) customLogicBlock must exist in the artifact');
    return found;
}

function projectDescription(entries) {
    return {
        id: 'vm0010-813-immediate-test',
        monitoringYear: 2026,
        woodProductsImmediate: entries,
    };
}

const SPEC_ENTRY = {
    stratum: 1,
    totalCExJiBsl: 30,
    classes: [
        { productClass: 'sawnwood', cExKJiBsl: 20, wwK: 0.19, slfK: 0.12 },
        { productClass: 'woodbasePanels', cExKJiBsl: 10, wwK: 0.19, slfK: 0.06 },
    ],
};

function run(entries) {
    return runExpression(immediateExpression(), {
        documents: [asDocument(projectDescription(entries))],
    });
}

test('the Eq (9) block is wired to the right schema and role', () => {
    let block = null;
    walkBlocks(policy.config, (n) => {
        if (n.blockType === 'customLogicBlock' && n.outputSchema === '#wood-products-immediate-813-subject') block = n;
    });
    assert.ok(block, 'policy must contain the Section 8.1.3 Eq (9) customLogicBlock');
    assert.deepEqual(block.permissions, ['Project Proponent']);
    assert.equal(block.documentSigner, 'owner');
    assert.equal(block.onErrorAction, 'stop');
    assert.equal(block.children.length, 1);
    assert.equal(block.children[0].blockType, 'documentsSourceAddon');
    assert.equal(block.children[0].schema, '#vm0010-project-description-subject');
});

test('Eq (9) spec anchor: 20*(0.19+0.12) + 10*(0.19+0.06) = 8.7 tC/ha', () => {
    const result = run([SPEC_ENTRY]);
    assert.equal(result.ref, 'vm0010-813-immediate-test');
    const row = result.rows[0];
    assert.equal(row.stratum, 1);
    assert.ok(Math.abs(row.classes[0].termTCo2eHa - 6.2) < 1e-12);
    assert.ok(Math.abs(row.classes[1].termTCo2eHa - 2.5) < 1e-12);
    assert.ok(Math.abs(row.dcWp0JiBsl - 8.7) < 1e-12, `got ${row.dcWp0JiBsl}`);
    assert.ok(Math.abs(result.totalDCWp0TCo2eHa - 8.7) < 1e-12);
});

test('missing class carbon rejects (no automatic allocation, B01)', () => {
    const entry = {
        stratum: 1,
        totalCExJiBsl: 30,
        classes: [{ productClass: 'sawnwood', wwK: 0.19, slfK: 0.12 }],
    };
    assert.throws(() => run([entry]), /class carbon|C_EX,i,k/);
});

test('class carbon that does not reconcile to the total rejects', () => {
    const entry = {
        stratum: 1,
        totalCExJiBsl: 30,
        classes: [{ productClass: 'sawnwood', cExKJiBsl: 20, wwK: 0.19, slfK: 0.12 }],
    };
    assert.throws(() => run([entry]), /reconcil/);
});

test('missing WW or SLF rejects (no invented defaults)', () => {
    for (const cls of [
        { productClass: 'sawnwood', cExKJiBsl: 30, slfK: 0.12 },
        { productClass: 'sawnwood', cExKJiBsl: 30, wwK: 0.19 },
    ]) {
        assert.throws(() => run([{ stratum: 1, totalCExJiBsl: 30, classes: [cls] }]));
    }
});

test('an "other" row with explicit WW/SLF is accepted; without SLF it rejects', () => {
    const ok = run([{
        stratum: 2,
        totalCExJiBsl: 10,
        classes: [{ productClass: 'other', cExKJiBsl: 10, wwK: 0.1, slfK: 0.1 }],
    }]);
    assert.ok(Math.abs(ok.rows[0].dcWp0JiBsl - 2) < 1e-12);
    assert.throws(() => run([{
        stratum: 2,
        totalCExJiBsl: 10,
        classes: [{ productClass: 'other', cExKJiBsl: 10, wwK: 0.1 }],
    }]));
});

test('WW+SLF above 1 and out-of-range fractions reject', () => {
    const bad = [
        { productClass: 'sawnwood', cExKJiBsl: 10, wwK: 0.6, slfK: 0.5 },
        { productClass: 'sawnwood', cExKJiBsl: 10, wwK: -0.1, slfK: 0.1 },
        { productClass: 'sawnwood', cExKJiBsl: 10, wwK: 0.1, slfK: 1.1 },
    ];
    for (const cls of bad) {
        assert.throws(() => run([{ stratum: 1, totalCExJiBsl: 10, classes: [cls] }]));
    }
});

test('duplicate stratum and duplicate class rows reject', () => {
    assert.throws(() => run([SPEC_ENTRY, SPEC_ENTRY]));
    const dupClass = {
        stratum: 1,
        totalCExJiBsl: 30,
        classes: [
            { productClass: 'sawnwood', cExKJiBsl: 20, wwK: 0.19, slfK: 0.12 },
            { productClass: 'sawnwood', cExKJiBsl: 10, wwK: 0.19, slfK: 0.06 },
        ],
    };
    assert.throws(() => run([dupClass]));
});

test('negative or non-finite inputs and unknown classes reject', () => {
    const bad = [
        [{ stratum: 1, totalCExJiBsl: -1, classes: [] }],
        [{ stratum: 1, totalCExJiBsl: 10, classes: [{ productClass: 'sawnwood', cExKJiBsl: -10, wwK: 0.1, slfK: 0.1 }] }],
        [{ stratum: 1, totalCExJiBsl: 10, classes: [{ productClass: 'unknownClass', cExKJiBsl: 10, wwK: 0.1, slfK: 0.1 }] }],
    ];
    for (const entries of bad) {
        assert.throws(() => run(entries));
    }
});

test('null product-class entries reject with a domain error (L-NEW-2)', () => {
    assert.throws(
        () => run([{ stratum: 1, totalCExJiBsl: 10, classes: [null] }]),
        /product class entries must be objects/,
    );
    // Null stratum entries likewise reject with a domain error (re-review #4 F4).
    assert.throws(
        () => run([null]),
        /woodProductsImmediate entries must be objects/,
    );
});

test('stratum identifiers support arbitrary counts beyond 3 (spec L38; re-review #4 F1)', () => {
    const result = run([{ ...SPEC_ENTRY, stratum: 4 }]);
    assert.equal(result.rows[0].stratum, 4);
    assert.ok(Math.abs(result.rows[0].dcWp0JiBsl - 8.7) < 1e-12, `got ${result.rows[0].dcWp0JiBsl}`);
});
