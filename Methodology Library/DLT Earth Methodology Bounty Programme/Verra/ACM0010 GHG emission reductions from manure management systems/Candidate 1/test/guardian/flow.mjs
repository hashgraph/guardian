/**
 * Runs the workflow of ACM0010.policy in the policy engine of Guardian, with the documents that each user sees in the grids.
 *
 * The importer, the validator, the blocks, the calculation workers, the schemas and the signatures are those of Guardian.
 * Only the database (MongoDB) and the transport (NATS, IPFS, Hedera) are replaced by memory.mjs. The screens are not tested.
 */
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { start, person, add, errors, store, DatabaseServer, PolicyComponentsUtils as U, DryRun } from './engine.mjs';
import * as fixture from '../fixture.mjs';
const e = await start(fileURLToPath(new URL('../../ACM0010.policy', import.meta.url))); let passed = 0; const failures = [];
const step = async (name, fn) => { const from = errors.length; try { await fn(); passed++; console.log(`ok   ${name}`); } catch (x) { failures.push(name); console.log(`FAIL ${name}: ${String(x.message).slice(0, 700)}`); const more = errors.slice(from); if (more.length) { console.log('     log:', more.slice(0, 3).join(' | ').slice(0, 900)); } } };
const pp = await person('proponent', 'USER', 1); const vvb = await person('vvb', 'USER', 2); const vvb2 = await person('vvb2', 'USER', 3); const pp2 = await person('proponent2', 'USER', 4); const sr = e.registry;
for (const u of [pp, vvb, vvb2, pp2]) { await add(e.id, u); }
const as = async (u) => { await DatabaseServer.setVirtualUser(e.id, u.did, u.id); return U.GetPolicyUserByName(u.username, e.root, u.id); };
const block = (tag) => { const b = U.GetBlockByTag(e.id, tag); assert.ok(b, `no block ${tag}`); return b; };
const settle = async (quiet = 450) => { let state = ''; let since = Date.now(); const end = Date.now() + 20000; while (Date.now() < end) { await new Promise((r) => setTimeout(r, 25)); const now = `${JSON.stringify((store.get('DryRun') || []).map((d) => [d._id, d.updateDate]))}${errors.length}`; if (now !== state) { state = now; since = Date.now(); } else if (Date.now() - since > quiet) { return; } } };
async function get(u, tag) { const user = await as(u); const no = await U.isAvailableGetData(block(tag), user); if (no) { throw new Error(`${tag}: ${JSON.stringify(no.error || no)}`); } return (await U.blockGetData(block(tag), user, null)).body; }
async function set(u, tag, data) { const user = await as(u); const no = await U.isAvailableSetData(block(tag), user); if (no) { throw new Error(`${tag}: ${JSON.stringify(no.error || no)}`); } const from = errors.length; const r = await U.blockSetData(block(tag), user, data, undefined); if (r.error) { throw new Error(`${tag}: ${r.error}`); } await settle(/form|correct|documents|sr_.*decide/.test(tag) ? 2200 : 300); return errors.slice(from); }
const grid = async (u, tag) => (await get(u, tag)).data || [];
const own = (d) => d.document.credentialSubject[0];
const stored = (type) => (store.get('DryRun') || []).filter((d) => d.dryRunClass === 'VcDocumentCollection' && d.type === type);
const last = (type) => { const s = stored(type); return s[s.length - 1]; };
const status = (d) => d?.option?.status;
const press = (u, tag, n, document, text) => set(u, tag, { tag: `Button_${n}`, document: text ? { ...document, option: { ...document.option, comment: [text] } } : document });
const org = (name, extra = {}) => ({ organizationName: name, contactName: 'C', email: 'c@example.org', country: 'UK', ...extra });

const v = e.validator.getSerializedErrors();
await step('policy validator: no errors', () => { assert.deepEqual(v.errors, []); assert.deepEqual((v.blocks || []).filter((b) => b.errors?.length), []); });
await step('schemas: 0 import errors, stored fields are kept and closed (#7700-8)', async () => {
    const all = await DatabaseServer.getSchemas({ topicId: '0.0.700' }); const s = all.find((x) => x.name === 'ACM0010 project'); const d = s.document; const at = (doc, k) => { const p = doc.properties[k]; return d.$defs[(p.items || p).$ref]; };
    assert.deepEqual(e.result.errors, []); assert.equal(all.filter((x) => x.errors?.length).length, 0);
    const lt = at(at(at(d, 'exAnteActivity'), 'farms'), 'livestock'); for (const k of ['livestockType', 'b0', 'vsRateKgPer1000Kg', 'nexOption']) { assert.ok(lt.properties[k]?.title, k); } assert.equal(lt.additionalProperties, false);
    for (const k of ['digester', 'flare', 'otherEnergy', 'transport', 'displacedEnergy']) { assert.ok(Object.keys(at(at(d, 'exAnteActivity'), k).properties).length > 4, k); }
});
await step('registration: roles, waiting for approval', async () => {
    for (const [u, role] of [[pp, 'Project_Proponent'], [pp2, 'Project_Proponent'], [vvb, 'VVB'], [vvb2, 'VVB']]) { await set(u, 'choose_role', { role }); }
    await set(pp, 'pp_register', { document: org('Farm Co'), ref: null }); await set(pp2, 'pp_register', { document: org('Other Co'), ref: null });
    await set(vvb, 'vvb_register', { document: org('Audit Ltd', { accreditation: 'A 1', sectoralScopes: '13, 15' }), ref: null }); await set(vvb2, 'vvb_register', { document: org('Second VVB', { accreditation: 'A 2', sectoralScopes: '13' }), ref: null });
    assert.equal(stored('proponent').length, 2); assert.equal(stored('vvb').length, 2); assert.ok(stored('vvb').every((d) => status(d) === 'Waiting for approval'));
});
await step('registry approves: the stored status stays Approved (#7700-9)', async () => {
    for (const d of await grid(sr, 'sr_pp_grid')) { await press(sr, 'sr_pp_decide', 0, d); }
    for (const d of await grid(sr, 'sr_vvb_grid')) { await (own(d).organizationName === 'Audit Ltd' ? press(sr, 'sr_vvb_decide', 0, d) : press(sr, 'sr_vvb_decide', 1, d, 'No scope 15')); }
    assert.deepEqual(stored('proponent').map(status), ['Approved', 'Approved']); assert.deepEqual(stored('vvb').map(status).sort(), ['Approved', 'Rejected']);
});
await step('a document that breaks the schema is refused by Guardian', async () => {
    const p = fixture.project(); p.exAnteActivity.farms[0].livestock[0].extra = 1; await assert.rejects(set(pp, 'pp_project_form', { document: p, ref: null }), /extra|additional/); assert.equal(stored('project').length, 0);
});
await step('projects that break a rule are refused and not stored', async () => {
    for (const c of fixture.invalidProjects) { const log = await set(pp, 'pp_project_form', { document: c.document, ref: null }).catch((x) => [x.message]); assert.ok(log.join(' ').includes(c.message) || /must|required|valid/.test(log.join(' ')), `${c.label}: ${log}`); }
    assert.equal(stored('project').length, 0);
});
await step('project and calculation are stored once each, without a cycle (#7700-1, 2)', async () => {
    const log = await set(pp, 'pp_project_form', { document: fixture.project(), ref: null }); assert.deepEqual(log, []);
    assert.equal(stored('project').length, 1); assert.equal(stored('estimate').length, 1); assert.equal(stored('estimate_calculation').length, 1); assert.equal(status(last('project')), 'Waiting for a VVB');
    const lt = own(last('project')).exAnteActivity.farms[0].livestock[0]; assert.equal(lt.livestockType, 'Dairy cattle'); // #7700-8: the name survives JSON-LD
    const r = own(last('estimate')); assert.equal(own(last('project')).id, r.projectId); console.log('     ER_y ex ante', r.emissionReductions);
});
await step('project is assigned to the approved VVB from the grid', async () => {
    const [d] = await grid(pp, 'pp_projects_grid'); const list = await get(pp, 'pp_project_assign'); const { options } = list; assert.deepEqual(options.map((o) => o.name), ['Audit Ltd']);
    await set(pp, 'pp_project_assign', { ...d, assignedTo: options[0].value }); assert.equal(status(last('project')), 'Waiting for validation'); assert.equal((await grid(vvb, 'vvb_projects_grid')).length, 1);
});
await step('VVB rejects, proponent corrects, VVB validates', async () => {
    await press(vvb, 'vvb_project_decide', 1, (await grid(vvb, 'vvb_projects_grid'))[0], 'Add evidence'); assert.equal(status(last('project')), 'Rejected by the VVB');
    const old = (await grid(pp, 'pp_projects_grid'))[0]; await set(pp, 'pp_project_correct', { document: fixture.project(), ref: old });
    const fresh = (await grid(pp, 'pp_projects_grid')).find((d) => status(d) === 'Waiting for a VVB'); assert.ok(fresh); await set(pp, 'pp_project_assign', { ...fresh, assignedTo: vvb.did });
    await press(vvb, 'vvb_project_decide', 0, (await grid(vvb, 'vvb_projects_grid')).find((d) => status(d) === 'Waiting for validation')); assert.deepEqual(stored('project').map(status).sort(), ['Rejected by the VVB', 'Validated']);
});
await step('registry registers the validated project', async () => { await press(sr, 'sr_project_decide', 0, (await grid(sr, 'sr_projects_grid')).find((d) => status(d) === 'Validated')); assert.ok(stored('project').map(status).includes('Registered')); });
const registered = async () => (await grid(pp, 'pp_projects_grid')).find((d) => status(d) === 'Registered');
await step('reports that break a rule are refused and not stored (#7700-6, 7, 11)', async () => {
    for (const c of fixture.invalidReports) { const log = await set(pp, 'pp_report_form', { document: c.document, ref: await registered() }).catch((x) => [x.message]); assert.ok(log.join(' ').includes(c.message) || /must|required|valid/.test(log.join(' ')), `${c.label}: ${log}`); }
    assert.equal(stored('monitoring_report').length, 0); assert.equal(stored('monitoring_result').length, 0);
});
await step('monitoring report: result calculated from the monitored data and linked to project and report', async () => {
    const log = await set(pp, 'pp_report_form', { document: fixture.report(), ref: await registered() }); assert.deepEqual(log, []);
    const r = own(last('monitoring_result')); assert.equal(stored('monitoring_result').length, 1); assert.equal(r.projectId, own(await registered()).id); assert.equal(r.reportId, own(last('monitoring_report')).id); assert.equal(r.creditsToIssue, 6340); console.log('     credits', r.creditsToIssue);
});
await step('a second report for the same period is refused', async () => { const log = await set(pp, 'pp_report_form', { document: fixture.report(), ref: await registered() }); assert.match(log.join(' '), /overlaps/); assert.equal(stored('monitoring_report').length, 1); });
await step('report result is assigned to the VVB from the grid (#7700-10)', async () => {
    const [d] = await grid(pp, 'pp_results_grid'); const list = await get(pp, 'pp_result_assign'); const { options } = list; assert.deepEqual(options.map((o) => o.name), ['Audit Ltd']);
    await set(pp, 'pp_result_assign', { ...d, assignedTo: options[0].value }); assert.equal((await grid(vvb, 'vvb_results_grid')).length, 1);
});
await step('Verify stores Verified and nothing else (#7700-9)', async () => { await press(vvb, 'vvb_result_decide', 0, (await grid(vvb, 'vvb_results_grid'))[0]); assert.deepEqual(stored('monitoring_result').map(status), ['Verified']); });
await step('registry issues: the token block receives the calculated credits', async () => {
    const log = await set(sr, 'sr_result_decide', { tag: 'Button_0', document: (await grid(sr, 'sr_results_grid')).find((d) => status(d) === 'Verified') }); await settle(); assert.deepEqual(stored('monitoring_result').map(status), ['Issued'], log.join(' | '));
    const vp = (store.get('DryRun') || []).filter((d) => d.dryRunClass === 'VpDocumentCollection'); const mint = vp.flatMap((d) => [].concat(d.document.verifiableCredential)).map((c) => c.credentialSubject[0]).find((s) => s.amount !== undefined); assert.equal(vp.length, 1, log.join(' | ')); assert.equal(String(mint.amount), '6340'); console.log('     minted (dry run)', mint.amount);
});
await step('Project Hub transformations return the project and the report (#7700-12)', async () => {
    const p = await get(pp, 'project-description').catch(async () => block('project-description').getData ? block('project-description').getData(await as(pp)) : null); const rows = [].concat(p?.data ?? p); assert.ok(rows.some((r) => r?.projectName === 'Synthetic manure project'), JSON.stringify(p)?.slice(0, 300));
    const m = await get(pp, 'monitoring-report'); const reports = [].concat(m?.data ?? m); assert.equal(reports[0].creditsToIssue, 6340);
});
await step('another proponent sees none of these documents', async () => { assert.equal((await grid(pp2, 'pp_projects_grid')).length, 0); assert.equal((await grid(pp2, 'pp_results_grid')).length, 0); });
await step('a report for a year outside the crediting period is refused', async () => {
    const r = JSON.parse(JSON.stringify(fixture.report()).replaceAll('2025-', '2024-')); const log = await set(pp, 'pp_report_form', { document: r, ref: await registered() }); assert.match(log.join(' '), /outside the crediting period/);
});
const theirs = (type) => stored(type).filter((d) => d.owner === pp2.did);
await step('CCB project: rejected report is corrected, verified and issued without VCUs', async () => {
    const p = fixture.project(); p.programTemplate = 'CCB'; await set(pp2, 'pp_project_form', { document: p, ref: null }); await set(pp2, 'pp_project_assign', { ...(await grid(pp2, 'pp_projects_grid'))[0], assignedTo: vvb.did });
    await press(vvb, 'vvb_project_decide', 0, (await grid(vvb, 'vvb_projects_grid')).find((d) => status(d) === 'Waiting for validation')); await press(sr, 'sr_project_decide', 0, (await grid(sr, 'sr_projects_grid')).find((d) => status(d) === 'Validated'));
    const project = (await grid(pp2, 'pp_projects_grid'))[0]; assert.equal(status(project), 'Registered'); await set(pp2, 'pp_report_form', { document: fixture.report(), ref: project });
    const verify = async (n, text) => { await set(pp2, 'pp_result_assign', { ...(await grid(pp2, 'pp_results_grid')).find((d) => status(d) === 'Waiting for a VVB'), assignedTo: vvb.did }); await press(vvb, 'vvb_result_decide', n, (await grid(vvb, 'vvb_results_grid')).find((d) => status(d) === 'Waiting for verification'), text); };
    await verify(1, 'Wrong temperature'); assert.deepEqual(theirs('monitoring_result').map(status), ['Rejected by the VVB']);
    const again = fixture.report(); again.activity.farms[0].monthlyTemperatures.june += 1; const log = await set(pp2, 'pp_report_correct', { document: again, ref: (await grid(pp2, 'pp_reports_grid'))[0] }); assert.deepEqual(log, []);
    await verify(0); assert.deepEqual(theirs('monitoring_result').map(status).sort(), ['Rejected by the VVB', 'Verified']); const vps = () => (store.get('DryRun') || []).filter((d) => d.dryRunClass === 'VpDocumentCollection').length; const before = vps();
    await press(sr, 'sr_result_decide', 0, (await grid(sr, 'sr_results_grid')).find((d) => status(d) === 'Verified')); const r = theirs('monitoring_result').find((d) => status(d) === 'Issued'); assert.equal(own(r).creditsToIssue, 0); assert.ok(own(r).emissionReductions > 6000); assert.equal(vps(), before);
});
await step('CCB program documents: proponent and VVB submit their templates for the project (#7700-18)', async () => {
    const filled = (iri, all) => { const doc = all.find((s) => s.iri === iri).document; const make = (d) => Object.fromEntries(d.required.filter((k) => !['@context', 'type', 'policyId'].includes(k)).map((k) => { const q = d.properties[k]; return [k, q.$ref ? make(doc.$defs[q.$ref]) : q.format === 'date' ? '2025-01-01' : 'Text']; })); return make(doc); };
    const all = await DatabaseServer.getSchemas({ topicId: '0.0.700' });
    for (const [u, side, keys] of [[pp2, 'pp', ['ccb_only_pd', 'ccb_only_mr']], [vvb, 'vvb', ['ccb_only_validation', 'ccb_only_verification']]]) {
        let row; for (let i = 1; i < 5; i++) { row ??= (await grid(u, `${side}_documents_projects_${i}`)).find((d) => own(d).programTemplate === 'CCB'); }
        assert.ok(row, `${side}: the CCB project is not offered`); for (const k of keys) { const b = block(`${side}_documents_${k}`); const log = await set(u, `${side}_documents_${k}_form`.replace('_form', ''), { document: filled((await b.getOptions(await as(u))).schema, all), ref: row }); assert.deepEqual(log, []); }
        assert.equal(stored(`${side}_documents_document`).length, 2);
    }
});
await step('many alike farms: a project with equal records can be signed', async () => {
    for (const n of [4, 12, 40]) {
        const p = fixture.project(); const r = fixture.report(); const alike = (list) => Array.from({ length: n }, (_, i) => ({ ...structuredClone(list[0]), farmId: `F${i + 1}` }));
        p.farms = alike(p.farms); p.exAnteActivity.farms = alike(p.exAnteActivity.farms); r.activity.farms = alike(r.activity.farms); const t = Date.now();
        const before = stored('project').length; const log = await set(pp2, 'pp_project_form', { document: p, ref: null }).catch((x) => [x.message]); await settle(3000); const kept = stored('project').length - before; console.log(`     ${n} farms: stored ${kept}, ${Date.now() - t} ms ${log.join(' | ').slice(0, 200)}`); assert.equal(kept, 1, `${n} farms: ${log}`);
    }
});
console.log(`\n${passed} passed, ${failures.length} failed`); process.exit(failures.length ? 1 : 0);
