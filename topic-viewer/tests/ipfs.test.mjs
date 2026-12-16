import assert from 'node:assert/strict';
import { once } from 'node:events';
import { get } from 'node:http';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import express from 'express';
import { bases } from 'multiformats/basics';
import { CID } from 'multiformats/cid';
import { getIpfsFile } from '../dist/ipfs.js';

describe('Topic viewer IPFS route', () => {
    const cid = 'bafybeiavprz5ld3ktizv4gsqos3dg7nbexcrhvtswzvoatgmea5ncvr3di';
    const request = globalThis.fetch;
    let server;
    let origin;
    let savedGateway;

    before(async () => {
        const app = express();
        app.get('/ipfs/:cid', getIpfsFile);
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        origin = `http://127.0.0.1:${server.address().port}`;
    });

    after(async () => {
        server.closeAllConnections();
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    });

    beforeEach(() => {
        savedGateway = process.env.IPFS_PUBLIC_GATEWAY;
        delete process.env.IPFS_PUBLIC_GATEWAY;
    });

    afterEach(() => {
        mock.restoreAll();
        if (savedGateway === undefined) {
            delete process.env.IPFS_PUBLIC_GATEWAY;
        } else {
            process.env.IPFS_PUBLIC_GATEWAY = savedGateway;
        }
    });

    for (const configured of [undefined, '']) {
        it(`returns exact file bytes from the own node when ENV is ${configured === undefined ? 'unset' : 'empty'}`, async () => {
            if (configured !== undefined) {
                process.env.IPFS_PUBLIC_GATEWAY = configured;
            }
            const bytes = new Uint8Array([0, 0xff, 0x89, 0x50, 0x4e, 0x47]);
            const upstream = mock.method(globalThis, 'fetch', async () => new Response(bytes));
            const result = await request(`${origin}/ipfs/${cid}`);
            assert.equal(result.status, 200);
            assert.equal(result.headers.get('content-type'), 'application/octet-stream');
            assert.deepEqual(new Uint8Array(await result.arrayBuffer()), bytes);
            assert.equal(upstream.mock.callCount(), 1);
            const [url, options] = upstream.mock.calls[0].arguments;
            assert.equal(url, `http://localhost:8080/ipfs/${cid}`);
            assert.ok(options.signal instanceof AbortSignal);
        });
    }

    for (const template of ['http://ipfs-node:8080/ipfs/{cid}', 'http://private-node:8080/ipfs/${cid}']) {
        it(`prefers the configured gateway ${template}`, async () => {
            process.env.IPFS_PUBLIC_GATEWAY = template;
            const upstream = mock.method(globalThis, 'fetch', async () => new Response('{"ok":true}'));
            const result = await request(`${origin}/ipfs/${cid}`);
            assert.equal(result.status, 200);
            assert.deepEqual(await result.json(), { ok: true });
            assert.equal(upstream.mock.calls[0].arguments[0], template.replace('${cid}', cid).replace('{cid}', cid));
        });
    }

    for (const value of [`${cid}?format=car`, '../../api/v1/accounts', 'abc', `${cid}x!`, 'Qm123', `b${'a'.repeat(58)}`, `Qm${'1'.repeat(44)}`]) {
        it(`rejects ${JSON.stringify(value)} without asking the node`, async () => {
            const upstream = mock.method(globalThis, 'fetch', async () => new Response('file'));
            const result = await request(`${origin}/ipfs/${encodeURIComponent(value)}`);
            assert.equal(result.status, 400);
            await result.text();
            assert.equal(upstream.mock.callCount(), 0);
        });
    }

    it('rejects an encoded dot segment without asking the node', async () => {
        const upstream = mock.method(globalThis, 'fetch', async () => new Response('file'));
        const status = await new Promise((resolve, reject) => {
            get({ host: '127.0.0.1', port: server.address().port, path: '/ipfs/%2e%2e' }, (response) => {
                response.resume();
                resolve(response.statusCode);
            }).on('error', reject);
        });
        assert.equal(status, 400);
        assert.equal(upstream.mock.callCount(), 0);
    });

    for (const value of [
        'QmQUhMXG1f9Q8ViRBoUEUt85GCfYGx31SxHctvLy8zBoii',
        'bafybeiepysugpdqxmywtktl7ednkn6ipbgf24kq5ob3bnwa2cwudm2iibu',
        'BAFYBEIAVPRZ5LD3KTIZV4GSQOS3DG7NBEXCRHVTSWZVOATGMEA5NCVR3DI',
        'zdj7WWsmhxytuWSC4PxTFZK9fCap2Qqizx9MHNdpq8U1yV8Xs',
        'F01701220157C73D58F6A9A335E1A5074B6337DA125C513D672B66AE04CCC203AD1563B1A',
    ]) {
        it(`accepts the CID ${value}`, async () => {
            const upstream = mock.method(globalThis, 'fetch', async () => new Response('file'));
            const result = await request(`${origin}/ipfs/${value}`);
            assert.equal(result.status, 200);
            assert.equal(await result.text(), 'file');
            assert.equal(upstream.mock.calls[0].arguments[0], `http://localhost:8080/ipfs/${value}`);
        });
    }

    for (const [name, base] of Object.entries(bases).filter(([name]) => name !== 'identity')) {
        const value = CID.parse(cid).toString(base);
        it(`accepts the same CID in ${name}`, async () => {
            const upstream = mock.method(globalThis, 'fetch', async () => new Response('file'));
            const result = await request(`${origin}/ipfs/${encodeURIComponent(value)}`);
            assert.equal(result.status, 200);
            assert.equal(await result.text(), 'file');
            assert.equal(upstream.mock.calls[0].arguments[0], `http://localhost:8080/ipfs/${encodeURIComponent(value)}`);
        });
    }

    it('returns a file of exactly 5 MB', async () => {
        const bytes = new Uint8Array(5 * 1024 * 1024).fill(7);
        mock.method(globalThis, 'fetch', async () => new Response(bytes));
        const result = await request(`${origin}/ipfs/${cid}`);
        assert.equal(result.status, 200);
        assert.equal((await result.arrayBuffer()).byteLength, bytes.length);
    });

    const finiteBody = (chunks, failCancel = false) => {
        const chunk = new Uint8Array(1024 * 1024);
        const state = { pulled: 0, cancelled: 0 };
        const body = new ReadableStream({
            pull(controller) {
                if (state.pulled === chunks) {
                    controller.close();
                    return;
                }
                state.pulled += 1;
                controller.enqueue(chunk);
            },
            cancel() {
                state.cancelled += 1;
                if (failCancel) {
                    throw new Error('cancel failed');
                }
            },
        }, { highWaterMark: 0 });
        return { body, state };
    };

    it('answers 413 without reading when the node announces a file larger than 5 MB', async () => {
        const { body, state } = finiteBody(6);
        mock.method(globalThis, 'fetch', async () => new Response(body, { headers: { 'content-length': String(6 * 1024 * 1024) } }));
        const result = await request(`${origin}/ipfs/${cid}`);
        assert.equal(result.status, 413);
        await result.text();
        assert.equal(state.pulled, 0);
        assert.equal(state.cancelled, 1);
    });

    it('stops reading at the first chunk past 5 MB and answers 413', async () => {
        const { body, state } = finiteBody(8);
        mock.method(globalThis, 'fetch', async () => new Response(body));
        const result = await request(`${origin}/ipfs/${cid}`);
        assert.equal(result.status, 413);
        await result.text();
        assert.equal(state.pulled, 6);
        assert.equal(state.cancelled, 1);
    });

    it('keeps 413 when the node announces more than 5 MB and cancelling fails', async () => {
        const { body, state } = finiteBody(6, true);
        mock.method(globalThis, 'fetch', async () => new Response(body, { headers: { 'content-length': String(6 * 1024 * 1024) } }));
        const result = await request(`${origin}/ipfs/${cid}`);
        assert.equal(result.status, 413);
        await result.text();
        assert.equal(state.cancelled, 1);
    });

    it('keeps 413 when cancelling fails after more than 5 MB was read', async () => {
        const { body, state } = finiteBody(8, true);
        mock.method(globalThis, 'fetch', async () => new Response(body));
        const result = await request(`${origin}/ipfs/${cid}`);
        assert.equal(result.status, 413);
        await result.text();
        assert.equal(state.cancelled, 1);
    });

    it('preserves an upstream miss as a non-200 response', async () => {
        mock.method(globalThis, 'fetch', async () => new Response('missing', { status: 404 }));
        const result = await request(`${origin}/ipfs/${cid}`);
        assert.equal(result.status, 404);
        await result.text();
    });

    for (const error of [new Error('node unavailable'), new DOMException('deadline', 'TimeoutError')]) {
        it(`returns a non-200 response for ${error.message} and logs the error`, async () => {
            mock.method(globalThis, 'fetch', async () => { throw error; });
            const logged = mock.method(console, 'error', () => undefined);
            const result = await request(`${origin}/ipfs/${cid}`);
            assert.equal(result.status, 502);
            await result.text();
            assert.equal(logged.mock.calls.length, 1);
            assert.match(String(logged.mock.calls[0].arguments[0]), new RegExp(cid));
            assert.equal(logged.mock.calls[0].arguments[1], error);
        });
    }

    it('returns a non-200 response when reading the upstream body fails', async () => {
        const body = new ReadableStream({
            pull(controller) {
                controller.error(new Error('connection closed'));
            },
        });
        mock.method(globalThis, 'fetch', async () => new Response(body));
        const logged = mock.method(console, 'error', () => undefined);
        const result = await request(`${origin}/ipfs/${cid}`);
        assert.equal(result.status, 502);
        await result.text();
        assert.equal(logged.mock.calls.length, 1);
    });
});
