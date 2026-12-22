import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mock } from 'node:test';
import { loadService } from './_handler-harness.mjs';

describe('@unit user access-token issuance', function () {
    this.timeout(20000);

    const user = { username: 'alice', did: 'did:example:alice', role: 'USER' };
    const now = 1_800_000_000_000;
    let service;
    let clock;
    let previousInterval;

    before(async () => {
        const { UserAccessTokenService } = await loadService('../dist/utils/user-access-token.js');
        const { privateKey, publicKey } = generateKeyPairSync('rsa', {
            modulusLength: 2048,
            privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
            publicKeyEncoding: { type: 'spki', format: 'pem' },
        });
        service = new UserAccessTokenService(privateKey, publicKey);
    });

    beforeEach(() => {
        previousInterval = process.env.ACCESS_TOKEN_UPDATE_INTERVAL;
        clock = mock.method(Date, 'now', () => now);
    });

    afterEach(() => {
        clock.mock.restore();
        if (previousInterval === undefined) {
            delete process.env.ACCESS_TOKEN_UPDATE_INTERVAL;
        } else {
            process.env.ACCESS_TOKEN_UPDATE_INTERVAL = previousInterval;
        }
    });

    it('issues an access token with the default expiry', async () => {
        delete process.env.ACCESS_TOKEN_UPDATE_INTERVAL;
        const { username, did, role, expireAt } = await service.verifyAccessToken(service.generateAccessToken(user));
        assert.deepEqual({ username, did, role }, user);
        assert.equal(expireAt, now + 60_000);
    });

    it('honours the configured access-token lifetime', async () => {
        process.env.ACCESS_TOKEN_UPDATE_INTERVAL = '90000';
        const { expireAt } = await service.verifyAccessToken(service.generateAccessToken(user));
        assert.equal(expireAt, now + 90_000);
    });

    it('refuses to issue an access token when the lifetime cannot produce an expiry', () => {
        process.env.ACCESS_TOKEN_UPDATE_INTERVAL = 'invalid';
        assert.throws(() => service.generateAccessToken(user), /ACCESS_TOKEN_UPDATE_INTERVAL/);
    });
});
