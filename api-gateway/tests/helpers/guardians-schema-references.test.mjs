import assert from 'node:assert/strict';
import sinon from 'sinon';
import { MessageAPI } from '@guardian/interfaces';
import { Guardians, SCHEMA_REFERENCES_TIMEOUT_MS } from '../../dist/helpers/guardians.js';

describe('Guardians schema reference check', () => {
    let clock;
    let guardians;

    beforeEach(() => {
        clock = sinon.useFakeTimers();
        guardians = new Guardians(undefined);
        guardians.responseCallbacksMap = new Map();
    });

    afterEach(() => {
        sinon.restore();
    });

    it('fails when the guardian service does not answer', async () => {
        sinon.stub(guardians, 'sendMessage').returns(new Promise(() => undefined));
        const request = { policyId: 'policy' };
        const owner = { owner: 'did:owner' };
        const outcome = assert.rejects(guardians.validateSchemaReferences(request, owner, 'regular'),
            error => error.code === 'REQUEST_TIMEOUT');
        await clock.tickAsync(SCHEMA_REFERENCES_TIMEOUT_MS);
        await outcome;
        assert.equal(guardians.sendMessage.firstCall.args[0], MessageAPI.VALIDATE_SCHEMA_REFERENCES);
        assert.deepEqual(guardians.sendMessage.firstCall.args[1], { request, owner, category: 'regular' });
    });

    it('returns the findings when the reply arrives in time', async () => {
        const findings = [{ level: 'warning', message: 'A condition uses a missing child field.' }];
        sinon.stub(guardians, 'sendMessage').resolves(findings);
        assert.deepEqual(await guardians.validateSchemaReferences({ toolId: 'tool' }, { owner: 'did:owner' }), findings);
        assert.equal(clock.countTimers(), 0);
    });
});
