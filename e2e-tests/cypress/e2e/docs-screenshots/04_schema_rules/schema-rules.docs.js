// Documentation screenshots of Schema Rules: the list, the Create New dialog, the configuration page (top bar, schema tree,
// Rules view, Rule dialog) and the Test rules panel. The rule lists published policies only, so the spec publishes its copy.
import { HomePage } from '../../ui-tests/pages/homePage';
import API from '../../../support/ApiUrls';
import { METHOD } from '../../../support/api/api-const';
import { setUpDocsDemoPolicy, publishDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, hideCopySuffix, useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const RULE_NAME = 'Emission report checks';
const FIELDS = ['Project type', 'Baseline emissions (tCO2e)', 'Project emissions (tCO2e)', 'Leakage (%)', 'Net reductions (tCO2e)'];
const policyNameMask = { '.policy-identity-meta': hideCopySuffix };
const LEAKAGE_ROW = 3;
const NET_REDUCTIONS_ROW = 4;
const rulesUrl = `${API.ApiServer}schema-rules`;

const chooseListedPolicy = (selector, policyName) => {
    cy.get(selector).click();
    cy.contains('.p-select-option', policyName).click();
};

const openRuleDialog = (row) => {
    cy.get('.variables-grid-row').eq(row).find('button.guardian-icon-button').first().click();
    cy.get('.p-dialog').should('be.visible');
};

const chooseTemplate = (label) => {
    cy.get('.p-dialog p-select').click();
    cy.contains('.p-select-option', label).click();
};

const saveRuleDialog = () => {
    cy.contains('.p-dialog button', 'Save').click();
    cy.get('.p-dialog').should('not.exist');
};

describe('Docs: Schema Rules', () => {
    let demo;

    before(() => {
        setUpDocsDemoPolicy(registry, { dryRun: false }).then((policy) => publishDocsDemoPolicy(policy)).then((policy) => { demo = policy; });
    });

    after(() => {
        if (!demo) {
            return;
        }
        cy.request({ method: METHOD.GET, url: `${rulesUrl}?policyId=${demo.policyId}`, headers: { authorization: demo.authorization } })
            .then(({ body }) => body.forEach((rule) => cy.request({ method: METHOD.DELETE, url: `${rulesUrl}/${rule.id}`, headers: { authorization: demo.authorization } })));
        tearDownDocsDemoPolicy(demo);
    });

    beforeEach(() => {
        useDocsLook(registry);
        cy.env(['Password']).then(({ Password }) => new HomePage().login(registry, Password));
        cy.visit('/schema-rules');
    });

    it('creates a rule and lists it', () => {
        cy.contains('button, p-button', 'Create New', { timeout: TIMEOUTS.backend }).click();
        cy.get('.p-dialog').should('be.visible');
        cy.get('.p-dialog input#name').type(RULE_NAME);
        cy.get('.p-dialog input#description').type('Checks the figures of the monitoring report');
        chooseListedPolicy('.p-dialog p-select', demo.name);
        // the focus ends on the Name field or on the Policy select, depending on timing: leave it on the dialog
        cy.contains('.p-dialog *', 'Create New').click();
        captureDoc('schema-rules-create-dialog', { target: '.p-dialog', replaceText: { '.p-dialog .guardian-dropdown-item': hideCopySuffix } });
        cy.contains('.p-dialog button', 'Create').click();
        cy.contains('.guardian-grid-row', RULE_NAME, { timeout: TIMEOUTS.backend }).should('be.visible');
        chooseListedPolicy('.dropdown-block p-select', demo.name);
        captureDoc('schema-rules-list', { target: '.guardian-grid-table', replaceText: { '.guardian-grid-row td:nth-child(2)': hideCopySuffix } });
    });

    describe('the configuration page', () => {
        beforeEach(() => {
            cy.contains('.guardian-grid-row', RULE_NAME, { timeout: TIMEOUTS.backend }).find('.guardian-icon-button').first().click();
            cy.get('.top-toolbar', { timeout: TIMEOUTS.backend }).should('be.visible');
        });

        it('shows the top bar with the Rule details popover', () => {
            cy.get('.policy-identity').click();
            cy.contains('.p-popover', 'Rule details').should('be.visible');
            captureDoc('schema-rules-top-bar', {
                fullPage: true,
                replaceText: { '.policy-identity-meta': hideCopySuffix, '.p-popover input#policy': hideCopySuffix },
            });
        });

        it('selects the input fields in the schema tree', () => {
            cy.contains('.tree-node', 'Monitoring Report').click();
            cy.contains('.schema-fields .field-item', 'Project details', { timeout: TIMEOUTS.backend }).find('.guardian-collapse').click();
            cy.contains('.schema-fields .field-item', 'Emissions').find('.guardian-collapse').click();
            FIELDS.forEach((field) => cy.contains('.schema-fields .field-item .field-name', field).click());
            cy.contains('.tree-tab', 'Monitoring Report').find('.tree-tab-count').should(($count) => expect($count.text().trim()).to.eq(String(FIELDS.length)));
            captureDoc('schema-rules-schemas-view', { fullPage: true, replaceText: policyNameMask });
            cy.contains('.top-toolbar-btn', 'Save').click();
            cy.contains('.top-toolbar-btn', 'Save').should('be.visible');
            cy.get('.unsaved-marker').should('not.exist');
        });

        it('sets a range and a formula in the Rule dialog and saves the rules', () => {
            cy.contains('.view-segment-item', 'Rules').click();
            cy.get('.variables-grid-row').should('have.length', FIELDS.length);
            openRuleDialog(LEAKAGE_ROW);
            chooseTemplate('Range');
            cy.get('.p-dialog input[type="number"]').first().type('0');
            cy.get('.p-dialog input[type="number"]').last().type('100');
            saveRuleDialog();
            openRuleDialog(NET_REDUCTIONS_ROW);
            chooseTemplate('Formula');
            cy.get('.p-dialog .CodeMirror').then(($editor) => $editor[0].CodeMirror.setValue('A5 == A2 - A3'));
            captureDoc('schema-rules-rule-dialog', { target: '.p-dialog' });
            saveRuleDialog();
            cy.contains('.top-toolbar-btn', 'Save').click();
            cy.get('.unsaved-marker').should('not.exist');
            cy.get('.variables-grid-row .rule-type-name').should('have.length', 2);
            captureDoc('schema-rules-rules-view', { target: '.variables-container' });
        });

        it('tests the rules with sample values', () => {
            cy.contains('.view-segment-item', 'Rules').click();
            cy.contains('.top-toolbar-btn', 'Test').click();
            cy.get('.test-panel').should('be.visible');
            cy.get('.tp-row').eq(0).find('p-select').click();
            cy.contains('.p-select-option', 'Reforestation').click();
            [['1200', 1], ['200', 2], ['120', 3], ['1000', 4]].forEach(([value, row]) => cy.get('.tp-row').eq(row).find('input').type(value));
            cy.contains('.tp-row', 'Leakage').find('.pill.fail').should('be.visible');
            cy.contains('.tp-row', 'Net reductions').find('.pill.ok').should('be.visible');
            captureDoc('schema-rules-test-panel', { target: '.test-panel' });
        });
    });
});
