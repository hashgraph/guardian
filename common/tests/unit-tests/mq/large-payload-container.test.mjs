import { assert } from 'chai';
import sinon from 'sinon';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

process.env.DIRECT_MESSAGE_PORT = '51234';
process.env.DIRECT_MESSAGE_HOST = 'payload-host';
delete process.env.DIRECT_MESSAGE_PROTOCOL;
delete process.env.TLS_SERVER_CERT;
delete process.env.TLS_SERVER_KEY;

const { LargePayloadContainer } = await import('../../../dist/mq/large-payload-container.js');

describe('LargePayloadContainer', () => {
    it('is not started before runServer', () => {
        assert.isFalse(new LargePayloadContainer().started);
    });

    it('disables TLS when no server cert is configured', () => {
        assert.isFalse(new LargePayloadContainer().enableTLS);
    });

    it('behaves as a singleton', () => {
        assert.strictEqual(new LargePayloadContainer(), new LargePayloadContainer());
    });

    it('addObject returns an http url on the configured host and port', () => {
        const url = new LargePayloadContainer().addObject(Buffer.from('payload'));
        assert.instanceOf(url, URL);
        assert.equal(url.protocol, 'http:');
        assert.equal(url.hostname, 'payload-host');
        assert.equal(url.port, '51234');
    });

    it('addObject uses a uuid as the object path', () => {
        const url = new LargePayloadContainer().addObject(Buffer.from('payload'));
        assert.match(url.pathname.slice(1), UUID_RE);
    });

    it('addObject generates a distinct url per object', () => {
        const container = new LargePayloadContainer();
        const first = container.addObject(Buffer.from('a'));
        const second = container.addObject(Buffer.from('b'));
        assert.notEqual(first.href, second.href);
    });

    it('accepts Uint8Array payloads', () => {
        const url = new LargePayloadContainer().addObject(Uint8Array.from([1, 2, 3]));
        assert.instanceOf(url, URL);
    });
});

describe('LargePayloadContainer server', () => {
    const base = 'http://127.0.0.1:51234';

    before(async () => {
        sinon.stub(process, 'env').value({ ...process.env, QM_VERIFICATION: 'false' });
        const container = new LargePayloadContainer();
        container.runServer();
        while (!container.started) {
            await new Promise((resolve) => setTimeout(resolve, 10));
        }
    });

    after(() => sinon.restore());

    it('serves a stored object by its id', async () => {
        const url = new LargePayloadContainer().addObject(Buffer.from('payload'));
        const res = await fetch(`${base}${url.pathname}`);
        assert.equal(res.status, 200);
        assert.equal(await res.text(), 'payload');
    });

    it('returns 404 for an unknown id', async () => {
        const res = await fetch(`${base}/unknown`);
        assert.equal(res.status, 404);
    });

    it('returns 404 for a nested path', async () => {
        const res = await fetch(`${base}/a/b`);
        assert.equal(res.status, 404);
    });

    it('returns 404 for a non-GET request', async () => {
        const url = new LargePayloadContainer().addObject(Buffer.from('payload'));
        const res = await fetch(`${base}${url.pathname}`, { method: 'POST' });
        assert.equal(res.status, 404);
    });

    it('returns 404 for a malformed percent-encoding and keeps serving', async () => {
        const res = await fetch(`${base}/%E0%A4%A`);
        assert.equal(res.status, 404);
        const after = await fetch(`${base}/unknown`);
        assert.equal(after.status, 404);
    });
});
