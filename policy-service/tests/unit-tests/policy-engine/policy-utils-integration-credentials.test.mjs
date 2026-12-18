import assert from 'node:assert/strict';

let PolicyUtils, IntegrationType;
try {
    ({ PolicyUtils } = await import('../../../dist/policy-engine/helpers/utils.js'));
    ({ IntegrationType } = await import('@guardian/interfaces'));
} catch (e) {
    console.warn('[policy-utils-integration-credentials.test] dist import failed:', e.message);
}

describe('@unit PolicyUtils.getIntegrationUserCredentials', () => {
    if (!PolicyUtils || !IntegrationType) { it.skip('dist not available', () => {}); return; }

    const user = { did: 'did:user', userId: 'user-id' };
    let walletValue;
    let originalUsers;
    let originalWallet;

    // The credential service stores `JSON.stringify(fields)` in the wallet
    const stored = (fields) => JSON.stringify(fields);

    const makeRef = (record) => ({
        dryRun: false,
        policyId: 'policy-id',
        policyOwner: 'did:owner',
        databaseServer: {
            getExternalCredential: async () => record,
        },
    });

    const lookup = (serviceType, record = {
        ownerId: user.did,
        serviceType,
        policyId: null,
        dryRun: false,
    }) => PolicyUtils.getIntegrationUserCredentials(makeRef(record), user, serviceType);

    beforeEach(() => {
        originalUsers = PolicyUtils.users;
        originalWallet = PolicyUtils.walletHelper;
        PolicyUtils.users = { getUserById: async () => ({ walletToken: 'wallet-token' }) };
        PolicyUtils.walletHelper = { getKey: async () => walletValue };
    });

    afterEach(() => {
        PolicyUtils.users = originalUsers;
        PolicyUtils.walletHelper = originalWallet;
    });

    it('returns the bearer token of a Kanop credential, not the stored JSON', async () => {
        walletValue = stored({ bearerToken: 'kanop-token-123' });
        assert.equal(await lookup(IntegrationType.KANOP_IO), 'kanop-token-123');
    });

    it('returns the api key of a Global Forest Watch credential', async () => {
        walletValue = stored({ apiKey: 'gfw-key-123' });
        assert.equal(await lookup(IntegrationType.GLOBAL_FOREST_WATCH), 'gfw-key-123');
    });

    it('returns the map key of a FIRMS credential', async () => {
        walletValue = stored({ mapKey: 'firms-key-123' });
        assert.equal(await lookup(IntegrationType.FIRM), 'firms-key-123');
    });

    it('returns a plain token stored before the JSON format as it is', async () => {
        walletValue = 'plain-legacy-token';
        assert.equal(await lookup(IntegrationType.KANOP_IO), 'plain-legacy-token');
    });

    it('returns a digits-only legacy token as it is', async () => {
        walletValue = '12345678';
        assert.equal(await lookup(IntegrationType.KANOP_IO), '12345678');
    });

    it('returns null when the stored JSON has no field of the service', async () => {
        walletValue = stored({ apiKey: 'wrong-service-key' });
        assert.equal(await lookup(IntegrationType.KANOP_IO), null);
    });

    it('returns null when the field of the service is empty', async () => {
        walletValue = stored({ bearerToken: '' });
        assert.equal(await lookup(IntegrationType.KANOP_IO), null);
    });

    it('returns null when the wallet value was cleared', async () => {
        walletValue = '';
        assert.equal(await lookup(IntegrationType.KANOP_IO), null);
    });

    it('returns null when there is no credential record', async () => {
        walletValue = stored({ bearerToken: 'kanop-token-123' });
        assert.equal(await lookup(IntegrationType.KANOP_IO, null), null);
    });
});
