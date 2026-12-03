// Documentation screenshots of the schema editor: field settings (advisory text, read-only default, formulas) and conditions.
import { HomePage } from '../../ui-tests/pages/homePage';
import { demoSchemaUrl, setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const settingsPanel = '.sc-right-panel';

const openSchema = (demo, schemaName) => {
    cy.then(() => demoSchemaUrl(demo, schemaName)).then((url) => cy.visit(url));
    cy.contains('.sc-ctp-btn', 'Conditions', { timeout: TIMEOUTS.backend }).should('be.visible');
};

// The field list, not the condition lists, which also name fields with .sc-field-key
const selectField = (title) => {
    cy.contains('.sc-field-card .sc-field-key:visible', title, { timeout: TIMEOUTS.ui }).first().click();
    cy.get(settingsPanel).should('be.visible');
};

describe('Docs: schema editor', () => {
    let demo;

    before(() => {
        setUpDocsDemoPolicy(registry).then((policy) => { demo = policy; });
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

    it('shows the Advisory text switch and its text box in the field settings', () => {
        openSchema(demo, 'Project Details');
        selectField('Project name');
        cy.get(`${settingsPanel} textarea[aria-label="Advisory text"]`).should('be.visible');
        captureDoc('advisory-text-settings', {
            target: settingsPanel,
            highlight: `${settingsPanel} .sc-rp-group:has(label[for="field-advisory-toggle"]) p-toggleswitch`,
            step: 2,
        });
    });

    it('shows the Values block with the Default value and the Read-only checkbox', () => {
        openSchema(demo, 'Project Details');
        selectField('Methodology');
        cy.contains(`${settingsPanel} .sc-rp-label`, 'Values').scrollIntoView();
        cy.get(`${settingsPanel} .sc-fv-input`).first().should('have.value', 'VM0042 v2.1');
        captureDoc('read-only-default-values', {
            target: settingsPanel,
            keepScroll: '.sc-rp-pane',
            highlight: `${settingsPanel} .sc-fv-item:first .sc-fv-label label`,
            step: 3,
        });
    });

    it('shows the IF field picker with the groups of the sub-schemas', () => {
        openSchema(demo, 'Monitoring Report');
        cy.contains('.sc-ctp-btn', 'Conditions').click();
        cy.get('.sc-cond-block').should('have.length', 1);
        cy.get('.sc-cond-block p-select').first().click();
        // the list opens on the selected field: show it from its first group
        cy.get('.p-select-overlay .p-virtualscroller').scrollTo('top');
        cy.contains('.p-select-overlay .sc-cond-group-name', 'This schema').should('be.visible');
        captureDoc('conditions-if-field-picker', { target: '.sc-cond-block', alsoVisible: '.p-select-overlay' });
    });

    it('shows a THEN target inside a sub-schema, with its open link', () => {
        openSchema(demo, 'Monitoring Report');
        cy.contains('.sc-ctp-btn', 'Conditions').click();
        cy.contains('.sc-cond-te-item', 'area_ha').should('be.visible');
        captureDoc('conditions-nested-target', {
            target: '.sc-cond-block',
            highlight: '.sc-cond-te-item:contains("area_ha")',
            step: 6,
        });
    });

    it('shows the Formulas section of a field linked to a formula item', () => {
        openSchema(demo, 'Monitoring Report');
        cy.contains('.sc-field-card', 'Emissions').contains('button', 'Enter').click();
        cy.contains(/sub-schema properties/i).should('be.visible');
        selectField('Baseline emissions (tCO2e)');
        cy.contains(`${settingsPanel} .sc-rp-label`, 'Formulas').scrollIntoView();
        cy.contains(settingsPanel, 'BE_y').should('be.visible');
        captureDoc('schema-editor-formulas-section', { target: settingsPanel, keepScroll: '.sc-rp-pane' });
    });
});
