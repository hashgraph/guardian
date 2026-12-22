// Documentation screenshots of multifactor authentication: the profile page in both of its states, the enable
// dialog, the recovery codes, the code asked at sign-in and the deactivate dialog.
// The specs turn 2FA on for the registry account, so they turn it off again at the end: a failed run must not
// leave the account behind an authenticator code nobody holds.
import { HomePage } from '../../ui-tests/pages/homePage';
import { captureDoc, useDocsLook } from '../../../support/docsScreenshots';
import { waitForLocationAwayFrom } from '../../../support/pageReadiness';
import { METHOD } from '../../../support/api/api-const';
import API from '../../../support/ApiUrls';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

const registry = Cypress.expose('SRUser');
// The secret of the run, captured from the generate answer: the setup code and the sign-in code are its TOTP.
let secret;
// The session token of the run, captured from an authenticated request: the cleanup turns two-factor off without a
// new login, which the authenticator code would block when the run left it on.
let sessionToken;
const toggleRow = '.config-row:has(.config-row-title:contains("Two-factor authentication"))';
// Each dialog is named by its title, or by the recovery codes only it holds: a dialog closing keeps its leave frame in
// the DOM for a moment, and the runs must not tell the dialogs apart by the order they were opened in.
const enableDialog = '.p-dialog:contains("Enable two-factor authentication")';
const recoveryDialog = '.p-dialog:has(.codes)';
const verifyDialog = '.p-dialog:contains("Enter Verification Code")';
const deactivateDialog = '.p-dialog:contains("Deactivate two-factor authentication")';

// A dialog caught between its closing classes and the end of its transition stays in the DOM invisible: drop it.
const dropLeavingDialogs = () => cy.document().then((doc) => {
    doc.querySelectorAll('.p-dialog-leave-active, .p-dialog-leave-to').forEach((element) => element.remove());
});
// The dialog shows the secret of the run, which changes every time and must not reach the docs: the answer is
// replaced with a fixed one before the dialog reads it, and the codes are computed from the real secret.
const shownSecret = 'JBSWY3DPEHPK3PXP';
// The profile page lists the account and network identifiers of the environment: the cards show fixed values instead.
const profileMasks = {
    '.profile-row:has(.profile-label:contains("Balance")) .profile-value': '14.44111783 ℏ',
    '.profile-row:has(.profile-label:contains("Account ID")) hedera-explorer': '0.0.1001',
    '.profile-row:has(.profile-label:contains("User Topic")) hedera-explorer': '0.0.1002',
    '.profile-row:has(.profile-label:contains("Init Topic")) hedera-explorer': '0.0.1003',
    '.profile-row:has(.profile-label:contains("DID")) .profile-value--truncate': 'did:hedera:testnet:8mVq3LkRt2XaYb6NfH4cZpW1sE7uDgJ5oKiA9TxBnC2y_0.0.1001',
};
const shownCodes = ['482913', '730562', '194807', '625139', '807465', '351278', '946520', '273841', '518694', '760315'];

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_MS = 30000;

/* eslint-disable no-bitwise -- the TOTP of the service is defined over bit operations */
function base32Decode(secret) {
    const bytes = [];
    let value = 0;
    let bits = 0;
    for (const character of secret) {
        if (character === '=') {
            continue;
        }
        value = (value << 5) | BASE32.indexOf(character);
        bits += 5;
        if (bits >= 8) {
            bytes.push((value >> (bits - 8)) & 0xff);
            bits -= 8;
        }
    }
    return Uint8Array.from(bytes);
}

// The TOTP of the service (time2fa): SHA-1, six digits, a 30 s step, the code of the step running now.
async function totpCode(secret) {
    const message = new Uint8Array(8);
    new DataView(message.buffer).setUint32(4, Math.floor(Date.now() / TOTP_STEP_MS));
    const key = await crypto.subtle.importKey('raw', base32Decode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
    const offset = hmac[hmac.length - 1] & 0x0f;
    const value = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
    return String(value % 1000000).padStart(6, '0');
}
/* eslint-enable no-bitwise */

// A code is valid only inside its step: submit it while at least ten seconds of the step are left.
// The wait can last up to ten seconds, as long as the default command timeout: allow a whole step.
const inFreshStep = () => cy.then({ timeout: TOTP_STEP_MS }, () => new Cypress.Promise((resolve) => {
    const wait = () => {
        if (Date.now() % TOTP_STEP_MS < TOTP_STEP_MS - 10000) {
            resolve();
        } else {
            setTimeout(wait, 250);
        }
    };
    wait();
}));

// The API token of the account: while 2FA is on, the login asks the authenticator code, and the specs hold the
// secret of the run, so they can answer it.
const accessToken = () => cy.env(['Password']).then(({ Password }) => {
    const signIn = (otp, attempt = 0) => cy.request({
        method: METHOD.POST,
        url: API.ApiServer + API.AccountsLogin,
        body: otp ? { username: registry, password: Password, otp } : { username: registry, password: Password },
        log: false,
    }).then((response) => {
        if (!response.body.otprequired) {
            return cy.request({ method: METHOD.POST, url: API.ApiServer + API.AccessToken, body: { refreshToken: response.body.refreshToken }, log: false })
                .then((token) => `Bearer ${token.body.accessToken}`);
        }
        if (!secret) {
            throw new Error('two-factor authentication is on for the account and this run does not hold its secret');
        }
        if (attempt >= 2) {
            throw new Error('the sign-in code was not accepted');
        }
        return totpCode(secret).then((code) => signIn(code, attempt + 1));
    });
    return signIn();
});

// The profile page keeps its settings behind the first-steps wizard until the account is confirmed, and the
// profile update asks for Hedera credentials, which an unconfirmed profile does not expose: give it new ones,
// as 000_accounts_creating does for an account that has none.
const ensureConfirmedProfile = () => accessToken().then((authorization) => {
    cy.request({ method: METHOD.GET, url: `${API.ApiServer}profiles/${registry}`, headers: { Authorization: authorization }, log: false })
        .then(({ body: profile }) => {
            if (profile.confirmed) {
                return;
            }
            cy.request({ method: METHOD.GET, url: API.ApiServer + API.RandomKey, headers: { Authorization: authorization }, log: false })
                .then(({ body: key }) => {
                    cy.request({
                        method: METHOD.PUT,
                        url: `${API.ApiServer}profiles/${registry}`,
                        headers: { Authorization: authorization },
                        body: {
                            didDocument: null,
                            useFireblocksSigning: false,
                            fireblocksConfig: { fireBlocksVaultId: '', fireBlocksAssetId: '', fireBlocksApiKey: '', fireBlocksPrivateiKey: '' },
                            didKeys: [],
                            hederaAccountId: key.id,
                            hederaAccountKey: key.key,
                            vcDocument: { geography: 'testGeography', law: 'testLaw', tags: 'testTags', type: 'StandardRegistry', '@context': [] },
                            confirmed: true,
                        },
                        log: false,
                    });
                });
        });
});

// The session token of the run if it has one, the login of the specs otherwise: the cleanup ends with the setting
// off whatever the run did.
const leaveTwoFactorOff = () => {
    if (sessionToken) {
        cy.request({ method: METHOD.POST, url: `${API.ApiServer}accounts/otp/deactivate`, headers: { Authorization: sessionToken }, body: '{}', log: false, failOnStatusCode: false });
    }
    return accessToken().then((authorization) => {
        cy.request({ method: METHOD.GET, url: `${API.ApiServer}accounts/otp/status`, headers: { Authorization: authorization }, log: false })
            .then(({ body }) => {
                if (body.enabled) {
                    cy.request({ method: METHOD.POST, url: `${API.ApiServer}accounts/otp/deactivate`, headers: { Authorization: authorization }, log: false });
                }
            });
    });
};

describe('Docs: multifactor authentication', () => {
    before(() => {
        ensureConfirmedProfile();
        leaveTwoFactorOff();
    });

    after(() => {
        leaveTwoFactorOff();
    });

    beforeEach(() => {
        useDocsLook(registry);
        cy.env(['Password']).then(({ Password }) => new HomePage().login(registry, Password));
    });

    it('shows the setting and its dialogs', () => {
        cy.intercept('GET', '**/accounts/otp/status', (request) => {
            sessionToken = request.headers.authorization;
        });
        cy.intercept('POST', '**/accounts/otp/generate', (request) => {
            request.continue((response) => {
                secret = response.body.secret;
                response.body.secret = shownSecret;
                response.body.url = `otpauth://totp/OS%20Guardian:${registry}?secret=${shownSecret}&issuer=OS%20Guardian`;
            });
        }).as('otpGenerate');

        // The whole page, so the text that points at the profile settings has its picture: the option boxed.
        cy.visit('/config');
        cy.get(toggleRow, { timeout: TIMEOUTS.backend }).should('be.visible');
        captureDoc('mfa-profile-page-off', { fullPage: true, highlight: toggleRow, step: null, replaceText: profileMasks });

        // The switch opens the enable dialog with the QR code and the key of the run.
        cy.get(`${toggleRow} p-toggleswitch`).click();
        cy.wait('@otpGenerate');
        cy.get(enableDialog).should('contain.text', 'Enable two-factor authentication');
        dropLeavingDialogs();
        captureDoc('mfa-enable-dialog', { target: enableDialog });

        // The code of the step running now confirms the setup; inFreshStep leaves ten seconds of the step,
        // far more than the round trip to the service.
        inFreshStep().then(() => totpCode(secret)).then((code) => {
            cy.get(`${enableDialog} .code-input`).clear();
            cy.get(`${enableDialog} .code-input`).type(code);
            cy.contains(`${enableDialog} button`, 'Enable').click();
        });
        // The enable dialog leaves while the recovery one opens: the recovery one is named by its codes, so the two
        // are told apart even while the first is still in the DOM.
        cy.get(recoveryDialog, { timeout: TIMEOUTS.ui }).should('contain.text', 'Save your recovery codes');

        // The codes are new at every run: show a fixed set instead of the ones of this one.
        cy.get(`${recoveryDialog} .codes > div`).should('have.length', shownCodes.length);
        cy.get(`${recoveryDialog} .codes > div`).each(($code, index) => $code.text(shownCodes[index]));
        dropLeavingDialogs();
        captureDoc('mfa-recovery-codes-dialog', { target: recoveryDialog });
        cy.contains(`${recoveryDialog} button`, 'Continue').click();

        // Signing in again asks the code of the authenticator app before the account opens.
        new HomePage().logOut();
        cy.env(['Password']).then(({ Password }) => {
            cy.get('[formcontrolname="login"]').type(registry);
            cy.get('[formcontrolname="password"]').type(Password);
            cy.get('button[label="Log In"]').click();
        });
        cy.get(verifyDialog).should('contain.text', 'Enter Verification Code');
        dropLeavingDialogs();
        captureDoc('mfa-login-verify-dialog', { target: verifyDialog });

        inFreshStep().then(() => totpCode(secret)).then((code) => {
            cy.get(`${verifyDialog} .code-input`).clear();
            cy.get(`${verifyDialog} .code-input`).type(code);
            cy.contains(`${verifyDialog} button`, 'Verify Code').click();
        });
        waitForLocationAwayFrom('/login');

        // Back on the profile the switch shows the enabled state, and turns the setting off after a confirmation.
        cy.visit('/config');
        cy.get(toggleRow, { timeout: TIMEOUTS.backend }).should('be.visible');
        dropLeavingDialogs();
        captureDoc('mfa-profile-page-on', { fullPage: true, highlight: toggleRow, step: null, replaceText: profileMasks });
        cy.get(`${toggleRow} p-toggleswitch`).click();
        cy.get(deactivateDialog).should('contain.text', 'Deactivate two-factor authentication');
        dropLeavingDialogs();
        captureDoc('mfa-disable-dialog', { target: deactivateDialog });
        cy.contains(`${deactivateDialog} button`, 'Deactivate').click();
        // The switch is the state the setting ends in: the dialog closing is its animation, not the product state.
        cy.get(`${toggleRow} input[type='checkbox']`).should('not.be.checked');
    });
});