// Run a raw-input SMEC fixture through the packaged engine.
// Usage: node run-fixture.js ../calculation/pp_er_calcs.js ./T1_optB_shortlived_2026.json
const fs = require('fs');
if (process.argv.length < 4) {
  console.error('Usage: node run-fixture.js <pp_er_calcs.js> <fixture.json>');
  process.exit(1);
}
const blockSrc = fs.readFileSync(process.argv[2], 'utf8');
const fx = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const expected = fx._provenance && fx._provenance.expected_emission_reduction;
delete fx._provenance;
const documents = [{ document: { credentialSubject: [fx] } }];
let captured = null;
const fn = new Function('documents', 'sources', 'done', 'debug', 'module', blockSrc + '\n');
try {
  fn(documents, [], (r) => { captured = r; }, () => {}, { exports: {} });
} catch (e) {
  console.error('CALC ERROR:', e.message);
  process.exit(1);
}
const er = (captured && captured.emission_reduction) || {};
console.log('ER_y =', er.er_y, 'BE_unadj_y =', er.be_unadj_y, 'P_b,adj =', er.pb_adj);
if (expected) {
  const keys = ['be_unadj_y','be_unc_y','be_adj_y','bau_y','be_y','ae_y','le_y','he_ind','er_y','pb_adj','pb_stat'];
  const bad = keys.filter((k) => Math.abs(Number(er[k]) - Number(expected[k])) > 1e-9);
  if (bad.length) {
    console.log('EXPECTED-VALUE CHECK: FAIL on', bad.join(', '));
    process.exit(1);
  }
  console.log('EXPECTED-VALUE CHECK: PASS');
}
