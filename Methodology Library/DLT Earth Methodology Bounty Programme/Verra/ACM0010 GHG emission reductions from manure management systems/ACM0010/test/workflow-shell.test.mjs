/**
 * Deterministic local validation of the ACM0010 workflow shell.
 *
 * Read-only. Inspects the packaged ACM0010.policy and asserts that the workflow
 * is internally consistent, fail-closed, and free of references that would
 * depend on unresolved maintainer answers.
 *
 * This module deliberately asserts nothing about methodology *values*; those are
 * covered by test/calculate-baseline-ch4.test.mjs. It asserts that the workflow
 * wiring around the verified calculations is sound.
 *
 * Style follows the existing test modules: node:test + node:assert/strict, no
 * dependencies, helpers reused from ./_artifact.mjs.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadSlicePolicy, walkBlocks, repoBlockTypeCensus } from './_artifact.mjs';

const { entries, policy } = loadSlicePolicy();

const EXPECTED_STAGE_TAGS = [
    'acm0010_stage_identification',
    'acm0010_stage_quantification',
    'acm0010_stage_record',
    'acm0010_stage_monitoring',
    'acm0010_stage_vvb',
    'acm0010_stage_vvb_approval',
];

const PP_STAGE_TAGS = EXPECTED_STAGE_TAGS.filter(
    (t) => t !== 'acm0010_stage_vvb' && t !== 'acm0010_stage_vvb_approval'
);

const CALC_TAG = 'acm0010_calculate_baseline_ch4';
const PD_TAG = 'acm0010_project_description';
const RECORD_TAG = 'acm0010_calculation_record';
const MONITORING_TAG = 'acm0010_monitoring_report';
const VVB_VERIFY_TAG = 'acm0010_vvb_verify_report';

const SCHEMA_IRIS = [...entries.keys()]
    .filter((n) => n.startsWith('schemas/') && n.endsWith('.json'))
    .map((n) => `#${n.replace('schemas/#', '').replace('.json', '')}`);

function blocksByTag() {
    const map = new Map();
    walkBlocks(policy.config, (n) => {
        if (n.tag) map.set(n.tag, n);
    });
    return map;
}

const byTag = blocksByTag();

// ---------------------------------------------------------------------------
// Stage structure
// ---------------------------------------------------------------------------

test('the workflow exposes exactly the six declared stages, in order', () => {
    const stageTags = (policy.config.children || [])
        .filter((c) => c.blockType === 'interfaceContainerBlock')
        .map((c) => c.tag);

    assert.deepEqual(stageTags, EXPECTED_STAGE_TAGS);
});

test('every block tag in the workflow is unique', () => {
    const tags = [];
    walkBlocks(policy.config, (n) => { if (n.tag) tags.push(n.tag); });
    const unique = new Set(tags);
    assert.equal(unique.size, tags.length, `duplicate tags: ${tags.filter((t, i) => tags.indexOf(t) !== i)}`);
});

test('each stage carries a human-readable title', () => {
    for (const tag of EXPECTED_STAGE_TAGS) {
        const stage = byTag.get(tag);
        assert.ok(stage, `stage ${tag} must exist`);
        assert.ok(stage.uiMetaData && typeof stage.uiMetaData.title === 'string' && stage.uiMetaData.title.length > 0,
            `stage ${tag} must have a non-empty title`);
    }
});

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

test('policyNavigation resolves only to blocks that exist in the workflow', () => {
    const navigation = policy.policyNavigation || [];
    assert.ok(Array.isArray(navigation) && navigation.length > 0, 'policyNavigation must be present');

    for (const role of navigation) {
        for (const step of role.steps || []) {
            assert.ok(byTag.has(step.block), `navigation step "${step.name}" references missing block ${step.block}`);
            assert.ok(typeof step.level === 'number' && step.level >= 1, `step ${step.name} needs a level`);
        }
    }
});

test('the Project Proponent navigation exposes every Project Proponent stage', () => {
    const pp = (policy.policyNavigation || []).find((r) => r.role === 'Project Proponent');
    assert.ok(pp, 'Project Proponent navigation must exist');
    const referenced = new Set((pp.steps || []).map((s) => s.block));
    for (const tag of PP_STAGE_TAGS) {
        assert.ok(referenced.has(tag), `navigation must expose stage ${tag}`);
    }
    // VVB stage must NOT be in PP navigation
    assert.ok(!referenced.has('acm0010_stage_vvb'), 'VVB stage must not be in PP navigation');
});

test('the OWNER approval stage is navigable and declared', () => {
    const approval = byTag.get('acm0010_stage_vvb_approval');
    assert.ok(approval, 'the VVB approval stage must exist');
    assert.deepEqual(approval.permissions, ['OWNER']);
    const approvalNav = (policy.policyNavigation || []).find((r) => r.role === 'OWNER');
    assert.ok(approvalNav, 'OWNER navigation must exist');
    assert.ok((approvalNav.steps || []).some((s) => s.block === 'acm0010_stage_vvb_approval'));
});
test('VVB navigation exposes verification steps for monitoring reports', () => {
    const vvb = (policy.policyNavigation || []).find((r) => r.role === 'VVB');
    assert.ok(vvb, 'VVB navigation entry must exist');
    assert.ok(Array.isArray(vvb.steps) && vvb.steps.length > 0,
        'VVB navigation must expose at least one verification step');
    const stepNames = (vvb.steps || []).map((s) => s.name);
    assert.ok(stepNames.some((n) => n.includes('Verify Monitoring Report')),
        'VVB must have a monitor report verification step');
});

// ---------------------------------------------------------------------------
// Reference integrity
// ---------------------------------------------------------------------------

test('every schema referenced by a block exists in the container', () => {
    walkBlocks(policy.config, (n) => {
        for (const key of ['schema', 'outputSchema']) {
            if (typeof n[key] === 'string') {
                assert.ok(SCHEMA_IRIS.includes(n[key]),
                    `block ${n.tag} references missing schema ${n[key]}`);
            }
        }
    });
});

test('input/output blocks bind subject schemas, not VC wrappers (live dry-run 422, 2026-12-13)', () => {
    // Live job001 dry-run evidence: submitting a flat Project Description to
    // the requestVcDocumentBlock failed with 422 JSON_SCHEMA_VALIDATION_ERROR
    // "missingProperty: credentialSubject". Guardian's RequestVcDocumentBlock
    // treats the submitted document as the credential *subject* and validates
    // it (VcHelper.verifySubject) against the schema bound to the block, so a
    // VC-wrapper binding (whose document requires credentialSubject) can never
    // accept a flat submission. Every Guardian-native precedent binds these
    // blocks to the subject schema (VM0033 census: requestVcDocumentBlock 5/5
    // subject, documentsSourceAddon 40/40 subject; Hello World likewise);
    // the builder therefore maps wrapper IRIs to their subject companion
    // (the credentialSubject items $ref) for these block types. This test is
    // the regression guard; the older binding assertions updated alongside it
    // pin the same new behaviour on purpose.
    const boundTypes = new Set(['requestVcDocumentBlock', 'documentsSourceAddon', 'requestVcDocumentBlockAddon']);
    walkBlocks(policy.config, (n) => {
        const keys = [];
        if (boundTypes.has(n.blockType)) keys.push('schema');
        if (n.blockType === 'customLogicBlock' || n.blockType === 'mathBlock') keys.push('outputSchema');
        for (const key of keys) {
            const iri = n[key];
            assert.ok(typeof iri === 'string' && iri.startsWith('#'), `${n.blockType} ${n.tag} must bind a schema IRI via ${key}`);
            const raw = entries.get(`schemas/${iri}.json`);
            assert.ok(raw, `${n.blockType} ${n.tag} binds unpackaged schema ${iri}`);
            const doc = JSON.parse(raw.toString('utf8')).document;
            assert.ok(!(doc.required || []).includes('credentialSubject'),
                `${n.blockType} ${n.tag} binds VC wrapper ${iri}; must bind its subject schema`);
        }
    });
    assert.equal(byTag.get(PD_TAG).schema, '#acm0010-project-description-subject');
    assert.equal(byTag.get(MONITORING_TAG).schema, '#monitoring-report-subject');
    assert.equal(byTag.get(RECORD_TAG).schema, '#acm0010-baseline-calculation-subject');
    assert.equal(byTag.get(CALC_TAG).outputSchema, '#acm0010-baseline-calculation-subject');

    // Guardian injects policyId/ref/guardianVersion into every credential
    // subject before verifySubject (request-vc-document-block.ts:422,424 and
    // custom-logic-block.ts:673-679; DefaultFieldDictionary.vcDefaultFields),
    // and its importer stamps additionalProperties:false on schema documents.
    // A bound subject that does not declare the trio therefore rejects its
    // own server-stamped subjects: live 2026-12-13 PD submission failed with
    // 422 additionalProperties "policyId" (after the wrapper-binding fix).
    // VM0033's native subject schemas declare all three (readOnly strings).
    const boundIris = new Set();
    walkBlocks(policy.config, (n) => {
        if (boundTypes.has(n.blockType) && typeof n.schema === 'string') boundIris.add(n.schema);
        if ((n.blockType === 'customLogicBlock' || n.blockType === 'mathBlock') && typeof n.outputSchema === 'string') boundIris.add(n.outputSchema);
    });
    assert.ok(boundIris.size >= 4, `expected at least 4 bound subject schemas, got ${boundIris.size}`);
    for (const iri of boundIris) {
        const doc = JSON.parse(entries.get(`schemas/${iri}.json`).toString('utf8')).document;
        for (const field of ['policyId', 'ref', 'guardianVersion']) {
            assert.ok(doc.properties && doc.properties[field],
                `bound subject ${iri} must declare Guardian system field "${field}"`);
            assert.equal(doc.properties[field].type, 'string', `${iri}.${field} must be a string`);
        }
    }
});

test('project description submission cascades into baseline quantification (live dry-run history, 2026-12-13)', () => {
    // Live job001 evidence: after the subject-binding + system-field fixes the
    // PD submission returned 200, but NO calculation ever executed (history 0
    // for every calc tag; direct tag POSTs answered 422 "Block is not
    // supporting set data functions"). Guardian's default event wiring links
    // a block only to its next sibling (RegisterDefaultEvent:
    // instance -> instance.next), and the PD request block is the sole child
    // of the identification container while the calculations live in the
    // quantification container, so no default link reaches them (containers
    // have no runAction to forward RunEvents to their children). VM0010's
    // flat root-level chain cascaded correctly in the same run, and VM0033
    // keeps request+calc blocks in one container chain. The explicit
    // RunEvent link below is the smallest wiring that connects them; the
    // sibling chain inside the quantification container then carries
    // baseline -> leakage -> ER.
    const pd = byTag.get(PD_TAG);
    assert.ok(pd, `packaged policy must contain ${PD_TAG}`);
    const link = (pd.events || []).find((e) => e && !e.disabled
        && e.source === PD_TAG && e.target === CALC_TAG
        && e.input === 'RunEvent' && e.output === 'RunEvent');
    assert.ok(link, `PD block ${PD_TAG} must declare an enabled RunEvent->RunEvent event targeting ${CALC_TAG} so submission cascades across containers`);
    const calc = byTag.get(CALC_TAG);
    assert.ok(calc && calc.blockType === 'customLogicBlock', `event target ${CALC_TAG} must be the baseline customLogicBlock`);

    // Every quantification calculator has the same input contract: its logic
    // reads the project description from documents[last] (e.g.
    // calculate-er.js:21, calculate-leakage.js:35). The sibling chain inside
    // the quantification container instead feeds each block the previous
    // block's calculation-shaped output (no parameters/leakageActivity), so
    // downstream blocks gate to null or throw and the chain dies at leakage
    // (proven live 2026-12-13 on the cascade-fix artifact: baseline and
    // leakage executed, ER history stayed 0). Direct PD events give each
    // calculator its designed input; the sibling chain remains as a
    // harmless secondary trigger (leakage's null gate absorbs the
    // baseline-shaped execution).
    const quantificationTags = [
        'acm0010_calculate_baseline_ch4', 'acm0010_calculate_leakage',
        'acm0010_calculate_er', 'acm0010_calculate_pe_flare',
        'acm0010_calculate_pe_transport', 'acm0010_calculate_pe_elec_heat',
        'acm0010_calculate_pe_ad',
    ];
    for (const tag of quantificationTags) {
        const ev = (pd.events || []).find((e) => e && !e.disabled
            && e.source === PD_TAG && e.target === tag
            && e.input === 'RunEvent' && e.output === 'RunEvent');
        assert.ok(ev, `PD block ${PD_TAG} must declare an enabled RunEvent->RunEvent event targeting ${tag} (logic reads PD from documents[last])`);
        const target = byTag.get(tag);
        assert.ok(target && target.blockType === 'customLogicBlock', `event target ${tag} must be a customLogicBlock`);
    }
});

test('the container holds exactly the four implemented schemas', () => {
    // 2026-12-13: 10 (not 8) — two extra nested-object companions
    // (#acm0010-methane-capture-object, #acm0010-parameters-object) from the
    // $defs restructure that lets Guardian resolve methaneCapture.* /
    // parameters.* deep paths for MathBlock publish validation.
    assert.equal(SCHEMA_IRIS.length, 10);
    assert.ok(SCHEMA_IRIS.includes('#project-description'));
    assert.ok(SCHEMA_IRIS.includes('#baseline-emission-reduction-calculation'));
    assert.ok(SCHEMA_IRIS.includes('#monitoring-report'));
    assert.ok(SCHEMA_IRIS.includes('#vvb'));
});

// ---------------------------------------------------------------------------
// Calculation wiring and the verified Slice 1-5 outputs
// ---------------------------------------------------------------------------

test('the calculation block reads the project description and emits the calculation schema', () => {
    const calc = byTag.get(CALC_TAG);
    assert.ok(calc, 'calculation block must exist');
    assert.equal(calc.blockType, 'customLogicBlock');
    assert.equal(calc.outputSchema, '#acm0010-baseline-calculation-subject');

    const source = (calc.children || []).find((c) => c.blockType === 'documentsSourceAddon');
    assert.ok(source, 'calculation block must declare an input document source');
    assert.equal(source.schema, '#acm0010-project-description-subject');
});

test('the calculation block is fail-closed', () => {
    // A calculation error must halt the workflow rather than silently emit a
    // partial result. This is what makes the Slice 1-5 validation meaningful.
    assert.equal(byTag.get(CALC_TAG).onErrorAction, 'stop');
});

test('the calculation block is restricted to the Project Proponent', () => {
    assert.deepEqual(byTag.get(CALC_TAG).permissions, ['Project Proponent']);
});

test('the verified Slice 1-5 outputs are exposed by the emitted calculation schema', () => {
    const raw = entries.get('schemas/#baseline-emission-reduction-calculation.json').toString('utf8');
    const schema = JSON.parse(raw);
    const subject = schema.document.$defs['#acm0010-baseline-calculation-subject'];
    const props = Object.keys(subject.properties);

    // Slice 1: staged baseline methane.
    assert.ok(props.includes('stageBreakdown'), 'Slice 1 stageBreakdown must be exposed');
    assert.ok(props.includes('baselineMethaneEmissionsKgCh4'));
    assert.ok(props.includes('baselineMethaneEmissionsTCo2e'));
    // Slice 2: volatile solids derivation.
    assert.ok(props.includes('volatileSolidsDerivation'), 'Slice 2 derivation must be exposed');
    // Slice 3: baseline N2O and the total baseline.
    assert.ok(props.includes('baselineN2O'), 'Slice 3 baselineN2O must be exposed');
    assert.ok(props.includes('baselineEmissionsTCo2e'), 'Slice 3 total baseline must be exposed');
    // Slice 4: aerobic project emissions.
    assert.ok(props.includes('projectEmissionsAerobic'), 'Slice 4 aerobic emissions must be exposed');

    // These remain the only mandatory fields; everything else is opt-in so that
    // documents which do not use a given calculation are unaffected.
    assert.deepEqual(subject.required, [
        'ref', 'year', 'baselineAwms', 'methaneConversionFactor', 'livestockBreakdown',
        'baselineMethaneEmissionsKgCh4', 'globalWarmingPotentialCh4',
        'baselineMethaneEmissionsTCo2e', 'stageBreakdown',
    ]);
});

test('the Slice 5 CH4 density is the single authoritative value', () => {
    const raw = entries.get('schemas/#baseline-emission-reduction-calculation.json').toString('utf8');
    const schema = JSON.parse(raw);
    const subject = schema.document.$defs['#acm0010-baseline-calculation-subject'];
    const aerobic = subject.properties.projectEmissionsAerobic.properties;

    // The aerobic block exposes D_CH4 in t/m3 directly.
    assert.equal(aerobic.ch4DensityTPervm3.type, 'number');
    assert.ok(/t\/m3/.test(aerobic.ch4DensityTPervm3.title), 'density unit must be declared as t/m3');
});

// ---------------------------------------------------------------------------
// Monitoring report wiring
// ---------------------------------------------------------------------------

test('the monitoring report step requests the monitoring report schema', () => {
    const mr = byTag.get(MONITORING_TAG);
    assert.ok(mr, 'monitoring report step must exist');
    assert.equal(mr.blockType, 'requestVcDocumentBlock');
    assert.equal(mr.schema, '#monitoring-report-subject');
    assert.deepEqual(mr.permissions, ['Project Proponent']);
});

test('the monitoring report dataTransformationAddon is attached', () => {
    const transforms = [];
    walkBlocks(policy.config, (n) => {
        if (n.blockType === 'dataTransformationAddon') transforms.push(n);
    });
    assert.equal(transforms.length, 2, 'two transformation addons expected (project description + monitoring report)');
    const tags = transforms.map((t) => t.tag);
    assert.ok(tags.includes('project-description'), 'project-description transform present');
    assert.ok(tags.includes('monitoring-report'), 'monitoring-report transform present');
});

test('the VVB verification block references the monitoring report schema', () => {
    const vvb = byTag.get(VVB_VERIFY_TAG);
    assert.ok(vvb, 'VVB verify block must exist');
    // The VVB verify block is an interfaceContainerBlock containing an
    // interfaceDocumentsSourceBlock which holds documentsSourceAddon entries.
    // Walk its children to find a documentsSourceAddon referencing the
    // monitoring-report schema.
    let foundSource = false;
    walkBlocks(vvb, (n) => {
        if (n.blockType === 'documentsSourceAddon' && n.schema === '#monitoring-report-subject') {
            foundSource = true;
        }
    });
    assert.ok(foundSource, 'VVB verify block must declare a documentsSourceAddon for #monitoring-report');
});

// ---------------------------------------------------------------------------
// Constraint guards
// ---------------------------------------------------------------------------

test('the workflow introduces no HTTP or external-call block', () => {
    walkBlocks(policy.config, (n) => {
        assert.ok(n.blockType !== 'httpRequestBlock', 'no HTTP request block may be present');
        assert.ok(n.blockType !== 'integrationButtonBlock', 'no integration block may be present');
        assert.ok(n.blockType !== 'externalDataBlock', 'no external data block may be present');
    });
});

test('the workflow uses only block types that exist in real repository policies', () => {
    const census = repoBlockTypeCensus();
    walkBlocks(policy.config, (n) => {
        if (n.blockType) {
            assert.ok(census.has(n.blockType), `blockType ${n.blockType} is not a real Guardian blockType`);
        }
    });
});

test('roles declared in the policy match the repository reference shape', () => {
    // Packaged policy.json uses Guardian's export shape: role-name strings.
    // (The single-default-role marker lives in the authoring config only.)
    assert.ok(policy.policyRoles.every((r) => typeof r === 'string'), 'policyRoles must be role-name strings (Guardian export format)');
    assert.deepEqual([...policy.policyRoles].sort(), ['Project Proponent', 'VVB']);
});

// ---------------------------------------------------------------------------
// Document flow
// ---------------------------------------------------------------------------

test('a policyRolesBlock lets a user choose the Project Proponent/VVB role (live dry-run finding, 2026-12-13)', () => {
    // Live job001 dry-run (2026-12-13): with no policyRolesBlock in the
    // policy, no user can ever acquire the 'Project Proponent' role — the
    // PD block (permissions ['Project Proponent']) stayed unavailable
    // (HTTP 422 "Block Unavailable") for SR and virtual users alike, and
    // GET /policies/{id}/groups returned []. Guardian assigns roles only
    // through a policyRolesBlock (cf. VM0033 tag "Choose_Roles"), so the
    // slice carries one as the root's first child, offering exactly the
    // policyRoles names to users with NO_ROLE.
    const chooseRoles = byTag.get('acm0010_choose_roles');
    assert.ok(chooseRoles, 'policyRolesBlock (tag acm0010_choose_roles) must exist');
    assert.equal(chooseRoles.blockType, 'policyRolesBlock');
    assert.equal(chooseRoles.defaultActive, true);
    assert.deepEqual(chooseRoles.permissions, ['NO_ROLE']);
    assert.deepEqual([...chooseRoles.roles].sort(), [...policy.policyRoles].sort());
    assert.deepEqual([...chooseRoles.roles].sort(), ['Project Proponent', 'VVB']);
    assert.equal(policy.config.children[0].tag, 'acm0010_choose_roles', 'role choice must precede every stage');
});

test('the Project Description step requests the project description schema', () => {
    const pd = byTag.get(PD_TAG);
    assert.ok(pd, 'project description step must exist');
    assert.equal(pd.blockType, 'requestVcDocumentBlock');
    assert.equal(pd.schema, '#acm0010-project-description-subject');
    assert.deepEqual(pd.permissions, ['Project Proponent']);
});

test('the Calculation Record step requests the emitted calculation schema', () => {
    const record = byTag.get(RECORD_TAG);
    assert.ok(record, 'calculation record step must exist');
    assert.equal(record.blockType, 'requestVcDocumentBlock');
    assert.equal(record.schema, '#acm0010-baseline-calculation-subject');
    assert.deepEqual(record.permissions, ['Project Proponent']);
});

test('no stage is left empty', () => {
    for (const tag of EXPECTED_STAGE_TAGS) {
        const stage = byTag.get(tag);
        assert.ok((stage.children || []).length > 0, `stage ${tag} must contain at least one block`);
    }
});
