// check-readings.js — checks signed meter readings and totals them per household for the CLEAR emission reduction form.
//
// Usage:
//   node check-readings.js <devices.json> <readings.ndjson> <period start> <period end> [--max-edge-hours N]
//
// The dates are the form's monitoring_period_start and monitoring_period_end (YYYY-MM-DD, both days included, UTC).
// It prints the kWh arrays the form takes (tec_proj_grid_h_y, tec_proj_offgrid_h_y). If any check fails it prints
// the problems it found, no totals, and exits with status 2. It needs Node 18 or later and no packages.

const fs = require('fs');
const crypto = require('crypto');

const ID = /^[A-Za-z0-9._:-]{1,128}$/;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
const SHA256 = /^[0-9a-f]{64}$/;
const PUBLIC_PEM = /^\s*-----BEGIN PUBLIC KEY-----[A-Za-z0-9+/=\s]+-----END PUBLIC KEY-----\s*$/;
const HOUR = 3600 * 1000;

// The exact text a device signs, as UTF-8.
function signedText(r) {
    return ['clear-reading/1', r.device_id, r.seq, r.read_at, r.register_wh].join('|');
}

function parseTime(text) {
    if (typeof text !== 'string' || !TIME.test(text)) return NaN;
    const ms = Date.parse(text);
    // Date.parse accepts 30 February in some engines, so compare the round trip.
    return !Number.isNaN(ms) && new Date(ms).toISOString().replace('.000Z', 'Z') === text ? ms : NaN;
}

const isId = (value) => typeof value === 'string' && ID.test(value);
const parseDay = (value) => (typeof value === 'string' ? parseTime(`${value}T00:00:00Z`) : NaN);

function loadKey(pem) {
    // A private key would also load here, and it must never be in a device list. Nothing may follow the one public key.
    if (typeof pem !== 'string' || !PUBLIC_PEM.test(pem)) {
        throw new Error('public_key_pem must be one PEM public key (BEGIN PUBLIC KEY) and nothing else');
    }
    const key = crypto.createPublicKey(pem);
    const curve = (key.asymmetricKeyDetails || {}).namedCurve;
    if (key.asymmetricKeyType === 'ed25519') return { key, algorithm: 'Ed25519' };
    if (key.asymmetricKeyType === 'ec' && curve === 'prime256v1') return { key, algorithm: 'ECDSA P-256' };
    throw new Error('the key is neither Ed25519 nor ECDSA P-256');
}

function signatureIsValid(device, reading) {
    if (typeof reading.signature !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(reading.signature)) return false;
    const data = Buffer.from(signedText(reading), 'utf8');
    const signature = Buffer.from(reading.signature, 'base64url');
    return device.algorithm === 'Ed25519'
        ? crypto.verify(null, data, device.key, signature)
        : crypto.verify('sha256', data, { key: device.key, dsaEncoding: 'ieee-p1363' }, signature);
}

// The optional calibration fields. A meter whose calibration runs out before the period ends is refused.
function calibrationProblem(d, periodEndDay) {
    for (const field of ['calibrated_at', 'calibration_due']) {
        if (d[field] !== undefined && Number.isNaN(parseDay(d[field]))) return `${field} must be a date such as 2027-12-31`;
    }
    if (d.cal_cert_sha256 !== undefined && !(typeof d.cal_cert_sha256 === 'string' && SHA256.test(d.cal_cert_sha256))) {
        return 'cal_cert_sha256 must be 64 lower-case hex characters';
    }
    if (d.accuracy_class !== undefined && !(typeof d.accuracy_class === 'string' && d.accuracy_class.trim() && d.accuracy_class.length <= 128)) {
        return 'accuracy_class must be a short text';
    }
    if (d.calibrated_at !== undefined && d.calibration_due !== undefined && parseDay(d.calibrated_at) > parseDay(d.calibration_due)) {
        return 'calibrated_at is later than calibration_due';
    }
    if (d.calibration_due !== undefined && parseDay(d.calibration_due) < periodEndDay) {
        return `the calibration ran out on ${d.calibration_due}, before the period end`;
    }
    return null;
}

function checkReadings(deviceList, readings, periodStart, periodEnd, maxEdgeHours = 24) {
    const problems = [];
    if (!Array.isArray(deviceList)) return { problems: ['the device list must be a JSON array'] };
    if (!Array.isArray(readings)) return { problems: ['the readings must be a list'] };
    const start = parseDay(periodStart);
    const end = parseDay(periodEnd) + 24 * HOUR;
    if (!(start < end)) return { problems: ['the monitoring period is not valid'] };
    if (!Number.isFinite(maxEdgeHours) || maxEdgeHours < 0 || maxEdgeHours > 24 * 366) return { problems: ['--max-edge-hours must be a number from 0 to 8784'] };

    const devices = new Map();
    const fingerprints = new Map();
    deviceList.forEach((d, i) => {
        if (d === null || typeof d !== 'object' || Array.isArray(d)) {
            problems.push(`device list entry ${i + 1}: not a JSON object`);
            return;
        }
        // Ids must be text: the number 100 and the text "100" would otherwise count as two households.
        if (!isId(d.device_id) || !isId(d.household_id)) {
            problems.push(`device list entry ${i + 1}: device_id or household_id is missing or not valid`);
            return;
        }
        if (devices.has(d.device_id)) { problems.push(`device ${d.device_id}: listed twice`); return; }
        if (d.supply !== 'grid' && d.supply !== 'offgrid') {
            problems.push(`device ${d.device_id}: supply must be grid or offgrid`);
            return;
        }
        const calibration = calibrationProblem(d, end - 24 * HOUR);
        if (calibration) { problems.push(`device ${d.device_id}: ${calibration}`); return; }
        let loaded;
        try { loaded = loadKey(d.public_key_pem); } catch (e) {
            problems.push(`device ${d.device_id}: ${e.message}`);
            return;
        }
        // Compare the key's coordinates, not its encoding: one P-256 key has compressed, uncompressed and hybrid encodings.
        const { kty, crv, x, y } = loaded.key.export({ format: 'jwk' });
        const print = JSON.stringify([kty, crv, x, y || '']);
        if (fingerprints.has(print)) {
            problems.push(`device ${d.device_id}: has the same key as ${fingerprints.get(print)}`);
        }
        fingerprints.set(print, d.device_id);
        devices.set(d.device_id, { ...d, ...loaded, readings: new Map() });
    });

    readings.forEach((r, i) => {
        const at = `reading ${i + 1}`;
        const device = r && typeof r.device_id === 'string' ? devices.get(r.device_id) : undefined;
        if (!device) { problems.push(`${at}: device ${JSON.stringify(r && r.device_id)} is not in the device list`); return; }
        const where = `${at} (${r.device_id}, seq ${r.seq})`;
        if (!Number.isSafeInteger(r.seq) || r.seq < 0 || !Number.isSafeInteger(r.register_wh) || r.register_wh < 0
            || Number.isNaN(parseTime(r.read_at))) {
            problems.push(`${where}: seq, read_at or register_wh is not valid`);
            return;
        }
        if (!signatureIsValid(device, r)) { problems.push(`${where}: the signature does not match`); return; }
        if (device.readings.has(r.seq)) { problems.push(`${where}: this sequence number is used twice`); return; }
        device.readings.set(r.seq, { seq: r.seq, time: parseTime(r.read_at), wh: r.register_wh });
    });

    const totals = { grid: new Map(), offgrid: new Map() };
    for (const d of devices.values()) {
        const list = [...d.readings.values()].sort((a, b) => a.seq - b.seq);
        for (let i = 1; i < list.length; i++) {
            const [a, b] = [list[i - 1], list[i]];
            if (b.seq !== a.seq + 1) problems.push(`device ${d.device_id}: readings are missing between seq ${a.seq} and ${b.seq}`);
            if (b.time <= a.time) problems.push(`device ${d.device_id}: seq ${b.seq} is not later than seq ${a.seq}`);
            if (b.wh < a.wh) problems.push(`device ${d.device_id}: the register falls at seq ${b.seq}`);
        }
        // Only readings inside the period count, so energy used outside it is never claimed.
        const inside = list.filter((x) => x.time >= start && x.time <= end);
        const first = inside[0];
        const last = inside[inside.length - 1];
        if (inside.length < 2) { problems.push(`device ${d.device_id}: fewer than two readings in the period`); continue; }
        if (first.time - start > maxEdgeHours * HOUR) problems.push(`device ${d.device_id}: no reading within ${maxEdgeHours} h of the period start`);
        if (end - last.time > maxEdgeHours * HOUR) problems.push(`device ${d.device_id}: no reading within ${maxEdgeHours} h of the period end`);
        const sums = totals[d.supply];
        const sum = (sums.get(d.household_id) || 0) + (last.wh - first.wh);
        if (!Number.isSafeInteger(sum)) problems.push(`device ${d.device_id}: the household total is too large to add up exactly`);
        sums.set(d.household_id, sum);
    }
    if (devices.size === 0) problems.push('there are no usable devices');
    if (problems.length) return { problems };

    const result = { problems, max_edge_hours: maxEdgeHours, households: {}, document: {} };
    for (const supply of ['grid', 'offgrid']) {
        if (!totals[supply].size) continue;
        const rows = [...totals[supply]].sort(([a], [b]) => (a < b ? -1 : 1));
        result.households[supply] = rows.map(([id]) => id);
        result.document[`tec_proj_${supply}_h_y`] = rows.map(([, wh]) => wh / 1000);
    }
    return result;
}

function readNdjson(file) {
    return fs.readFileSync(file, 'utf8').split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
}

module.exports = { checkReadings, signedText, readNdjson };

if (require.main === module) {
    const args = process.argv.slice(2);
    let maxEdgeHours = 24;
    const flag = args.indexOf('--max-edge-hours');
    if (flag >= 0) {
        const value = args.splice(flag, 2)[1];
        maxEdgeHours = /^\d+(\.\d+)?$/.test(value || '') ? Number(value) : NaN;
    }
    if (args.length !== 4) {
        console.error('Usage: node check-readings.js <devices.json> <readings.ndjson> <period start> <period end> [--max-edge-hours N]');
        process.exit(1);
    }
    let result;
    try {
        const files = [JSON.parse(fs.readFileSync(args[0], 'utf8')), readNdjson(args[1])];
        result = checkReadings(...files, args[2], args[3], maxEdgeHours);
    } catch (e) {
        result = { problems: [`the input could not be read: ${e.message}`] };
    }
    if (result.problems.length) {
        console.error(`REFUSED: ${result.problems.length} problem(s)`);
        result.problems.forEach((p) => console.error(`- ${p}`));
        process.exit(2);
    }
    console.log(JSON.stringify({ max_edge_hours: result.max_edge_hours, households: result.households, document: result.document }, null, 2));
}
