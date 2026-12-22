import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it, mock } from 'node:test';
import { runInNewContext } from 'node:vm';

describe('Topic viewer IPFS page reader', () => {
    const cid = 'bafybeiavprz5ld3ktizv4gsqos3dg7nbexcrhvtswzvoatgmea5ncvr3di';
    const source = readFileSync(new URL('../public/script.js', import.meta.url), 'utf8');
    const reader = (fetch) => runInNewContext(`${source}\ngetIPFS;`, {
        fetch,
        document: { addEventListener() {} },
    });

    it('loads JSON through a relative route that resolves beneath the proxy prefix', async () => {
        const value = { type: 'document', name: 'File' };
        const fetch = mock.fn(async () => ({ status: 200, json: async () => value }));
        assert.equal(await reader(fetch)(cid), value);
        assert.equal(fetch.mock.callCount(), 1);
        const url = fetch.mock.calls[0].arguments[0];
        assert.equal(url, `ipfs/${cid}`);
        assert.equal(new URL(url, 'http://guardian/topic-viewer/').pathname, `/topic-viewer/ipfs/${cid}`);
        assert.equal(new URL(url, 'http://localhost:3006/').pathname, `/ipfs/${cid}`);
    });

    for (const value of ['.', '..', ['..'], '', 42, null, undefined]) {
        it(`does not request the topic-message value ${JSON.stringify(value)}`, async () => {
            const fetch = mock.fn(async () => ({ status: 200, json: async () => ({}) }));
            assert.equal(await reader(fetch)(value), null);
            assert.equal(fetch.mock.callCount(), 0);
        });
    }

    for (const value of ['mAVUSIOwxaC/eVhkXlS/3inqK3v/Q/rw3LdJocZFsRsYwOBtF', 'MAVUSIK1AY714jetuM8OCd4OBl6Ca6mxMlOrX+5SNofa6xEfu', `${cid}?x=1#y`, '../../api/v1/accounts']) {
        it(`requests ${value} as one encoded path part`, async () => {
            const fetch = mock.fn(async () => ({ status: 200, json: async () => ({}) }));
            await reader(fetch)(value);
            assert.equal(fetch.mock.callCount(), 1);
            const url = fetch.mock.calls[0].arguments[0];
            assert.equal(url, `ipfs/${encodeURIComponent(value)}`);
            const path = new URL(url, 'http://guardian/topic-viewer/').pathname;
            assert.equal(path.split('/').length, 4);
            assert.equal(decodeURIComponent(path.split('/')[3]), value);
        });
    }

    it('keeps the no-content result for a failed route response', async () => {
        const json = mock.fn();
        const fetch = async () => ({ status: 502, json });
        assert.equal(await reader(fetch)(cid), null);
        assert.equal(json.mock.callCount(), 0);
    });

    it('keeps the no-content result for a network error', async () => {
        assert.equal(await reader(async () => { throw new Error('offline'); })(cid), null);
    });

    it('keeps the no-content result for a file that is not JSON', async () => {
        const fetch = async () => ({ status: 200, json: async () => { throw new SyntaxError('invalid JSON'); } });
        assert.equal(await reader(fetch)(cid), null);
    });
});
