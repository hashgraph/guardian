// check-readings.js — checks signed meter readings and totals them per household for the CLEAR emission reduction form.
//
// Usage:
//   node check-readings.js <devices.json> <readings.ndjson> <period start> <period end> [--max-edge-hours N]
//
// The dates are the form's monitoring_period_start and monitoring_period_end (YYYY-MM-DD, both days included, UTC).
// It prints the kWh arrays the form takes (tec_proj_grid_h_y, tec_proj_offgrid_h_y). If any check fails it prints
// every problem, no totals, and exits with status 2. It needs Node 18 or later and no packages.

const fs = require('fs');
const crypto = require('crypto');

const ID = /^[A-Za-z0-9._:-]{1,128}$/;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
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

function loadKey(pem) {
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

function checkReadings(deviceList, readings, periodStart, periodEnd, maxEdgeHours = 24) {
    const problems = [];
    const start = parseTime(`${periodStart}T00:00:00Z`);
    const end = parseTime(`${periodEnd}T00:00:00Z`) + 24 * HOUR;
    if (!(start < end)) return { problems: ['the monitoring period is not valid'] };
    if (!(maxEdgeHours >= 0)) return { problems: ['--max-edge-hours must be zero or more'] };

    const devices = new Map();
    const fingerprints = new Map();
    for (const d of deviceList) {
        if (!ID.test(d.device_id || '') || !ID.test(d.household_id || '')) {
            problems.push(`device ${d.device_id}: device_id or household_id is missing or not valid`);
            continue;
        }
        if (devices.has(d.device_id)) { problems.push(`device ${d.device_id}: listed twice`); continue; }
        if (d.supply !== 'grid' && d.supply !== 'offgrid') {
            problems.push(`device ${d.device_id}: supply must be grid or offgrid`);
            continue;
        }
        let loaded;
        try { loaded = loadKey(d.public_key_pem); } catch (e) {
            problems.push(`device ${d.device_id}: ${e.message}`);
            continue;
        }
        const print = crypto.createHash('sha256').update(loaded.key.export({ type: 'spki', format: 'der' })).digest('hex');
        if (fingerprints.has(print)) {
            problems.push(`device ${d.device_id}: has the same key as ${fingerprints.get(print)}`);
        }
        fingerprints.set(print, d.device_id);
        devices.set(d.device_id, { ...d, ...loaded, readings: new Map() });
    }

    readings.forEach((r, i) => {
        const at = `reading ${i + 1}`;
        const device = devices.get(r && r.device_id);
        if (!device) { problems.push(`${at}: device ${r && r.device_id} is not in the device list`); return; }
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
        sums.set(d.household_id, (sums.get(d.household_id) || 0) + (last.wh - first.wh));
    }
    if (devices.size === 0) problems.push('there are no usable devices');
    if (problems.length) return { problems };

    const result = { problems, households: {}, document: {} };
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
    if (flag >= 0) maxEdgeHours = Number(args.splice(flag, 2)[1]);
    if (args.length !== 4) {
        console.error('Usage: node check-readings.js <devices.json> <readings.ndjson> <period start> <period end> [--max-edge-hours N]');
        process.exit(1);
    }
    const result = checkReadings(JSON.parse(fs.readFileSync(args[0], 'utf8')), readNdjson(args[1]), args[2], args[3], maxEdgeHours);
    if (result.problems.length) {
        console.error(`REFUSED: ${result.problems.length} problem(s)`);
        result.problems.forEach((p) => console.error(`- ${p}`));
        process.exit(2);
    }
    console.log(JSON.stringify({ households: result.households, document: result.document }, null, 2));
}
