/**
 * Tests for VM0010 v1.4 Section 8.2.3, Equations (38)-(39) - annual and
 * cumulative project net change (kernel on reconciled annual inputs):
 *
 *   DC_NET,t|PRJ = DC_AB,t|PRJ - (DC_DIST-FR,t + DC_DIST,t + DC_DIST-IL,t)  (38)
 *   DC_NET|PRJ   = SUM_{t=1..t*} DC_NET,t|PRJ                              (39)
 *
 * Source: PHASE3-CALCULATION-SPEC.md, Equations (38)-(39) (S1 pp.46-47).
 * Annual bucket values are explicit inputs already normalized by the caller
 * into one-year/event buckets (B05 period mixing remains gated downstream);
 * duplicate years reject. Independent tests (spec): gain 100, fire 10,
 * non-fire 20, illegal 5 -> 65; annual 65, 35 -> cumulative 100.
 *
 * The expression executed here is read back out of the built VM0010.policy.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadSlicePolicy, walkBlocks, runExpression, asDocument } from './_artifact.mjs';

const { policy } = loadSlicePolicy();

function netExpression() {
    let found = null;
    walkBlocks(policy.config, (node) => {
        if (node.blockType === 'customLogicBlock' && node.outputSchema === '#project-net-823-subject') {
            found = node.expression;
        }
    });
    assert.ok(found, 'the Section 8.2.3 Eqs (38)-(39) customLogicBlock must exist in the artifact');
    return found;
}

function run(annualNetChange) {
    return runExpression(netExpression(), {
        documents: [asDocument({ id: 'vm0010-823-test', monitoringYear: 2026, annualNetChange })],
    });
}

test('the Eqs (38)-(39) block is wired to the right schema and role', () => {
    let block = null;
    walkBlocks(policy.config, (n) => {
        if (n.blockType === 'customLogicBlock' && n.outputSchema === '#project-net-823-subject') block = n;
    });
    assert.ok(block, 'policy must contain the Section 8.2.3 customLogicBlock');
    assert.deepEqual(block.permissions, ['Project Proponent']);
    assert.equal(block.documentSigner, 'owner');
    assert.equal(block.onErrorAction, 'stop');
    assert.equal(block.children.length, 1);
    assert.equal(block.children[0].blockType, 'documentsSourceAddon');
    assert.equal(block.children[0].schema, '#vm0010-project-description-subject');
});

test('Eq (38) spec anchor: 100 - (10+20+5) = 65 tCO2e; Eq (39): 65+35 = 100', () => {
    const result = run([
        { year: 2027, dcAbTPrj: 100, dcDistFrTPrj: 10, dcDistTPrj: 20, dcDistIlTPrj: 5 },
        { year: 2028, dcAbTPrj: 35, dcDistFrTPrj: 0, dcDistTPrj: 0, dcDistIlTPrj: 0 },
    ]);
    assert.equal(result.rows.length, 2);
    assert.ok(Math.abs(result.rows[0].dcNetTPrj - 65) < 1e-12);
    assert.ok(Math.abs(result.rows[1].dcNetTPrj - 35) < 1e-12);
    assert.ok(Math.abs(result.totalDCNetPrjTCo2e - 100) < 1e-12, `got ${result.totalDCNetPrjTCo2e}`);
});

test('signed results are retained (losses may exceed gains)', () => {
    const result = run([{ year: 2027, dcAbTPrj: 10, dcDistFrTPrj: 25, dcDistTPrj: 0, dcDistIlTPrj: 0 }]);
    assert.ok(Math.abs(result.rows[0].dcNetTPrj - (-15)) < 1e-12);
});

test('duplicate years reject', () => {
    assert.throws(() => run([
        { year: 2027, dcAbTPrj: 1, dcDistFrTPrj: 0, dcDistTPrj: 0, dcDistIlTPrj: 0 },
        { year: 2027, dcAbTPrj: 2, dcDistFrTPrj: 0, dcDistTPrj: 0, dcDistIlTPrj: 0 },
    ]));
});

test('missing fields and non-finite values reject', () => {
    const bad = [
        [{ year: 2027, dcAbTPrj: 1, dcDistFrTPrj: 0, dcDistTPrj: 0 }],
        [{ year: 2027, dcAbTPrj: NaN, dcDistFrTPrj: 0, dcDistTPrj: 0, dcDistIlTPrj: 0 }],
        [],
    ];
    for (const annual of bad) {
        assert.throws(() => run(annual));
    }
});
