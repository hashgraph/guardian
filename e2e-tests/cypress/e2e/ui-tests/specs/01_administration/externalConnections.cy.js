import { HomePage } from '../../pages/homePage';
import { ExternalConnectionsPage } from '../../pages/externalConnectionsPage';
import { randomInt } from '../../../../support/random';

const homepage = new HomePage();
const connections = new ExternalConnectionsPage();

context('External connections page', { tags: ['ui', 'ui-all', 'all'] }, () => {
    const SRUsername = Cypress.expose('SRUser');
    const stubKey = Cypress.expose('registryStubKey');
    const stubUrl = `http://127.0.0.1:${Cypress.expose('registryStubPort')}`;
    const name = `ui-conn-${randomInt(1000000)}`;

    beforeEach(() => {
        cy.viewport(1920, 1080);
        homepage.visit();
        homepage.login(SRUsername);
        connections.open();
    });

    // a failed run may leave the connection behind: remove it before and after
    const cleanUp = () => {
        connections.open();
        cy.get('body').then(($body) => {
            if ($body.text().includes(name)) {
                connections.deleteConnection(name);
            }
        });
    };

    after(cleanUp);

    it('creates a connection, tests it, replaces the key and deletes it', () => {
        connections.startNewConnection();
        connections.fillDetails({ title: 'UI registry', name, baseUrl: stubUrl });
        connections.fillKey(stubKey);
        connections.verifyRequestPreview('x-api-key: ••••');
        connections.clickCreateOrSave('Create');
        connections.verifyRowExists(name, 'Set');

        cy.contains('tr.guardian-grid-row', name).click();
        connections.verifyKeyIsHidden();
        connections.sendTest('/projects?pageSize=1');
        connections.verifyTestResult('200');

        connections.replaceKey('wrong-key');
        connections.clickCreateOrSave('Save');
        connections.verifyRowExists(name, 'Set');
        cy.contains('tr.guardian-grid-row', name).click();
        connections.sendTest('/projects?pageSize=1');
        connections.verifyTestResult('401');
        connections.clickOnText('Cancel');

        connections.deleteConnection(name);
        connections.verifyRowMissing(name);
    });
});
