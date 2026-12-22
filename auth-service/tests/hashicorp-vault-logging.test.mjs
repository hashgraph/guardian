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
        const consoleMocks = ['log', 'info', 'warn', 'error', 'debug', 'trace']
            .map((method) => mock.method(console, method, () => {}));
        try {
            assert.equal(await provider.init(), provider);
            assert.equal(vault.token, rootToken);
            assert.deepEqual(unseal.mock.calls.map((call) => call.arguments), [[{ secret_shares: 1, key: unsealKey }]]);
            const consoleOutput = inspect(consoleMocks.map((consoleMock) => consoleMock.mock.calls.map((call) => call.arguments)), { depth: null });
            assert.ok(!consoleOutput.includes(rootToken), 'The console output contains the synthetic root token');
        } finally {
            consoleMocks.forEach((consoleMock) => consoleMock.mock.restore());
        }
    });
});
