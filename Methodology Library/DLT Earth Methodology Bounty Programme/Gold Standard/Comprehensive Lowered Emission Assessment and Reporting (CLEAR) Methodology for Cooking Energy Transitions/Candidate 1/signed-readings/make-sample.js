// make-sample.js — writes the synthetic sample: four household meters, 13 monthly readings each, 125,000 kWh per meter.
//
// Usage: node make-sample.js
//
// It makes new keys on every run, writes only the public ones, and then forgets the private ones.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { signedText } = require('./check-readings.js');

const devices = [];
const readings = [];
for (let n = 1; n <= 4; n++) {
    const p256 = n <= 2;
    const { publicKey, privateKey } = p256
        ? crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
        : crypto.generateKeyPairSync('ed25519');
    const device = {
        device_id: `synthetic-meter-${n}`,
        household_id: `household-${n}`,
        supply: 'offgrid',
        public_key_pem: publicKey.export({ type: 'spki', format: 'pem' }),
    };
    devices.push(device);
    for (let month = 0; month <= 12; month++) {
        const reading = {
            device_id: device.device_id,
            seq: 100 + month,
            read_at: new Date(Date.UTC(2027, month, 1)).toISOString().replace('.000Z', 'Z'),
            register_wh: n * 1000000 + Math.round((125000000 * month) / 12),
        };
        const data = Buffer.from(signedText(reading), 'utf8');
        reading.signature = (p256
            ? crypto.sign('sha256', data, { key: privateKey, dsaEncoding: 'ieee-p1363' })
            : crypto.sign(null, data, privateKey)).toString('base64url');
        readings.push(reading);
    }
}
const out = path.join(__dirname, 'sample');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'devices.json'), `${JSON.stringify(devices, null, 2)}\n`);
fs.writeFileSync(path.join(out, 'readings.ndjson'), `${readings.map((r) => JSON.stringify(r)).join('\n')}\n`);
