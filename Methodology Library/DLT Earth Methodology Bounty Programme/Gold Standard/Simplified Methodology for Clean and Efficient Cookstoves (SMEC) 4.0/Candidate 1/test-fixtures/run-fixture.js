// Run a raw-input SMEC fixture through the packaged engine.
// Usage: node run-fixture.js ../calculation/pp_er_calcs.js ./T1_optB_shortlived_2026.json
// A fixture with `_years` (T16, T17) is run once per monitoring year, and the embodied
// emissions deducted over all years are compared with the fleet's total.
const fs = require('fs');
if (process.argv.length < 4) {
  console.error('Usage: node run-fixture.js <pp_er_calcs.js> <fixture.json>');
  process.exit(1);
}
const blockSrc = fs.readFileSync(process.argv[2], 'utf8');
const fixture = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const { _provenance: provenance = {}, _years: years, ...inputs } = fixture;

function run(subject) {
  let captured = null;
  const fn = new Function('documents', 'sources', 'done', 'debug', 'module', blockSrc + '\n');
  try {
    fn([{ document: { credentialSubject: [subject] } }], [], (r) => { captured = r; }, () => {}, { exports: {} });
  } catch (e) {
    console.error('CALC ERROR:', e.message);
    process.exit(1);
  }
  return (captured && captured.emission_reduction) || {};
}

function compare(er, expected, keys) {
  return keys.filter((k) => !(Math.abs(Number(er[k]) - Number(expected[k])) <= 1e-9));
}

function report(bad) {
  if (bad.length) {
    console.log('EXPECTED-VALUE CHECK: FAIL on', bad.join(', '));
    process.exit(1);
  }
  console.log('EXPECTED-VALUE CHECK: PASS');
}

if (years) {
  const bad = [];
  let total = 0;
  for (const y of years) {
    const subject = JSON.parse(JSON.stringify(inputs));
    subject.monitoring_period = y.monitoring_period;
    subject.scenario_pairs[0].n_p_y = y.n_p_y;
    Object.assign(subject.leakage, y.leakage);
    const er = run(subject);
    const label = y.monitoring_period.to.slice(0, 4);
    total += er.le_embodied_y;
    console.log(label, 'units', y.leakage.embodied_units_y, 'LE_embodied', er.le_embodied_y, 'ER_y =', er.er_y);
    bad.push(...compare(er, y.expected, Object.keys(y.expected)).map((k) => `${label} ${k}`));
  }
  console.log('Total LE_embodied =', total);
  if (Math.abs(total - provenance.expected_total_le_embodied) > 1e-9) bad.push('total LE_embodied');
  report(bad);
} else {
  const er = run(inputs);
  console.log('ER_y =', er.er_y, 'BE_unadj_y =', er.be_unadj_y, 'P_b,adj =', er.pb_adj);
  const expected = provenance.expected_emission_reduction;
  if (expected) {
    report(compare(er, expected, ['be_unadj_y', 'be_unc_y', 'be_adj_y', 'bau_y', 'be_y', 'ae_y', 'le_embodied_y', 'le_y', 'he_ind', 'er_y', 'pb_adj', 'pb_stat']));
  }
}
