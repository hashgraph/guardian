// Documentation screenshots of the policy viewer in Dry Run: the top bar, the Acting as menu, Transactions, Artifacts, IPFS.
import { HomePage } from '../../ui-tests/pages/homePage';
import { DOCS_DEMO, addVirtualUser, setUpDocsDemoPolicy, submitDemoReport, switchVirtualUser, tearDownDocsDemoPolicy } from '../../../support/docsDemoPolicy';
import { captureDoc, hideCopySuffix, useDocsLook } from '../../../support/docsScreenshots';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');

const toolbar = '.policy-viewer-toolbar';
const maskViewer = { [`${toolbar} .policy-identity-name`]: hideCopySuffix };
// The technical views list timestamps, accounts, DIDs and IPFS ids, which differ at each run.
const maskTableValues = (text) => text
    .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/, '2026-12-01T09:00:00.000Z')
    .replace(/did:hedera:\S+/, 'did:hedera:testnet:8mVq3LkRt2XaYb6NfH4cZpW1sE7uDgJ5oKiA9TxBnC2y_0.0.1001')
    .replace(/^0\.0\.\d{6,}$/, '0.0.1001')
    .replace(/ipfs:\/\/\S+/, 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi');
const maskUsersMenu = { ...maskViewer, '.viewer-menu--users .viewer-menu-sub': 'Account 0.0.1001 · did:hedera:testnet:8mVq…2y' };

// The menu hangs under the chip, which moves when the policy name loses its random suffix: mask the name first.
const openActingAsMenu = () => {
    cy.get(`${toolbar} .policy-identity-name`).then(($name) => $name.text(hideCopySuffix($name.text())));
    cy.get(`${toolbar} .user-chip`).click();
    cy.contains('.viewer-menu--users .viewer-menu-item', DOCS_DEMO.roles.verifier).should('be.visible');
};

const openViewMenu = () => {
    cy.get(`${toolbar} .view-btn`).click();
    cy.get('.viewer-menu--views').should('be.visible');
};

const showView = (title) => {
    openViewMenu();
    cy.contains('.viewer-menu--views .viewer-menu-item', title).click();
    cy.contains(`${toolbar} .view-btn`, title).should('be.visible');
    cy.get('.viewer-menu--views').should('not.exist');
    cy.get('tbody tr', { timeout: TIMEOUTS.backend }).should('have.length.greaterThan', 0);
};

describe('Docs: policy viewer in Dry Run', () => {
    let demo;

    before(() => {
        setUpDocsDemoPolicy(registry).then((policy) => { demo = policy; });
        let proponentDid;
        cy.then(() => addVirtualUser(demo, DOCS_DEMO.roles.proponent)).then((did) => { proponentDid = did; });
        cy.then(() => submitDemoReport(demo));
        cy.then(() => addVirtualUser(demo, DOCS_DEMO.roles.verifier));
        cy.then(() => switchVirtualUser(demo, proponentDid));
    });

    after(() => {
        if (demo) {
            tearDownDocsDemoPolicy(demo);
        }
    });

    beforeEach(() => {
        useDocsLook(registry);
        cy.env(['Password']).then(({ Password }) => new HomePage().login(registry, Password));
        cy.then(() => cy.visit(`/policy-viewer/${demo.policyId}`));
        cy.contains('Riverside Reforestation', { timeout: TIMEOUTS.backend }).should('be.visible');
    });

    it('shows the top bar with the restart button', () => {
        captureDoc('dry-run-top-bar', { fullPage: true, highlight: `${toolbar} .top-toolbar-btn:has(.pi-refresh)`, step: null, replaceText: maskViewer });
    });

    it('shows the Acting as menu with Create virtual user', () => {
        openActingAsMenu();
        captureDoc('dry-run-create-virtual-user', { fullPage: true, highlight: '.viewer-menu--users .viewer-menu-action:contains("Create virtual user")', step: null, replaceText: maskUsersMenu });
    });

    it('shows the Acting as menu with the virtual users', () => {
        openActingAsMenu();
        captureDoc('dry-run-acting-as-menu', { fullPage: true, highlight: '.viewer-menu--users .viewer-menu-item:contains("VVB")', step: null, replaceText: maskUsersMenu });
    });

    it('shows the view menu', () => {
        openViewMenu();
        captureDoc('dry-run-view-menu', { fullPage: true, replaceText: maskViewer });
    });

    ['Transactions', 'Artifacts', 'IPFS'].forEach((title) => {
        it(`shows the ${title} view`, () => {
            showView(title);
            cy.get('.guardian-loading:visible').should('not.exist');
            captureDoc(`dry-run-${title.toLowerCase()}-view`, { fullPage: true, replaceText: { ...maskViewer, 'tbody td': maskTableValues } });
        });
    });
});
