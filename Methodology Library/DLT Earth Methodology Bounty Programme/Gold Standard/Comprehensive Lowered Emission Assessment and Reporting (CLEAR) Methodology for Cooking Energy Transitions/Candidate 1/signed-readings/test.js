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
