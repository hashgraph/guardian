// Helpers of the specs that drive the Monitoring Report request form of the docs demo policy, as its Project Proponent.
import { TIMEOUTS } from './CustomHelpers/timeouts';

export const form = 'request-document-form';

export const fieldOf = (label) => cy.contains(`${form} .form-field .sf-label-text`, label).closest('.form-field');

// Opens the form from the My reports page, on its Overview.
export const openNewReport = (demo) => {
    cy.visit(`/policy-viewer/${demo.policyId}`);
    cy.contains('button', 'New report', { timeout: TIMEOUTS.backend }).click();
    cy.get(`${form} .sf-rail`, { timeout: TIMEOUTS.backend }).should('be.visible');
};

// Leaves the Overview for the first section.
export const startForm = () => {
    cy.contains(`${form} .sf-overview-actions button`, /Start|Continue/).click();
    cy.contains(`${form} .sf-label-text`, 'Methodology').should('be.visible');
};

export const openSection = (title, firstLabel) => {
    cy.contains(`${form} .sf-ri`, title).click();
    cy.contains(`${form} .sf-label-text`, firstLabel).should('be.visible');
};

export const fillProjectName = () => fieldOf('Project name').find('textarea').type('Riverside Reforestation');

export const fillEmissions = ({ baseline = '1200', project = '200', leakage = '5' } = {}) => {
    openSection('Emissions', 'Baseline emissions (tCO2e)');
    [['Baseline emissions (tCO2e)', baseline], ['Project emissions (tCO2e)', project], ['Leakage (%)', leakage]].forEach(([label, value]) => {
        fieldOf(label).find('textarea, input').first().type(value);
    });
};

// The required fields of the report: no site entry, a project type that needs no site area.
export const fillRequiredFields = (emissions) => {
    fillProjectName();
    cy.contains(`${form} .form-field`, 'Project type').contains('Improved forest management').click();
    fillEmissions(emissions);
};

// Opens the Monitoring sites section and adds a record: its Site boundary is the GeoJSON field (Polygon only).
export const addMonitoringSite = () => {
    cy.contains(`${form} .sf-ri`, 'Monitoring sites').click();
    cy.contains(`${form} button`, /Add Monitoring site/i).click();
    cy.contains(`${form} .sf-card-head`, 'Site boundary').click();
    cy.contains(`${form} button`, 'Add Site boundary').click();
    cy.get(`${form} app-geojson-type`).should('be.visible');
};

export const geoDialog = '.p-dialog.geo-dialog';
