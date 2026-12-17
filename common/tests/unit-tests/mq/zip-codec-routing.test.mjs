import { assert } from 'chai';
import esmock from 'esmock';
import { headers, JSONCodec } from 'nats';
import { rejects } from 'node:assert/strict';
import { inspect } from 'node:util';

let addObjectCalls;
let lastAddedBuffer;
const FAKE_DIRECT_LINK = 'http://fake-host:50001/object-id';
const PAYLOAD_ID = '8f9b5213-85d1-4b91-9591-46b0de9c9e83';
const SIGNED_DIRECT_LINK = `http://fake-host:50001/${PAYLOAD_ID}`;
const largeEnvelope = (directLink) => JSONCodec().encode({ directLink });
const readEnvelope = (out) => JSONCodec().decode(out);
const marked = () => {
    const h = headers();
    h.set('largePayload', 'true');
    return h;
};

class FakeLargePayloadContainer {
    addObject(o) {
        addObjectCalls.push(o);
        lastAddedBuffer = o;
        return new URL(FAKE_DIRECT_LINK);
    }
}

let axiosGetCalls;
let axiosResponseFactory;
const fakeAxios = {
    defaults: {},
    async get(url, options) {
        axiosGetCalls.push({ url, options });
        return axiosResponseFactory(url, options);
    }
};

const { ZipCodec, downloadLargePayload, withLargePayloadHeader } = await esmock.strict('../../../dist/mq/zip-codec.js', {
    '../../../dist/mq/large-payload-container.js': { LargePayloadContainer: FakeLargePayloadContainer },
    '../../../dist/security/jwt-services-validator.js': {
        JwtServicesValidator: { sign: async (subject) => `test-token-for-${subject}` }
    },
    axios: { default: fakeAxios }
});

describe('@unit ZipCodec routing (large-payload / payload-cap)', () => {
    let savedMaxPayload;
    let savedTlsCert;
    let savedTlsKey;
    let savedTlsCa;
    let savedVerification;
    let codec;

    beforeEach(() => {
        savedMaxPayload = process.env.MQ_MAX_PAYLOAD;
        savedTlsCert = process.env.TLS_CERT;
        savedTlsKey = process.env.TLS_KEY;
        savedTlsCa = process.env.TLS_CA;
        savedVerification = process.env.QM_VERIFICATION;
        process.env.QM_VERIFICATION = 'false';
        delete process.env.MQ_MAX_PAYLOAD;
        delete process.env.TLS_CERT;
        delete process.env.TLS_KEY;
        delete process.env.TLS_CA;

        addObjectCalls = [];
        lastAddedBuffer = undefined;
        axiosGetCalls = [];
        axiosResponseFactory = () => ({ data: Buffer.from(JSON.stringify({ ok: true })) });
        fakeAxios.defaults = {};

        codec = ZipCodec();
    });

    afterEach(() => {
        const restore = (key, value) => {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        };
        restore('MQ_MAX_PAYLOAD', savedMaxPayload);
        restore('TLS_CERT', savedTlsCert);
        restore('TLS_KEY', savedTlsKey);
        restore('TLS_CA', savedTlsCa);
        restore('QM_VERIFICATION', savedVerification);
    });

    const headerReserved = 32 * 1024;

    describe('encode inline path', () => {
        it('returns raw zipped bytes when MQ_MAX_PAYLOAD is unset', async () => {
            const out = await codec.encode({ a: 1 });
            assert.instanceOf(out, Uint8Array);
            assert.lengthOf(addObjectCalls, 0);
            assert.deepEqual(JSONCodec().decode(out), { a: 1 });
        });

        it('returns raw zipped bytes when MQ_MAX_PAYLOAD is not an integer', async () => {
            process.env.MQ_MAX_PAYLOAD = 'not-a-number';
            const out = await codec.encode({ a: 1 });
            assert.instanceOf(out, Uint8Array);
            assert.lengthOf(addObjectCalls, 0);
            assert.deepEqual(JSONCodec().decode(out), { a: 1 });
        });

        it('returns raw zipped bytes when MQ_MAX_PAYLOAD is empty string', async () => {
            process.env.MQ_MAX_PAYLOAD = '';
            const out = await codec.encode({ a: 1 });
            assert.instanceOf(out, Uint8Array);
            assert.lengthOf(addObjectCalls, 0);
        });

        it('returns raw zipped bytes when MQ_MAX_PAYLOAD is larger than payload + reserve', async () => {
            process.env.MQ_MAX_PAYLOAD = '99999999';
            const out = await codec.encode({ inline: true });
            assert.instanceOf(out, Uint8Array);
            assert.lengthOf(addObjectCalls, 0);
            assert.deepEqual(JSONCodec().decode(out), { inline: true });
        });

        it('round-trips an inline-encoded plain object through decode', async () => {
            process.env.MQ_MAX_PAYLOAD = '99999999';
            const encoded = await codec.encode({ a: 1, b: 'x' });
            const decoded = await codec.decode(encoded);
            assert.deepEqual(decoded, { a: 1, b: 'x' });
            assert.lengthOf(axiosGetCalls, 0);
        });

        it('parseInt parses a leading-integer string (e.g. "100abc") and may route', async () => {
            process.env.MQ_MAX_PAYLOAD = '100abc';
            const out = await codec.encode({ a: 1 });
            // parseInt('100abc') === 100 which is an integer and small -> routes
            assert.instanceOf(out, Uint8Array);
            assert.lengthOf(addObjectCalls, 1);
            assert.property(readEnvelope(out), 'directLink');
        });
    });

    describe('encode routing path', () => {
        it('routes through LargePayloadContainer when MQ_MAX_PAYLOAD trips the cap', async () => {
            process.env.MQ_MAX_PAYLOAD = '1';
            const out = await codec.encode({ a: 1 });
            assert.lengthOf(addObjectCalls, 1);
            const decoded = readEnvelope(out);
            assert.property(decoded, 'directLink');
            assert.equal(decoded.directLink, FAKE_DIRECT_LINK);
        });

        it('passes the zipped buffer to addObject', async () => {
            process.env.MQ_MAX_PAYLOAD = '1';
            const payload = { a: 1, b: 'hello' };
            await codec.encode(payload);
            assert.lengthOf(addObjectCalls, 1);
            assert.instanceOf(lastAddedBuffer, Buffer);
            assert.deepEqual(JSONCodec().decode(lastAddedBuffer), payload);
        });

        it('routes at the exact boundary maxPayload === zipped.length + headerReserved', async () => {
            const payload = { a: 1 };
            const zipped = JSONCodec().encode(payload);
            process.env.MQ_MAX_PAYLOAD = String(zipped.length + headerReserved);
            await codec.encode(payload);
            assert.lengthOf(addObjectCalls, 1);
        });

        it('stays inline one byte above the boundary (maxPayload === len + reserve + 1)', async () => {
            const payload = { a: 1 };
            const zipped = JSONCodec().encode(payload);
            process.env.MQ_MAX_PAYLOAD = String(zipped.length + headerReserved + 1);
            const out = await codec.encode(payload);
            assert.lengthOf(addObjectCalls, 0);
            assert.deepEqual(JSONCodec().decode(out), payload);
        });

        it('routes one byte below the boundary (maxPayload === len + reserve - 1)', async () => {
            const payload = { a: 1 };
            const zipped = JSONCodec().encode(payload);
            process.env.MQ_MAX_PAYLOAD = String(zipped.length + headerReserved - 1);
            await codec.encode(payload);
            assert.lengthOf(addObjectCalls, 1);
        });

        it('routes undefined (encoded as null) when the cap is tripped', async () => {
            process.env.MQ_MAX_PAYLOAD = '1';
            const out = await codec.encode(undefined);
            assert.lengthOf(addObjectCalls, 1);
            assert.deepEqual(JSONCodec().decode(lastAddedBuffer), null);
            assert.property(readEnvelope(out), 'directLink');
        });

        it('routes null when the cap is tripped', async () => {
            process.env.MQ_MAX_PAYLOAD = '1';
            await codec.encode(null);
            assert.lengthOf(addObjectCalls, 1);
            assert.deepEqual(JSONCodec().decode(lastAddedBuffer), null);
        });

        it('encodes the envelope as JSON bytes (not the raw zipped payload)', async () => {
            process.env.MQ_MAX_PAYLOAD = '1';
            const out = await codec.encode({ big: 'x'.repeat(100) });
            const decoded = readEnvelope(out);
            assert.hasAllKeys(decoded, ['directLink']);
        });
    });

    describe('decode directLink envelope', () => {
        it('authenticates an HTTP download with a token for its UUID and disables redirects', async () => {
            process.env.QM_VERIFICATION = 'true';
            const result = await codec.decode(largeEnvelope(SIGNED_DIRECT_LINK), marked());
            assert.deepEqual(axiosGetCalls, [{
                url: SIGNED_DIRECT_LINK,
                options: {
                    responseType: 'arraybuffer',
                    maxRedirects: 0,
                    headers: { Authorization: `Bearer test-token-for-${PAYLOAD_ID}` }
                }
            }]);
            assert.deepEqual(result, { ok: true });
        });

        it('rejects a non-UUID download path before issuing an authenticated request', async () => {
            process.env.QM_VERIFICATION = 'true';
            await rejects(codec.decode(largeEnvelope(FAKE_DIRECT_LINK), marked()), { code: 'BAD_JSON' });
            assert.lengthOf(axiosGetCalls, 0);
        });

        it('excludes the authenticated request and token from the thrown download error', async () => {
            process.env.QM_VERIFICATION = 'true';
            axiosResponseFactory = () => {
                throw Object.assign(new Error('connection failed'), {
                    config: { headers: { Authorization: `Bearer test-token-for-${PAYLOAD_ID}` } }
                });
            };
            let error;
            try {
                await codec.decode(largeEnvelope(SIGNED_DIRECT_LINK), marked());
            } catch (caught) {
                error = caught;
            }
            assert.equal(error?.code, 'BAD_JSON');
            assert.notInclude(inspect(error, { depth: null }), `test-token-for-${PAYLOAD_ID}`);
        });

        it('calls axios.get with the directLink and arraybuffer responseType', async () => {
            const envelope = largeEnvelope(FAKE_DIRECT_LINK);
            const result = await codec.decode(envelope, marked());
            assert.lengthOf(axiosGetCalls, 1);
            assert.equal(axiosGetCalls[0].url, FAKE_DIRECT_LINK);
            assert.deepEqual(axiosGetCalls[0].options, { responseType: 'arraybuffer' });
            assert.deepEqual(result, { ok: true });
        });

        it('returns the JSON-parsed inner object from the fetched buffer', async () => {
            const inner = { nested: { x: [1, 2, 3] }, flag: false };
            axiosResponseFactory = () => ({ data: Buffer.from(JSON.stringify(inner)) });
            const envelope = largeEnvelope(FAKE_DIRECT_LINK);
            const result = await codec.decode(envelope, marked());
            assert.deepEqual(result, inner);
        });

        it('round-trips a routed payload (encode routing -> decode via axios)', async () => {
            process.env.MQ_MAX_PAYLOAD = '1';
            const payload = { a: 1, b: 'round' };
            const head = headers();
            const encoded = withLargePayloadHeader(await codec.encode(payload), head);
            axiosResponseFactory = () => ({ data: Buffer.from(lastAddedBuffer) });
            const decoded = await codec.decode(encoded, head);
            assert.deepEqual(decoded, payload);
            assert.lengthOf(axiosGetCalls, 1);
        });

        it('does not set httpsAgent when TLS env vars are absent', async () => {
            const envelope = largeEnvelope(FAKE_DIRECT_LINK);
            await codec.decode(envelope, marked());
            assert.notProperty(fakeAxios.defaults, 'httpsAgent');
        });

        it('sets axios.defaults.httpsAgent when TLS_CERT and TLS_KEY are present', async () => {
            process.env.TLS_CERT = 'cert-pem';
            process.env.TLS_KEY = 'key-pem';
            process.env.TLS_CA = 'ca-pem';
            const envelope = largeEnvelope(FAKE_DIRECT_LINK);
            await codec.decode(envelope, marked());
            assert.property(fakeAxios.defaults, 'httpsAgent');
            assert.exists(fakeAxios.defaults.httpsAgent);
        });

        it('does not set httpsAgent when a direct download runs outside decode', async () => {
            process.env.TLS_CERT = 'cert-pem';
            process.env.TLS_KEY = 'key-pem';
            process.env.TLS_CA = 'ca-pem';
            await downloadLargePayload(SIGNED_DIRECT_LINK);
            assert.notProperty(fakeAxios.defaults, 'httpsAgent');
            assert.lengthOf(axiosGetCalls, 1);
        });

        it('does not set httpsAgent when only TLS_CERT is present', async () => {
            process.env.TLS_CERT = 'cert-pem';
            const envelope = largeEnvelope(FAKE_DIRECT_LINK);
            await codec.decode(envelope, marked());
            assert.notProperty(fakeAxios.defaults, 'httpsAgent');
        });

        it('does not set httpsAgent when only TLS_KEY is present', async () => {
            process.env.TLS_KEY = 'key-pem';
            const envelope = largeEnvelope(FAKE_DIRECT_LINK);
            await codec.decode(envelope, marked());
            assert.notProperty(fakeAxios.defaults, 'httpsAgent');
        });
    });

    describe('decode pass-through (non-directLink)', () => {
        it('returns a directLink field of ordinary JSON as data without a download', async () => {
            process.env.QM_VERIFICATION = 'true';
            const data = { directLink: SIGNED_DIRECT_LINK };
            const decoded = await codec.decode(JSONCodec().encode(data));
            assert.deepEqual(decoded, data);
            assert.lengthOf(axiosGetCalls, 0);
        });

        it('does not download a JSON link sent without the large-payload header', async () => {
            process.env.QM_VERIFICATION = 'true';
            const data = { directLink: SIGNED_DIRECT_LINK };
            const decoded = await codec.decode(JSONCodec().encode(data), headers());
            assert.deepEqual(decoded, data);
            assert.lengthOf(axiosGetCalls, 0);
        });

        it('marks an envelope produced by encode and downloads it', async () => {
            process.env.QM_VERIFICATION = 'true';
            process.env.MQ_MAX_PAYLOAD = '1';
            const payload = { real: 'payload' };
            const head = headers();
            const encoded = withLargePayloadHeader(await codec.encode(payload), head);
            assert.equal(head.get('largePayload'), 'true');
            assert.deepEqual(readEnvelope(encoded), { directLink: FAKE_DIRECT_LINK });
            axiosResponseFactory = () => ({ data: Buffer.from(lastAddedBuffer) });
            assert.deepEqual(await codec.decode(largeEnvelope(SIGNED_DIRECT_LINK), head), payload);
            assert.lengthOf(axiosGetCalls, 1);
        });

        it('keeps every message readable as plain JSON for an external subscriber', async () => {
            const encoded = [];
            for (const [cap, data] of [[undefined, { n: 1 }], ['1', { n: 2 }], [undefined, { n: 3 }]]) {
                if (cap) {
                    process.env.MQ_MAX_PAYLOAD = cap;
                } else {
                    delete process.env.MQ_MAX_PAYLOAD;
                }
                encoded.push(await codec.encode(data));
            }
            assert.deepEqual(encoded.map((bytes) => JSONCodec().decode(bytes)), [{ n: 1 }, { directLink: FAKE_DIRECT_LINK }, { n: 3 }]);
        });

        it('removes a forwarded large-payload header from an ordinary message', async () => {
            const head = marked();
            const encoded = withLargePayloadHeader(await codec.encode({ directLink: SIGNED_DIRECT_LINK }), head);
            assert.isFalse(head.has('largePayload'));
            assert.deepEqual(await codec.decode(encoded, head), { directLink: SIGNED_DIRECT_LINK });
            assert.lengthOf(axiosGetCalls, 0);
        });

        it('returns a plain object without touching axios', async () => {
            const encoded = JSONCodec().encode({ a: 1, b: 'x' });
            const decoded = await codec.decode(encoded);
            assert.deepEqual(decoded, { a: 1, b: 'x' });
            assert.lengthOf(axiosGetCalls, 0);
        });

        it('returns null when the encoded value is null', async () => {
            const encoded = JSONCodec().encode(null);
            const decoded = await codec.decode(encoded);
            assert.isNull(decoded);
            assert.lengthOf(axiosGetCalls, 0);
        });

        it('returns an array as-is (no directLink property)', async () => {
            const encoded = JSONCodec().encode([1, 2, 3]);
            const decoded = await codec.decode(encoded);
            assert.deepEqual(decoded, [1, 2, 3]);
            assert.lengthOf(axiosGetCalls, 0);
        });
    });

    describe('error handling', () => {
        it('decode of malformed JSON bytes throws a BadJson NatsError', async () => {
            try {
                await codec.decode(Uint8Array.from([0x7b, 0x22]));
                assert.fail('expected rejection');
            } catch (error) {
                assert.equal(error.name, 'NatsError');
                assert.equal(error.code, 'BAD_JSON');
            }
        });

        it('decode throws BadJson when the fetched directLink body is not valid JSON', async () => {
            axiosResponseFactory = () => ({ data: Buffer.from('not-json') });
            const envelope = largeEnvelope(FAKE_DIRECT_LINK);
            try {
                await codec.decode(envelope, marked());
                assert.fail('expected rejection');
            } catch (error) {
                assert.equal(error.name, 'NatsError');
                assert.equal(error.code, 'BAD_JSON');
            }
        });

        it('decode throws BadJson when axios.get rejects', async () => {
            axiosResponseFactory = () => { throw new Error('network down'); };
            const envelope = largeEnvelope(FAKE_DIRECT_LINK);
            try {
                await codec.decode(envelope, marked());
                assert.fail('expected rejection');
            } catch (error) {
                assert.equal(error.name, 'NatsError');
                assert.equal(error.code, 'BAD_JSON');
            }
        });

        it('encode throws BadJson when the value is not JSON-encodable (circular)', async () => {
            const circular = {};
            circular.self = circular;
            try {
                await codec.encode(circular);
                assert.fail('expected rejection');
            } catch (error) {
                assert.equal(error.name, 'NatsError');
                assert.equal(error.code, 'BAD_JSON');
            }
        });
    });
});
