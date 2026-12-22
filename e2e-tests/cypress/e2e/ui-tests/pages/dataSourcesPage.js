const Locators = {
    navItem: '.psd-nav-item',
    group: '.ds-group',
    groupName: '.ds-name',
    addDataSource: '.ds-add',
    dialog: '.ds-dialog',
    name: '#ds-name',
    connection: '#ds-connection',
    path: '#ds-path',
    items: '#ds-items',
    total: '#ds-total',
    parameterRow: '.ds-main .ds-params tbody tr:not(.ds-options-row)',
    optionRow: '.ds-option',
    treeKey: '.ds-key',
    status: '.ds-status .pill',
    request: '.ds-request',
    notice: '.ds-notice',
};

export class DataSourcesPage {
    openSection() {
        cy.contains(Locators.navItem, 'Data sources').click();
        cy.contains('External endpoints this policy reads from').should('be.visible');
    }

    startNewDataSource() {
        cy.get(Locators.addDataSource).click();
        cy.get(Locators.dialog).should('be.visible');
    }

    fillGeneral({ name, connection, path }) {
        cy.get(Locators.name).clear();
        cy.get(Locators.name).type(name);
        cy.get(Locators.connection).select(connection);
        // ngModel writes the default path '/' into the input after the dialog is shown: a clear() before that is a no-op
        // and the typed text lands after the default ('//projects'), so wait for the default first
        cy.get(Locators.path).should('have.value', '/');
        cy.get(Locators.path).clear();
        cy.get(Locators.path).type(path);
        cy.get(Locators.path).should('have.value', path);
    }

    addFilter(name, label) {
        cy.contains('button', 'Add parameter').click();
        cy.get(Locators.parameterRow).last().within(() => {
            cy.get('input').eq(0).type(name);
            cy.get('input').eq(1).type(label);
        });
    }

    makeLastParameterAList() {
        cy.get(Locators.parameterRow).last().find('select').eq(1).select('List of options');
        cy.get(Locators.parameterRow).last().contains('button', 'options').click();
    }

    takeValuesFromResponse() {
        cy.contains('button', 'Take values from the response').click();
    }

    verifyOptionsCountAbove(count) {
        cy.get(Locators.optionRow).should('have.length.greaterThan', count);
    }

    sendRequest() {
        cy.contains('button', 'Send request').click();
    }

    verifyResponseStatus(status) {
        cy.contains(Locators.status, String(status)).should('be.visible');
    }

    verifyRequestLine(text) {
        cy.contains(Locators.request, text).should('be.visible');
    }

    pickKey(key) {
        cy.contains(Locators.treeKey, new RegExp(`^"${key}"$`)).first().click();
    }

    verifyItemsPath(path) {
        cy.get(Locators.items).should('have.value', path);
    }

    verifyTotalPath(path) {
        cy.get(Locators.total).should('have.value', path);
    }

    verifyFieldExists(path) {
        cy.get(Locators.dialog).contains('td.mono', path).should('be.visible');
    }

    save() {
        cy.get(Locators.dialog).contains('button', 'Save').click();
        cy.get(Locators.dialog).should('not.exist');
    }

    verifyGroup(name, texts = []) {
        cy.contains(Locators.groupName, name).should('be.visible');
        for (const text of texts) {
            cy.contains(Locators.group, name).contains(text).should('be.visible');
        }
    }

    exportDataSource(name) {
        cy.contains(Locators.group, name).find('button[title="Export"]').click();
        cy.contains(Locators.notice, 'nothing secret is included').should('be.visible');
    }

    deleteDataSource(name) {
        cy.contains(Locators.group, name).find('button[title="Delete"]').click();
        cy.get('.p-dialog, .p-dynamic-dialog').contains('button', 'Delete').click();
        cy.contains(Locators.groupName, name).should('not.exist');
    }
}
