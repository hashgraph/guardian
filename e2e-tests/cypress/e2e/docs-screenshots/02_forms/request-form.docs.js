// Documentation screenshots of the request form: sections, field states, validation, the submitted screen, field metadata.
import { HomePage } from '../../ui-tests/pages/homePage';
import { DOCS_DEMO, addVirtualUser, setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, useDocsLook } from '../../../support/docsScreenshots';
import { fillRequiredFields, form, openNewReport, startForm } from '../../../support/docsReportForm';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');

describe('Docs: request form', () => {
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
    });

    it('shows the overview of the sections', () => {
        cy.contains(`${form} .sf-overview-actions button`, /Start|Continue/).should('be.visible');
        captureDoc('request-form-overview', { target: form });
    });

    it('shows a section with the side rail, the advisory hint and the locked default', () => {
        startForm();
        captureDoc('request-form-section', { target: form });
    });

    it('shows the advisory text under the label of a field', () => {
        startForm();
        captureDoc('advisory-text-form-hint', { target: '.form-field:has(.sf-label-text:contains("Project name"))', inset: 16 });
    });

    it('shows the lock and the Default badge of a read-only default value', () => {
        startForm();
        captureDoc('read-only-default-form', { target: '.form-field:has(.sf-label-text:contains("Methodology"))', inset: 16 });
    });

    it('shows the More actions menu of the form', () => {
        startForm();
        cy.get(`${form} button[aria-label="More actions"]`).click();
        cy.contains(`${form} .form-menu-switch`, 'Show field metadata').should('be.visible');
        captureDoc('request-form-more-actions', {
            target: form,
            highlight: [`${form} .form-menu-switch:contains("Show field metadata")`, `${form} .form-menu-hint:contains("Key, type, path")`],
            step: null,
        });
    });

    it('shows the validation results of a form with missing answers', () => {
        startForm();
        cy.contains(`${form} button`, 'Validate & Create').click();
        cy.contains(`${form} *`, 'Fix 5 problems before creating the document').should('be.visible');
        captureDoc('request-form-validation-results', { target: form });
    });

    it('shows the submitted screen', () => {
        startForm();
        fillRequiredFields();
        cy.contains(`${form} button`, 'Validate & Create').click();
        cy.contains(`${form} *`, 'Document submitted', { timeout: TIMEOUTS.longOperation }).should('be.visible');
        captureDoc('request-form-submitted', {
            target: form,
            replaceText: {
                [`${form} span:has(> small:contains("Submitted")):not(:has(> small:contains("Submitted as")))`]: 'Dec 1, 2026, 9:00 AM',
                [`${form} span:has(> small:contains("Document ID")) code`]: 'urn:uuid:6a1b2c3d-4e5f-4071-8293-a4b5c6d7e8f9',
            },
        });
    });
});
