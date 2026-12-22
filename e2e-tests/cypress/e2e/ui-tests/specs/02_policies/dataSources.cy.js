import { randomInt } from '../../../../support/random';
import { METHOD } from '../../../../support/api/api-const';
import API from '../../../../support/ApiUrls';
import * as Authorization from '../../../../support/authorization';
import { HomePage } from '../../pages/homePage';
import { PoliciesPage } from '../../pages/policiesPage';
import { DataSourcesPage } from '../../pages/dataSourcesPage';

const homePage = new HomePage();
const policiesPage = new PoliciesPage();
const dataSources = new DataSourcesPage();

context('Policy data sources', { tags: ['ui', 'ui-all', 'all'] }, () => {
    const SRUsername = Cypress.expose('SRUser');
    const stubKey = Cypress.expose('registryStubKey');
    const stubUrl = `http://127.0.0.1:${Cypress.expose('registryStubPort')}`;
    const suffix = randomInt(1000000000);
    const policyName = `${suffix}dsPolicy`;
    const connectionName = `ui-ds-conn-${suffix}`;
    const sourceName = `Projects ${suffix}`;
    const connectionsUrl = `${API.ApiServer}${API.SettingsConnections}`;

    before(() => {
        Authorization.getAccessToken(SRUsername).then((authorization) => {
            cy.request({
                method: METHOD.POST,
                url: connectionsUrl,
                headers: { authorization },
                body: {
                    name: connectionName,
                    title: 'UI registry',
                    baseUrl: stubUrl,
                    auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] },
                    timeoutMs: 5000,
                    key: stubKey,
                },
            });
        });
    });

    // The only leftover is the secret entry, which the product overwrites on delete and cannot remove.
    after(() => {
        Authorization.getAccessToken(SRUsername).then((authorization) => {
            cy.request({ method: METHOD.DELETE, url: `${connectionsUrl}/${connectionName}`, headers: { authorization }, failOnStatusCode: false });
        });
    });

    beforeEach(() => {
        cy.viewport(1920, 1080);
        homePage.visit();
        homePage.login(SRUsername);
        policiesPage.openPoliciesTab();
    });

    it('adds a data source, tries it against the registry, picks paths from the response and saves it', () => {
        policiesPage.createPolicy();
        policiesPage.fillNewPolicyForm(policyName);
        policiesPage.backToPoliciesList();
        policiesPage.openEditingPolicy(policyName);
        policiesPage.openSettingsDrawer();

        dataSources.openSection();
        dataSources.startNewDataSource();
        dataSources.fillGeneral({ name: sourceName, connection: connectionName, path: '/projects' });
        dataSources.addFilter('status', 'Status');
        dataSources.makeLastParameterAList();
        dataSources.addFilter('search', 'Search');

        dataSources.sendRequest();
        dataSources.verifyResponseStatus(200);
        dataSources.verifyRequestLine('GET /projects?');

        dataSources.pickKey('items');
        dataSources.verifyItemsPath('items');
        dataSources.pickKey('projectId');
        dataSources.verifyFieldExists('projectId');
        dataSources.pickKey('total');
        dataSources.verifyTotalPath('total');

        // the list editor of the status filter is still open: take its values from the response
        dataSources.takeValuesFromResponse();
        dataSources.verifyOptionsCountAbove(0);

        dataSources.save();
        dataSources.verifyGroup(sourceName, [connectionName, 'GET /projects', 'Connected', '1 field: projectId']);
        dataSources.exportDataSource(sourceName);
        dataSources.deleteDataSource(sourceName);
        policiesPage.closeSettingsDrawer();
    });

    after(() => {
        policiesPage.backToPoliciesList();
        policiesPage.deletePolicy(policyName);
    });
});
