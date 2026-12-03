// Builds the "Docs 3.8 demo" policy on a local Guardian through the REST API and exports it as the fixture of the
// documentation screenshots (cypress/fixtures/docs/docs-demo.policy). Run it again, and commit the new fixture, when
// the demo policy has to change. Needs the stack up (npm run guardian:services:up) and interfaces built
// (npm run guardian:build): the schema documents are built with the classes the schema editor uses, because the
// server stores the document it receives as it is.
// Usage: node scripts/docs-demo-policy.mjs [output.policy]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const api = process.env.GUARDIAN_API ?? 'http://127.0.0.1:3002';
export const POLICY_NAME = 'Docs 3.8 demo';
export const ROLES = { proponent: 'Project Proponent', verifier: 'VVB' };

// Loaded when the script runs, so the pure parts below can be tested without the build of interfaces.
let interfaces;

let accessToken;

async function call(method, route, body, { raw = false } = {}) {
    const response = await fetch(api + route, {
        method,
        headers: { ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
        throw new Error(`${method} ${route}: ${response.status} ${(await response.text()).slice(0, 1500)}`);
    }
    if (raw) {
        return Buffer.from(await response.arrayBuffer());
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
}

async function login() {
    const { Password } = JSON.parse(fs.readFileSync(path.join(repo, 'e2e-tests', 'cypress.env.json'), 'utf8'));
    const { refreshToken } = await call('POST', '/accounts/login', { username: 'StandardRegistry', password: Password });
    ({ accessToken } = await call('POST', '/accounts/access-token', { refreshToken }));
}

// ---- fields -------------------------------------------------------------------------------------------------

const field = (name, label, type, extra = {}) => ({
    name, title: label, description: label, type, format: undefined, pattern: undefined,
    required: false, isArray: false, isRef: false, readOnly: false, unit: undefined, unitSystem: undefined,
    property: undefined, customType: undefined, isUpdatable: false, ...extra,
});
const text = (name, label, extra) => field(name, label, 'string', extra);
const number = (name, label, extra) => field(name, label, 'number', extra);
const choice = (name, label, options, extra) => field(name, label, 'string', { enum: options, ...extra });
const file = (name, label, extra) => field(name, label, 'string', { pattern: '^ipfs://.+', customType: 'file', ...extra });
const geo = (name, label, types, extra) => field(name, label, '#GeoJSON', { isRef: true, customType: 'geo', availableOptions: types, ...extra });
const table = (name, label, columns, extra) => field(name, label, 'string', { customType: 'table', tableColumns: columns, ...extra });
const ref = (name, label, schema, extra) => field(name, label, schema.iri, { isRef: true, ...extra });

// ---- schemas ------------------------------------------------------------------------------------------------

const created = [];

// Builds the document as the schema editor does when it saves (system fields appended, then $defs), and creates it.
async function createSchema(topicId, { name, description, entity, fields, conditions = [] }) {
    const { DefaultFieldDictionary, Schema, SchemaCategory, SchemaHelper } = interfaces;
    const schema = new Schema();
    schema.name = name;
    schema.description = description;
    schema.entity = entity;
    schema.category = SchemaCategory.POLICY;
    schema.topicId = topicId;
    schema.iri = `#${schema.uuid}`;
    schema.update([...fields, ...DefaultFieldDictionary.getDefaultFields(entity)], conditions, true);
    schema.fields = fields;
    const defs = SchemaHelper.findRefs(schema, created);
    schema.document.$defs = Object.fromEntries(Object.entries(defs)
        .filter(([iri]) => iri !== schema.iri)
        .map(([iri, doc]) => { const clean = { ...doc }; delete clean.$defs; return [iri, clean]; }));
    const saved = (await call('POST', `/schemas/${topicId}`, JSON.parse(JSON.stringify(schema)))).find((item) => item.uuid === schema.uuid);
    if (!saved) {
        throw new Error(`schema ${name} was not returned after creation`);
    }
    if (saved.status === 'ERROR') {
        throw new Error(`schema ${name} was saved with errors: ${JSON.stringify(saved.errors)}`);
    }
    const stored = new Schema(saved);
    created.push(stored);
    console.log(`schema ${name}: ${stored.iri}`);
    return stored;
}

async function createSchemas(topicId) {
    const { SchemaEntity } = interfaces;
    const contact = await createSchema(topicId, {
        name: 'Project Developer', description: 'Organization that runs the project', entity: SchemaEntity.NONE,
        fields: [text('organization', 'Organization', { required: true }), text('email', 'Contact email', { format: 'email' })],
    });
    const site = await createSchema(topicId, {
        name: 'Monitoring Site', description: 'A site monitored by the project', entity: SchemaEntity.NONE,
        fields: [
            text('site_name', 'Site name', { required: true }),
            number('area_ha', 'Area (ha)'),
            geo('boundary', 'Site boundary', ['Polygon']),
        ],
    });
    const details = await createSchema(topicId, {
        name: 'Project Details', description: 'Identification of the project', entity: SchemaEntity.NONE,
        fields: [
            text('project_name', 'Project name', { required: true, advisoryText: 'Use the name registered with the program, as it appears on the registry page.' }),
            text('methodology', 'Methodology', { default: 'VM0042 v2.1', defaultReadOnly: true }),
            choice('project_type', 'Project type', ['Reforestation', 'Improved forest management'], { required: true }),
            ref('developer', 'Project developer', contact),
        ],
    });
    const emissions = await createSchema(topicId, {
        name: 'Emissions', description: 'Emissions of the reporting period', entity: SchemaEntity.NONE,
        fields: [
            number('baseline_emissions', 'Baseline emissions (tCO2e)', { required: true }),
            number('project_emissions', 'Project emissions (tCO2e)', { required: true }),
            number('leakage_rate', 'Leakage (%)', { required: true }),
            number('net_reductions', 'Net reductions (tCO2e)', { autocalculate: true, expression: 'baseline_emissions - project_emissions' }),
            table('fuel_table', 'Fuel consumption', [{ name: 'Fuel', key: 'fuel' }, { name: 'Quantity (L)', key: 'quantity' }]),
        ],
    });
    const projectType = details.fields.find((item) => item.name === 'project_type');
    const areaField = site.fields.find((item) => item.name === 'area_ha');
    const report = await createSchema(topicId, {
        name: 'Monitoring Report', description: 'Monitoring report of a project', entity: SchemaEntity.VC,
        fields: [
            ref('details', 'Project details', details, { required: true }),
            ref('sites', 'Monitoring sites', site, { isArray: true }),
            ref('emissions', 'Emissions', emissions, { required: true }),
            file('evidence', 'Evidence file'),
            text('notes', 'Notes'),
        ],
        conditions: [{
            ifCondition: { field: projectType, fieldValue: 'Reforestation', fieldPath: ['details', 'project_type'] },
            thenFields: [],
            elseFields: [],
            thenTargets: [{ field: { ...areaField, required: true }, fieldPath: ['sites', 'area_ha'] }],
            elseTargets: [],
        }],
    });
    const calculation = await createSchema(topicId, {
        name: 'Emission Calculation', description: 'Intermediate calculation of the reductions', entity: SchemaEntity.VC,
        fields: [
            text('project_name', 'Project name'),
            number('net_reductions', 'Net reductions (tCO2e)'),
            number('leakage_deduction', 'Leakage deduction (tCO2e)'),
            number('adjusted_reductions', 'Adjusted reductions (tCO2e)'),
        ],
    });
    const estimate = await createSchema(topicId, {
        name: 'Credit Estimate', description: 'Credits the report would issue', entity: SchemaEntity.VC,
        fields: [
            text('project_name', 'Project name'),
            number('adjusted_reductions', 'Adjusted reductions (tCO2e)'),
            number('buffer_rate', 'Buffer rate'),
            number('credits', 'Estimated credits'),
        ],
    });
    const verification = await createSchema(topicId, {
        name: 'Verification Report', description: 'Opinion of the verifier', entity: SchemaEntity.VC,
        fields: [
            text('project_name', 'Project name'),
            number('verified_reductions', 'Verified reductions (tCO2e)'),
            number('site_count', 'Number of sites'),
            choice('opinion', 'Opinion', ['Positive', 'Negative'], { required: true }),
            text('comments', 'Comments'),
        ],
    });
    return { contact, site, details, emissions, report, calculation, estimate, verification };
}

// ---- blocks -------------------------------------------------------------------------------------------------

const block = (blockType, tag, permissions, options = {}, children = []) => ({
    id: randomUUID(), blockType, tag, permissions, defaultActive: false, onErrorAction: 'no-action',
    events: [], artifacts: [], children, ...options,
});
const ui = (blockType, tag, permissions, options = {}, children = []) => block(blockType, tag, permissions, { defaultActive: true, ...options }, children);

// The calculation fails on a leakage above 100%, so the same form shows a complete and an incomplete preview.
export const CALCULATION_SCRIPT = `(() => {
  const doc = Array.isArray(documents) ? documents[0] : documents;
  const subject = Array.isArray(doc.document.credentialSubject) ? doc.document.credentialSubject[0] : doc.document.credentialSubject;
  const emissions = subject.emissions || {};
  const leakageRate = Number(emissions.leakage_rate || 0);
  if (leakageRate > 100) {
    throw new Error('The leakage cannot be more than 100% of the reductions.');
  }
  const net = Number(emissions.baseline_emissions || 0) - Number(emissions.project_emissions || 0);
  const leakage = net * leakageRate / 100;
  done({
    project_name: subject.details ? subject.details.project_name : '',
    net_reductions: net,
    leakage_deduction: leakage,
    adjusted_reductions: net - leakage,
  });
})();`;

export function buildConfig(schemas) {
    const { report, calculation, estimate, verification } = schemas;
    const proponent = [ROLES.proponent];
    const verifier = [ROLES.verifier];
    // The form opens from the New report button, in the content area, and Back returns to the list. Every block
    // passes its result to the next sibling, so the chain follows the button.
    const reportChain = [
        ui('requestVcDocumentBlock', 'submit_report', proponent, {
            schema: report.iri, idType: 'UUID', presetFields: [],
            uiMetaData: { type: 'dialog', content: 'New report', buttonClass: '', dialogContent: 'Monitoring Report', title: 'Monitoring Report', description: 'Report the emissions of the period.', privateFields: [] },
        }),
        block('sendToGuardianBlock', 'save_report', proponent, { dataSource: 'database', documentType: 'vc', entityType: 'report', options: [], dataType: '' }),
        block('customLogicBlock', 'calculate_reductions', proponent, {
            expression: CALCULATION_SCRIPT, documentSigner: '', idType: 'UUID', selectedScriptLanguage: 'JAVASCRIPT', outputSchema: calculation.iri, passOriginal: false, unsigned: false,
        }),
        block('sendToGuardianBlock', 'save_calculation', proponent, { dataSource: 'database', documentType: 'vc', entityType: 'calculation', options: [], dataType: '' }),
        block('mathBlock', 'estimate_credits', proponent, {
            inputSchema: calculation.iri, outputSchema: estimate.iri, unsigned: false,
            expression: {
                variables: [{ type: 'link', name: 'a', description: 'Adjusted reductions', field: 'adjusted_reductions', schema: calculation.iri }],
                formulas: [
                    { type: 'variable', name: 'r', description: 'Buffer rate', body: '0.1', params: [], relationships: [] },
                    { type: 'variable', name: 'c', description: 'Estimated credits', body: 'a\\cdot(1-r)', params: [], relationships: ['a', 'r'] },
                ],
                outputs: [
                    { type: 'link', name: 'a', description: '', field: 'adjusted_reductions', schema: estimate.iri },
                    { type: 'link', name: 'r', description: '', field: 'buffer_rate', schema: estimate.iri },
                    { type: 'link', name: 'c', description: '', field: 'credits', schema: estimate.iri },
                ],
            },
        }),
        block('sendToGuardianBlock', 'save_estimate', proponent, { dataSource: 'database', documentType: 'vc', entityType: 'estimate', options: [], dataType: '' }),
    ];
    const myReports = ui('interfaceDocumentsSourceBlock', 'my_reports', proponent, {
        uiMetaData: {
            title: 'My reports',
            fields: [
                { title: 'Project', name: 'document.credentialSubject.0.details.project_name', type: 'text' },
                { title: 'Type', name: 'document.credentialSubject.0.details.project_type', type: 'text' },
                { title: 'Document', name: 'document', type: 'button', action: 'dialog', content: 'View', uiClass: 'link', dialogContent: 'Monitoring Report', dialogClass: '', dialogType: 'json' },
            ],
        },
    }, [
        block('documentsSourceAddon', 'my_reports_source', proponent, { dataType: 'vc-documents', schema: report.iri, onlyOwnDocuments: true, filters: [{ field: 'type', type: 'equal', value: 'report' }] }),
    ]);
    const reviewPage = ui('interfaceContainerBlock', 'review_page', verifier, { uiMetaData: { type: 'blank', title: 'Reports to verify' } }, [
        ui('interfaceDocumentsSourceBlock', 'reports_to_verify', verifier, {
            uiMetaData: {
                fields: [
                    { title: 'Project', name: 'document.credentialSubject.0.details.project_name', type: 'text' },
                    { title: 'Document', name: 'document', type: 'button', action: 'dialog', content: 'View', uiClass: 'link', dialogContent: 'Monitoring Report', dialogClass: '', dialogType: 'json' },
                    { title: 'Verification', name: '', type: 'block', bindBlock: 'verify_report', width: '150px' },
                ],
            },
        }, [
            block('documentsSourceAddon', 'reports_source', verifier, { dataType: 'vc-documents', schema: report.iri, onlyOwnDocuments: false, filters: [{ field: 'type', type: 'equal', value: 'report' }] }),
        ]),
        ui('requestVcDocumentBlock', 'verify_report', verifier, {
            schema: verification.iri, idType: 'UUID',
            uiMetaData: { type: 'dialog', content: 'Verify', dialogContent: 'Verification Report', buttonClass: 'link', privateFields: [] },
            preset: true, presetSchema: report.iri,
            presetFields: [
                { name: 'project_name', title: 'Project name', value: 'details.project_name', readonly: true },
                { name: 'verified_reductions', title: 'Verified reductions (tCO2e)', value: 'emissions.net_reductions', readonly: false },
                { name: 'site_count', title: 'Number of sites', value: 'details.project_name', readonly: false },
            ],
        }),
        block('sendToGuardianBlock', 'save_verification', verifier, { dataSource: 'database', documentType: 'vc', entityType: 'verification', options: [], dataType: '' }),
    ]);
    return ui('interfaceContainerBlock', '', ['ANY_ROLE'], { uiMetaData: { type: 'blank' } }, [
        ui('policyRolesBlock', 'choose_role', ['NO_ROLE'], { uiMetaData: { title: 'Choose a role', description: '' }, roles: [ROLES.proponent, ROLES.verifier] }),
        ui('interfaceContainerBlock', 'proponent_page', proponent, { uiMetaData: { type: 'blank' } }, [myReports, ...reportChain]),
        reviewPage,
    ]);
}

// One entry points at a block the policy does not have, for the broken-alias screenshot.
export const DOCUMENTATION_ENTRIES = [
        { name: 'Submit a monitoring report', description: 'Creates a monitoring report as the Project Proponent.', target: 'submit_report', method: 'POST', alias: 'monitoring-report', blockType: 'requestVcDocumentBlock' },
        { name: 'Reports to verify', description: 'Lists the reports waiting for verification.', target: 'reports_to_verify', method: 'GET', alias: 'reports/to-verify', blockType: 'interfaceDocumentsSourceBlock' },
        { name: 'Legacy report form', description: 'The report form of the previous version.', target: 'old_report_form', method: 'POST', alias: 'legacy-report', blockType: 'requestVcDocumentBlock' },
    ];

// ---- formulas ----------------------------------------------------------------------------------------------

export function buildFormulaConfig({ report }) {
    const reportLink = (item, extra = {}) => ({ type: 'schema', entityId: report.iri, item, ...extra });
    const reforestation = { field: 'project_type', fieldValue: 'Reforestation', fieldPath: ['details', 'project_type'] };
    const source = (equation, page) => ({ methodology: 'VM0042 v2.1', section: '8.1', equation, page });
    const items = {
        baseline: { uuid: randomUUID(), name: 'BE_y', description: 'Baseline emissions in year y', type: 'variable', links: [reportLink('emissions.baseline_emissions')], source: source('Equation 3', '41') },
        project: { uuid: randomUUID(), name: 'PE_y', description: 'Project emissions in year y', type: 'variable', links: [reportLink('emissions.project_emissions')], source: source('Equation 4', '42') },
        fuel: { uuid: randomUUID(), name: 'FC_y', description: 'Fuel consumed in year y', type: 'variable', links: [reportLink('emissions.fuel_table', { columnKey: 'quantity' })], source: source('Equation 5', '43') },
        reductions: {
            uuid: randomUUID(), name: 'ER_y', description: 'Net emission reductions in year y', type: 'formula', value: 'BE_y-PE_y',
            links: [reportLink('emissions.net_reductions'), reportLink('details.project_name', { condition: reforestation })],
            source: source('Equation 1', '38'),
        },
        constant: { uuid: randomUUID(), name: 'EF_grid', description: 'Emission factor of the grid (tCO2e/MWh)', type: 'constant', value: '0.45', source: source('Table 2', '40') },
        note: { uuid: randomUUID(), name: 'Leakage note', description: '', type: 'text', value: 'Leakage is deducted from the net reductions before the buffer is applied.', links: [reportLink('emissions.leakage_rate')] },
    };
    items.reductions.relationships = [items.baseline.uuid, items.project.uuid];
    const formulas = Object.values(items).map((item) => ({ ...item, link: item.links?.[0] }));
    return { formulas, files: [] };
}

// ---- main -------------------------------------------------------------------------------------------------

async function main() {
    interfaces = await import('../../interfaces/dist/index.js');
    const output = process.argv[2] ?? path.join(repo, 'e2e-tests', 'cypress', 'fixtures', 'docs', 'docs-demo.policy');
    await login();
    const policies = await call('POST', '/policies', { name: POLICY_NAME, policyTag: `docs_demo_${Date.now()}`, description: 'Demo policy of the documentation screenshots', topicDescription: 'Docs demo' });
    let policy = policies.find((item) => item.name === POLICY_NAME && item.status === 'DRAFT');
    policy = await call('GET', `/policies/${policy.id}`);
    console.log(`policy ${policy.id} topic ${policy.topicId}`);

    const schemas = await createSchemas(policy.topicId);
    policy.policyRoles = [ROLES.proponent, ROLES.verifier];
    policy.config = buildConfig(schemas);
    policy = await call('PUT', `/policies/${policy.id}`, policy);

    await call('PUT', `/policies/${policy.id}/documentation`, { entries: DOCUMENTATION_ENTRIES });

    const formula = await call('POST', '/formulas', { name: 'Emission reductions', description: 'Equations of the monitoring report', policyId: policy.id, config: buildFormulaConfig(schemas) });
    console.log(`formula ${formula.id}`);

    const { results } = await call('POST', '/policies/validate', policy);
    if (results.errors.length) {
        throw new Error(`The demo policy does not validate: ${JSON.stringify(results.errors)}`);
    }

    const archive = await call('GET', `/policies/${policy.id}/export/file`, undefined, { raw: true });
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, archive);
    console.log(`exported ${archive.length} bytes to ${output}`);
    console.log(JSON.stringify({ policyId: policy.id, formulaId: formula.id }));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    await main();
}
