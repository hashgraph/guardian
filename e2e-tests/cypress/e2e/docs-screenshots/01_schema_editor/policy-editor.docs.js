// Documentation screenshots of the policy editor: the More actions menu, the API Documentation dialog and the preset editor.
import { HomePage } from '../../ui-tests/pages/homePage';
import { setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, hideCopySuffix, useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const moreActions = '[title="More actions"]';

describe('Docs: policy editor', () => {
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
        cy.then(() => cy.visit(`/policy-configuration?policyId=${demo.policyId}`));
        cy.get(moreActions, { timeout: TIMEOUTS.backend }).should('be.visible');
    });

    it('shows API Documentation in the More actions menu', () => {
        // the canvas legend is open by default and is not part of this menu
        cy.get('.theme-legends-icon').click();
        cy.get('.theme-legends-container').should('not.be.visible');
        cy.get(moreActions).click();
        cy.contains('.overflow-menu .toolbar-menu', 'API Documentation').should('be.visible');
        // the menu hangs from the right edge of the toolbar, so the page is the frame
        captureDoc('policy-more-actions-menu', {
            fullPage: true,
            replaceText: { '.policy-identity-name': hideCopySuffix },
            highlight: '.overflow-menu .toolbar-menu:contains("API Documentation")',
            step: 2,
        });
    });

    it('shows the API Documentation dialog with a broken alias', () => {
        cy.get(moreActions).click();
        cy.contains('.overflow-menu .toolbar-menu', 'API Documentation').click();
        cy.contains('.p-dialog', 'Configure API Documentation', { timeout: TIMEOUTS.ui }).should('be.visible');
        // the block names appear after the dialog has rendered the rows
        cy.get('.p-dialog select-block').eq(0).should(($cell) => expect($cell.text()).to.contain('submit_report'));
        cy.get('.p-dialog select-block').eq(1).should(($cell) => expect($cell.text()).to.contain('reports_to_verify'));
        cy.get('.p-dialog .entries-container').scrollTo('bottom');
        cy.contains('.p-dialog', 'Block no longer exists in the policy').should('be.visible');
        captureDoc('policy-api-documentation-dialog', { target: '.p-dialog', replaceText: { '.p-dialog .preview-url': hideCopySuffix } });
    });

    it('shows the preset editor of a Request block', () => {
        cy.get('.block-all-expand').click();
        cy.contains('.block-item', 'verify_report', { timeout: TIMEOUTS.ui }).click();
        cy.contains('.presetCell', '3 fields filled from the preset', { timeout: TIMEOUTS.ui }).scrollIntoView();
        cy.contains('.presetCell .preset-item', 'type mismatch').should('be.visible');
        captureDoc('request-block-preset-editor', { target: '.presetCell', inset: 16 });
    });
});
