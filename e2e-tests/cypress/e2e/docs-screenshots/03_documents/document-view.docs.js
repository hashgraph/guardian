// Documentation screenshots of the document view: the Overview, the document details, the toggles and a list of records.
import { HomePage } from '../../ui-tests/pages/homePage';
import { DOCS_DEMO, addVirtualUser, setUpDocsDemoPolicy, submitDemoReport, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, documentDetailsMasks, hideCopySuffix, useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const view = 'vc-fullscreen-dialog';
// the header names the policy copy, which has a random suffix
const headerMask = { [`${view} .header-eyebrow`]: hideCopySuffix };

const openReport = (demo) => {
    cy.visit(`/policy-viewer/${demo.policyId}`);
    cy.contains('td', 'Riverside Reforestation', { timeout: TIMEOUTS.backend }).closest('tr').contains('View').click();
    cy.get(`${view} .sf-rail`, { timeout: TIMEOUTS.backend }).should('be.visible');
};

const openSection = (title) => {
    cy.contains(`${view} .sf-ri`, title).click();
};

describe('Docs: document view', () => {
    let demo;

    before(() => {
        setUpDocsDemoPolicy(registry).then((policy) => { demo = policy; });
        cy.then(() => addVirtualUser(demo, DOCS_DEMO.roles.proponent));
        cy.then(() => submitDemoReport(demo));
    });

    after(() => {
        if (demo) {
            tearDownDocsDemoPolicy(demo);
        }
    });

    beforeEach(() => {
        useDocsLook(registry);
        cy.env(['Password']).then(({ Password }) => new HomePage().login(registry, Password));
        cy.then(() => openReport(demo));
    });

    it('shows the Overview with the sections and the fields provided', () => {
        captureDoc('document-view-overview', { target: view, replaceText: headerMask });
    });

    it('shows the Document details card', () => {
        openSection('Document details');
        cy.contains(`${view} *`, 'Document ID').should('be.visible');
        captureDoc('document-view-details', { target: view, replaceText: { ...headerMask, ...documentDetailsMasks(view, { relayerAccount: true }) } });
    });

    it('shows the empty fields', () => {
        openSection('Other details');
        cy.contains(`${view} button`, 'Fields not provided').click();
        cy.contains(`${view} *`, 'Not provided').should('be.visible');
        captureDoc('document-view-not-provided', { target: view, replaceText: headerMask });
    });

    it('shows the key, type and path under each field label', () => {
        openSection('Project details');
        cy.contains(`${view} button`, 'Field metadata').click();
        captureDoc('document-view-field-metadata', { target: view, replaceText: headerMask });
    });

    it('shows a list of records', () => {
        openSection('Monitoring sites');
        cy.contains(`${view} *`, 'North ridge').should('be.visible');
        captureDoc('document-view-records', { target: view, replaceText: headerMask });
    });
});
