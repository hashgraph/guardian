/**
 * Proof 1: the VM0010 slice artifact loads and its structure is valid.
 *
 * Checks:
 *  - the .policy is a readable ZIP and every entry passes CRC-32
 *  - the container layout matches the repository precedent
 *  - systemSchemas are byte-identical to the scope-14 reference (VM0033)
 *  - policy.json has the keys Guardian expects
 *  - both schemas resolve to real files with consistent IRI wiring
 *  - every blockType used is a real Guardian blockType, cross-checked against a
 *    census of the .policy files in the repository
 *  - the tracked readme.md in this folder was not consumed or altered
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

import {
    SLICE_DIR,
    loadSlicePolicy,
    loadReferencePolicy,
    walkBlocks,
    collectBlockTypes,
} from './_artifact.mjs';

const { entries, policy } = loadSlicePolicy();

const VM0033 = join('Methodology Library', 'Verra', 'Verified Carbon Standard (VCS)', 'VM0033', 'VM0033.policy');
const VM0047 = join('Methodology Library', 'DLT Earth Methodology Bounty Program', 'VM0047 V1.1', 'VM0047_1.1.policy');

function repoBlockTypeCensus() {
    const root = join(SLICE_DIR, '..', '..', '..', 'Methodology Library');
    const census = new Set();
    const stack = [root];
    while (stack.length) {
        const dir = stack.pop();
        let items;
        try {
            items = readdirSync(dir, { withFileTypes: true });
        } catch {
            continue;
        }
        for (const item of items) {
            const full = join(dir, item.name);
            if (item.isDirectory()) { stack.push(full); continue; }
            if (!item.name.endsWith('.policy')) continue;
            try {
                const buf = readFileSync(full);
                let eocd = -1;
                for (let i = buf.length - 22; i >= 0; i--) {
                    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
                }
                if (eocd < 0) continue;
                let ptr = buf.readUInt32LE(eocd + 16);
                const count = buf.readUInt16LE(eocd + 10);
                for (let n = 0; n < count; n++) {
                    if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
                    const method = buf.readUInt16LE(ptr + 10);
                    const compSize = buf.readUInt32LE(ptr + 20);
                    const nameLen = buf.readUInt16LE(ptr + 28);
                    const extraLen = buf.readUInt16LE(ptr + 30);
                    const commentLen = buf.readUInt16LE(ptr + 32);
                    const localOff = buf.readUInt32LE(ptr + 42);
                    const name = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen);
                    if (name === 'policy.json') {
                        const start = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
                        const body = buf.subarray(start, start + compSize);
                        const parsed = JSON.parse((method === 8 ? inflateRawSync(body) : Buffer.from(body)).toString('utf8'));
                        (function walk(n) {
                            if (!n || typeof n !== 'object') return;
                            if (n.blockType) census.add(n.blockType);
                            if (Array.isArray(n.children)) n.children.forEach(walk);
                        })(parsed.config);
                        break;
                    }
                    ptr += 46 + nameLen + extraLen + commentLen;
                }
            } catch { /* skip unreadable container */ }
        }
    }
    return census;
}

test('policy container opens and every entry passes CRC-32', () => {
    assert.ok(entries.get('policy.json'), 'policy.json must be present at the zip root');
    assert.ok(entries.size >= 14, `expected a complete container, got ${entries.size} entries`);
});

test('container layout matches the repository precedent', () => {
    const reference = loadReferencePolicy(VM0047);
    assert.ok(reference.policy, 'VM0047 reference policy parses');
    // Required subset only (mirrors ACM0010): directories whose only entries
    // would be empty sentinels (tokens/, tools/, tags/, tests/, formulas/)
    // must NOT be packed - Guardian's importer JSON.parse()es every file in
    // tokens/tools/tags/formulas, so a 0-byte .gitkeep aborts the import
    // (independent re-review #2, C-NEW-1).
    for (const dir of ['artifacts/', 'schemas/', 'systemSchemas/']) {
        const present = [...entries.keys()].some((n) => n.startsWith(dir));
        assert.ok(present, `container must contain ${dir}`);
    }
    assert.ok(entries.has('artifacts/metadata.json') || entries.has('artifacts\\metadata.json'), 'container must contain artifacts/metadata.json');
});

test('archive contains only parseable JSON in Guardian import directories', () => {
    // Guardian-shape guard (mirrors ACM0010 load-artifact.test.mjs): every
    // entry the real importer JSON.parse()es must be non-empty valid JSON,
    // and no empty sentinel (.gitkeep) may be packed anywhere.
    for (const [name, data] of entries) {
        assert.ok(!name.endsWith('/.gitkeep'), `empty sentinel file not allowed: ${name}`);
        if (/^(tokens|schemas|systemSchemas|tools|tags|formulas)\/.+/.test(name)) {
            assert.ok(data.length > 0, `Guardian JSON entry must not be empty: ${name}`);
            assert.doesNotThrow(
                () => JSON.parse(data.toString('utf8')),
                `Guardian must parse ${name} as JSON`,
            );
        }
    }
    assert.deepEqual(JSON.parse(entries.get('artifacts/metadata.json').toString('utf8')), []);
});

test('systemSchemas are byte-identical to the scope-14 reference VM0033', () => {
    const reference = loadReferencePolicy(VM0033);
    const ours = [...entries.keys()].filter((n) => n.startsWith('systemSchemas/'));
    assert.ok(ours.length >= 10, `expected the Guardian system schemas, got ${ours.length}`);
    for (const name of ours) {
        const ref = reference.entries.get(name);
        assert.ok(ref, `${name} also present in VM0033.policy`);
        assert.equal(entries.get(name).toString('utf8'), ref.toString('utf8'), `${name} byte-identical`);
    }
});

test('policy.json carries the keys Guardian expects', () => {
    for (const key of [
        'uuid', 'name', 'description', 'codeVersion', 'availability', 'locationType',
        'policyRoles', 'policyTopics', 'policyTokens', 'tools', 'policyGroups',
        'policyDocumentation', 'config',
    ]) {
        assert.ok(key in policy, `policy.json missing ${key}`);
    }
    // Guardian exports carry policyRoles as role-name strings (Policy entity:
    // string[]); the publish-time validator checks block permissions against
    // these strings. Role objects (uuid/default) live only in the authoring
    // policy.config.json. Found live 2026-12-13 on ACM0010 (same builder
    // pattern): the object form imported fine but publish failed with
    // "Permission ... not exist".
    assert.ok(policy.policyRoles.every((r) => typeof r === 'string'), 'policyRoles must be role-name strings (Guardian export format)');
    assert.deepEqual([...policy.policyRoles].sort(), ['Project Proponent', 'VVB']);
    assert.equal(policy.config.blockType, 'interfaceContainerBlock');
    assert.ok(/VM0010/.test(policy.name), 'policy name identifies VM0010');
});

test('wrapper and subject companion schemas are present and IRI-wired consistently', () => {
    // 2026-12-13: 52 (not 26) — the M1 builder-parity rebuild packages each of
    // the 26 wrapper schemas plus its subject-schema companion (as ACM0010 and
    // Guardian-native VM0033 do), so subject refs resolve at import time.
    // (26 roots = 22 originals + Eq (9) pair + Eq (35)/Eq (36)/Eqs (38)-(39) pairs.)
    const schemaEntries = [...entries.entries()].filter(([n]) => n.startsWith('schemas/'));
    assert.equal(schemaEntries.length, 52);
    const iris = new Set();
    for (const [name, data] of schemaEntries) {
        const doc = JSON.parse(data.toString('utf8'));
        const expectedIri = `#${name.replace('schemas/#', '').replace('.json', '')}`;
        assert.equal(doc.iri, expectedIri);
        assert.equal(doc.document.$id, expectedIri);
        assert.equal(doc.system, false);
        assert.equal(doc.entity, doc.document.properties?.credentialSubject ? 'VC' : 'NONE');
        iris.add(expectedIri);
    }
    walkBlocks(policy.config, (node) => {
        for (const key of ['schema', 'outputSchema']) {
            if (typeof node[key] === 'string') {
                assert.ok(iris.has(node[key]), `block ${node.tag} references missing schema ${node[key]}`);
                assert.ok(entries.has(`schemas/${node[key]}.json`), `missing file schemas/${node[key]}.json`);
            }
        }
    });
});

test('input/output blocks bind subject schemas, not VC wrappers (live dry-run 422, 2026-12-13)', () => {
    // Live job001 dry-run evidence (same failure shape as ACM0010): submitting
    // a flat Project Description to the requestVcDocumentBlock failed with
    // 422 JSON_SCHEMA_VALIDATION_ERROR "missingProperty: credentialSubject".
    // Guardian's RequestVcDocumentBlock treats the submitted document as the
    // credential *subject* and validates it (VcHelper.verifySubject) against
    // the schema bound to the block, so a VC-wrapper binding (whose document
    // requires credentialSubject) can never accept a flat submission. Every
    // Guardian-native precedent binds these blocks to the subject schema
    // (VM0033 census: requestVcDocumentBlock 5/5 subject,
    // documentsSourceAddon 40/40 subject, customLogicBlock outputSchema
    // subject); the builder therefore maps wrapper IRIs to their subject
    // companion (the credentialSubject items $ref) for these block types.
    // This test is the regression guard; the older binding assertions and
    // block locators updated alongside it pin the same new behaviour on
    // purpose (locators now match the subject IRI).
    const schemasByIri = new Map();
    for (const [name, data] of entries.entries()) {
        if (name.startsWith('schemas/') && name.endsWith('.json')) {
            schemasByIri.set(`#${name.replace('schemas/#', '').replace('.json', '')}`, JSON.parse(data.toString('utf8')));
        }
    }
    const boundTypes = new Set(['requestVcDocumentBlock', 'documentsSourceAddon', 'requestVcDocumentBlockAddon']);
    let pdSchema = null;
    walkBlocks(policy.config, (node) => {
        const keys = [];
        if (boundTypes.has(node.blockType)) keys.push('schema');
        if (node.blockType === 'customLogicBlock' || node.blockType === 'mathBlock') keys.push('outputSchema');
        for (const key of keys) {
            const iri = node[key];
            assert.ok(typeof iri === 'string' && iri.startsWith('#'), `${node.blockType} ${node.tag} must bind a schema IRI via ${key}`);
            const schema = schemasByIri.get(iri);
            assert.ok(schema, `${node.blockType} ${node.tag} binds unpackaged schema ${iri}`);
            assert.ok(!(schema.document.required || []).includes('credentialSubject'),
                `${node.blockType} ${node.tag} binds VC wrapper ${iri}; must bind its subject schema`);
        }
        if (node.tag === 'vm0010_project_description') pdSchema = node.schema;
    });
    assert.equal(pdSchema, '#vm0010-project-description-subject');

    // Guardian injects policyId/ref/guardianVersion into every credential
    // subject before verifySubject (request-vc-document-block.ts:422,424 and
    // custom-logic-block.ts:673-679; DefaultFieldDictionary.vcDefaultFields),
    // and its importer stamps additionalProperties:false on schema documents.
    // A bound subject that does not declare the trio therefore rejects its
    // own server-stamped subjects: live 2026-12-13 PD submission failed with
    // 422 additionalProperties "policyId" (after the wrapper-binding fix).
    // VM0033's native subject schemas declare all three (readOnly strings).
    const boundIris = new Set();
    walkBlocks(policy.config, (node) => {
        if (boundTypes.has(node.blockType) && typeof node.schema === 'string') boundIris.add(node.schema);
        if ((node.blockType === 'customLogicBlock' || node.blockType === 'mathBlock') && typeof node.outputSchema === 'string') boundIris.add(node.outputSchema);
    });
    assert.ok(boundIris.size >= 20, `expected at least 20 bound subject schemas, got ${boundIris.size}`);
    for (const iri of boundIris) {
        const schema = schemasByIri.get(iri);
        assert.ok(schema, `bound schema ${iri} must be packaged`);
        for (const field of ['policyId', 'ref', 'guardianVersion']) {
            assert.ok(schema.document.properties && schema.document.properties[field],
                `bound subject ${iri} must declare Guardian system field "${field}"`);
            assert.equal(schema.document.properties[field].type, 'string', `${iri}.${field} must be a string`);
        }
    }
});

test('project description submission cascades into every PD-driven calculation (live dry-run, 2026-12-13)', () => {
    // Live job001 evidence (same root cause as ACM0010): PD submission returned
    // 200, but only the first sibling calculator recorded dry-run history
    // (c_fuel=1, carbon_stocks_811=1, net_benefits_84=0). Every VM0010
    // customLogicBlock reads the Project Description from documents[last]
    // (e.g. calculate-net-benefits-84.js, calculate-c-fuel.js), but Guardian's
    // default RunEvent wiring links a block only to its next sibling. In this
    // flat root chain that feeds each calculator the previous calculator's
    // output (calculation-shaped) instead of the PD, so downstream blocks fail
    // or return no history. ACM0010 required the same fix across a container
    // boundary. Explicit PD -> calculator events deliver the PD-shaped input
    // each calculator is authored for; the harmless secondary sibling chain
    // remains.
    let pd = null;
    const calcTags = [];
    walkBlocks(policy.config, (node) => {
        if (node.tag === 'vm0010_project_description') pd = node;
        if (node.blockType === 'customLogicBlock') calcTags.push(node.tag);
    });
    assert.ok(pd, 'packaged policy must contain vm0010_project_description');
    assert.ok(calcTags.length >= 20, `expected >=20 customLogicBlocks, got ${calcTags.length}`);
    for (const tag of calcTags) {
        const ev = (pd.events || []).find((e) => e && !e.disabled
            && e.source === 'vm0010_project_description' && e.target === tag
            && e.input === 'RunEvent' && e.output === 'RunEvent');
        assert.ok(ev, `PD block vm0010_project_description must declare an enabled RunEvent->RunEvent event targeting ${tag} (logic reads PD from documents[last])`);
    }
});

test('every blockType used is a real Guardian blockType', () => {
    const census = repoBlockTypeCensus();
    assert.ok(census.size > 30, `census should cover the repo, got ${census.size} types`);
    const used = collectBlockTypes(policy.config);
    for (const type of used) {
        assert.ok(census.has(type), `blockType "${type}" not found in any repository policy`);
    }
    // A native MathBlock companion was first added, removed after independent
    // review (C1: wrapper-schema input could not both validate and run), and
    // reintroduced 2026-12-13 against the packaged subject schema
    // (#vm0010-project-description-subject). Real-code evidence: the compiled
    // Guardian MathBlock validator passes on the subject schema and fails with
    // Path-not-found on the wrapper (mathblock-validator-harness.mjs), and the
    // runtime MathContext reproduces Eqs. (40)-(41) exactly. The companion is
    // defaultActive:false and writes no outputs; customLogic stays authoritative.
    // The exact set tracks the policy deliberate composition.
    // policyRolesBlock added 2026-12-13 (live dry-run finding): without a
    // role-assignment block no user can acquire the Project Proponent/VVB
    // role and every role-permissioned block stays unavailable (422
    // "Block Unavailable"; GET groups []). Cf. VM0033 tag "Choose_Roles".
    assert.deepEqual([...used].sort(), [
        'customLogicBlock',
        'dataTransformationAddon',
        'documentsSourceAddon',
        'interfaceContainerBlock',
        'mathBlock',
        'policyRolesBlock',
        'requestVcDocumentBlock',
    ]);
});

test('the Section 8.1.2 Eq (7) block is wired to the right schema and role', () => {
    let block = null;
    walkBlocks(policy.config, (node) => {
        if (node.blockType === 'customLogicBlock' && node.outputSchema === '#infra-812-subject') block = node;
    });
    assert.ok(block, 'policy must contain the Eq (7) customLogicBlock');
    assert.deepEqual(block.permissions, ['Project Proponent']);
    assert.equal(block.documentSigner, 'owner');
    assert.equal(block.onErrorAction, 'stop');
    assert.equal(block.children.length, 1);
    assert.equal(block.children[0].blockType, 'documentsSourceAddon');
    assert.equal(block.children[0].schema, '#vm0010-project-description-subject');
});


test('custom logic blocks expose formula/help metadata for UI', () => {
    const cls=[];
    walkBlocks(policy.config, (n) => { if (n.blockType === 'customLogicBlock') cls.push(n); });
    assert.ok(cls.length >= 1);
    for (const b of cls) {
        assert.ok(b.uiMetaData && typeof b.uiMetaData === 'object', `${b.tag} uiMetaData`);
        assert.ok(String(b.uiMetaData.title || '').length > 0, `${b.tag} title`);
        assert.ok(String(b.uiMetaData.description || '').length > 0, `${b.tag} description`);
        assert.ok(String(b.uiMetaData.equation || b.uiMetaData.description).length > 0, `${b.tag} equation/desc`);
    }
});
test('embedded logic expressions survived packaging byte-for-byte', () => {
    const calc = readFileSync(join(SLICE_DIR, 'logic', 'calculate-c-fuel.js'), 'utf8');
    const hub = readFileSync(join(SLICE_DIR, 'logic', 'project-hub-project-description-custom.js'), 'utf8');
    const s811 = readFileSync(join(SLICE_DIR, 'logic', 'calculate-carbon-stocks-811.js'), 'utf8');
    const s812 = readFileSync(join(SLICE_DIR, 'logic', 'calculate-deadwood-812.js'), 'utf8');
    const s813 = readFileSync(join(SLICE_DIR, 'logic', 'calculate-woodproducts-813.js'), 'utf8');
    const rsd = readFileSync(join(SLICE_DIR, 'logic', 'calculate-rsd-812.js'), 'utf8');
    const infra = readFileSync(join(SLICE_DIR, 'logic', 'calculate-infra-812.js'), 'utf8');
    const extracted = readFileSync(join(SLICE_DIR, 'logic', 'calculate-extracted-813.js'), 'utf8');
    const embedded = [];
    walkBlocks(policy.config, (n) => { if (typeof n.expression === 'string') embedded.push(n.expression); });
    assert.equal(embedded.length, 24);
    assert.ok(embedded.includes(calc), 'calculate-c-fuel.js embedded verbatim');
    assert.ok(embedded.includes(hub), 'project-hub-project-description-custom.js embedded verbatim');
    assert.ok(embedded.includes(s811), 'calculate-carbon-stocks-811.js embedded verbatim');
    assert.ok(embedded.includes(s812), 'calculate-deadwood-812.js embedded verbatim');
    assert.ok(embedded.includes(s813), 'calculate-woodproducts-813.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-woodproducts-immediate-813.js'), 'utf8')), 'calculate-woodproducts-immediate-813.js embedded verbatim');
    assert.ok(embedded.includes(rsd), 'calculate-rsd-812.js embedded verbatim');
    assert.ok(embedded.includes(infra), 'calculate-infra-812.js embedded verbatim');
    assert.ok(embedded.includes(extracted), 'calculate-extracted-813.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-project-stocks-821.js'), 'utf8')), 'calculate-project-stocks-821.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-hauling-fuel-814.js'), 'utf8')), 'calculate-hauling-fuel-814.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-transport-fuel-814.js'), 'utf8')), 'calculate-transport-fuel-814.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-processing-energy-814.js'), 'utf8')), 'calculate-processing-energy-814.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-non-co2-emission-factor.js'), 'utf8')), 'calculate-non-co2-emission-factor.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-fuel-factors.js'), 'utf8')), 'calculate-fuel-factors.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-biomass-factors.js'), 'utf8')), 'calculate-biomass-factors.js embedded verbatim');
assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-uncertainty-85.js'), 'utf8')), 'calculate-uncertainty-85.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-fire-disturbance-822.js'), 'utf8')), 'calculate-fire-disturbance-822.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-plot-volume-811.js'), 'utf8')), 'calculate-plot-volume-811.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-net-benefits-84.js'), 'utf8')), 'calculate-net-benefits-84.js embedded verbatim');
    assert.ok(embedded.includes(readFileSync(join(SLICE_DIR, 'logic', 'calculate-vcus-86.js'), 'utf8')), 'calculate-vcus-86.js embedded verbatim');
  });

test('every array-typed schema property declares items (Guardian import assumption)', () => {
    // Found live 2026-12-13: VM0010 import failed HTTP 500
    //   TypeError: Cannot read properties of undefined (reading '$ref')
    //     at SchemaHelper.parseProperty -> SchemaImport.validateDefs
    // because annualStockGainDetails was {type: 'array'} with no items.
    // Guardian's SchemaHelper.parseProperty unwraps oneOf[0], then for arrays
    // unconditionally reads _property.items.$ref, so an items-less array
    // property crashes import of the whole policy.
    const offenders = [];
    const visit = (node, where) => {
        if (Array.isArray(node)) { node.forEach((v, i) => visit(v, `${where}[${i}]`)); return; }
        if (!node || typeof node !== 'object') return;
        const eff = Array.isArray(node.oneOf) && node.oneOf.length ? node.oneOf[0] : node;
        if (eff && typeof eff === 'object' && eff.type === 'array' && !('items' in eff)) offenders.push(where);
        for (const [k, v] of Object.entries(node)) visit(v, `${where}/${k}`);
    };
    for (const [name, data] of entries) {
        if (!name.endsWith('.json')) continue;
        visit(JSON.parse(data.toString('utf8')), name);
    }
    assert.deepEqual(offenders, [], `array properties without items: ${offenders.join(', ')}`);

    // The genuine item shape is the authoritative logic output
    // (logic/calculate-project-stocks-821.js stockGainDetails.push({...})).
    const subject = JSON.parse(entries.get('schemas/#project-stocks-821-subject.json').toString('utf8'));
    const prop = subject.document.properties.annualStockGainDetails;
    assert.ok(prop.items && prop.items.type === 'object', 'annualStockGainDetails must declare object items');
    assert.deepEqual(Object.keys(prop.items.properties).sort(),
        ['T', 'areaHa', 'cAbT1', 'cAbT2', 'species', 'stockChangeTco2e', 'stratum']);
});

test('Guardian import ID remapping cannot corrupt $refs (substring-safe entry order)', () => {
    // Found live 2026-12-13: VM0010 import failed HTTP 500
    //   schemas: ["VM0010 Section 8.2.2 Non-fire Disturbance (Eq 35): Invalid defs",
    //             "VM0010 Project Description: Invalid defs"]
    // Guardian's SchemaImport assigns a fresh UUID per schema, then rewrites
    // every document with replaceValueRecursive: a global RegExp replace of
    // each old IRI slug, in import (zip entry) order. When a short slug is a
    // substring of a longer IRI and is replaced first, it corrupts the longer
    // IRI everywhere it appears ('fire-disturbance-822' inside
    // 'nonfire-disturbance-822-subject'; 'project-description' inside
    // 'vm0010-project-description-subject'), and validateDefs then cannot
    // resolve the wrapper's credentialSubject $ref. Schema entries must
    // therefore be ordered longest-IRI-first so superstrings remap before
    // any slug they contain. This test replays the importer algorithm.
    const schemas = [];
    for (const [name, data] of entries) {
        if (!name.startsWith('schemas/') || !name.endsWith('.json')) continue;
        schemas.push(JSON.parse(data.toString('utf8')));
    }
    const mapping = new Map();
    schemas.forEach((s, i) => {
        const oldUUID = s.iri.startsWith('#') ? s.iri.substring(1) : s.iri;
        const newUUID = `remapped-uuid-${i}`;
        mapping.set(oldUUID, newUUID);
        s.iri = `#${newUUID}`;
    });
    const iriSet = new Set(schemas.map((s) => s.iri));
    const broken = [];
    for (const s of schemas) {
        let text = JSON.stringify(s.document);
        for (const [oldVal, newVal] of mapping) text = text.replace(new RegExp(oldVal, 'g'), newVal);
        const doc = JSON.parse(text);
        const visit = (node) => {
            if (Array.isArray(node)) { node.forEach(visit); return; }
            if (!node || typeof node !== 'object') return;
            if (typeof node.$ref === 'string' && node.$ref.startsWith('#') && !node.$ref.startsWith('#/') && !iriSet.has(node.$ref)) {
                broken.push(`${s.name}: ${node.$ref}`);
            }
            Object.values(node).forEach(visit);
        };
        visit(doc);
    }
    assert.deepEqual(broken, [], `import remapping corrupts $refs: ${broken.join('; ')}`);
});

test('a policyRolesBlock lets a user choose the Project Proponent/VVB role (live dry-run finding, 2026-12-13)', () => {
    // Live job001 dry-run (2026-12-13, found on ACM0010 first): with no
    // policyRolesBlock in the policy, no user can ever acquire the
    // 'Project Proponent' role — role-permissioned blocks stay unavailable
    // (HTTP 422 "Block Unavailable") and GET /policies/{id}/groups returns
    // []. Guardian assigns roles only through a policyRolesBlock (cf.
    // VM0033 tag "Choose_Roles"), so the slice carries one as the root's
    // first child, offering exactly the policyRoles names to NO_ROLE users.
    let chooseRoles = null;
    walkBlocks(policy.config, (n) => {
        if (n.tag === 'vm0010_choose_roles') chooseRoles = n;
    });
    assert.ok(chooseRoles, 'policyRolesBlock (tag vm0010_choose_roles) must exist');
    assert.equal(chooseRoles.blockType, 'policyRolesBlock');
    assert.equal(chooseRoles.defaultActive, true);
    assert.deepEqual(chooseRoles.permissions, ['NO_ROLE']);
    assert.deepEqual([...chooseRoles.roles].sort(), [...policy.policyRoles].sort());
    assert.deepEqual([...chooseRoles.roles].sort(), ['Project Proponent', 'VVB']);
    assert.equal(policy.config.children[0].tag, 'vm0010_choose_roles', 'role choice must precede every other block');
});

test('the tracked readme.md in this folder is untouched by the build', () => {
    const readme = readFileSync(join(SLICE_DIR, 'readme.md'));
    assert.equal(readme.length, 0, 'pre-existing tracked readme.md must remain byte-identical (0 bytes)');
    assert.ok(!entries.has('readme.md'), 'readme.md must not be packaged into the .policy');
});
