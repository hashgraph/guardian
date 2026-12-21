import { METHOD, STATUS_CODE } from '../../../support/api/api-const';
import API from '../../../support/ApiUrls';
import * as Authorization from '../../../support/authorization';
import { randomInt } from '../../../support/random';

context('External connections', { tags: ['externalConnections', 'thirdPool', 'api-all', 'all', 'all-no-mgs'] }, () => {
    const SRUsername = Cypress.expose('SRUser');
    const UserUsername = Cypress.expose('User');
    const stubPort = Cypress.expose('registryStubPort');
    const stubKey = Cypress.expose('registryStubKey');
    const stubUrl = `http://127.0.0.1:${stubPort}`;
    const name = `e2e-conn-${randomInt(1000000)}`;
    const url = `${API.ApiServer}${API.SettingsConnections}`;

    let authorization;
    let userAuthorization;

    const request = (method, path, body, auth = authorization, failOnStatusCode = true) =>
        cy.request({
            method,
            url: path ? `${url}/${path}` : url,
            headers: { authorization: auth },
            body,
            failOnStatusCode,
        });

    const connection = (over = {}) => ({
        name,
        title: 'E2E registry',
        baseUrl: stubUrl,
        auth: { type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] },
        timeoutMs: 5000,
        key: stubKey,
        ...over,
    });

    before(() => {
        Authorization.getAccessToken(SRUsername).then((token) => {
            authorization = token;
        });
        Authorization.getAccessToken(UserUsername).then((token) => {
            userAuthorization = token;
        });
    });

    // The only leftover is the secret entry, which the product overwrites on delete and cannot remove.
    after(() => {
        request(METHOD.DELETE, name, undefined, authorization, false);
    });

    it('creates a connection, lists it as "key set" and never returns the key', () => {
        request(METHOD.POST, '', connection()).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.SUCCESS);
            expect(response.body.name).to.eq(name);
            expect(response.body.keySet).to.eq(true);
            expect(JSON.stringify(response.body)).not.to.contain(stubKey);
        });
        request(METHOD.GET, '').then((response) => {
            expect(response.status).to.eq(STATUS_CODE.OK);
            const item = response.body.find((c) => c.name === name);
            expect(item).to.exist;
            expect(item.keySet).to.eq(true);
            expect(item.usedBy).to.be.an('array');
            expect(JSON.stringify(response.body)).not.to.contain(stubKey);
        });
        request(METHOD.GET, name).then((response) => {
            expect(response.body.name).to.eq(name);
            expect(JSON.stringify(response.body)).not.to.contain(stubKey);
        });
    });

    it('rejects a duplicate name and an invalid connection', () => {
        request(METHOD.POST, '', connection(), authorization, false).then((response) => {
            expect(response.status).to.be.oneOf([STATUS_CODE.UNPROCESSABLE, STATUS_CODE.ERROR]);
        });
        request(METHOD.POST, '', connection({ name: 'Bad Name' }), authorization, false).then((response) => {
            expect(response.status).to.be.oneOf([STATUS_CODE.UNPROCESSABLE, STATUS_CODE.ERROR]);
        });
    });

    it('tests the connection with the stored key, then fails with a wrong key after a replace', () => {
        request(METHOD.POST, `${name}/test`, { path: '/projects?pageSize=1' }).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.OK);
            expect(response.body.ok).to.eq(true);
            expect(response.body.status).to.eq(200);
            expect(response.body.latencyMs).to.be.a('number');
        });
        cy.request(`${stubUrl}/__admin/last-request`).then((response) => {
            expect(response.body.lastRequest.query).to.deep.include({ pageSize: '1' });
            expect(response.body.lastRequest.headers['x-api-key']).to.eq(stubKey);
        });

        request(METHOD.PUT, name, connection({ key: 'wrong-key' })).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.OK);
            expect(JSON.stringify(response.body)).not.to.contain('wrong-key');
        });
        request(METHOD.POST, `${name}/test`, { path: '/projects?pageSize=1' }).then((response) => {
            expect(response.body.ok).to.eq(false);
            expect(response.body.status).to.eq(401);
        });

        // update without a key keeps the stored key, so the test still fails
        request(METHOD.PUT, name, connection({ title: 'E2E registry renamed', key: undefined })).then((response) => {
            expect(response.body.title).to.eq('E2E registry renamed');
            expect(response.body.keySet).to.eq(true);
        });
        request(METHOD.POST, `${name}/test`, { path: '/projects?pageSize=1' }).then((response) => {
            expect(response.body.status).to.eq(401);
        });

        request(METHOD.PUT, name, connection()).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.OK);
        });
        request(METHOD.POST, `${name}/test`, { path: '/projects?pageSize=1' }).then((response) => {
            expect(response.body.status).to.eq(200);
        });
    });

    it('reports the registry errors as failures', () => {
        cy.request(METHOD.POST, `${stubUrl}/__admin/mode`, { mode: '429' });
        request(METHOD.POST, `${name}/test`, { path: '/projects' }).then((response) => {
            expect(response.body.ok).to.eq(false);
            expect(response.body.status).to.eq(429);
        });
        cy.request(METHOD.POST, `${stubUrl}/__admin/mode`, { mode: '500' });
        request(METHOD.POST, `${name}/test`, { path: '/projects' }).then((response) => {
            expect(response.body.status).to.eq(500);
        });
        cy.request(METHOD.POST, `${stubUrl}/__admin/reset`);
    });

    it('refuses users without the connections permissions', () => {
        request(METHOD.GET, '', undefined, userAuthorization, false).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.FORBIDDEN);
        });
        request(METHOD.POST, '', connection({ name: `${name}-x` }), userAuthorization, false).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.FORBIDDEN);
        });
        request(METHOD.DELETE, name, undefined, userAuthorization, false).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.FORBIDDEN);
        });
    });

    it('requires authorization', () => {
        request(METHOD.GET, '', undefined, '', false).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.UNAUTHORIZED);
        });
    });

    it('deletes the connection and the test can no longer use it', () => {
        request(METHOD.DELETE, name).then((response) => {
            expect(response.status).to.eq(STATUS_CODE.OK);
            expect(response.body.usedBy).to.be.an('array');
        });
        request(METHOD.GET, '').then((response) => {
            expect(response.body.find((c) => c.name === name)).to.be.undefined;
        });
        request(METHOD.POST, `${name}/test`, { path: '/projects' }, authorization, false).then((response) => {
            expect(response.status).to.not.eq(STATUS_CODE.OK);
        });
    });
});
