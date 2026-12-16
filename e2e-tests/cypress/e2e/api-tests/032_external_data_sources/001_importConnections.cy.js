import { METHOD, STATUS_CODE } from '../../../support/api/api-const';
import API from '../../../support/ApiUrls';
import * as Authorization from '../../../support/authorization';
import { createDraftPolicy, deleteDraftPolicy } from '../../../support/api/policies';
import { metadataPart, parseImportResponse } from '../../../support/cdmTools';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';
import { randomInt } from '../../../support/random';

context('External data sources: import and connections', { tags: ['externalDataSources', 'thirdPool', 'api-all', 'all', 'all-no-mgs'] }, () => {
    const SRUsername = Cypress.expose('SRUser');
    const stubUrl = `http://127.0.0.1:${Cypress.expose('registryStubPort')}`;
    const stubKey = Cypress.expose('registryStubKey');
    const suffix = randomInt(1000000);
    const policyName = `ExtImport_${suffix}`;
    const original = `e2e-ds-orig-${suffix}`;
    const other = `e2e-ds-other-${suffix}`;
    const connectionsUrl = `${API.ApiServer}${API.SettingsConnections}`;
    const policiesUrl = `${API.ApiServer}${API.Policies}`;

    let authorization;
    let sourcePolicyId;
    let archive;
    const imported = [];

    const connection = (name) => ({
        name,
        title: name,
        baseUrl: stubUrl,
        auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] },
        timeoutMs: 5000,
        key: stubKey,
    });

    const request = (method, url, body, failOnStatusCode = true) =>
        cy.request({ method, url, headers: { authorization }, body, failOnStatusCode, timeout: TIMEOUTS.longOperation });

    // the import answers with the policy list, newest first: the copy is the row with the name that is not the source
    const importedCopy = (response) => {
        const rows = parseImportResponse(response);
        const row = (Array.isArray(rows) ? rows : [rows]).find((item) => item.name === policyName && item.id !== sourcePolicyId && !imported.includes(item.id));
        expect(row, 'the imported policy is in the answer').to.exist;
        imported.push(row.id);
        return row;
    };

    const importPlain = () =>
        Cypress.Blob.binaryStringToBlob(archive).then((file) => cy.request({
            method: METHOD.POST,
            url: `${API.ApiServer}${API.PolicisImportFile}`,
            body: file,
            headers: { 'content-type': 'binary/octet-stream', authorization },
            timeout: TIMEOUTS.longOperation,
        }));

    const importWithMetadata = (metadata) =>
        Cypress.Blob.binaryStringToBlob(archive).then((file) => {
            const form = new FormData();
            form.append('policyFile', file, 'policy.policy');
            form.append('metadata', metadataPart(metadata), 'metadata.json');
            return cy.request({
                method: METHOD.POST,
                url: `${API.ApiServer}${API.PolicisImportFileMetadata}`,
                body: form,
                headers: { authorization },
                timeout: TIMEOUTS.longOperation,
            });
        });

    const connectionOf = (policyId) =>
        request(METHOD.GET, `${policiesUrl}${policyId}`).then((response) => response.body.config.externalDataSources.map((ds) => ds.connection));

    before(() => {
        Authorization.getAccessToken(SRUsername).then((token) => {
            authorization = token;
            request(METHOD.POST, connectionsUrl, connection(original));
            request(METHOD.POST, connectionsUrl, connection(other));
            createDraftPolicy(authorization, policyName).then((id) => {
                sourcePolicyId = id;
                request(METHOD.GET, `${policiesUrl}${id}`).then((response) => {
                    const policy = response.body;
                    policy.config.externalDataSources = [{
                        id: `ds-${suffix}`,
                        name: 'Projects',
                        schemaVersion: 1,
                        connection: original,
                        method: 'GET',
                        path: '/projects',
                        parameters: [],
                        paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
                        response: { format: 'json', itemsPath: 'items', totalPath: 'total' },
                        fields: [{ path: 'projectId', label: 'Project ID' }],
                    }];
                    request(METHOD.PUT, `${policiesUrl}${id}`, policy);
                });
                cy.request({
                    url: `${policiesUrl}${id}/${API.ExportFile}`,
                    headers: { authorization },
                    encoding: 'binary',
                    timeout: TIMEOUTS.longOperation,
                }).then((response) => {
                    archive = response.body;
                });
            });
        });
    });

    // The only leftover is the secret entry of each connection, which the product overwrites on delete and cannot remove.
    after(() => {
        for (const id of imported) {
            deleteDraftPolicy(authorization, id);
        }
        if (sourcePolicyId) {
            deleteDraftPolicy(authorization, sourcePolicyId);
        }
        for (const name of [original, other]) {
            request(METHOD.DELETE, `${connectionsUrl}/${name}`, undefined, false);
        }
    });

    it('lists the connection of the policy as found when it exists here', () => {
        Cypress.Blob.binaryStringToBlob(archive).then((file) => cy.request({
            method: METHOD.POST,
            url: `${API.ApiServer}policies/import/file/preview`,
            body: file,
            headers: { 'content-type': 'binary/octet-stream', authorization },
            timeout: TIMEOUTS.longOperation,
        })).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.OK);
            expect(response.body.connections).to.deep.eq([{ name: original, dataSources: 1, blocks: 0, exists: true }]);
        });
    });

    it('imports a policy whose connection is missing here: unbound, and validation warns, not fails', () => {
        request(METHOD.DELETE, `${connectionsUrl}/${original}`);
        importPlain().then((response) => {
            expect(response.status).to.eq(STATUS_CODE.SUCCESS);
            const copy = importedCopy(response);
            connectionOf(copy.id).then((names) => expect(names).to.deep.eq([original]));
            request(METHOD.GET, `${policiesUrl}${copy.id}`).then((policyResponse) => {
                request(METHOD.POST, `${policiesUrl}validate`, policyResponse.body).then((validation) => {
                    expect(validation.body.results.errors, 'no error for a missing connection').to.deep.eq([]);
                    expect(validation.body.results.warnings.join(' ')).to.contain(original);
                });
            });
        });
    });

    it('shows the connection as missing in the preview', () => {
        Cypress.Blob.binaryStringToBlob(archive).then((file) => cy.request({
            method: METHOD.POST,
            url: `${API.ApiServer}policies/import/file/preview`,
            body: file,
            headers: { 'content-type': 'binary/octet-stream', authorization },
            timeout: TIMEOUTS.longOperation,
        })).then((response) => {
            expect(response.body.connections[0]).to.deep.include({ name: original, exists: false });
        });
    });

    it('binds the data source to the connection the user chose on import', () => {
        importWithMetadata({ connections: { [original]: other } }).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.SUCCESS);
            const copy = importedCopy(response);
            connectionOf(copy.id).then((names) => expect(names).to.deep.eq([other]));
        });
    });

    it('does not bind to a connection that does not exist', () => {
        importWithMetadata({ connections: { [original]: `ghost-${suffix}` } }).then((response) => {
            const copy = importedCopy(response);
            connectionOf(copy.id).then((names) => expect(names).to.deep.eq([original]));
        });
    });
});
