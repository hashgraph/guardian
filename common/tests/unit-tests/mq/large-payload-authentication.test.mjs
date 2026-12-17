import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import http from 'node:http';
import axios from 'axios';
import { downloadLargePayload } from '../../../dist/mq/zip-codec.js';
import jwt from 'jsonwebtoken';
import sinon from 'sinon';
import { LargePayloadContainer } from '../../../dist/mq/large-payload-container.js';

describe('LargePayloadContainer download authentication', () => {
    let firstKey;
    let secondKey;
    let container;
    let listener;
    let url;

    before(() => {
        const options = {
            modulusLength: 2048,
            publicKeyEncoding: { type: 'spki', format: 'pem' },
            privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
        };
        firstKey = generateKeyPairSync('rsa', options);
        secondKey = generateKeyPairSync('rsa', options);
    });

    beforeEach(() => {
        sinon.stub(process, 'env').value({
            ...process.env,
            DIRECT_MESSAGE_HOST: 'payload-host',
            DIRECT_MESSAGE_PROTOCOL: 'http',
            TLS_SERVER_CERT: '',
            TLS_SERVER_KEY: '',
            QM_VERIFICATION: 'true',
            SERVICE_JWT_PUBLIC_KEY_PAYLOAD_RECEIVER_A: firstKey.publicKey,
            SERVICE_JWT_PUBLIC_KEY_PAYLOAD_RECEIVER_B: secondKey.publicKey
        });
        sinon.stub(http, 'createServer').callsFake((requestListener) => {
            listener = requestListener;
            return { listen: () => ({ on() {} }) };
        });
        container = new (class extends LargePayloadContainer {})();
        container.runServer();
        url = container.addObject(Buffer.from('payload'));
    });

    afterEach(() => sinon.restore());

    function token(serviceName, key, payloadId = url.pathname.slice(1)) {
        return jwt.sign({ serviceName, subject: 'message', payloadId }, key.privateKey, { algorithm: 'RS256' });
    }

    async function download(jwtToken, path = url.pathname) {
        let status;
        let body;
        const headers = jwtToken ? { authorization: `Bearer ${jwtToken}` } : {};
        await listener({ method: 'GET', url: path, headers }, {
            writeHead(code) { status = code; },
            end(bytes) { body = bytes.toString(); }
        });
        return { status, body };
    }

    it('rejects a matching message subject with missing or incorrect payloadId', async () => {
        const subject = url.pathname.slice(1);
        for (const payloadId of [undefined, container.addObject(Buffer.from('other')).pathname.slice(1)]) {
            const signed = jwt.sign({ serviceName: 'PAYLOAD_RECEIVER_A', subject, payloadId },
                firstKey.privateKey, { algorithm: 'RS256' });
            assert.equal((await download(signed)).status, 401);
        }
    });

    it('sends a signed payloadId and preserves the subject on downloads', async () => {
        process.env.SERVICE_JWT_SECRET_KEY = firstKey.privateKey;
        const get = sinon.stub(axios, 'get').resolves({ data: Buffer.from('[]') });
        await downloadLargePayload(url.href);
        const bearer = get.firstCall.args[1].headers.Authorization;
        const claims = jwt.verify(bearer.slice('Bearer '.length), firstKey.publicKey);
        assert.equal(claims.subject, url.pathname.slice(1));
        assert.equal(claims.payloadId, claims.subject);
    });

    it('rejects missing, invalid and wrong-payload tokens without returning the bytes', async () => {
        const rejected = { status: 401, body: 'Unauthorized' };
        assert.deepEqual(await download(), rejected);
        assert.deepEqual(await download('invalid'), rejected);
        assert.deepEqual(await download(token('PAYLOAD_RECEIVER_A', secondKey)), rejected);
        const otherUrl = container.addObject(Buffer.from('other'));
        assert.deepEqual(await download(token('PAYLOAD_RECEIVER_A', firstKey), otherUrl.pathname), rejected);
    });

    it('returns the same payload to two separately authenticated recipients', async () => {
        const expected = { status: 200, body: 'payload' };
        assert.deepEqual(await download(token('PAYLOAD_RECEIVER_A', firstKey)), expected);
        assert.deepEqual(await download(token('PAYLOAD_RECEIVER_B', secondKey)), expected);
    });

    it('keeps a stored payload after a rejected download until its creation deadline', async () => {
        const clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            const laterUrl = container.addObject(Buffer.from('retained'));
            assert.equal((await download(undefined, laterUrl.pathname)).status, 401);
            clock.tick(60 * 1000);
            const jwtToken = token('PAYLOAD_RECEIVER_A', firstKey, laterUrl.pathname.slice(1));
            assert.deepEqual(await download(jwtToken, laterUrl.pathname), { status: 200, body: 'retained' });
            clock.tick(60 * 1000);
            assert.equal((await download(jwtToken, laterUrl.pathname)).status, 404);
        } finally {
            clock.restore();
        }
    });

    it('serves a payload without credentials when verification is disabled', async () => {
        process.env.QM_VERIFICATION = 'false';
        assert.deepEqual(await download(), { status: 200, body: 'payload' });
    });
});
