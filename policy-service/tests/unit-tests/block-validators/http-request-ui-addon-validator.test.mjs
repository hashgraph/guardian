import { assert } from 'chai';
import { HttpRequestUIAddon } from '../../../dist/policy-engine/block-validators/blocks/http-request-ui-addon.js';

function run(options) {
    const errors = [];
    const warnings = [];
    const validator = {
        addError: (text) => errors.push(text),
        addPrecomputedMessagesAsText: (messages, severity) => {
            if (severity === 'warning') {
                warnings.push(...messages);
            }
        },
        getErrorMessage: (error) => String(error),
    };
    return HttpRequestUIAddon.validate(validator, {
        options: { url: 'https://external.example/x', method: 'get', ...options }
    }).then(() => ({ errors, warnings }));
}

describe('@unit HttpRequestUIAddon validator authentication', () => {
    it('warns when Bearer Token has no Authentication Url and ClientId', async () => {
        const { errors, warnings } = await run({ authentication: 'bearerToken' });

        assert.lengthOf(warnings, 1);
        assert.include(warnings[0], 'Bearer Token');
        assert.deepEqual(errors, []);
    });

    it('warns when only the ClientId is missing', async () => {
        const { warnings } = await run({
            authentication: 'bearerToken',
            authenticationURL: 'https://login.example/tenant'
        });

        assert.lengthOf(warnings, 1);
    });

    it('does not warn when the remote sign-in is configured', async () => {
        const { warnings } = await run({
            authentication: 'bearerToken',
            authenticationURL: 'https://login.example/tenant',
            authenticationClientId: 'client'
        });

        assert.deepEqual(warnings, []);
    });

    it('does not warn when authentication is off', async () => {
        const { warnings } = await run({ authentication: '' });

        assert.deepEqual(warnings, []);
    });
});
