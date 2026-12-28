// run-fixture.js — runs one VM0032 test case through the policy's own calculation, without a Guardian instance.
//
// Usage:
//   node run-fixture.js <fixture.json> [path/to/VM0032-v1.0.policy]
//
// The policy defaults to ../VM0032-v1.0.policy. The helper reads policy.json out of the .policy archive,
// runs the `calculate_report_fields` customLogicBlock on the fixture's Monitoring Report with its Project
// Description as the block's `sources` (in Guardian a documentsSourceAddon supplies it), then applies the
// formulas of the `vm0032_crediting_math` math block: Eq. 21, the deduction above 30% uncertainty
// (section 8.4.4, Eq. 53), Eq. 54 and the whole-VCU amount. In Guardian both math blocks run in Guardian's
// math engine; this helper repeats the crediting block's formulas in JavaScript, and the fixture's project
// already carries what the baseline math block writes (BEM, UBEM and the per-category values).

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
    console.error('Usage: node run-fixture.js <fixture.json> [path/to/VM0032-v1.0.policy]');
    process.exit(1);
}
const fixture = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const policyFile = process.argv[3] || path.join(__dirname, '..', 'VM0032-v1.0.policy');
const policy = JSON.parse(readZipEntry(policyFile, 'policy.json').toString('utf8'));
const block = findBlock(policy.config, 'calculate_report_fields');
if (!block || !findBlock(policy.config, 'vm0032_crediting_math')) {
    console.error('The policy has no calculate_report_fields block or vm0032_crediting_math math block.');
    process.exit(1);
}

const report = Object.fromEntries(Object.entries(fixture).filter(([k]) => !k.startsWith('_')));
const project = fixture._sources[0].document.credentialSubject[0];
let result = null;
try {
    new Function('documents', 'sources', 'done', block.expression)(
        [{ document: { credentialSubject: [report] } }], fixture._sources, (doc) => { result = doc; });
} catch (e) {
    console.error('CALCULATION REFUSED:', e.message);
    process.exit(1);
}

// vm0032_crediting_math: RT = PERt + NCCSt − LEt; DED = Boole(UTt > 30); RDISC = RT − DED × UTt/100 × RT;
// RY = Σ RDISC; VCU = Floor(Max(RY, 0)).
const fmt = (x, d = 4) => (typeof x === 'number' ? x.toFixed(d) : String(x));
let rY = 0;
console.log(`Case:     ${fixture._label}`);
console.log(`Project:  ${project.project_id}  (options: ${['soc_approach', 'fire_change', 'biomass_burning', 'woody_biomass',
    'livestock_reduction', 'uncertainty_route'].map((k) => project[k]).join(', ')})`);
console.log(`Baseline: BEM ${fmt(project.bem)} tCO2e, UBEM ${fmt(project.ubem, 2)}%  (baseline math block, in the fixture)`);
console.log('year      PER_t      NCCS_t        LE_t     UT_t %         R_t   R_t,disc');
for (const y of result.years) {
    const rT = y.per_t + y.nccs_t - y.le_t;
    const ded = y.ut_t > 30 ? 1 : 0;
    const rDisc = rT - ded * (y.ut_t / 100) * rT;
    rY += rDisc;
    console.log(`${String(y.t).padStart(4)} ${fmt(y.per_t).padStart(10)} ${fmt(y.nccs_t).padStart(11)} ${fmt(y.le_t).padStart(11)} `
        + `${fmt(y.ut_t, 2).padStart(10)} ${fmt(rT).padStart(11)} ${fmt(rDisc).padStart(10)}${ded ? '  (Eq. 53)' : ''}`);
}
const expected = (fixture._expected || {}).r_y;
console.log('-----------');
console.log(`R_Y      = ${fmt(rY)} tCO2e` + (expected !== undefined ? `   (worked by hand: ${fmt(expected)})` : ''));
console.log(`VCUs     = ${Math.floor(Math.max(rY, 0))}   (all minted)`);
if (typeof report.buffer_pct === 'number') {
    // vm0032_crediting_math's BUF: the non-permanence risk rating times the carbon-stock change, reported only.
    const stocks = result.years.reduce((s, y) => s + Math.max(y.nccs_t, 0), 0);
    console.log(`Buffer   = ${fmt(report.buffer_pct / 100 * stocks)} tCO2e   (${report.buffer_pct}% of the net change in `
        + `carbon stocks, ${fmt(stocks)}; reported for the registry, not withheld)`);
}
if (expected !== undefined && Math.abs(rY - expected) > 1e-6 * Math.max(1, Math.abs(expected))) {
    console.error('R_Y differs from the hand-worked value');
    process.exit(2);
}
