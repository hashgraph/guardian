import URL from '../../../support/GuardianUrls';
import { waitForPageReady } from '../../../support/pageReadiness';

const Locators = {
    searchInput: 'input[placeholder="Search by name"]',
    row: 'tr.guardian-grid-row',
    title: '#conn-title',
    name: '#conn-name',
    baseUrl: '#conn-url',
    header: '#conn-header',
    key: '#conn-key',
    testPath: '#conn-test-path',
    categoryItem: '.category-item',
    deleteConfirm: '#confirm-name',
    dialog: '.p-dialog',
};

export class ExternalConnectionsPage {
    open() {
        cy.visit(URL.Root + URL.ExternalConnections);
        waitForPageReady(Locators.searchInput);
    }

    search(text) {
        cy.get(Locators.searchInput).clear();
        cy.get(Locators.searchInput).type(text);
    }

    clickOnText(text) {
        cy.contains('button, span, div, a', text).click();
    }

    startNewConnection() {
        cy.contains('p-button', 'New connection').click();
    }

    openSection(name) {
        cy.contains(Locators.categoryItem, name).click();
    }

    fillDetails({ title, name, baseUrl }) {
        this.openSection('Details');
        cy.get(Locators.title).clear();
        cy.get(Locators.title).type(title);
        cy.get(Locators.name).clear();
        cy.get(Locators.name).type(name);
        cy.get(Locators.baseUrl).clear();
        cy.get(Locators.baseUrl).type(baseUrl);
    }

    fillKey(key) {
        this.openSection('Authentication');
        cy.get(Locators.key).clear();
        cy.get(Locators.key).type(key, { log: false });
    }

    replaceKey(key) {
        this.openSection('Authentication');
        cy.contains('button', 'Replace').click();
        this.fillKey(key);
    }

    verifyKeyIsHidden() {
        this.openSection('Authentication');
        cy.contains('Hidden. It can be replaced, not viewed.').should('be.visible');
        cy.get(Locators.key).should('not.exist');
    }

    verifyRequestPreview(text) {
        cy.contains('.send-preview', text).should('be.visible');
    }

    clickCreateOrSave(label) {
        cy.contains('.top-toolbar-btn--primary', label).click();
    }

    sendTest(path) {
        this.openSection('Test');
        cy.get(Locators.testPath).clear();
        cy.get(Locators.testPath).type(path);
        cy.contains('button', 'Send').click();
    }

    verifyTestResult(text) {
        cy.contains('.test-result', text).should('be.visible');
    }

    verifyRowExists(name, keyStatus) {
        this.search(name);
        cy.contains(Locators.row, name).should('be.visible');
        if (keyStatus) {
            cy.contains(Locators.row, name).contains(keyStatus).should('be.visible');
        }
    }

    verifyRowMissing(name) {
        this.search(name);
        cy.contains(Locators.row, name).should('not.exist');
    }

    deleteConnection(name) {
        this.search(name);
        cy.contains(Locators.row, name).find('.op-btn--delete').click();
        cy.get(Locators.dialog).contains('button', 'Delete').click();
    }
}
