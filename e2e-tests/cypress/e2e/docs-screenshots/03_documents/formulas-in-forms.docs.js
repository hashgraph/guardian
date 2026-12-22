// Documentation screenshots of the formulas users see: the card under a field, the Fx button of a table column, the View Formula dialog.
import { HomePage } from '../../ui-tests/pages/homePage';
import { DOCS_DEMO, addVirtualUser, setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, useDocsLook } from '../../../support/docsScreenshots';
import { form, openNewReport, openSection, startForm } from '../../../support/docsReportForm';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const fieldWith = (label) => `.form-field:has(.sf-label-text:contains("${label}"))`;

describe('Docs: formulas in forms', () => {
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
        cy.then(() => openNewReport(demo));
        startForm();
    });

    it('shows the formula card of a field whose display condition matches, opened', () => {
        cy.contains(`${form} .form-field`, 'Project type').contains('Reforestation').click();
        cy.contains(`${fieldWith('Project name')} app-field-formulas .formula`, 'BE').should('be.visible');
        cy.get(`${fieldWith('Project name')} app-field-formulas .formula-head`).first().click();
        cy.contains(`${fieldWith('Project name')} app-field-formulas`, 'Where').should('be.visible');
        captureDoc('formula-card-form', { target: fieldWith('Project name'), inset: 16 });
    });

    it('shows the Fx button of a table column', () => {
        openSection('Emissions', 'Baseline emissions (tCO2e)');
        cy.contains(`${form} .sf-label-text`, 'Fuel consumption').should('be.visible');
        cy.contains(fieldWith('Fuel consumption'), 'Quantity (L)').should('be.visible');
        captureDoc('formula-fx-table-column', { target: fieldWith('Fuel consumption'), inset: 16 });
    });

    it('shows the Info and the Diagram tabs of the View Formula dialog', () => {
        cy.contains(`${form} .form-field`, 'Project type').contains('Reforestation').click();
        cy.get(`${fieldWith('Project name')} app-field-formulas .formula-head`).first().click();
        cy.contains(`${fieldWith('Project name')} app-field-formulas button, ${fieldWith('Project name')} app-field-formulas a`, 'Open details').click();
        cy.contains('.p-dialog', 'Info', { timeout: TIMEOUTS.ui }).should('be.visible');
        cy.contains('.p-dialog [role="tab"], .p-dialog p-tab', 'Info').click();
        captureDoc('formula-view-info', { target: '.p-dialog:has(p-tab)' });
        cy.contains('.p-dialog [role="tab"], .p-dialog p-tab', 'Diagram').click();
        cy.get('.p-dialog formulas-graph-tab').should('be.visible');
        captureDoc('formula-view-diagram', { target: '.p-dialog:has(p-tab)' });
    });
});
