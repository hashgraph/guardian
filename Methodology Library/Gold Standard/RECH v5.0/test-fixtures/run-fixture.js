#!/usr/bin/env node
'use strict';
// Runs one of the policy's calculation scripts on a fixture, without Guardian.
//
//   node run-fixture.js <script.js> <fixture.input.json> [--json]
//
// Examples (from this folder):
//   node run-fixture.js ../calculation/calculate_report_fields.js case-1-type-a-wood-usage-survey.monitoring.input.json
//   node run-fixture.js ../calculation/calculate_project_fields.js case-1-type-a-wood-usage-survey.design.input.json
//
// The script is executed the way Guardian's customLogicBlock runs it: in an isolated
// context that only exposes `documents`, `sources`, `user`, `artifacts`, `debug` and `done`.
// If a file `<fixture>.expected.json` exists next to the input, the result is compared with it.
const fs = require('node:fs');
const vm = require('node:vm');

const [scriptFile, fixtureFile] = process.argv.slice(2);
if (!scriptFile || !fixtureFile) {
    console.error('Usage: node run-fixture.js <script.js> <fixture.input.json> [--json]');
    process.exit(2);
}
const subject = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
const sandbox = Object.create(null);
Object.assign(sandbox, {
    JSON, Math, Date, Array, Object, String, Number, Boolean, RegExp, Map, Set, Promise,
    parseInt, parseFloat, isNaN, isFinite, undefined, NaN, Infinity,
    documents: [{ document: { credentialSubject: [subject] } }],
    sources: [],
    artifacts: [],
    user: {},
    debug: (m) => console.error('[debug]', m),
    done: (result) => report(Array.isArray(result) ? result[0] : result)
});
vm.runInContext(fs.readFileSync(scriptFile, 'utf8'), vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } }), { timeout: 30000 });

function report(result) {
    const out = JSON.parse(JSON.stringify(result));
    if (process.argv.includes('--json')) {
        console.log(JSON.stringify(out, null, 2));
        return;
    }
    const show = (label, value) => { if (value !== undefined) { console.log(label.padEnd(34), value); } };
    show('Calculation valid', out.calculation_valid);
    show('Vintage', out.vintage_year);
    show('BE_unadj,y  (Eq. 1)', out.be_unadj_y);
    show('BE_unc,y    (Eq. 8)', out.be_unc_y);
    show('BE_adj,y    (Eq. 9)', out.be_adj_y);
    show('BAU_y       (Eq. 10)', out.bau_y);
    show('BE_y        (Eq. 11)', out.be_y);
    show('Delta_y     (Eq. 12)', out.delta_y);
    show('AE_unadj,y  (Eq. 13)', out.ae_unadj_y);
    show('AE_y        (Eq. 16)', out.ae_y);
    show('LE_Embodied (Eq. 18/19)', out.le_embodied_y);
    show('LE_Market   (Eq. 20/21)', out.le_market_y);
    show('LE_y        (Eq. 17)', out.le_y);
    show('HE_ind', out.he_ind);
    show('ER_y        (Eq. 22)', out.er_y);
    show('Issuable (whole tCO2e)', out.er_y_issuable);
    for (const row of out.annual_parameters || []) {
        if (row.er_t !== undefined) { console.log(`Ex-ante ${row.year}`.padEnd(34), `BE ${row.be_t}  AE ${row.ae_t}  LE ${row.le_t}  ER ${row.er_t}`); }
    }
    show('Ex-ante total ER', out.ex_ante_total_er_t);
    show('Design assessment passed', out.design_assessment_passed);
    show('Technology-days (Tool 07 Eq. 3)', out.technology_days);
    show('Usage rate (Tool 07 Eq. 1)', out.usage_rate);
    for (const [name, key] of [['BFT', 'baseline_field_test'], ['PFT', 'project_field_test']]) {
        for (const f of (out[key] || {}).fuels || []) {
            console.log(`${name} ${f.fuel_name}`.padEnd(34), `mean ${f.p_mean_kg_day} kg/day, 90/10 met: ${f.precision_met}, applied ${f.p_applied_kg_day}`);
        }
    }
    for (const kind of ['errors', 'warnings', 'notes']) {
        for (const m of out['calculation_' + kind] || []) { console.log(`[${kind.slice(0, -1)}] ${m}`); }
    }
    const expectedFile = fixtureFile.replace(/\.input\.json$/, '.expected.json');
    if (expectedFile !== fixtureFile && fs.existsSync(expectedFile)) {
        const expected = JSON.parse(fs.readFileSync(expectedFile, 'utf8'));
        const differences = [];
        compare(out, expected, '$', differences);
        console.log(differences.length === 0 ? 'Result equals the expected file.' : `DIFFERENT from the expected file:\n  ${differences.slice(0, 20).join('\n  ')}`);
        process.exitCode = differences.length === 0 ? 0 : 1;
    }
}

function compare(a, b, where, out) {
    if (typeof a === 'number' && typeof b === 'number') {
        if (Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) { out.push(`${where}: ${a} != ${b}`); }
    } else if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) { out.push(`${where}: length ${a.length} != ${b.length}`); return; }
        a.forEach((v, i) => compare(v, b[i], `${where}[${i}]`, out));
    } else if (a && b && typeof a === 'object' && typeof b === 'object') {
        for (const key of new Set(Object.keys(a).concat(Object.keys(b)))) {
            if (!(key in a) || !(key in b)) { out.push(`${where}.${key}: on one side only`); } else { compare(a[key], b[key], `${where}.${key}`, out); }
        }
    } else if (a !== b) {
        out.push(`${where}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
    }
}
