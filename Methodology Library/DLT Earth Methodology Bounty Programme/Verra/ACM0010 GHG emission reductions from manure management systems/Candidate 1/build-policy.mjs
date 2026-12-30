/**
 * Builds ACM0010.policy from src/. Run with: node build-policy.mjs
 *
 * The build is deterministic: UUIDs come from the schema and block names and every ZIP entry has a fixed date.
 * System schemas and the CCB templates are read from policies and files that are already in the Methodology Library.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, uuid } from './src/tools/schema.mjs';
import { buildWorkflow } from './src/tools/workflow.mjs';
import { readZip, writeZip } from './src/tools/zip.mjs';
import { math } from './src/logic/math.mjs';
import { mathExpression } from './src/tools/math-block.mjs';
import { loadTemplates } from './src/tools/templates.mjs';
import { roots } from './src/schemas/definitions.mjs';
import { templates } from './src/templates/index.mjs';
import { ccbTemplates } from './src/templates/ccb.mjs';
import { entries } from './src/logic/entries.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const library = path.resolve(here, '../../../..');
const read = (name) => fs.readFileSync(path.join(here, 'src/logic', name), 'utf8');
const KEY = 'ACM0010';

export function build() {
    const core = read('core.js');
    const scripts = {
        projectCheck: core + entries.projectCheck,
        projectCalculate: core + entries.projectCalculate,
        reportCheck: core + entries.monitoringContext + entries.reportCheck,
        reportCalculate: core + entries.monitoringContext + entries.reportCalculate,
        issueCheck: core + entries.issueCheck,
        hubProject: read('hub-project.js'),
        hubReport: read('hub-report.js'),
    };
    const schemas = compile(KEY, roots);
    const programs = [...loadTemplates(KEY, templates, library, here, 'ACM0010 GHG emission reductions from manure management systems, version 09.0'), ...ccbTemplates(KEY)];
    const iris = new Map([...schemas.map((s) => [s.key, s.iri]), ...programs.map((t) => [t.schemaKey, t.iri])]);
    const schemaIri = (key) => { if (!iris.has(key)) { throw new Error(`unknown schema ${key}`); } return iris.get(key); };
    const workflow = buildWorkflow({
        key: KEY, schemaIri, scripts, math: { estimate: mathExpression(math.estimate), result: mathExpression(math.result) },
        estimateColumns: [{ title: 'Project', name: 'projectName' }, { title: 'BE_y', name: 'baselineTotal' }, { title: 'PE_y', name: 'projectTotal' }, { title: 'LE_y', name: 'leakageTotal' }, { title: 'ER_y', name: 'emissionReductions' }],
        resultColumns: [{ title: 'ER_y (t CO2e)', name: 'emissionReductions' }, { title: 'Credits', name: 'creditsToIssue' }],
        credits: [{ key: 'vcu', field: 'creditsToIssue', tokenName: 'ACM0010 Verified Carbon Unit', tokenSymbol: 'VCU' }],
        documents: { pp: programs.filter((t) => t.role === 'pp'), vvb: programs.filter((t) => t.role === 'vvb') },
    });
    const { config, tokens, ...rest } = workflow;
    const policy = {
        uuid: uuid(`${KEY}/policy`), name: 'ACM0010 GHG emission reductions from manure management systems v09.0', version: '', status: 'DRAFT', codeVersion: '1.5.1',
        description: 'ACM0010 version 09.0, GHG emission reductions from manure management systems: project validation, monitoring, verification and issuance.',
        topicDescription: 'ACM0010 v09.0', policyTag: 'ACM0010_v09', config, ...rest, policyTokens: [], policyGroups: [], categories: [], projectSchema: schemaIri('project'), tools: [], schemaTemplates: [],
    };
    const files = new Map([['policy.json', JSON.stringify(policy)]]);
    tokens.forEach((t) => files.set(`tokens/${t.tokenId}.json`, JSON.stringify(t)));
    schemas.forEach(({ key, ...s }) => files.set(`schemas/${s.iri}.json`, JSON.stringify(s)));
    programs.forEach((t) => t.schemas.forEach((s) => files.set(`schemas/${s.iri}.json`, JSON.stringify(s))));
    const reference = readZip(fs.readFileSync(path.join(library, 'Verra/Verified Carbon Standard (VCS)/VM0033/VM0033.policy')));
    [...reference.keys()].filter((n) => n.startsWith('systemSchemas/') && n.endsWith('.json')).sort().forEach((n) => files.set(n, reference.get(n)));
    files.set('artifacts/metadata.json', '[]');
    return { buffer: writeZip(files), files, policy, schemas, programs };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const { buffer, files } = build();
    fs.writeFileSync(path.join(here, 'ACM0010.policy'), buffer);
    console.log(`ACM0010.policy: ${buffer.length} bytes, ${files.size} entries`);
}
