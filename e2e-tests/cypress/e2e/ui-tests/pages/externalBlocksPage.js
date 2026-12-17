const Locators = {
    table: 'app-external-table-block',
    tableFilter: 'app-external-table-block .et-input',
    tableRow: 'app-external-table-block tbody tr',
    lookupChoice: 'app-request-lookup-step .lk-choice',
    lookupInput: 'app-request-lookup-step .lk-input',
    lookupRow: 'app-request-lookup-step .lk-table tbody tr',
    banner: '.form-lookup-banner',
    stepperStep: '.form-step',
    formField: 'app-schema-form-root',
};

export class ExternalBlocksPage {
    visitPolicy(policyId) {
        cy.visit(`/policy-viewer/${policyId}`);
    }

    // The table block

    verifyTableRows(count) {
        cy.get(Locators.tableRow).should('have.length', count);
    }

    searchTable(text) {
        cy.get(Locators.tableFilter).first().clear();
        cy.get(Locators.tableFilter).first().type(text);
    }

    verifyTableHasText(text) {
        cy.contains(Locators.tableRow, text).should('be.visible');
    }

    verifyTableAbsent(text) {
        cy.contains(Locators.tableRow, text).should('not.exist');
    }

    // The lookup step of the request form

    openRequestForm(buttonText) {
        cy.contains('button', buttonText).click();
    }

    verifyLookupFirstStep(sourceName, recordName) {
        cy.contains(Locators.stepperStep, sourceName).should('be.visible');
        cy.contains(Locators.lookupChoice, `I have a ${recordName} in ${sourceName}`).should('be.visible');
        cy.contains(Locators.lookupChoice, `Create a new ${recordName}`).should('be.visible');
    }

    chooseExisting(sourceName, recordName) {
        cy.contains(Locators.lookupChoice, `I have a ${recordName} in ${sourceName}`).click();
    }

    chooseNew(recordName) {
        cy.contains(Locators.lookupChoice, `Create a new ${recordName}`).click();
    }

    searchRecords(text) {
        cy.get(Locators.lookupInput).first().clear();
        cy.get(Locators.lookupInput).first().type(text);
    }

    useRecord(text) {
        cy.contains(Locators.lookupRow, text).contains('button', 'Use').click();
    }

    verifyBanner(texts) {
        for (const text of texts) {
            cy.contains(Locators.banner, text).should('be.visible');
        }
    }

    verifyNoBanner() {
        cy.get(Locators.banner).should('not.exist');
    }

    changeRecord(recordName) {
        cy.contains(Locators.banner, `Change ${recordName}`).click();
    }

    verifyFieldValue(label, value) {
        cy.contains('.sf-label-text', new RegExp(`^${label}$`)).closest('.form-field')
            .find('input, textarea').first().should('have.value', value);
    }

    verifyFieldReadonly(label, readonly) {
        cy.contains('.sf-label-text', new RegExp(`^${label}$`)).closest('.form-field')
            .find('input, textarea').first().should(readonly ? 'have.attr' : 'not.have.attr', 'readonly');
    }
}
