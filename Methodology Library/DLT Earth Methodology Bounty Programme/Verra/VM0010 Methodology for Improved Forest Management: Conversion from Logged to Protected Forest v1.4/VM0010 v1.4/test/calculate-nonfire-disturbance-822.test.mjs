/**
 * Tests for VM0010 v1.4 Section 8.2.2, Equation (35) - non-fire natural
 * disturbance (multiplication kernel on explicitly verified stock inputs):
 *
 *   DC_DIST,t|PRJ = SUM_i [ A_dist,i,t * SUM_j(C_AB,i,j|BSL) ] * 44/12     (35)
 *
 * Source: PHASE3-CALCULATION-SPEC.md, Equation (35) (S1 p.43). The upstream
 * derivation of the baseline stock density remains HOLD B07; this kernel
 * requires the verified baseline stocks as explicit inputs and rejects when
 * they are missing. Independent diagnostic (spec): area 2 ha, verified
 * baseline stocks 6 and 4 tC/ha -> 2*(6+4)*44/12 = 73.3333333333 tCO2e.
 *
 * The expression executed here is read back out of the built VM0010.policy.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadSlicePolicy, walkBlocks, runExpression, asDocument } from './_artifact.mjs';

const { policy } = loadSlicePolicy();

function nonfireExpression() {
    let found = null;
    walkBlocks(policy.config, (node) => {
        if (node.blockType === 'customLogicBlock' && node.outputSchema === '#nonfire-disturbance-822-subject') {
            found = node.expression;
        }
    });
    assert.ok(found, 'the Section 8.2.2 Eq (35) customLogicBlock must exist in the artifact');
    return found;
}

function run(nonfireDisturbance) {
    return runExpression(nonfireExpression(), {
        documents: [asDocument({ id: 'vm0010-822-nonfire-test', monitoringYear: 2026, nonfireDisturbance })],
    });
}

test('the Eq (35) block is wired to the right schema and role', () => {
    let block = null;
    walkBlocks(policy.config, (n) => {
        if (n.blockType === 'customLogicBlock' && n.outputSchema === '#nonfire-disturbance-822-subject') block = n;
    });
    assert.ok(block, 'policy must contain the Section 8.2.2 Eq (35) customLogicBlock');
    assert.deepEqual(block.permissions, ['Project Proponent']);
    assert.equal(block.documentSigner, 'owner');
    assert.equal(block.onErrorAction, 'stop');
    assert.equal(block.children.length, 1);
    assert.equal(block.children[0].blockType, 'documentsSourceAddon');
    assert.equal(block.children[0].schema, '#vm0010-project-description-subject');
});

test('Eq (35) spec diagnostic: 2*(6+4)*44/12 = 73.3333333333 tCO2e', () => {
    const result = run([{ stratum: 1, areaDistHa: 2, baselineStocksTCo2eHa: [6, 4] }]);
    const expected = 2 * (6 + 4) * (44 / 12);
    assert.ok(Math.abs(result.rows[0].dcDistTPrj - expected) < 1e-9, `got ${result.rows[0].dcDistTPrj}`);
    assert.ok(Math.abs(result.totalDCDistTPrjTCo2e - expected) < 1e-9);
});

test('missing verified baseline stocks reject (B07 upstream derivation gated)', () => {
    assert.throws(() => run([{ stratum: 1, areaDistHa: 2 }]));
    assert.throws(() => run([{ stratum: 1, areaDistHa: 2, baselineStocksTCo2eHa: [] }]));
});

test('negative area or stock values reject; duplicate strata reject', () => {
    assert.throws(() => run([{ stratum: 1, areaDistHa: -1, baselineStocksTCo2eHa: [6] }]));
    assert.throws(() => run([{ stratum: 1, areaDistHa: 1, baselineStocksTCo2eHa: [-6] }]));
    const entry = { stratum: 1, areaDistHa: 1, baselineStocksTCo2eHa: [6] };
    assert.throws(() => run([entry, entry]));
});

test('stratum identifiers support arbitrary counts beyond 3 (spec L38; re-review #4 F1)', () => {
    const result = run([{ stratum: 4, areaDistHa: 2, baselineStocksTCo2eHa: [6, 4] }]);
    const expected = 2 * (6 + 4) * (44 / 12);
    assert.ok(Math.abs(result.totalDCDistTPrjTCo2e - expected) < 1e-9, `got ${result.totalDCDistTPrjTCo2e}`);
});
