// Documentation screenshots of savepoints in the Dry Run policy viewer: the flag button, the Add dialog, the restore dialog.
import { HomePage } from '../../ui-tests/pages/homePage';
import { DOCS_DEMO, addVirtualUser, setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, hideCopySuffix, useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const toolbar = '.policy-viewer-toolbar';
const flagButton = `${toolbar} .savepoint-btn`;
const maskName = { [`${toolbar} .policy-identity-name`]: hideCopySuffix };

const addSavepoint = (name) => {
    cy.get(flagButton).click();
    cy.get('.p-dialog input').first().type(name);
    cy.contains('.p-dialog button', 'Add').click();
    cy.get('.p-dialog').should('not.exist');
};

describe('Docs: savepoints', () => {
    let demo;

    before(() => {
        setUpDocsDemoPolicy(registry).then((policy) => { demo = policy; });
        cy.then(() => addVirtualUser(demo, DOCS_DEMO.roles.proponent));
    });

    after(() => {
        if (demo) {
            tearDownDocsDemoPolicy(demo);
        }
    });

    beforeEach(() => {
        useDocsLook(registry);
        cy.env(['Password']).then(({ Password }) => new HomePage().login(registry, Password));
        cy.then(() => cy.visit(`/policy-viewer/${demo.policyId}`));
        cy.contains('button', 'New report', { timeout: TIMEOUTS.backend }).should('be.visible');
    });

    it('shows the Add savepoint dialog', () => {
        cy.get(flagButton).click();
        cy.get('.p-dialog input').first().type('Before the first report');
        captureDoc('dry-run-add-savepoint', { target: '.p-dialog' });
    });

    // Before the savepoints exist: once the policy has some, the viewer opens Restore Savepoint each time it loads.
    it('shows the flag button in the top bar', () => {
        cy.get(flagButton).should('be.visible');
        captureDoc('dry-run-savepoint-button', { fullPage: true, highlight: flagButton, step: null, replaceText: maskName });
    });

    it('shows the savepoints dialog', () => {
        addSavepoint('Before the first report');
        addSavepoint('Report submitted');
        cy.get(`${flagButton} .savepoint-count`).should('contain.text', '2/5');
        cy.get(`${flagButton} .expand-group`).click();
        cy.contains('.p-dialog', 'Report submitted').should('be.visible');
        captureDoc('dry-run-savepoints-dialog', { target: '.p-dialog', replaceText: { '.p-dialog .col.date': (text) => (/\d/.test(text) ? '01 Dec, 09:00' : text) } });
    });
});
