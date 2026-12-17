import assert from 'node:assert/strict';
import axios from 'axios';
import { headers, JSONCodec } from 'nats';
import sinon from 'sinon';
import { NatsService } from '../../dist/mq/nats-service.js';
import { JwtServicesValidator } from '../../dist/security/jwt-services-validator.js';

class TestNatsService extends NatsService {
    messageQueueName = 'download-test';
    replySubject = 'download-reply';
}

describe('NatsService authentication before direct downloads', () => {
    const directLink = 'http://payload-host:51234/8f9b5213-85d1-4b91-9591-46b0de9c9e83';
    const envelope = (link) => JSONCodec().encode({ directLink: link });
    let service;
    let httpGet;

    function message(subject, token, messageId) {
        const messageHeaders = headers();
        messageHeaders.set('serviceToken', token);
        messageHeaders.set('largePayload', 'true');
        if (messageId) {
            messageHeaders.set('messageId', messageId);
        }
        return { subject, headers: messageHeaders, data: envelope(directLink) };
    }

    beforeEach(() => {
        sinon.stub(process, 'env').value({ ...process.env, QM_VERIFICATION: 'true' });
        sinon.stub(JwtServicesValidator, 'verify').callsFake(async (token) => {
            if (token !== 'trusted') {
                throw new Error('Invalid service token');
            }
            return 'SENDER';
        });
        sinon.stub(JwtServicesValidator, 'sign').resolves('download-token');
        sinon.stub(console, 'error');
        httpGet = sinon.stub(axios, 'get').resolves({ data: Buffer.from('{"body":"downloaded"}') });
        service = new TestNatsService();
    });

    afterEach(() => sinon.restore());

    it('ignores an invalid subscription message before downloading a valid one', async () => {
        const forgedLink = 'http://payload-host:51234/0c4b6a39-2f63-4b8e-9d2a-5a1f3f0b7e11';
        httpGet.callsFake(async (url) => ({ data: Buffer.from(JSON.stringify({ body: url })) }));
        const received = [];
        const subscription = {
            async *[Symbol.asyncIterator]() {
                yield { ...message('broadcast', 'invalid'), data: envelope(forgedLink) };
                yield message('broadcast', 'trusted');
            }
        };
        service.setConnection({ subscribe: () => subscription });
        const delivered = new Promise((resolve) => {
            service.subscribe('broadcast', (data) => {
                received.push(data);
                if (data.body === directLink) {
                    resolve();
                }
            });
        });
        await delivered;

        assert.deepEqual(received, [{ body: directLink }]);
        assert.deepEqual(httpGet.args.map(([url]) => url), [directLink]);
    });

    it('delivers a directLink field from a trusted sender as data without a download', async () => {
        const userData = { directLink: 'http://attacker-host:8080/8f9b5213-85d1-4b91-9591-46b0de9c9e83' };
        const subscription = {
            async *[Symbol.asyncIterator]() {
                const plain = message('broadcast', 'trusted');
                plain.headers.delete('largePayload');
                yield { ...plain, data: JSONCodec().encode(userData) };
            }
        };
        service.setConnection({ subscribe: () => subscription });
        const received = await new Promise((resolve) => service.subscribe('broadcast', resolve));

        assert.deepEqual(received, userData);
        assert.equal(httpGet.callCount, 0);
    });

    it('rejects an invalid reply on the shared reply subject without downloading', async () => {
        let callback;
        service.setConnection({
            subscribe: (_subject, options) => { callback = options.callback; },
            publish: () => {}
        });
        await service.init();
        const request = service.sendMessage('request', {}, true, 'message-id');
        const rejected = assert.rejects(request, { code: 401, message: 'Invalid service token' });
        await callback(null, message(service.replySubject, 'invalid', 'message-id'));
        await rejected;

        assert.equal(httpGet.callCount, 0);
    });

    it('rejects an invalid reply on a dedicated inbox without downloading', async () => {
        service.setConnection({ request: async () => message('_INBOX.reply', 'invalid') });
        await assert.rejects(service.requestOrThrow('request'), { code: 401, message: 'Invalid service token' });
        assert.equal(httpGet.callCount, 0);
    });
});
