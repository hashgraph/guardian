import { METHOD, STATUS_CODE } from '../../../support/api/api-const';
import API from '../../../support/ApiUrls';
import * as Authorization from '../../../support/authorization';
import { createDraftPolicy, deleteDraftPolicy } from '../../../support/api/policies';
import { randomInt } from '../../../support/random';

context('External data sources: Try it', { tags: ['externalDataSources', 'thirdPool', 'api-all', 'all', 'all-no-mgs'] }, () => {
    const SRUsername = Cypress.expose('SRUser');
    const UserUsername = Cypress.expose('User');
    const stubUrl = `http://127.0.0.1:${Cypress.expose('registryStubPort')}`;
    const stubKey = Cypress.expose('registryStubKey');
    const suffix = randomInt(1000000);
    const connectionName = `e2e-ds-conn-${suffix}`;
    const connectionsUrl = `${API.ApiServer}${API.SettingsConnections}`;

    let authorization;
    let userAuthorization;
    let policyId;

    const connection = (key = stubKey) => ({
        name: connectionName,
        title: 'E2E registry',
        baseUrl: stubUrl,
        auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] },
        timeoutMs: 5000,
        key,
    });

    const dataSource = (over = {}) => ({
        id: `ds-${suffix}`,
        name: 'Projects',
        schemaVersion: 1,
        connection: connectionName,
        method: 'GET',
        path: '/projects',
        parameters: [
            { name: 'program', label: 'Program', in: 'query', mode: 'fixed', value: 'VCS' },
            { name: 'search', label: 'Search', in: 'query', mode: 'filter', type: 'text' },
        ],
        paging: { type: 'page', pageParam: 'page', sizeParam: 'pageSize', firstPage: 1, maxPageSize: 100 },
        response: { format: 'json', itemsPath: 'items', totalPath: 'total' },
        fields: [{ path: 'projectId', label: 'Project ID' }],
        ...over,
    });

    const tryIt = (body, auth = authorization, failOnStatusCode = true, id = policyId) =>
        cy.request({
            method: METHOD.POST,
            url: `${API.ApiServer}${API.Policies}${id}/data-sources/try`,
            headers: { authorization: auth },
            body,
            failOnStatusCode,
        });

    before(() => {
        Authorization.getAccessToken(SRUsername).then((token) => {
            authorization = token;
            cy.request({ method: METHOD.POST, url: connectionsUrl, headers: { authorization }, body: connection() });
            createDraftPolicy(authorization, `ExtDs_${suffix}`).then((id) => {
                policyId = id;
            });
        });
        Authorization.getAccessToken(UserUsername).then((token) => {
            userAuthorization = token;
        });
    });

    // The only leftover is the secret entry, which the product overwrites on delete and cannot remove.
    after(() => {
        cy.request(METHOD.POST, `${stubUrl}/__admin/reset`);
        cy.request({ method: METHOD.DELETE, url: `${connectionsUrl}/${connectionName}`, headers: { authorization }, failOnStatusCode: false });
        if (policyId) {
            deleteDraftPolicy(authorization, policyId);
        }
    });

    it('sends the request with the fixed values and the filters, and returns the answer', () => {
        tryIt({ dataSource: dataSource(), filters: { search: 'forest' }, page: 1, pageSize: 5 }).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.OK);
            expect(response.body.status).to.eq(200);
            expect(response.body.descriptor.path).to.eq('/projects');
            expect(response.body.descriptor.query).to.deep.include({ program: 'VCS', search: 'forest', page: '1', pageSize: '5' });
            expect(JSON.parse(response.body.raw).items).to.be.an('array');
            expect(JSON.stringify(response.body)).not.to.contain(stubKey);
        });
        cy.request(`${stubUrl}/__admin/last-request`).then((response) => {
            expect(response.body.lastRequest.query).to.deep.include({ program: 'VCS', search: 'forest' });
            expect(response.body.lastRequest.headers['x-api-key']).to.eq(stubKey);
        });
    });

    it('is not cached: the same request reaches the registry every time', () => {
        // the stub forgets the last request on reset, so seeing one again means a new request was sent
        for (let attempt = 0; attempt < 2; attempt++) {
            cy.request(METHOD.POST, `${stubUrl}/__admin/reset`);
            tryIt({ dataSource: dataSource(), filters: { search: 'abc' } });
            cy.request(`${stubUrl}/__admin/last-request`).then((response) => {
                expect(response.body.lastRequest.query).to.deep.include({ search: 'abc' });
            });
        }
    });

    it('rejects a filter the data source does not declare', () => {
        tryIt({ dataSource: dataSource(), filters: { program: 'VM0047' } }).then((response) => {
            expect(response.body.error.code).to.eq('invalid-request');
        });
    });

    it('shows a connection that does not exist', () => {
        tryIt({ dataSource: dataSource({ connection: `${connectionName}-none` }) }).then((response) => {
            expect(response.body.error.code).to.eq('connection-missing');
        });
    });

    it('shows 401 after the key is replaced with a wrong one, and 200 again with the right one', () => {
        cy.request({ method: METHOD.PUT, url: `${connectionsUrl}/${connectionName}`, headers: { authorization }, body: connection('wrong-key') });
        tryIt({ dataSource: dataSource() }).then((response) => {
            expect(response.body.status).to.eq(401);
        });
        cy.request({ method: METHOD.PUT, url: `${connectionsUrl}/${connectionName}`, headers: { authorization }, body: connection() });
        tryIt({ dataSource: dataSource() }).then((response) => {
            expect(response.body.status).to.eq(200);
        });
    });

    it('shows 429 and 5xx answers', () => {
        cy.request(METHOD.POST, `${stubUrl}/__admin/mode`, { mode: '429' });
        tryIt({ dataSource: dataSource() }).then((response) => {
            expect(response.body.status).to.eq(429);
        });
        cy.request(METHOD.POST, `${stubUrl}/__admin/mode`, { mode: '500' });
        tryIt({ dataSource: dataSource() }).then((response) => {
            expect(response.body.status).to.eq(500);
        });
        cy.request(METHOD.POST, `${stubUrl}/__admin/reset`);
    });

    it('refuses a user without the permission to update policies', () => {
        tryIt({ dataSource: dataSource() }, userAuthorization, false).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.FORBIDDEN);
        });
    });

    it('requires authorization and a data source', () => {
        tryIt({ dataSource: dataSource() }, '', false).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.UNAUTHORIZED);
        });
        tryIt({}, authorization, false).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.UNPROCESSABLE);
        });
    });
});
