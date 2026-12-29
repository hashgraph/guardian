// test.js — run with: node --test test.js

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { checkReadings, readNdjson, signedText } = require('./check-readings.js');

const devices = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample', 'devices.json'), 'utf8'));
const readings = readNdjson(path.join(__dirname, 'sample', 'readings.ndjson'));
const copy = (x) => JSON.parse(JSON.stringify(x));
const run = (d, r, ...rest) => checkReadings(d, r, '2027-01-01', '2027-12-31', ...rest);

function refuses(name, change, pattern) {
    test(`refuses ${name}`, () => {
        const d = copy(devices);
        const r = copy(readings);
        const changed = change(d, r) || {};
        const result = run(changed.d || d, changed.r || r);
        assert.match(result.problems.join('\n'), pattern);
        assert.strictEqual(result.document, undefined);
    });
}

// One extra meter whose private key the test holds, so it can sign readings that are wrong in other ways.
function ownMeter(rows, extra = {}) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const d = [{ device_id: 'm', household_id: 'h', supply: 'grid', public_key_pem: publicKey.export({ type: 'spki', format: 'pem' }), ...extra }];
    const r = rows.map(([seq, read_at, register_wh]) => {
        const x = { device_id: 'm', seq, read_at, register_wh };
        return { ...x, signature: crypto.sign(null, Buffer.from(signedText(x)), privateKey).toString('base64url') };
    });
    return { d, r };
}
const A = '2027-01-01T00:00:00Z';
const M = '2027-06-01T00:00:00Z';
const Z = '2028-01-01T00:00:00Z';

test('totals the sample per household', () => {
    const result = run(devices, readings);
    assert.deepStrictEqual(result.problems, []);
    assert.deepStrictEqual(result.document, { tec_proj_offgrid_h_y: [125000, 125000, 125000, 125000] });
});

test('gives the same totals when readings arrive out of order', () => {
    assert.deepStrictEqual(run(devices, copy(readings).reverse()).document, run(devices, readings).document);
});

test('adds two meters in one household and keeps grid and off-grid apart', () => {
    const d = copy(devices);
    d[1].household_id = d[0].household_id;
    d[3].supply = 'grid';
    assert.deepStrictEqual(run(d, readings).document, { tec_proj_grid_h_y: [125000], tec_proj_offgrid_h_y: [250000, 125000] });
});

test('does not count energy from outside the period', () => {
    const { d, r } = ownMeter([[1, '2026-12-01T00:00:00Z', 0], [2, A, 5000], [3, Z, 9000], [4, '2028-02-01T00:00:00Z', 20000]]);
    assert.deepStrictEqual(run(d, r).document, { tec_proj_grid_h_y: [4] });
});

refuses('a changed P-256 reading', (d, r) => { r[5].register_wh += 1; }, /synthetic-meter-1, seq 105.*signature/);
refuses('a changed Ed25519 reading', (d, r) => { r[30].register_wh += 1; }, /signature/);
refuses('a changed time', (d, r) => { r[5].read_at = '2027-06-02T00:00:00Z'; }, /signature/);
refuses('a reading moved to another meter', (d, r) => { r[5].device_id = 'synthetic-meter-2'; }, /signature/);
refuses('a missing signature', (d, r) => { delete r[5].signature; }, /signature/);
refuses('a reading sent twice', (d, r) => { r.push(copy(r[5])); }, /used twice/);
refuses('a deleted reading', (d, r) => { r.splice(5, 1); }, /missing between seq 104 and 106/);
refuses('a deleted last reading', (d, r) => { r.splice(12, 1); }, /within 24 h of the period end/);
refuses('an unknown meter', (d) => { d.shift(); }, /not in the device list/);
refuses('a meter with no readings', (d, r) => ({ r: r.filter((x) => x.device_id !== 'synthetic-meter-4') }), /fewer than two readings/);
refuses('one key on two meters', (d) => { d[1].public_key_pem = d[0].public_key_pem; }, /same key/);
refuses('a meter listed twice', (d) => { d.push(copy(d[0])); }, /listed twice/);
refuses('a time that does not exist', () => ownMeter([[1, A, 0], [2, '2027-02-30T00:00:00Z', 1], [3, Z, 2]]), /not valid/);
refuses('a register that falls', () => ownMeter([[1, A, 0], [2, M, 900], [3, Z, 800]]), /register falls/);
refuses('a clock that goes back', () => ownMeter([[1, A, 0], [2, Z, 800], [3, M, 900]]), /not later/);
refuses('an unsupported key', (d) => {
    d[0].public_key_pem = crypto.generateKeyPairSync('ec', { namedCurve: 'secp256k1' }).publicKey.export({ type: 'spki', format: 'pem' });
}, /neither/);

// The same P-256 public key written three ways: uncompressed (04), compressed (02 or 03) and hybrid (06 or 07).
function threeEncodings(publicKey) {
    const point = publicKey.export({ type: 'spki', format: 'der' }).subarray(-65);
    const [x, y] = [point.subarray(1, 33), point.subarray(33)];
    const odd = y[31] & 1;
    const head = Buffer.from('301306072a8648ce3d020106082a8648ce3d030107', 'hex');
    return [point, Buffer.concat([Buffer.from([2 + odd]), x]), Buffer.concat([Buffer.from([6 + odd]), x, y])].map((p) => {
        const bits = Buffer.concat([Buffer.from([3, p.length + 1, 0]), p]);
        const der = Buffer.concat([Buffer.from([0x30, head.length + bits.length]), head, bits]);
        return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' }).export({ type: 'spki', format: 'pem' });
    });
}

test('refuses one P-256 key on three meters in three encodings', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pems = threeEncodings(publicKey);
    assert.strictEqual(new Set(pems).size, 3);
    const d = pems.map((pem, i) => ({ device_id: `m${i}`, household_id: `h${i}`, supply: 'grid', public_key_pem: pem }));
    const r = d.flatMap(({ device_id }) => [[1, A, 0], [2, Z, 1000]].map(([seq, read_at, register_wh]) => {
        const x = { device_id, seq, read_at, register_wh };
        return { ...x, signature: crypto.sign('sha256', Buffer.from(signedText(x)), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url') };
    }));
    // Each encoding verifies on its own, so only the key comparison stands in the way.
    d.forEach((one, i) => assert.deepStrictEqual(run([one], r.slice(2 * i, 2 * i + 2)).document, { tec_proj_grid_h_y: [1] }));
    const result = run(d, r);
    assert.strictEqual(result.problems.filter((p) => /same key/.test(p)).length, 2);
    assert.strictEqual(result.document, undefined);
});

refuses('a private key in the device list', (d) => {
    d[0].public_key_pem = crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
}, /must be one PEM public key/);
refuses('a private key after the public key', (d) => {
    d[0].public_key_pem += crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
}, /must be one PEM public key/);
refuses('a key that is not text', (d) => { d[0].public_key_pem = { key: d[0].public_key_pem }; }, /must be one PEM public key/);
refuses('a household id that is a number', (d) => { d[0].household_id = 100; }, /entry 1: device_id or household_id/);
refuses('a device id that is a number', () => {
    const { d, r } = ownMeter([[1, A, 0], [2, Z, 1000]]);
    d[0].device_id = 7;
    return { d, r: r.map((x) => ({ ...x, device_id: 7 })) };
}, /entry 1: device_id or household_id/);
refuses('a device list entry that is not an object', (d) => { d.push(null); }, /entry 5: not a JSON object/);
refuses('a device list that is not an array', () => ({ d: { devices } }), /must be a JSON array/);
refuses('a meter whose calibration runs out in the period', () => ownMeter([[1, A, 0], [2, Z, 1000]], { calibration_due: '2027-12-30' }), /calibration ran out on 2027-12-30/);
refuses('a calibration date that does not exist', () => ownMeter([[1, A, 0], [2, Z, 1000]], { calibration_due: '2027-02-30' }), /calibration_due must be a date/);
refuses('a calibration dated after it runs out', () => ownMeter([[1, A, 0], [2, Z, 1000]], { calibrated_at: '2029-01-01', calibration_due: '2027-12-31' }), /calibrated_at is later/);
refuses('a reading whose device id is not text', (d, r) => { r[0].device_id = { toString: 0 }; }, /reading 1: device .* is not in the device list/);
refuses('a calibration certificate hash that is not SHA-256', () => ownMeter([[1, A, 0], [2, Z, 1000]], { cal_cert_sha256: 'abc' }), /cal_cert_sha256/);

test('accepts a meter with calibration details that cover the period', () => {
    const { d, r } = ownMeter([[1, A, 0], [2, Z, 1000]], {
        accuracy_class: 'IEC 62053-21 class 1', calibrated_at: '2026-11-15', calibration_due: '2027-12-31', cal_cert_sha256: 'a'.repeat(64),
    });
    assert.deepStrictEqual(run(d, r).document, { tec_proj_grid_h_y: [1] });
});

test('refuses an edge limit that is not a finite number', () => {
    for (const limit of [Infinity, NaN, -1, '24', 1e308, 8785]) assert.match(run(devices, readings, limit).problems.join(), /max-edge-hours/);
});

test('the command line refuses bad input with status 2 and no totals', () => {
    const script = path.join(__dirname, 'check-readings.js');
    const sample = (name) => path.join(__dirname, 'sample', name);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clear-'));
    try {
        const broken = path.join(dir, 'devices.json');
        fs.writeFileSync(broken, '[{"device_id": ');
        const cases = [
            [sample('devices.json'), sample('readings.ndjson'), '2027-01-01', '2027-12-31', '--max-edge-hours', 'Infinity'],
            [sample('devices.json'), sample('readings.ndjson'), '2027-01-01', '2027-12-31', '--max-edge-hours', ''],
            [broken, sample('readings.ndjson'), '2027-01-01', '2027-12-31'],
        ];
        for (const args of cases) {
            assert.throws(() => execFileSync(process.execPath, [script, ...args], { stdio: 'pipe' }), (e) => {
                assert.strictEqual(e.status, 2);
                assert.match(String(e.stderr), /^REFUSED/);
                assert.strictEqual(String(e.stdout), '');
                return true;
            });
        }
    } finally {
        fs.rmSync(dir, { recursive: true });
    }
});

const policy = path.join(__dirname, '..', 'CLEAR-Aug2025.policy');
test('gives the hand-worked ER_y through the policy calculation', { skip: !fs.existsSync(policy) && 'CLEAR-Aug2025.policy is not here' }, () => {
    const fixtures = path.join(__dirname, '..', 'test-fixtures');
    const fixture = JSON.parse(fs.readFileSync(path.join(fixtures, 'ctec-tracked-offgrid-electric.json'), 'utf8'));
    delete fixture.tec_proj_offgrid_h_y;
    Object.assign(fixture, run(devices, readings).document);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clear-'));
    try {
        const file = path.join(dir, 'case.json');
        fs.writeFileSync(file, JSON.stringify(fixture));
        const out = execFileSync(process.execPath, [path.join(fixtures, 'run-fixture.js'), file, policy], { encoding: 'utf8' });
        assert.match(out, /ER_y\s+= 494\.0608/);
    } finally {
        fs.rmSync(dir, { recursive: true });
    }
});
