// Documentation screenshots of the Formula Editor: the item list with its type chips, links with a display condition, relationships.
import { HomePage } from '../../ui-tests/pages/homePage';
import { demoFormulaUrl, setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, hideCopySuffix, useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const linksSection = '.card .sec:has(.link-row)';
const relationshipsSection = '.card .sec:has(label:contains("Relationships"))';

const selectItem = (name) => {
    cy.contains('.card .card-h-title', name).should('be.visible');
};

describe('Docs: Formula Editor', () => {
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
        cy.then(() => demoFormulaUrl(demo)).then((url) => cy.visit(url));
        cy.contains('.card .card-h-title', 'BE_y', { timeout: TIMEOUTS.backend }).should('be.visible');
    });

    it('shows the item list with its type chips, and a variable with its link and source', () => {
        captureDoc('formula-editor-overview', { fullPage: true, replaceText: { '.policy-identity-meta': hideCopySuffix } });
    });

    it('shows the Add menu with the four item types, next to the item list', () => {
        cy.contains('aside.formula-list button', 'Add').click();
        cy.contains('.p-popover .add-menu-item', 'Text').should('be.visible');
        captureDoc('formula-editor-add-menu', { target: 'aside.formula-list', alsoVisible: '.p-popover', highlight: 'aside.formula-list .add-btn', step: null });
    });

    [
        ['formula-editor-constant', 'EF_grid'],
        ['formula-editor-variable', 'BE_y'],
        ['formula-editor-text', 'Leakage note'],
    ].forEach(([id, item]) => {
        it(`shows the editor of the item ${item}`, () => {
            cy.contains('aside.formula-list .row', item).click();
            selectItem(item);
            captureDoc(id, { target: '.card' });
        });
    });

    it('shows a formula item with its LaTeX expression, links and relationships', () => {
        cy.contains('aside.formula-list .row', 'ER_y').click();
        selectItem('ER_y');
        cy.contains('.link-row-head', 'Net reductions').click();
        cy.get('.card .link-row-head i.pi-chevron-down').should('not.exist');
        captureDoc('formula-editor-formula', { target: '.card' });
    });

    it('shows the output links of a formula, collapsed', () => {
        cy.contains('aside.formula-list .row', 'ER_y').click();
        selectItem('ER_y');
        // the first link is open by default: collapse it so the rows show the links at a glance
        cy.contains('.link-row-head', 'Net reductions').click();
        cy.get('.card .link-row-head i.pi-chevron-down').should('not.exist');
        captureDoc('formula-editor-links', { target: linksSection, inset: 16 });
    });

    it('shows the links of an item, with the display condition of one of them', () => {
        cy.contains('aside.formula-list .row', 'ER_y').click();
        selectItem('ER_y');
        cy.contains('.link-row-head', 'Project name').click();
        cy.contains('.link-row', 'Display condition').should('be.visible');
        captureDoc('formula-editor-display-condition', { target: linksSection, inset: 16 });
    });

    it('shows the Set Link dialog opened by Browse schema fields', () => {
        cy.contains('aside.formula-list .row', 'BE_y').click();
        selectItem('BE_y');
        cy.get('.card .link-row button[title="Browse schema fields"]').first().click();
        cy.contains('.p-dialog', 'Set Link').should('be.visible');
        captureDoc('formula-editor-set-link', { target: '.p-dialog' });
    });

    it('shows the relationships of a formula in edit mode', () => {
        cy.contains('aside.formula-list .row', 'ER_y').click();
        selectItem('ER_y');
        cy.contains(`${relationshipsSection} button, ${relationshipsSection} a, ${relationshipsSection} span`, 'Edit').click();
        captureDoc('formula-editor-relationships', { target: relationshipsSection, inset: 16 });
    });
});
