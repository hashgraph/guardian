/**
 * Builds VM0010.policy from src/. Run with: node build-policy.mjs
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
import { entries } from './src/logic/entries.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const library = path.resolve(here, '../../../..');
const read = (name) => fs.readFileSync(path.join(here, 'src/logic', name), 'utf8');
const KEY = 'VM0010';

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
    const programs = loadTemplates(KEY, templates, library, here, 'VM0010 Improved Forest Management: Conversion from Logged to Protected Forest, v1.4');
    const iris = new Map([...schemas.map((s) => [s.key, s.iri]), ...programs.map((t) => [t.schemaKey, t.iri])]);
    const schemaIri = (key) => { if (!iris.has(key)) { throw new Error(`unknown schema ${key}`); } return iris.get(key); };
    const workflow = buildWorkflow({
        key: KEY, schemaIri, scripts, math: { estimate: mathExpression(math.estimate), result: mathExpression(math.result) },
        estimateColumns: [{ title: 'Project', name: 'projectName' }, { title: 'Baseline change', name: 'baselineTotal' }, { title: 'Project change', name: 'projectTotal' }, { title: 'LF_ME', name: 'leakageFactor' }, { title: 'Estimated VCUs', name: 'estimatedVcus' }],
        resultColumns: [{ title: 'Reductions', name: 'creditsReductions' }, { title: 'Removals', name: 'creditsRemovals' }],
        credits: [
            { key: 'reductions', field: 'creditsReductions', tokenName: 'VM0010 Verified Carbon Unit, reductions', tokenSymbol: 'VCU-ER' },
            { key: 'removals', field: 'creditsRemovals', tokenName: 'VM0010 Verified Carbon Unit, removals', tokenSymbol: 'VCU-CR' },
        ],
        documents: { pp: programs.filter((t) => t.role === 'pp'), vvb: programs.filter((t) => t.role === 'vvb') },
    });
    const { config, tokens, ...rest } = workflow;
    const policy = {
        uuid: uuid(`${KEY}/policy`), name: 'VM0010 Improved Forest Management: Conversion from Logged to Protected Forest v1.4', version: '', status: 'DRAFT', codeVersion: '1.5.1',
        description: 'VM0010 v1.4 with the corrections of 11 June 2026 and 4 September 2026: project validation, monitoring, verification and issuance.',
        topicDescription: 'VM0010 v1.4', policyTag: 'VM0010_v1_4', config, ...rest, policyTokens: [], policyGroups: [], categories: [], projectSchema: schemaIri('project'), tools: [], schemaTemplates: [],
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
    fs.writeFileSync(path.join(here, 'VM0010.policy'), buffer);
    console.log(`VM0010.policy: ${buffer.length} bytes, ${files.size} entries`);
}
