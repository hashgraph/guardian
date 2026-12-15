import assert from 'node:assert/strict';
import { isPrivateIP, assertPublicHost } from '../../../dist/helpers/private-address.js';

describe('isPrivateIP', () => {
    it('flags private and loopback IPv4 ranges', () => {
        for (const ip of ['10.0.0.1', '172.16.0.1', '172.31.255.255', '192.168.1.1', '127.0.0.1', '169.254.1.1']) {
            assert.equal(isPrivateIP(ip, 4), true, ip);
        }
    });
    it('does not flag public IPv4', () => {
        for (const ip of ['8.8.8.8', '172.15.0.1', '172.32.0.1', '1.1.1.1']) {
            assert.equal(isPrivateIP(ip, 4), false, ip);
        }
    });
    it('flags private IPv6 and not public IPv6', () => {
        for (const ip of ['::1', 'fc00::1', 'fd12::1', 'fe80::1']) {
            assert.equal(isPrivateIP(ip, 6), true, ip);
        }
        assert.equal(isPrivateIP('2001:4860:4860::8888', 6), false);
    });
    it('returns false for malformed input or unknown family', () => {
        assert.equal(isPrivateIP('10.0.0', 4), false);
        assert.equal(isPrivateIP('x.y.z.w', 4), false);
        assert.equal(isPrivateIP('10.0.0.1', 5), false);
    });
});

describe('assertPublicHost', () => {
    it('rejects literal private addresses', async () => {
        await assert.rejects(() => assertPublicHost('https://127.0.0.1/x'), /private IP address: 127\.0\.0\.1/);
        await assert.rejects(() => assertPublicHost('https://[::1]/x'), /private IP address: ::1/);
    });
    it('accepts a literal public address', async () => {
        await assertPublicHost('https://8.8.8.8/x');
    });
    it('rejects a host that resolves to a private address', async () => {
        await assert.rejects(() => assertPublicHost('https://localhost/x'), /private IP address/);
    });
    it('rejects an unresolvable host', async () => {
        await assert.rejects(() => assertPublicHost('https://does-not-exist.invalid/x'), /Failed to resolve host/);
    });
});
