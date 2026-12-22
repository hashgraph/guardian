import assert from 'node:assert/strict';
import { isPrivateIP, assertPublicHost, publicLookup } from '../../../dist/helpers/private-address.js';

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

describe('isPrivateIP – bypass forms', () => {
    it('checks IPv4-mapped IPv6 addresses as IPv4', () => {
        for (const ip of ['::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:169.254.169.254', '::ffff:a9fe:a9fe', '0:0:0:0:0:ffff:10.0.0.1']) {
            assert.equal(isPrivateIP(ip, 6), true, ip);
        }
        assert.equal(isPrivateIP('::ffff:8.8.8.8', 6), false);
        assert.equal(isPrivateIP('::ffff:808:808', 6), false);
    });
    it('checks NAT64 addresses as the IPv4 address they carry', () => {
        assert.equal(isPrivateIP('64:ff9b::808:808', 6), false);
        assert.equal(isPrivateIP('64:ff9b::8.8.8.8', 6), false);
        assert.equal(isPrivateIP('64:ff9b::7f00:1', 6), true);
        assert.equal(isPrivateIP('64:ff9b::a9fe:a9fe', 6), true);
        assert.equal(isPrivateIP('64:ff9b:0:0:0:0:a00:1', 6), true);
    });
    it('flags the unspecified, carrier-grade NAT and reserved ranges', () => {
        for (const ip of ['0.0.0.0', '0.1.2.3', '100.64.0.1', '100.127.255.255', '224.0.0.1', '255.255.255.255']) {
            assert.equal(isPrivateIP(ip, 4), true, ip);
        }
        assert.equal(isPrivateIP('::', 6), true);
        assert.equal(isPrivateIP('100.63.0.1', 4), false);
        assert.equal(isPrivateIP('100.128.0.1', 4), false);
    });
    it('rejects the literal forms that URL normalises', async () => {
        for (const url of ['https://[::ffff:127.0.0.1]/', 'https://[::ffff:169.254.169.254]/', 'https://0.0.0.0/', 'https://[::]/']) {
            await assert.rejects(() => assertPublicHost(url), /private IP address/, url);
        }
    });
});

describe('publicLookup', () => {
    const run = (host, options = {}) => new Promise((resolve) => publicLookup(host, options, (...args) => resolve(args)));
    it('refuses a host that resolves to a private address', async () => {
        const [error] = await run('localhost');
        assert.match(error.message, /private IP address/);
    });
    it('refuses with the all option too', async () => {
        const [error] = await run('localhost', { all: true });
        assert.match(error.message, /private IP address/);
    });
    it('passes resolution errors on', async () => {
        const [error] = await run('does-not-exist.invalid');
        assert.ok(error);
    });
});
