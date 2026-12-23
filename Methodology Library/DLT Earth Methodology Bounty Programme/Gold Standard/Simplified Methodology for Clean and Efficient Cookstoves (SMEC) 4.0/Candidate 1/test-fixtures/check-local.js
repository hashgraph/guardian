// Local schema and workflow checks for the rebuilt SMEC policy.
// Usage: node check-local.js ../SMEC-v4.0.policy
const fs = require('fs');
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
check(mrSchema && mrSchema.document.properties.section_a && mrSchema.document.properties.section_l, 'MR v2.0 sections present');

const pdd = schemas['#4e080c66-054c-41ba-acc3-0f840202c01d'];
check(pdd && pdd.document.properties.section_a && pdd.document.properties.section_f && pdd.document.properties.key_information, 'PDD uses collapsible v2.0 sections');
const pddKey = schemas[pdd && pdd.document.properties.key_information && pdd.document.properties.key_information.$ref];
check(pddKey && JSON.stringify(pddKey.document.properties.project_scale.enum) === JSON.stringify(['Micro Scale']), 'PDD scale limited to micro');
const pddF = schemas['#e1010001-4e08-4c66-8a01-00000000000f'];
check(pddF && pddF.document.properties.f3_environmental_risks && pddF.document.properties.f6_safeguard_monitoring, 'PDD F.3-F.6 present');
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

if (failures.length) {
  console.log('LOCAL CHECK: FAIL');
  for (const f of failures) console.log(' -', f);
  process.exit(1);
}
console.log('LOCAL CHECK: PASS', failures.length);
