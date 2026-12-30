/** Package, schemas, JSON-LD terms and workflow graph of the policy file. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { build } from '../build-policy.mjs';
import { readZip } from '../src/tools/zip.mjs';
import * as fixture from './fixture.mjs';
import { documentOf, readPackage, root, runScript, schemaErrors } from './helpers.mjs';

const files = readPackage();
const policy = JSON.parse(files.get('policy.json'));
const schemas = [...files].filter(([n]) => n.startsWith('schemas/')).map(([, s]) => JSON.parse(s));
const own = (name) => documentOf(schemas.find((s) => s.name === name));
const blocks = []; (function walk(b, parent) { blocks.push(b); b.parent = parent; (b.children || []).forEach((c) => walk(c, b)); })(policy.config, null);
const byTag = new Map(blocks.map((b) => [b.tag, b]));
const script = (tag) => byTag.get(tag).expression;
const nodes = (document) => [document, ...Object.values(document.$defs || {})];

test('the build is reproducible and matches the policy in the repository', () => {
    const first = build().buffer; assert.ok(first.equals(build().buffer));
    // Compared by content: Node.js versions have different versions of zlib, which compress the same file differently.
    const made = readZip(first); assert.deepEqual([...made.keys()], [...files.keys()]);
    for (const [name, content] of made) { assert.ok(content.toString('utf8') === files.get(name), `${name}: run node build-policy.mjs`); }
});

test('every schema is complete: unique IDs, no missing sub-schema, no inline object', () => {
    assert.equal(new Set(schemas.map((s) => s.iri)).size, schemas.length);
    const known = new Set([...schemas.map((s) => s.iri), '#GeoJSON']);
    for (const s of schemas) {
        const d = documentOf(s);
        for (const node of nodes(d)) {
            for (const [key, p] of Object.entries(node.properties || {})) {
                const value = p.type === 'array' ? p.items : p;
                assert.ok(!(value.type === 'object' && !value.$ref), `${s.name}.${key} is an inline object`);
                if (value.$ref) { assert.ok(known.has(value.$ref) && d.$defs[value.$ref], `${s.name}.${key} refers to ${value.$ref}`); }
            }
            (node.required || []).forEach((k) => assert.ok(node.properties[k], `${s.name} requires ${k}`));
        }
    }
});

test('JSON-LD: every field has a term, and no field uses a reserved name or character', () => {
    for (const s of schemas) {
        for (const node of nodes(documentOf(s))) {
            for (const [key, p] of Object.entries(node.properties || {})) {
                if (['@context', 'type', 'id'].includes(key)) { continue; }
                assert.ok(!/[.:]/.test(key), `${s.name}.${key} has a reserved character`);
                const comment = JSON.parse(p.$comment || '{}');
                assert.ok(comment['@id'], `${s.name}.${key} has no JSON-LD term`);
                assert.ok(!comment.term || comment.term === key, `${s.name}.${key} has the term ${comment.term}`);
            }
        }
    }
});

test('workflow: unique tags, valid events, and no document that reaches a second block by accident', () => {
    assert.equal(byTag.size, blocks.length);
    for (const b of blocks) {
        for (const e of b.events || []) { assert.ok(byTag.has(e.source) && byTag.has(e.target), `${b.tag}: ${e.source} -> ${e.target}`); }
        if (['sendToGuardianBlock', 'customLogicBlock', 'requestVcDocumentBlock', 'switchBlock', 'mintDocumentBlock', 'mathBlock'].includes(b.blockType) && b.tag !== `${b.tag.split('_')[0]}_register` && !b.tag.endsWith('_register_save')) {
            assert.equal(b.stopPropagation, true, `${b.tag} passes its result to the next sibling`);
        }
    }
});

test('workflow: every approval has its own save block for each outcome', () => {
    for (const b of blocks.filter((x) => x.blockType === 'buttonBlock')) {
        for (const button of b.uiMetaData.buttons) {
            const event = b.events.find((e) => e.output === button.tag);
            let target = byTag.get(event.target);
            if (target.blockType === 'customLogicBlock') { target = byTag.get(target.events[0].target); } // checked before it is saved
            assert.equal(target.blockType, 'sendToGuardianBlock');
            assert.equal(target.options?.find((o) => o.name === 'status')?.value, button.value, `${b.tag} ${button.name}`);
        }
    }
});

test('workflow: the scripts, schemas and tokens that blocks refer to are in the package', () => {
    const iris = new Set(schemas.map((s) => s.iri)); const tokens = [...files.keys()].filter((n) => n.startsWith('tokens/')).map((n) => n.slice(7, -5));
    assert.ok(tokens.length > 0);
    for (const b of blocks) {
        for (const key of ['schema', 'inputSchema', 'outputSchema']) { if (b[key]) { assert.ok(iris.has(b[key]), `${b.tag}.${key}`); } }
        if (b.blockType === 'mintDocumentBlock') { assert.ok(tokens.includes(b.tokenId)); }
        if (typeof b.expression === 'string') { assert.doesNotThrow(() => new Function(b.expression), b.tag); }
    }
});

test('program templates: a project of each program has a description and a monitoring report, and the VVB its reports', () => {
    const { programs } = build();
    for (const program of ['VCS', 'VCS + CCB', 'CCB', 'VCS + SD VISta']) {
        const keys = programs.filter((t) => t.programs.includes(program));
        assert.ok(keys.filter((t) => t.role === 'pp').length >= 2, program); assert.ok(keys.filter((t) => t.role === 'vvb').length >= 2, program);
        keys.forEach((t) => assert.ok(blocks.some((b) => b.schema === t.iri), t.title));
    }
});

test('the package has no credentials, local paths or template identifiers', () => {
    for (const [name, content] of files) {
        assert.doesNotMatch(content, /BEGIN [A-Z ]*PRIVATE ACM0010|302e0201|C:\\\\Users|\/home\/|templateFieldId/, name);
    }
});

const subject = (s, id) => ({ document: { credentialSubject: [{ ...s, id }] } });
test('the project and its ex-ante calculation agree with their schemas', () => {
    const project = fixture.project();
    assert.deepEqual(schemaErrors(own('ACM0010 project'), project), []);
    assert.deepEqual(runScript(script('pp_project_check'), [subject(project, 'p1')]), subject(project, 'p1'));
    const estimate = runScript(script('pp_estimate_calculate'), [subject(project, 'p1')]);
    assert.equal(estimate.projectId, 'p1');
    assert.deepEqual(schemaErrors(own('ACM0010 ex-ante calculation'), estimate), []);
});

test('the report and its result agree with their schemas and refer to the project', () => {
    const report = { ...fixture.report(), ref: 'p1' }; const sources = [subject(fixture.project(), 'p1')];
    assert.deepEqual(schemaErrors(own('ACM0010 monitoring report'), report), []);
    const result = runScript(script('pp_result_calculate'), [subject(report, 'r1')], sources);
    assert.equal(result.projectId, 'p1');
    assert.deepEqual(schemaErrors(own('ACM0010 monitoring result'), result), []);
});

test('a report without a registered project, or for a period that was already reported, is refused', () => {
    const report = { ...fixture.report(), ref: 'p1' }; const project = subject(fixture.project(), 'p1');
    assert.throws(() => runScript(script('pp_report_check'), [subject(report, 'r1')], []), /registered project/);
    const result = runScript(script('pp_result_calculate'), [subject(report, 'r1')], [project]);
    for (const status of ['Waiting for a VVB', 'Issued']) {
        assert.throws(() => runScript(script('pp_report_check'), [subject(report, 'r2')], [project, { ...subject(result, 'x'), option: { status } }]), /ACM0010:/);
    }
});

test('Project Hub mappings return the project and the report', () => {
    const hub = (tag, s) => runScript(byTag.get(tag).expression, [{ ...subject(s, 'x1'), option: { status: 'Registered' } }]);
    for (const programTemplate of ['VCS', 'VCS + CCB', 'CCB', 'VCS + SD VISta']) {
        const [row] = hub('project-description', { ...fixture.project(), programTemplate });
        assert.equal(!!row.vcs, programTemplate !== 'CCB'); assert.equal(!!row.ccb, programTemplate.includes('CCB')); assert.equal(!!row.sdVista, programTemplate === 'VCS + SD VISta'); assert.ok(row.locations.length);
    }
    const result = runScript(script('pp_result_calculate'), [subject({ ...fixture.report(), ref: 'p1' }, 'r1')], [subject(fixture.project(), 'p1')]);
    const [row] = hub('monitoring-report', result);
    assert.equal(row.projectId, 'p1'); assert.ok(Number.isFinite(row.emissionReductions));
});

test('math blocks: every input and output is a field of the document, and every formula is used', () => {
    const math = blocks.filter((b) => b.blockType === 'mathBlock'); assert.equal(math.length, 2);
    for (const b of math) {
        const document = documentOf(schemas.find((s) => s.iri === b.inputSchema)); assert.equal(b.inputSchema, b.outputSchema);
        const field = (name) => name.split('.').reduce((node, key) => { const p = node.properties[key]; assert.ok(p, `${b.tag}: ${name}`); const v = p.type === 'array' ? p.items : p; return v.$ref ? document.$defs[v.$ref] : v; }, document);
        for (const link of [...b.expression.variables, ...b.expression.outputs]) { assert.ok(['number', 'integer'].includes(field(link.field).type), link.field); }
        const names = new Set(b.expression.formulas.map((f) => f.name)); b.expression.outputs.forEach((o) => assert.ok(names.has(o.name)));
    }
});

test('a corrected report is calculated for the project of the report that it replaces', () => {
    const project = subject(fixture.project(), 'p1'); const first = { ...subject({ ...fixture.report(), ref: 'p1' }, 'r1'), option: { status: 'Submitted' } };
    const corrected = subject({ ...fixture.report(), ref: 'r1' }, 'r2');
    assert.equal(runScript(script('pp_result_calculate'), [corrected], [project, first]).projectId, 'p1');
    assert.throws(() => runScript(script('pp_result_calculate'), [corrected], [project]), /registered project/);
});

test('drafts: every form that can save a draft has a form to continue it', () => {
    const saves = new Set(blocks.flatMap((b) => b.events.filter((e) => e.output === 'DraftEvent').map((e) => e.target)));
    assert.equal(saves.size, 16);
    for (const tag of saves) { assert.equal(byTag.get(tag).dataSource, 'database'); assert.ok(blocks.some((b) => b.editType === 'edit' && b.events.some((e) => e.output === 'DraftEvent' && e.target === tag)), tag); }
});

/** Evaluates the LaTeX of the math blocks, limited to the operations that they use. */
function evaluate(expression, document) {
    const values = {}; const field = (path) => path.split('.').reduce((v, k) => (Array.isArray(v) ? v.map((x) => x[k]) : v[k]), document);
    expression.variables.forEach((x) => { values[x.name] = field(x.field); });
    for (const f of expression.formulas) {
        const js = f.body.replace(/\\sum_\{n=1\}\^\{\\mathrm\{Length\}\\left\(\\mathrm\{(\w+)\}\\right\)\}\\mathrm\{At\}\\left\(\\mathrm\{\1\},n\\right\)/g, 'values.$1.reduce((a, b) => a + b, 0)')
            .replace(/\\mathrm\{(Max|Min)\}/g, (_, x) => `Math.${x.toLowerCase()}`).replace(/\\mathrm\{(\w+)\}/g, 'values.$1').replace(/\\left|\\right/g, '').replace(/\\times/g, '*');
        assert.doesNotMatch(js, /\\/, f.body); values[f.name] = new Function('values', `return ${js};`)(values);
    }
    return Object.fromEntries(expression.outputs.map((o) => [o.field, values[o.name]]));
}
test('math blocks: the formulas agree with the script for every recorded case', () => {
    const cases = JSON.parse(fs.readFileSync(path.join(root, 'test/reference/cases.json'), 'utf8')); let values = 0;
    const compare = (tag, document) => Object.entries(evaluate(byTag.get(tag).expression, document)).forEach(([k, v]) => { values++; assert.ok(Math.abs(v - document[k]) <= 1e-9 * Math.max(1, Math.abs(v)), `${tag} ${k}: ${v} instead of ${document[k]}`); });
    for (const c of cases) {
        compare('pp_estimate_formulas', runScript(script('pp_estimate_calculate'), [subject(c.project, 'p1')])); const sources = [subject(c.project, 'p1')];
        (c.reports || [c.report]).forEach((r, i) => { const result = runScript(script('pp_result_calculate'), [subject({ ...r, ref: 'p1' }, `r${i}`)], sources); compare('pp_result_formulas', result); sources.push({ ...subject(result, `r${i}`), option: { status: 'Issued' } }); });
    }
    assert.ok(values > 200, `${values} values`);
});

test('issuance: the credits are calculated again and must belong to a verified result, its report and a free period', () => {
    const check = byTag.get('sr_result_check'); const project = { ...subject(fixture.project(), 'p1'), option: { status: 'Registered' } }; const report = { ...subject({ ...fixture.report(), ref: 'p1' }, 'r1'), option: { status: 'Submitted' } };
    const made = runScript(script('pp_result_calculate'), [report], [project]); const result = (change = {}, status = 'Verified', id = 'x1') => ({ ...subject({ ...made, ...change }, id), option: { status } });
    const run = (d, sources) => runScript(check.expression, [d], sources);
    assert.ok(run(result(), [project, report, result()]));
    assert.throws(() => run(result({ creditsToIssue: made.creditsToIssue + 1 }), [project, report, result()]), /new calculation/);
    assert.throws(() => run(result(), [project, report, result({}, 'Rejected by the VVB')]), /not been verified/);
    assert.throws(() => run(result(), [project, report, result(), result({}, 'Verified', 'r2')]), /another result/);
    const altered = structuredClone(made.activity); altered.nonsense = 1; assert.throws(() => run(result({ activity: altered }), [project, report, result()]), /submitted report/);
    assert.throws(() => run(result(), [report, result()]), /registered project/);
    assert.ok(byTag.get('sr_result_decide').events.every((e) => e.target !== 'sr_result_issue'));
});
