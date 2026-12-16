import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import sinon from 'sinon';
import { AwsSecretManager } from '../../dist/secret-manager/aws/aws-secret-manager.js';
import { HcpVaultSecretManager } from '../../dist/secret-manager/hashicorp/hcp-vault-secret-manager.js';
import { AzureSecretManager } from '../../dist/secret-manager/azure/azure-secret-manager.js';

describe('@unit secret manager logging', () => {
    const secret = { value: 'synthetic-secret-value' };
    const consoleMethods = ['log', 'info', 'warn', 'error', 'debug', 'trace'];
    let sandbox;
    let consoleStubs;

    beforeEach(() => {
        sandbox = sinon.createSandbox();
        consoleStubs = consoleMethods.map((method) => sandbox.stub(console, method));
    });

    afterEach(() => sandbox.restore());

    async function assertSecretReturnedWithoutLogging(manager) {
        assert.deepEqual(await manager.getSecrets('sample/path'), secret);
        const consoleOutput = inspect(consoleStubs.map((consoleStub) => consoleStub.args), { depth: null });
        assert.ok(!consoleOutput.includes(secret.value), 'The console output contains the synthetic secret');
    }

    it('returns an AWS secret without logging its value', async () => {
        const manager = Object.assign(Object.create(AwsSecretManager.prototype), {
            client: { send: async () => ({ SecretString: JSON.stringify(secret) }) },
            baseSecretPath: 'guardian/',
        });
        await assertSecretReturnedWithoutLogging(manager);
    });

    it('returns a HashiCorp Vault secret without logging its value', async () => {
        const manager = Object.assign(Object.create(HcpVaultSecretManager.prototype), {
            approle: { roleId: 'test-role', secretId: 'test-credential' },
            vault: {
                approleLogin: async () => ({ auth: { client_token: 'test-session' } }),
                read: async () => ({ data: { data: secret } }),
            },
        });
        await assertSecretReturnedWithoutLogging(manager);
    });

    it('returns an Azure secret without logging its value', async () => {
        const manager = Object.assign(Object.create(AzureSecretManager.prototype), {
            client: { getSecret: async () => ({ value: JSON.stringify(secret) }) },
            baseSecretPath: 'guardian/',
        });
        await assertSecretReturnedWithoutLogging(manager);
    });
});
