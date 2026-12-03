// Documentation screenshots of the Formulas page: the list, the Create New dialog and the status menu.
import { HomePage } from '../../ui-tests/pages/homePage';
import { setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, hideCopySuffix, useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const demoRow = '.guardian-grid-row:contains("Emission reductions")';
const maskCopyDetails = { '.dropdown-block .dropdown-item': hideCopySuffix, [`${demoRow} td:nth-child(2)`]: hideCopySuffix, [`${demoRow} td:nth-child(3)`]: '0.0.1001' };

describe('Docs: Formulas page', () => {
    let demo;

    before(() => {
        setUpDocsDemoPolicy(registry, { dryRun: false }).then((policy) => { demo = policy; });
    });

    after(() => {
        if (demo) {
            tearDownDocsDemoPolicy(demo);
        }
    });

    beforeEach(() => {
        useDocsLook(registry);
        cy.env(['Password']).then(({ Password }) => new HomePage().login(registry, Password));
        cy.visit('/formulas');
        cy.get('.dropdown-block p-select', { timeout: TIMEOUTS.backend }).click();
        cy.contains('.p-select-option', demo.name).click();
        cy.get(demoRow, { timeout: TIMEOUTS.backend }).should('be.visible');
    });

    it('shows the list of formulas with the edit icon', () => {
        captureDoc('formulas-list', { fullPage: true, highlight: `${demoRow} .guardian-icon-button:first`, replaceText: maskCopyDetails });
    });

    it('shows the Create New dialog', () => {
        cy.contains('button, p-button', 'Create New').click();
        cy.get('.p-dialog input#name').type('Emission reductions 2');
        cy.get('.p-dialog p-select').click();
        cy.contains('.p-select-option', demo.name).click();
        captureDoc('formulas-create-dialog', { target: '.p-dialog', replaceText: { '.p-dialog .guardian-dropdown-item, .p-dialog .guardian-dropdown-selected': hideCopySuffix } });
    });

    it('shows the status menu of a formula', () => {
        cy.get(`${demoRow} status-dropdown`).click();
        cy.get('.p-select-overlay, .p-popover, .status-menu').filter(':visible').should('exist');
        captureDoc('formulas-status-menu', { target: '.guardian-grid-table', alsoVisible: '.p-select-overlay, .p-popover, .status-menu', replaceText: maskCopyDetails });
    });
});
