import { assert } from 'chai';
import http from 'node:http';
import sinon from 'sinon';
import { LargePayloadContainer } from '../../../dist/mq/large-payload-container.js';

describe('LargePayloadContainer retention', () => {
    const minute = 60 * 1000;
    let container;
    let listener;
    let clock;

    beforeEach(() => {
        sinon.stub(process, 'env').value({
            ...process.env,
            QM_VERIFICATION: 'false',
            TLS_SERVER_CERT: '',
            TLS_SERVER_KEY: ''
        });
        clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        sinon.stub(http, 'createServer').callsFake((requestListener) => {
            listener = requestListener;
            return { listen: () => ({ on() {} }) };
        });
        container = new (class extends LargePayloadContainer {})();
        container.runServer();
    });

    afterEach(() => {
        clock.restore();
        sinon.restore();
    });

    async function download(url) {
        const response = {
            status: undefined,
            body: undefined,
            writeHead(status) {
                this.status = status;
            },
            end(body) {
                this.body = body.toString();
            }
        };
        await listener({ method: 'GET', url: url.pathname, headers: {} }, response);
        return response;
    }

    it('expires an untouched payload five minutes after it was added', async () => {
        const untouched = container.addObject(Buffer.from('untouched'));
        clock.tick(5 * minute - 1);
        const newer = container.addObject(Buffer.from('newer'));
        clock.tick(1);

        assert.equal((await download(untouched)).status, 404);
        assert.equal((await download(newer)).body, 'newer');
    });

    it('keeps repeated downloads within 60 seconds of the first download', async () => {
        const url = container.addObject(Buffer.from('payload'));
        assert.equal((await download(url)).body, 'payload');
        clock.tick(minute - 1);
        assert.equal((await download(url)).body, 'payload');
        clock.tick(1);
        assert.equal((await download(url)).status, 404);
    });

    it('gives a download near the creation deadline a full 60-second window', async () => {
        const url = container.addObject(Buffer.from('payload'));
        clock.tick(5 * minute - 1);
        assert.equal((await download(url)).body, 'payload');
        clock.tick(minute - 1);
        assert.equal((await download(url)).body, 'payload');
        clock.tick(1);
        assert.equal((await download(url)).status, 404);
    });
});
