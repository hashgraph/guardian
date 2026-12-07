import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';

import { describeAccount } from './accounts-status.mjs';

describe('describeAccount', () => {
    let gateway;
    let gatewayUrl;
    before(async () => {
        gateway = http.createServer((request, response) => {
            let raw = '';
            request.on('data', (chunk) => { raw += chunk; });
            request.on('end', () => {
                const { username, password } = JSON.parse(raw);
                if (username === 'broken') return response.writeHead(500).end('boom');
                response.writeHead(username === 'known' && password === 'pw' ? 200 : 401, { 'content-type': 'application/json' }).end('{}');
            });
        });
        await new Promise((resolve) => gateway.listen(0, '127.0.0.1', resolve));
        gatewayUrl = `http://127.0.0.1:${gateway.address().port}`;
    });
    after(() => { gateway.close(); });

    it('shows the credentials of an account that can sign in', async () => {
        assert.equal(
            await describeAccount(gatewayUrl, { username: 'known', role: 'USER', password: 'pw' }),
            'INFO  accounts  known (USER) password: pw - can sign in');
    });

    it('says how to create an account the gateway rejects', async () => {
        const line = await describeAccount(gatewayUrl, { username: 'ghost', role: 'USER', password: 'pw' });
        assert.match(line, /^INFO {2}accounts {2}ghost \(USER\) password: pw - cannot sign in: .*npm run guardian:accounts:init/);
    });

    it('reports a gateway failure as unknown instead of as a missing account', async () => {
        const line = await describeAccount(gatewayUrl, { username: 'broken', role: 'USER', password: 'pw' });
        assert.match(line, /- unknown: POST accounts\/login answered 500: boom$/);
    });
});
