// Documentation screenshots of Calculation Preview: the switch, the banner, the missing values page, the results, the incomplete result.
import { HomePage } from '../../ui-tests/pages/homePage';
import { DOCS_DEMO, addVirtualUser, setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, documentDetailsMasks, useDocsLook } from '../../../support/docsScreenshots';
import { fillEmissions, fillProjectName, form, openNewReport, startForm } from '../../../support/docsReportForm';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const moreActions = `${form} button[aria-label="More actions"]`;
const previewSwitch = `${form} .form-menu-switch:contains("Calculation preview")`;
const previewHint = `${form} .form-menu-hint:contains("Run this policy's calculations")`;

const turnOnPreview = () => {
    cy.get(moreActions).click();
    cy.get(previewSwitch).click();
    cy.contains(`${form} *`, 'Calculation preview is on.', { timeout: TIMEOUTS.backend }).should('be.visible');
    cy.contains(`${form} *`, 'Running calculation preview', { timeout: TIMEOUTS.backend }).should('not.exist');
};

describe('Docs: Calculation Preview', () => {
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

    it('shows the Calculation preview switch of the More actions menu', () => {
        cy.get(moreActions).click();
        cy.get(previewSwitch).should('be.visible');
        captureDoc('calc-preview-switch', { target: form, highlight: [previewSwitch, previewHint], step: 3 });
    });

    it('shows the banner and the counters of the fields the calculations read', () => {
        turnOnPreview();
        captureDoc('calc-preview-banner', { target: form });
    });

    it('shows the page that lists the values the calculations still need', () => {
        turnOnPreview();
        cy.contains(`${form} button`, /^\s*Preview\s*$/).click();
        cy.contains(`${form} *`, /The calculations need \d+ more values?/, { timeout: TIMEOUTS.backend }).should('be.visible');
        captureDoc('calc-preview-missing-values', { target: form });
    });

    it('shows the results: the input document, the intermediate documents and the final one', () => {
        turnOnPreview();
        fillProjectName();
        fillEmissions();
        cy.contains(`${form} button`, /^\s*Preview\s*$/).click();
        cy.contains(`${form} *`, 'Preview results', { timeout: TIMEOUTS.longOperation }).should('be.visible');
        captureDoc('calc-preview-results', { target: form, replaceText: documentDetailsMasks(form) });
    });

    it('shows the incomplete result of a calculation that failed', () => {
        turnOnPreview();
        fillProjectName();
        fillEmissions({ leakage: '120' });
        cy.contains(`${form} button`, /^\s*Preview\s*$/).click();
        cy.contains(`${form} button`, 'Incomplete result', { timeout: TIMEOUTS.longOperation }).click();
        cy.contains(`${form} *`, 'The preview is incomplete').should('be.visible');
        captureDoc('calc-preview-incomplete', { target: form });
    });
});
