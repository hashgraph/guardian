// Documentation screenshots of the GeoJSON field: the empty field, the dialog (file, manual, large file) and the filled field.
import { HomePage } from '../../ui-tests/pages/homePage';
import { DOCS_DEMO, addVirtualUser, setUpDocsDemoPolicy, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, useDocsLook } from '../../../support/docsScreenshots';
import { addMonitoringSite, form, geoDialog, openNewReport, startForm } from '../../../support/docsReportForm';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
const geoField = `${form} app-geojson-type`;

const openGeoDialog = () => {
    cy.contains(geoField, 'Add geometry').find('button.add-feature-button').click();
    cy.get(geoDialog, { timeout: TIMEOUTS.ui }).should('be.visible');
};

const SITES_FILE = 'docs/riverside-sites.geojson';
const POLYGONS_FILE = 'docs/riverside-polygons.geojson';
// About 1 degree wide: the dialog map shows a typed shape at zoom 6, where a smaller polygon is a dot.
const POLYGON = '[[[-9.60,38.30],[-8.60,38.30],[-8.60,39.10],[-9.60,39.10],[-9.60,38.30]]]';

const uploadInDialog = (fileName) => {
    cy.get(`${geoDialog} app-file-drag-n-drop input[type="file"]`).selectFile(`cypress/fixtures/${fileName}`, { force: true });
};

describe('Docs: GeoJSON field', () => {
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
        addMonitoringSite();
    });

    it('shows the empty field with its Add geometry button', () => {
        cy.contains(geoField, 'Add geometry').should('be.visible');
        captureDoc('geojson-empty-field', { target: geoField, inset: 16 });
    });

    it('shows the dialog with the shapes of an uploaded file as grey candidates', () => {
        openGeoDialog();
        uploadInDialog(SITES_FILE);
        cy.get(`${geoDialog} .geo-file-head`, { timeout: TIMEOUTS.backend }).should('contain.text', 'riverside-sites.geojson');
        cy.get(`${geoDialog} .geo-file-head`).should('contain.text', '0 of 4 shapes picked');
        captureDoc('geojson-dialog-upload', { target: geoDialog });
    });

    it('shows the picked shapes in green and the error of a shape type the field does not allow', () => {
        openGeoDialog();
        uploadInDialog(SITES_FILE);
        cy.contains(`${geoDialog} button`, 'Select all', { timeout: TIMEOUTS.backend }).click();
        cy.get(`${geoDialog} .geo-file-head`).should('contain.text', '4 of 4 shapes picked');
        cy.contains(`${geoDialog} .validation-errors`, 'is not available').should('be.visible');
        captureDoc('geojson-dialog-picked', { target: geoDialog });
    });

    it('shows the manual tab with the card of a geometry', () => {
        openGeoDialog();
        cy.contains(`${geoDialog} p-tab`, 'Enter manually').click();
        cy.get(`${geoDialog} button.geo-add-button`).click();
        cy.get(`${geoDialog} p-select#typeDropdown`).last().click();
        cy.contains('.p-select-option', /^Polygon$/).click();
        cy.get(`${geoDialog} #coordinatesInput`).last().type(POLYGON, { force: true, parseSpecialCharSequences: false });
        cy.get(`${geoDialog} .validation-errors`).should('not.exist');
        captureDoc('geojson-dialog-manual', { target: geoDialog });
    });

    it('shows the dialog that warns about a file too large to preview', () => {
        openGeoDialog();
        uploadInDialog('largeGeoJSON.kml');
        cy.contains('.p-dialog', 'File too large to preview', { timeout: TIMEOUTS.backend }).should('be.visible');
        captureDoc('geojson-large-file-dialog', { target: '.p-dialog:contains("File too large to preview")' });
    });

    it('shows the field filled from the file, with its map, summary and download buttons', () => {
        openGeoDialog();
        uploadInDialog(POLYGONS_FILE);
        cy.contains(`${geoDialog} button`, 'Select all', { timeout: TIMEOUTS.backend }).click();
        cy.get(`${geoDialog} .geo-file-head`).should('contain.text', '3 of 3 shapes picked');
        cy.contains(`${geoDialog} button`, 'Save').should('not.be.disabled').click();
        cy.get(geoDialog).should('not.exist');
        cy.contains(`${geoField} button`, 'Download GeoJSON').should('be.visible');
        captureDoc('geojson-filled-field', { target: geoField, inset: 16 });
    });
});
