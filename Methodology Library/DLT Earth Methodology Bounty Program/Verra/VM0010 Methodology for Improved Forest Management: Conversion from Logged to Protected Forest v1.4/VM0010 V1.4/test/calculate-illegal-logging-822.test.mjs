/**
 * Tests for VM0010 v1.4 Section 8.2.2, Equation (36) - no significant illegal
 * logging (evidence gate for selecting DC_DIST-IL,t|PRJ = 0):
 *
 *   DC_DIST-IL,t|PRJ = 0                                                   (36)
 *
 * Source: PHASE3-CALCULATION-SPEC.md, Equation (36) (S1 p.45). Zero may only
 * be selected with a documented no-pressure PRA or a qualifying
 * insignificant-logging outcome. At least 10% positive survey responses
 * triggers the limited-sampling pathway; a failed/missing assessment cannot
 * select zero. Equation (37) (significant logging) remains HOLD B08 - this
 * gate rejects into it rather than computing it.
 * Independent tests (spec): documented no-pressure finding -> 0;
 * 2 positive of 20 -> 10%, gate triggered.
 *
 * The expression executed here is read back out of the built VM0010.policy.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadSlicePolicy, walkBlocks, runExpression, asDocument } from './_artifact.mjs';

const { policy } = loadSlicePolicy();

function illegalExpression() {
    let found = null;
    walkBlocks(policy.config, (node) => {
        if (node.blockType === 'customLogicBlock' && node.outputSchema === '#illegal-logging-822-subject') {
            found = node.expression;
        }
    });
    assert.ok(found, 'the Section 8.2.2 Eq (36) customLogicBlock must exist in the artifact');
    return found;
}

function run(illegalLogging822) {
    return runExpression(illegalExpression(), {
        documents: [asDocument({ id: 'vm0010-822-illegal-test', monitoringYear: 2026, illegalLogging822 })],
    });
}

test('the Eq (36) block is wired to the right schema and role', () => {
    let block = null;
    walkBlocks(policy.config, (n) => {
        if (n.blockType === 'customLogicBlock' && n.outputSchema === '#illegal-logging-822-subject') block = n;
    });
    assert.ok(block, 'policy must contain the Section 8.2.2 Eq (36) customLogicBlock');
    assert.deepEqual(block.permissions, ['Project Proponent']);
    assert.equal(block.documentSigner, 'owner');
    assert.equal(block.onErrorAction, 'stop');
    assert.equal(block.children.length, 1);
    assert.equal(block.children[0].blockType, 'documentsSourceAddon');
    assert.equal(block.children[0].schema, '#vm0010-project-description-subject');
});

test('documented no-pressure PRA selects zero (spec test)', () => {
    const result = run({ assessmentType: 'no-pressure-pra', documented: true, positiveResponses: 0, totalResponses: 20 });
    assert.equal(result.dcDistIlTPrj, 0);
    assert.equal(result.positiveRate, 0);
});

test('documented insignificant outcome below 10% positive selects zero', () => {
    const result = run({ assessmentType: 'limited-sampling-insignificant', documented: true, positiveResponses: 1, totalResponses: 20 });
    assert.equal(result.dcDistIlTPrj, 0);
    assert.ok(Math.abs(result.positiveRate - 0.05) < 1e-12);
});

test('spec gate: 2 positive of 20 (10%) triggers limited sampling, zero rejected', () => {
    assert.throws(
        () => run({ assessmentType: 'limited-sampling-insignificant', documented: true, positiveResponses: 2, totalResponses: 20 }),
        /limited sampling|Eq \(37\)|B08/,
    );
});

test('missing/undocumented assessment cannot select zero', () => {
    assert.throws(() => run({ assessmentType: 'no-pressure-pra', documented: false, positiveResponses: 0, totalResponses: 20 }));
    assert.throws(() => run({ positiveResponses: 0, totalResponses: 20 }));
    assert.throws(() => run(undefined));
});

test('invalid response counts reject', () => {
    assert.throws(() => run({ assessmentType: 'no-pressure-pra', documented: true, positiveResponses: 0, totalResponses: 0 }));
    assert.throws(() => run({ assessmentType: 'no-pressure-pra', documented: true, positiveResponses: 21, totalResponses: 20 }));
    assert.throws(() => run({ assessmentType: 'no-pressure-pra', documented: true, positiveResponses: -1, totalResponses: 20 }));
});

test('no-pressure PRA requires zero positive responses (re-review #4 F3)', () => {
    assert.throws(
        () => run({ assessmentType: 'no-pressure-pra', documented: true, positiveResponses: 1, totalResponses: 20 }),
        /no-pressure PRA requires zero positive/,
    );
});
