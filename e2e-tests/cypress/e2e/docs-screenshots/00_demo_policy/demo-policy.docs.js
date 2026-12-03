// Checks that the demo policy offers every screen the documentation screenshots need; it captures nothing.
import { HomePage } from '../../ui-tests/pages/homePage';
import { DOCS_DEMO, addVirtualUser, setUpDocsDemoPolicy, submitDemoReport, switchVirtualUser, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const form = 'request-document-form';
const registry = Cypress.expose('SRUser');

describe('Docs demo policy', () => {
    let demo;
    let proponent;

    before(() => {
        setUpDocsDemoPolicy(registry).then((policy) => { demo = policy; });
        cy.then(() => addVirtualUser(demo, DOCS_DEMO.roles.proponent)).then((did) => { proponent = did; });
        cy.then(() => submitDemoReport(demo));
        cy.then(() => addVirtualUser(demo, DOCS_DEMO.roles.verifier));
    });

    after(() => {
        if (demo) {
            tearDownDocsDemoPolicy(demo);
        }
    });

    beforeEach(() => {
        useDocsLook(registry);
        cy.env(['Password']).then(({ Password }) => new HomePage().login(registry, Password));
    });

    it('shows the verifier the submitted report with the preset Verify form', () => {
        cy.visit(`/policy-viewer/${demo.policyId}`);
        cy.contains('td', 'Riverside Reforestation', { timeout: TIMEOUTS.backend }).should('be.visible');
        cy.contains('button', 'Verify').click();
        cy.contains('Verification Report', { timeout: TIMEOUTS.backend }).should('be.visible');
        cy.contains(`${form} .sf-label-text`, 'Project name').should('be.visible');
    });

    it('shows the proponent the sectioned report form with Calculation preview and formula cards', () => {
        cy.then(() => switchVirtualUser(demo, proponent));
        cy.visit(`/policy-viewer/${demo.policyId}`);
        cy.contains('button', 'New report', { timeout: TIMEOUTS.backend }).click();
        cy.get(`${form} .sf-rail`, { timeout: TIMEOUTS.backend }).should('be.visible');
        ['Project details', 'Monitoring sites', 'Emissions', 'Other details'].forEach((section) => {
            cy.contains(`${form} .sf-ri`, section).should('exist');
        });
        cy.contains(`${form} .sf-ri`, 'Emissions').click();
        // Net reductions is auto-calculated, so the form hides it
        cy.contains(`${form} .sf-label-text`, 'Baseline emissions (tCO2e)').should('be.visible');
        cy.contains(`${form} app-field-formulas .formula`, 'BE_y').should('be.visible');
        cy.contains(`${form} app-field-formulas .formula`, 'Leakage is deducted').should('be.visible');
        cy.get(`${form} button[aria-label="More actions"]`).click();
        cy.contains(`${form} .form-menu-switch`, 'Calculation preview').should('be.visible');
    });

    it('lists the proponent\'s report with its View button, above the New report button', () => {
        cy.then(() => switchVirtualUser(demo, proponent));
        cy.visit(`/policy-viewer/${demo.policyId}`);
        cy.contains('td', 'Riverside Reforestation', { timeout: TIMEOUTS.backend }).should('be.visible');
        cy.contains('td', 'Reforestation').should('be.visible');
        cy.contains('View').should('be.visible');
        cy.contains('button', 'New report').should('be.visible');
    });
});
