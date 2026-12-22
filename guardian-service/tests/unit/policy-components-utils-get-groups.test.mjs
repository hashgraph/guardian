import assert from 'node:assert/strict';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { PolicyComponentsUtils } from '../../dist/policy-engine/policy-components-utils.js';

const policy = (status) => ({ id: { toString: () => 'policy-1' }, status });

describe('PolicyComponentsUtils.GetDryRunId', () => {
    it('returns the policy id in dry run and demo mode', () => {
        assert.equal(PolicyComponentsUtils.GetDryRunId(policy('DRY-RUN')), 'policy-1');
        assert.equal(PolicyComponentsUtils.GetDryRunId(policy('DEMO')), 'policy-1');
    });

    it('returns null for any other status', () => {
        for (const status of ['DRAFT', 'PUBLISH', 'DISCONTINUED', 'VIEW']) {
            assert.equal(PolicyComponentsUtils.GetDryRunId(policy(status)), null, status);
        }
    });
});

describe('PolicyComponentsUtils.GetGroups', () => {
    const original = DatabaseServer.prototype.getGroupsByUser;

    // Roles live in the dry-run storage for a dry-run policy and in policy_roles otherwise
    beforeEach(() => {
        DatabaseServer.prototype.getGroupsByUser = async function () {
            return this.dryRun
                ? [{ role: 'Requester', active: true }]
                : [];
        };
    });

    afterEach(() => {
        DatabaseServer.prototype.getGroupsByUser = original;
    });

    it('returns the roles of a dry-run user', async () => {
        const dryRun = PolicyComponentsUtils.GetDryRunId(policy('DRY-RUN'));
        const groups = await PolicyComponentsUtils.GetGroups('policy-1', { did: 'did:1' }, dryRun);
        assert.deepEqual(groups, [{ role: 'Requester', active: true }]);
    });

    it('reads the regular storage when no dry-run id is given', async () => {
        const groups = await PolicyComponentsUtils.GetGroups('policy-1', { did: 'did:1' });
        assert.deepEqual(groups, []);
    });
});
