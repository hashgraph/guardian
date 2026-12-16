import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { mock } from 'node:test';
import { Hashicorp } from '../dist/vaults/vault-providers/hashicorp.js';

describe('@unit HashiCorp Vault initialization logging', () => {
    it('unseals a new Vault without logging its root token', async () => {
        const rootToken = 'synthetic-root-token';
        const unsealKey = 'synthetic-unseal-key';
        const unseal = mock.fn(async () => {});
        const vault = {
            initialized: async () => ({ initialized: false }),
            init: async () => ({ keys: [unsealKey], root_token: rootToken }),
            unseal,
        };
        const provider = Object.assign(Object.create(Hashicorp.prototype), { vault });
        const log = mock.method(console, 'info', () => {});
        try {
            assert.equal(await provider.init(), provider);
            assert.equal(vault.token, rootToken);
            assert.deepEqual(unseal.mock.calls.map((call) => call.arguments), [[{ secret_shares: 1, key: unsealKey }]]);
            assert.ok(!inspect(log.mock.calls.map((call) => call.arguments), { depth: null }).includes(rootToken), 'The log contains the synthetic root token');
        } finally {
            log.mock.restore();
        }
    });
});
