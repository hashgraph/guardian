import assert from 'node:assert/strict';
import { capturedHandlers, loadService } from './_handler-harness.mjs';

describe('@unit account-service access-token expiry', function () {
    this.timeout(20000);

    const user = { id: 'user-1', username: 'alice' };
    let getUserByToken;
    let claims;

    before(async () => {
        const utils = await loadService('../dist/utils/index.js');
        const { AccountService } = await loadService('../dist/api/account-service.js', {
            '#utils': {
                ...utils,
                UserAccessTokenService: {
                    New: async () => ({ verifyAccessToken: async () => claims }),
                },
                UserUtils: {
                    getUser: async ({ username }) => username === user.username ? user : undefined,
                },
            },
        });

        const firstHandler = capturedHandlers.length;
        new AccountService().registerListeners({});
        const handler = capturedHandlers.slice(firstHandler).find(({ event }) => event === 'Enum.GET_USER_BY_TOKEN');
        assert.ok(handler);
        getUserByToken = handler.cb;
    });

    async function assertDenied(payload) {
        claims = { username: user.username, ...payload };
        const response = await getUserByToken({ token: 'test-token' });
        assert.equal(response.type, 'error');
        assert.equal(response.error.message, 'Token expired');
    }

    it('rejects access tokens without an expiry', async () => {
        await assertDenied({});
    });

    it('rejects access tokens with a string expiry', async () => {
        await assertDenied({ expireAt: String(Date.now() + 60_000) });
    });

    it('rejects access tokens with a null expiry', async () => {
        await assertDenied({ expireAt: null });
    });

    it('rejects access tokens with a non-finite expiry', async () => {
        await assertDenied({ expireAt: Number.POSITIVE_INFINITY });
    });

    it('rejects expired access tokens', async () => {
        await assertDenied({ expireAt: Date.now() - 60_000 });
    });

    it('returns the user for an access token with a future expiry', async () => {
        claims = { username: user.username, expireAt: Date.now() + 60_000 };
        const response = await getUserByToken({ token: 'test-token' });
        assert.equal(response.type, 'response');
        assert.deepEqual(response.body, user);
    });
});
