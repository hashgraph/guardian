import assert from 'node:assert/strict';
import axios from 'axios';
import esmock from 'esmock';
import { headers, JSONCodec } from 'nats';
import sinon from 'sinon';
import { JwtServicesValidator } from '@guardian/common/security/jwt-services-validator';

describe('BlockTreeGenerator policy request downloads', () => {
    const policyId = 'policy';
    const directLink = 'http://payload-host:51234/8f9b5213-85d1-4b91-9591-46b0de9c9e83';
    let httpGet;
    let handler;

    beforeEach(async function () {
        this.timeout(10000);
        sinon.stub(process, 'env').value({ ...process.env, MQ_MAX_PAYLOAD: '', QM_VERIFICATION: 'true' });
        sinon.stub(JwtServicesValidator, 'sign').resolves('signed-download');
        sinon.stub(JwtServicesValidator, 'verify').callsFake(async (token) => {
            if (token !== 'trusted') {
                throw new Error('Invalid service token');
            }
            return 'SENDER';
        });
        httpGet = sinon.stub(axios, 'get').resolves({ data: Buffer.from('{"value":"downloaded"}') });
        const { BlockTreeGenerator } = await esmock('../../../dist/policy-engine/block-tree-generator.js', {
            '../../../dist/policy-engine/policy-components-utils.js': {
                PolicyComponentsUtils: {},
                blockCompleteEvent: () => null
            }
        });
        const generator = new BlockTreeGenerator();
        generator.setConnection({ subscribe: (_subject, options) => { handler = options.callback; } });
        generator.getPolicyMessages('request', policyId, async (data) => ({ body: data, code: 200 }));
    });

    afterEach(() => sinon.restore());

    const envelope = () => JSONCodec().encode({ directLink });

    async function request(data, token, encoded = JSONCodec().encode(data), marked = false) {
        let response;
        const messageHeaders = headers();
        messageHeaders.set('policyId', policyId);
        messageHeaders.set('messageId', 'request-id');
        if (token) {
            messageHeaders.set('serviceToken', token);
        }
        if (marked) {
            messageHeaders.set('largePayload', 'true');
        }
        await handler(null, {
            subject: `${policyId}-request`,
            headers: messageHeaders,
            data: encoded,
            respond(bytes) { response = JSONCodec().decode(bytes); }
        });
        return response;
    }

    it('rejects a direct link without a valid inbound service token before fetching it', async () => {
        assert.ok((await request(null, undefined, envelope(), true)).error);
        assert.ok((await request(null, 'invalid', envelope(), true)).error);
        assert.equal(httpGet.callCount, 0);
    });

    it('downloads the payload for an authenticated policy request', async () => {
        assert.deepEqual(await request(null, 'trusted', envelope(), true), { body: { value: 'downloaded' }, code: 200 });
        assert.equal(httpGet.callCount, 1);
    });

    it('passes a directLink field of a forwarded request to the handler without a download', async () => {
        const data = { directLink };
        assert.deepEqual(await request(data, 'trusted'), { body: data, code: 200 });
        assert.equal(httpGet.callCount, 0);
    });

    it('still delivers unsigned inline control messages without a download', async () => {
        const data = { policyOwnerId: null };
        assert.deepEqual(await request(data), { body: data, code: 200 });
        assert.equal(httpGet.callCount, 0);
    });
});
