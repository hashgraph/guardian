// Local schema and workflow checks for the rebuilt SMEC policy.
// Usage: node check-local.js ../SMEC-v4.0.policy
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const policyPath = process.argv[2];
if (!policyPath) {
  console.error('Usage: node check-local.js <policy>');
  process.exit(1);
}

function unzipJson(entry) {
  return JSON.parse(execSync(`unzip -p ${JSON.stringify(policyPath)} ${JSON.stringify(entry)}`, { encoding: 'utf8', maxBuffer: 30e6 }));
}

const policy = unzipJson('policy.json');
const listing = execSync(`unzip -Z1 ${JSON.stringify(policyPath)}`, { encoding: 'utf8' }).trim().split('\n');
const schemas = {};
for (const name of listing.filter((n) => n.startsWith('schemas/') && n.endsWith('.json'))) {
  const schema = unzipJson(name);
  schemas[schema.iri] = schema;
}

function find(node, tag) {
  if (!node || typeof node !== 'object') return null;
  if (node.tag === tag) return node;
  for (const v of Object.values(node)) {
    const found = find(v, tag);
    if (found) return found;
  }
  return null;
}

const failures = [];
function check(cond, msg) {
  if (!cond) failures.push(msg);
}

check(policy.name === 'SMEC-v4.0', 'policy name');
check(policy.version === '1.0.1', 'policy version');

const engine = find(policy.config, 'pp_er_calcs');
check(engine && engine.expression.includes('baselineFuelAdjusted('), 'engine defines baseline adjustment');
check(engine && engine.expression.includes('adjB = baselineFuelAdjusted'), 'engine calls baseline adjustment');
check(engine && engine.expression.includes('activityFuelAdjusted('), 'engine calls activity adjustment');
check(engine && !engine.expression.includes('er_inputs.baselinePairs'), 'engine no longer reads er_inputs pairs');

const mrForm = find(policy.config, 'pp_monitoring_report_form');
check(mrForm && mrForm.stopPropagation === true, 'MR form stops propagation');
check(mrForm && (mrForm.events || []).some((e) => e.target === 'calculate_report_fields'), 'MR form targets calculate_report_fields');

const noteSave = find(policy.config, 'pp_enduser_notification_save');
check(noteSave && noteSave.stopPropagation === true && noteSave.entityType === 'smec_enduser_notification', 'notification save isolated');

const erSchema = schemas['#a080200d-3e35-4b67-ba83-890b20aeb3d7'];
check(erSchema && !erSchema.document.properties.er_inputs, 'er_inputs removed');
check(erSchema && erSchema.document.properties.scenario_pairs, 'scenario pairs present');
check(erSchema && !erSchema.document.required.includes('methodology_method'), 'MECD method removed from ER');

const mrSchema = schemas['#4ed9d3c8-67b9-464a-a133-f0a3f62c0fab'];
check(mrSchema && !mrSchema.document.required.includes('baseline_emission_tech'), 'MR required leftover removed');


const pdd = schemas['#4e080c66-054c-41ba-acc3-0f840202c01d'];
const pddKey = schemas[pdd && pdd.document.properties.key_information && pdd.document.properties.key_information.$ref];
check(pddKey && JSON.stringify(pddKey.document.properties.project_scale.enum) === JSON.stringify(['Micro Scale']), 'PDD scale limited to micro');
check(erSchema && erSchema.document.properties.baseline_consistency_check, 'consistency check linked on ER');
check(erSchema && erSchema.document.properties.scenario_pair_table, 'scenario pair CSV table present');
check(engine && engine.expression.includes('consistencyCheck'), '20% consistency gate present');
check(find(policy.config, 'validate_pdd_smec'), 'PDD applicability validator present');
check(find(policy.config, 'check_validation_before_register'), 'registration gated on validation report');
check(find(policy.config, 'check_mint_eligibility'), 'mint eligibility check present');
check(find(policy.config, 'revise_project_bnt') && find(policy.config, 'pp_er_form_draft'), 'revise and draft blocks present');

const math = find(policy.config, 'smec_er_formula_audit_math');
const mathExpr = JSON.parse(math.expression);
check(Array.isArray(mathExpr.outputs) && mathExpr.outputs.length > 0, 'math block writes outputs');
check(JSON.stringify(mathExpr).includes('PairN') && JSON.stringify(mathExpr).includes('Length'), 'math block sums scenario-pair rows');
const baselineSchema = schemas['#bd6cd974-d79f-4394-9412-204f3a01b77b'];
check(baselineSchema && (baselineSchema.document.allOf || []).length >= 3, 'baseline visibility conditions present');
const hawSchema = schemas['#c71bc562-9276-43b2-b36e-c09e5d4f6b2d'];
check(hawSchema && (hawSchema.document.allOf || []).some((node) => node.if && node.if.properties && node.if.properties.he_option), 'Hawthorne Option 2 fields are conditional');

// ---------- structure checks added after the dry run ----------
const SYSTEM = ['@context', 'type', 'id', 'policyId', 'ref', 'guardianVersion'];
const blocks = [];
(function walk(b) { blocks.push(b); (b.children || []).forEach(walk); })(policy.config);
const tags = new Set(blocks.map((b) => b.tag));
const policyText = JSON.stringify(policy);
const conditions = (s) => (s.document.allOf || []).map((n) => (n.then && n.then.properties) || {});
const props = (iri) => (schemas[iri] ? Object.assign({}, ...conditions(schemas[iri]), schemas[iri].document.properties) : {});

for (const [iri, s] of Object.entries(schemas)) {
  const usedBySchema = Object.entries(schemas).some(([other, o]) => other !== iri && JSON.stringify(props(other)).includes(iri));
  check(usedBySchema || policyText.includes(iri), `schema "${s.name}" is not referenced`);
  const own = Object.entries(s.document.properties).filter(([k]) => !SYSTEM.includes(k));
  const order = own.map(([, v]) => JSON.parse(v.$comment || '{}').orderPosition);
  check(new Set(order).size === order.length, `schema "${s.name}" has duplicate field positions`);
  for (const r of s.document.required || []) {
    check(s.document.properties[r], `schema "${s.name}" requires the undefined field ${r}`);
    const v = s.document.properties[r];
    check(SYSTEM.includes(r) || !v || !v.readOnly, `schema "${s.name}" requires ${r}, which no form can fill`);
  }
}
// Guardian rewrites each condition at import so that its fields are allowed only for that condition's value.
// A field named by two conditions, or by a condition and the plain fields, can then never be filled in.
for (const s of Object.values(schemas)) {
  const conditional = conditions(s).flatMap((p) => Object.keys(p));
  for (const k of new Set(conditional)) {
    const once = conditional.filter((x) => x === k).length === 1 && !s.document.properties[k];
    check(once, `schema "${s.name}" sets conditions on ${k} that Guardian cannot keep`);
  }
}

// ---------- official Gold Standard templates ----------
const forms = {
  'Project design document': '#4e080c66-054c-41ba-acc3-0f840202c01d',
  'Monitoring report': '#4ed9d3c8-67b9-464a-a133-f0a3f62c0fab',
  'Validation report': 'GS Validation Report',
  'Verification report': 'GS Verification Report',
};
const templateMap = fs.readFileSync(path.join(__dirname, 'template-map.md'), 'utf8').split(/^## /m).slice(1);
for (const [title, ref] of Object.entries(forms)) {
  const root = schemas[ref] ? ref : (Object.values(schemas).find((s) => s.name === ref) || {}).iri;
  const lines = (templateMap.find((t) => t.startsWith(title)) || '').split('\n').filter((l) => /\| `/.test(l));
  check(lines.length > 50, `template map has the section "${title}"`);
  for (const line of lines) {
    const field = line.match(/\| `([\w.]+)` \|/)[1];
    let iri = root;
    let found = null;
    for (const key of field.split('.')) {
      found = props(iri)[key];
      iri = found && (found.$ref || (found.items && found.items.$ref));
    }
    check(found, `${title}: the form has no field ${field}`);
  }
}

for (const word of ['california', 'mecd', 'de_minimis', 'transition_mode', 'gap_rule', 'Daily MRV']) {
  const hit = Object.values(schemas).find((s) => JSON.stringify(s).toLowerCase().includes(word.toLowerCase()));
  check(!hit && !policyText.toLowerCase().includes(word.toLowerCase()), `leftover "${word}"${hit ? ` in ${hit.name}` : ''}`);
}

for (const b of blocks) {
  for (const e of b.events || []) check(tags.has(e.target), `${b.tag} sends an event to the missing block ${e.target}`);
  if (b.blockType !== 'requestVcDocumentBlock') continue;
  const targets = (b.events || []).filter((e) => e.output === 'RunEvent').map((e) => e.target);
  if (b.stopPropagation) check(targets.length > 0, `${b.tag} submits to no block`);
  for (const f of b.presetFields || []) {
    let iri = b.schema;
    let field = null;
    for (const key of f.name.split('.')) {
      field = props(iri)[key];
      iri = field && field.$ref;
    }
    check(field, `${b.tag} presets the unknown field ${f.name}`);
    check(!field || !field.readOnly, `${b.tag} presets ${f.name}, a hidden read-only field`);
  }
}
for (const step of policy.policyNavigation.flatMap((n) => n.steps)) {
  check(step.block === 'Choose Role' || tags.has(step.block), `menu entry "${step.name}" opens the missing block ${step.block}`);
}
for (const tag of ['vb_iap_review', 'vb_notification_review', 'vb_hawthorne_review']) {
  check(policy.policyNavigation.some((n) => n.steps.some((s) => s.block === tag)), `${tag} is not in the menu`);
}

const uploads = {};
function runEngine(change) {
  const { _provenance, _years, ...subject } = JSON.parse(fs.readFileSync(path.join(__dirname, 'T2_durable_amort_y1.json'), 'utf8'));
  change(subject);
  let out = null;
  try {
    // As in Guardian, an uploaded CSV arrives as an object whose rows are reachable only through the `table` helper.
    const table = { rows: (value) => uploads[value.fileId] || [] };
    new Function('documents', 'sources', 'done', 'debug', 'module', 'table', engine.expression)(
      [{ document: { credentialSubject: [subject] } }], [], (r) => { out = r; }, () => {}, { exports: {} }, table);
  } catch (e) {
    return { error: e.message };
  }
  return { result: out.emission_reduction, subject: out };
}
const accepted = runEngine(() => {});
check(accepted.result, `engine accepts T2 (${accepted.error})`);
const results = props('#338098f8-2e76-47a8-93e1-38d230971d2f');
for (const k of Object.keys(accepted.result || {})) check(results[k], `engine writes ${k}, which Emission Reductions GS does not define`);

// Every input the engine reads must be a field some form offers.
const known = new Set(Object.values(schemas).flatMap((s) => [
  ...Object.keys(s.document.properties),
  ...(s.document.allOf || []).flatMap((n) => Object.keys((n.then && n.then.properties) || {})),
]));
const reads = engine.expression.matchAll(/\b(?:doc|baseline|leakage|hawthorne|pair|project|check|row|c)\.([a-z]\w*)/gi);
for (const name of new Set([...reads].map((m) => m[1]))) {
  check(known.has(name) || ['er_inputs', 'rows'].includes(name), `engine reads ${name}, which no form offers`);
}

const csvRow = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, String(v)]));
const fromCsv = runEngine((d) => {
  const { usage_monitoring_level, usage_sample_size, usage_rate_survey, usage_precision_90_10_met, ...pair } = d.scenario_pairs[0];
  uploads.pairs = [csvRow({ ...pair, usage_lb90: '', pp_ub90_y: '' })];
  uploads.usage = [csvRow({ pair_id: pair.pair_id, age_cohort: '0-1', cohort_sample_size: usage_sample_size, usage_rate_cohort: usage_rate_survey, usage_monitoring_level, precision_90_10_met: usage_precision_90_10_met, usage_lb90: '' })];
  delete d.scenario_pairs;
  d.scenario_pair_table = { type: 'table', fileId: 'pairs' };
  d.usage_survey_table = { type: 'table', fileId: 'usage' };
});
check(fromCsv.result && Math.abs(fromCsv.result.er_y - accepted.result.er_y) < 1e-9, `CSV tables give the same ER as typed rows (${fromCsv.error || fromCsv.result.er_y})`);
check(fromCsv.subject && ['scenario_pair_table', 'usage_survey_table'].every((k) => typeof fromCsv.subject[k] === 'string'), 'CSV tables are stored as text, as the schema requires');

const refusals = {
  'blank N_p,y in a CSV table': (d) => { uploads.pairs = [csvRow({ ...d.scenario_pairs[0], n_p_y: '' })]; delete d.scenario_pairs; d.scenario_pair_table = { type: 'table', fileId: 'pairs' }; },
  'short-lived technology with the yearly deduction': (d) => { d.leakage.tech_lifetime_yrs = 3; },
  'true-up on the upfront deduction': (d) => { Object.assign(d.leakage, { leakage_path: 'upfront', true_up_unamortized: true, unamortized_embodied: 1 }); },
  'true-up larger than what is left': (d) => { Object.assign(d.leakage, { true_up_unamortized: true, unamortized_embodied: 1e6 }); },
  'missing technical lifetime': (d) => { delete d.leakage.tech_lifetime_yrs; },
  'usage sample below 50 households': (d) => { d.scenario_pairs[0].usage_sample_size = 49; },
  'DAF above 1': (d) => { d.daf = 1.2; },
  'Hawthorne Option 2 with PTC_KPT = 0': (d) => { d.hawthorne_adjustment = { he_option: 'option_2_sums', ptc_m: 1, ptc_kpt: 0 }; },
  'consistency deviation above 20%': (d) => { d.baseline_consistency_check.actual_primary_fuel_share = 0.7; },
  'P-KPT cohorts that do not add up to N_p,y': (d) => { d.scenario_pairs[0].pkpt_cohorts = [{ age_cohort: '0-1 years', n_operational: 1, pp_mean: 1.2 }]; },
  'renewal without the previous P_b,adj': (d) => { d.baseline_emissions.baseline_option = 'option_a_renewal_aif'; },
  'pre-adjusted er_inputs': (d) => { delete d.scenario_pairs; delete d.baseline_emissions; d.er_inputs = { p_fuel: 1 }; },
  'more than 10,000 tCO2e per year': (d) => { d.scenario_pairs[0].n_p_y = 100000; },
};
for (const [name, change] of Object.entries(refusals)) check(runEngine(change).error, `engine refuses: ${name}`);

if (failures.length) {
  console.log('LOCAL CHECK: FAIL');
  for (const f of failures) console.log(' -', f);
  process.exit(1);
}
console.log('LOCAL CHECK: PASS', failures.length);
