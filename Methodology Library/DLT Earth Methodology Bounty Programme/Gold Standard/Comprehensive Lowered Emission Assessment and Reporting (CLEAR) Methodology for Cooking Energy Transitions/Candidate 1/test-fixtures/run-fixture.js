// run-fixture.js — runs one CLEAR test case through the policy's own calculation, without a Guardian instance.
//
// Usage:
//   node run-fixture.js <fixture.json> [path/to/CLEAR-Aug2025.policy]
//
// The policy defaults to ../CLEAR-Aug2025.policy. The helper reads policy.json out of the .policy archive,
// runs the `pp_er_calcs` customLogicBlock on the fixture's emission reduction document, and prints BE_y, PE_y
// and ER_y next to the values worked by hand. It exits with status 2 if ER_y differs from the hand-worked value.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function readZipEntry(file, wanted) {
    const buf = fs.readFileSync(file);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error(`${file} is not a zip archive`);
    let at = buf.readUInt32LE(eocd + 16);
    const count = buf.readUInt16LE(eocd + 10);
    for (let n = 0; n < count; n++) {
        if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('bad zip central directory');
        const method = buf.readUInt16LE(at + 10);
        const size = buf.readUInt32LE(at + 20);
        const nameLen = buf.readUInt16LE(at + 28);
        const extraLen = buf.readUInt16LE(at + 30);
        const commentLen = buf.readUInt16LE(at + 32);
        const local = buf.readUInt32LE(at + 42);
        const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
        if (name === wanted) {
            const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
            const data = buf.subarray(start, start + size);
            return method === 0 ? data : zlib.inflateRawSync(data);
        }
        at += 46 + nameLen + extraLen + commentLen;
    }
    throw new Error(`${wanted} not found in ${file}`);
}

function findBlock(block, tag) {
    if (block.tag === tag) return block;
    for (const child of block.children || []) {
        const hit = findBlock(child, tag);
        if (hit) return hit;
    }
    return null;
}

if (process.argv.length < 3) {
    console.error('Usage: node run-fixture.js <fixture.json> [path/to/CLEAR-Aug2025.policy]');
    process.exit(1);
}
const fixture = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const policyFile = process.argv[3] || path.join(__dirname, '..', 'CLEAR-Aug2025.policy');
const policy = JSON.parse(readZipEntry(policyFile, 'policy.json').toString('utf8'));
const block = findBlock(policy.config, 'pp_er_calcs');
if (!block) {
    console.error('The policy has no pp_er_calcs block.');
    process.exit(1);
}

const document = Object.fromEntries(Object.entries(fixture).filter(([k]) => !k.startsWith('_')));
let result = null;
try {
    new Function('documents', 'sources', 'done', 'debug', block.expression)(
        [{ document: { credentialSubject: [document] } }], [], (doc) => { result = doc; }, () => {});
} catch (e) {
    console.error('CALCULATION REFUSED:', e.message);
    process.exit(1);
}

const expected = fixture._expected || {};
const fmt = (x) => (typeof x === 'number' ? x.toFixed(4) : String(x));
const shown = (k) => (expected[k] !== undefined ? `   (worked by hand: ${fmt(expected[k])})` : '');
console.log(`Case:    ${fixture._label}`);
console.log(`Options: ${['project_type', 'ctec_baseline', 'ctec_project', 'non_ctec_baseline', 'hawthorne', 'electricity',
    'downward_adjustment'].filter((k) => document[k] !== undefined).map((k) => `${k}=${document[k]}`).join(', ')}`);
console.log('-----------');
console.log(`BE_y    = ${fmt(result.be_y)} tCO2e${shown('be_y')}`);
console.log(`PE_y    = ${fmt(result.pe_y)} tCO2e${shown('pe_y')}`);
console.log(`ER_y    = ${fmt(result.er_y)} tCO2e${shown('er_y')}`);
if (expected.er_y !== undefined && Math.abs(result.er_y - expected.er_y) > 1e-6 * Math.max(1, Math.abs(expected.er_y))) {
    console.error('ER_y differs from the hand-worked value');
    process.exit(2);
}
