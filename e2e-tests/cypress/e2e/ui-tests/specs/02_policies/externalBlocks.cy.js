import { randomInt } from '../../../../support/random';
import { METHOD, STATUS_CODE } from '../../../../support/api/api-const';
import API from '../../../../support/ApiUrls';
import * as Authorization from '../../../../support/authorization';
import * as Checks from '../../../../support/checkingMethods';
import { deleteDryRunPolicy } from '../../../../support/CustomHelpers/policyTests';
import { TIMEOUTS } from '../../../../support/CustomHelpers/timeouts';
import { HomePage } from '../../pages/homePage';
import { ExternalBlocksPage } from '../../pages/externalBlocksPage';

const homePage = new HomePage();
const blocks = new ExternalBlocksPage();

// The External table block and the External lookup addon of a request block, in a dry run, against the
// registry stub. The policy, its schema and its connection are created by the API and removed afterwards;
// the only leftover is the connection's secret entry, which the product overwrites on delete and cannot remove.
context('Policy external blocks', { tags: ['ui', 'ui-all', 'all'] }, () => {
    const SRUsername = Cypress.expose('SRUser');
    const stubKey = Cypress.expose('registryStubKey');
    const stubUrl = `http://127.0.0.1:${Cypress.expose('registryStubPort')}`;
    const run = randomInt(1000000000);
    const policyName = `externalBlocks${run}`;
    const connectionName = `ui-blocks-conn-${run}`;
    const connectionsUrl = `${API.ApiServer}${API.SettingsConnections}`;
    const sourceName = 'Project Hub';
    const recordName = 'project';
    const dataSourceId = crypto.randomUUID();
    const schemaUuid = crypto.randomUUID();

    let policyId;

    const stringField = (name) => ({
        title: name,
        description: name,
        type: 'string',
        readOnly: false,
        $comment: JSON.stringify({ term: name, '@id': 'https://www.schema.org/text' }),
    });

    const schemaDocument = () => ({
        $id: `#${schemaUuid}`,
        $comment: `{ "@id": "schema:${schemaUuid}#${schemaUuid}", "term": "${schemaUuid}" }`,
        title: `externalBlocks${run}`,
        type: 'object',
        properties: {
            '@context': { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], readOnly: true },
            type: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], readOnly: true },
            id: { type: 'string', readOnly: true },
            policyId: { ...stringField('policyId'), readOnly: true },
            verraId: stringField('verraId'),
            projectName: stringField('projectName'),
            notes: stringField('notes'),
        },
        required: ['@context', 'type', 'policyId'],
        additionalProperties: false,
        $defs: {},
    });

    const dataSource = () => ({
        id: dataSourceId,
        name: 'Projects',
        schemaVersion: 1,
        connection: connectionName,
        method: 'GET',
        path: '/projects',
        parameters: [{ name: 'search', label: 'Search', in: 'query', mode: 'filter', type: 'text' }],
        paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
        response: { format: 'json', itemsPath: 'items', totalPath: 'total' },
        fields: [{ path: 'projectId', label: 'Project ID' }, { path: 'projectName', label: 'Project name' }],
    });

    const common = (tag) => ({ id: crypto.randomUUID(), tag, permissions: ['ANY_ROLE'], defaultActive: true, onErrorAction: 'no-action' });

    const policyConfig = (schemaIri) => ({
        ...common('root'),
        blockType: 'interfaceContainerBlock',
        uiMetaData: { type: 'blank' },
        externalDataSources: [dataSource()],
        children: [
            {
                ...common('projects_table'),
                blockType: 'externalTableBlock',
                dataSource: dataSourceId,
                parameters: { search: { source: 'filter' } },
                columns: ['projectId', 'projectName'],
                pageSize: 5,
                showRefresh: true,
            },
            {
                ...common('request'),
                blockType: 'requestVcDocumentBlock',
                uiMetaData: { type: 'dialog', content: 'New project', dialogContent: 'New project' },
                schema: schemaIri,
                idType: 'UUID',
                presetFields: [],
                children: [{
                    ...common('project_lookup'),
                    blockType: 'externalLookupAddon',
                    dataSource: dataSourceId,
                    parameters: { search: { source: 'filter' } },
                    mapping: [{ field: 'verraId', source: 'projectId' }, { field: 'projectName', source: 'projectName' }],
                    sourceName,
                    recordName,
                    columns: ['projectId', 'projectName'],
                    allowNew: true,
                }],
            },
        ],
    });

    before('Create the connection, the policy and its schema, and start the dry run', () => {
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
            cy.request({
                method: METHOD.POST,
                url: API.ApiServer + API.Policies,
                headers: { authorization },
                body: { name: policyName, policyTag: policyName },
                timeout: TIMEOUTS.backend,
            }).then((response) => {
                const policy = response.body.find((item) => item.name === policyName);
                policyId = policy.id;
                return cy.request({
                    method: METHOD.POST,
                    url: API.ApiServer + API.Schemas + policy.topicId,
                    headers: { authorization },
                    body: {
                        uuid: schemaUuid,
                        name: `externalBlocks${run}`,
                        entity: 'VC',
                        status: 'DRAFT',
                        readonly: false,
                        document: schemaDocument(),
                        topicId: policy.topicId,
                        active: false,
                        system: false,
                        category: 'POLICY',
                    },
                    timeout: TIMEOUTS.backend,
                }).then(() => cy.request({
                    method: METHOD.GET,
                    url: API.ApiServer + API.Schemas + policy.topicId,
                    headers: { authorization },
                })).then((schemas) => {
                    const schema = schemas.body.find((item) => item.uuid === schemaUuid);
                    expect(schema, 'schema of the policy').to.not.be.undefined;
                    return cy.request({ method: METHOD.GET, url: API.ApiServer + API.Policies + policyId, headers: { authorization } })
                        .then((saved) => cy.request({
                            method: METHOD.PUT,
                            url: API.ApiServer + API.Policies + policyId,
                            headers: { authorization },
                            body: { ...saved.body, config: policyConfig(schema.iri) },
                            timeout: TIMEOUTS.backend,
                        }));
                });
            }).then((response) => {
                expect(response.status, 'policy configuration').to.eq(STATUS_CODE.OK);
                return cy.request({
                    method: METHOD.PUT,
                    url: `${API.ApiServer}${API.Policies}${policyId}/${API.DryRun}`,
                    headers: { authorization },
                    body: {},
                    timeout: TIMEOUTS.longOperation,
                });
            }).then((response) => {
                expect(response.status, 'dry run').to.eq(STATUS_CODE.OK);
                expect(response.body.isValid, JSON.stringify(response.body.errors)).to.eq(true);
                return Checks.waitForBlockAvailable(API.BlockByTag(policyId, 'projects_table'), authorization);
            });
        });
    });

    after('Delete the policy and the connection', () => {
        Authorization.getAccessToken(SRUsername).then((authorization) => {
            if (policyId) {
                deleteDryRunPolicy(authorization, policyId);
            }
            cy.request({ method: METHOD.DELETE, url: `${connectionsUrl}/${connectionName}`, headers: { authorization }, failOnStatusCode: false });
        });
    });

    beforeEach(() => {
        cy.viewport(1920, 1080);
        homePage.visit();
        homePage.login(SRUsername);
        blocks.visitPolicy(policyId);
    });

    it('shows the records of the registry in a table and narrows them with the filter', () => {
        blocks.verifyTableRows(5);
        blocks.searchTable('1000');
        blocks.verifyTableHasText('1000');
        blocks.verifyTableAbsent('1001');
    });

    it('fills the request form from a record, keeps the copied fields read-only and clears them on a new record', () => {
        blocks.openRequestForm('New project');
        blocks.verifyLookupFirstStep(sourceName, recordName);

        blocks.chooseExisting(sourceName, recordName);
        blocks.searchRecords('1000');
        blocks.useRecord('1000');

        blocks.verifyBanner([`Filled from ${sourceName}`, '1000']);
        blocks.verifyFieldLocked('verraId', '1000');
        blocks.verifyFieldEditable('notes');

        // Changing the record returns to the search, the choice is one step back
        blocks.changeRecord(recordName);
        blocks.backToChoice();
        blocks.chooseNew(recordName);
        blocks.verifyNoBanner();
        blocks.verifyFieldValue('verraId', '');
        blocks.verifyFieldEditable('verraId');
    });
});
