// The "Docs 3.8 demo" policy of the documentation screenshots (fixture docs/docs-demo.policy): a monitoring report
// whose chain runs a Custom Logic and a Math Block, a verification with a preset, schemas with the 3.8 field
// features, a formula document and API documentation entries. Each spec folder imports its own copy and deletes it.
// scripts/docs-demo-policy.mjs regenerates the fixture; scripts/docs-demo-cleanup.mjs removes the copies a failed run leaves.
import API from './ApiUrls';
import { METHOD, STATUS_CODE } from './api/api-const';
import { getAccessToken } from './authorization';
import { namePattern, parseImportResponse } from './cdmTools';
import { deleteDryRunPolicy } from './CustomHelpers/policyTests';
import { TIMEOUTS } from './CustomHelpers/timeouts';
import { randomInt } from './random';

export const DOCS_DEMO = {
    fixture: 'docs/docs-demo.policy',
    exportedName: 'Docs 3.8 demo',
    roles: { proponent: 'Project Proponent', verifier: 'VVB' },
    formulaName: 'Emission reductions',
};

// A report that the whole chain accepts: the Custom Logic derives the calculation, the Math Block the estimate.
export const DEMO_REPORT = {
    details: { project_name: 'Riverside Reforestation', methodology: 'VM0042 v2.1', project_type: 'Reforestation', developer: { organization: 'Green Valley Ltd', email: 'info@greenvalley.example' } },
    sites: [{ site_name: 'North ridge', area_ha: 120 }],
    emissions: { baseline_emissions: 1200, project_emissions: 200, leakage_rate: 5, net_reductions: 1000, fuel_table: '' },
    notes: 'Second monitoring period.',
};

const policyUrl = (policyId, path = '') => `${API.ApiServer}${API.Policies}${policyId}${path}`;

const request = (authorization, method, url, body) => cy.request({ method, url, body, headers: { authorization }, timeout: TIMEOUTS.longOperation });

// Imports a copy of the demo policy, names it `<exported name> <random>`, starts Dry Run and puts its formula in
// Dry Run, so formulas show in forms and documents. Yields { authorization, policyId, name }.
export function setUpDocsDemoPolicy(username) {
    const name = `${DOCS_DEMO.exportedName} ${randomInt(1000000)}`;
    return getAccessToken(username).then((authorization) => {
        let knownIds;
        let policyId;
        return request(authorization, METHOD.GET, `${API.ApiServer}${API.Policies}`)
            .then(({ body }) => { knownIds = new Set(body.map((policy) => policy.id)); })
            .then(() => cy.importPolicyFile(authorization, DOCS_DEMO.fixture))
            .then((response) => {
                // a name already in use gets a _N suffix
                const imported = parseImportResponse(response).filter((policy) => !knownIds.has(policy.id) && namePattern(DOCS_DEMO.exportedName).test(policy.name));
                expect(imported, 'the imported demo policy').to.have.length(1);
                policyId = imported[0].id;
                return request(authorization, METHOD.GET, policyUrl(policyId));
            })
            .then(({ body }) => request(authorization, METHOD.PUT, policyUrl(policyId), { ...body, name }))
            .then(() => request(authorization, METHOD.PUT, policyUrl(policyId, `/${API.DryRun}`)))
            .then(({ body }) => {
                expect(body.errors?.errors, 'dry-run validation errors').to.deep.equal([]);
                return request(authorization, METHOD.GET, `${API.ApiServer}${API.Formulas}?policyId=${policyId}`);
            })
            .then(({ body }) => {
                const formula = body.find((item) => item.name === DOCS_DEMO.formulaName);
                expect(formula, `formula "${DOCS_DEMO.formulaName}" imported with the policy`).to.exist;
                return request(authorization, METHOD.PUT, `${API.ApiServer}${API.Formulas}${formula.id}/dry-run`);
            })
            .then(() => ({ authorization, policyId, name }));
    });
}

// Deletes the copy and its formulas, which the policy deletion leaves behind.
export function tearDownDocsDemoPolicy({ authorization, policyId }) {
    return request(authorization, METHOD.GET, `${API.ApiServer}${API.Formulas}?policyId=${policyId}`)
        .then(({ body }) => body.forEach((formula) => request(authorization, METHOD.DELETE, `${API.ApiServer}${API.Formulas}${formula.id}`)))
        .then(() => deleteDryRunPolicy(authorization, policyId));
}

// Creates a virtual user, makes it the active one of the registry and gives it `role`. The policy viewer of the
// registry shows the policy as this user after the next page load. Yields the user's DID.
export function addVirtualUser({ authorization, policyId }, role) {
    let did;
    return request(authorization, METHOD.POST, policyUrl(policyId, `/${API.DryRunUser}`), {})
        .then(({ body }) => {
            did = body[body.length - 1].did;
            return switchVirtualUser({ authorization, policyId }, did);
        })
        .then(() => request(authorization, METHOD.POST, API.BlockByTag(policyId, 'choose_role'), { role }))
        .then(() => did);
}

export function switchVirtualUser({ authorization, policyId }, did) {
    return request(authorization, METHOD.POST, policyUrl(policyId, `/${API.DryRunLogin}`), { did });
}

// Submits a monitoring report as the active virtual user, through the API.
export function submitDemoReport({ authorization, policyId }, report = DEMO_REPORT) {
    return request(authorization, METHOD.POST, API.BlockByTag(policyId, 'submit_report'), { document: report, ref: null })
        .its('status').should('equal', STATUS_CODE.OK);
}
