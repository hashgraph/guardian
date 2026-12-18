import { randomInt } from '../../../support/random';
import { METHOD } from '../../../support/api/api-const';
import API from '../../../support/ApiUrls';
import * as Authorization from '../../../support/authorization';
import { TIMEOUTS } from '../../../support/CustomHelpers/timeouts';

context('Profiles', { tags: ['profiles', 'thirdPool', 'api-all', 'all', 'all-no-mgs'] }, () => {
    // Each run leaves a Standard Registry and a funded Hedera account behind: the product cannot delete either.
    const username = `ecdsaRegistry${randomInt(1000000)}`;

    it('Sets up a Standard Registry profile with an ECDSA Hedera account', () => {
        cy.env(['Password']).then(({ Password }) => {
            cy.request({
                method: METHOD.POST,
                url: API.ApiServer + API.AccountRegister,
                body: {
                    username,
                    password: Password,
                    password_confirmation: Password,
                    role: 'STANDARD_REGISTRY'
                }
            });
            cy.task('createEcdsaAccount', null, { timeout: TIMEOUTS.longOperation }).then((account) => {
                Authorization.getAccessTokenWithPass(username, Password).then((authorization) => {
                    cy.request({
                        method: METHOD.PUT,
                        url: API.ApiServer + API.Profiles + username,
                        headers: { authorization },
                        body: {
                            hederaAccountId: account.id,
                            hederaAccountKey: account.key,
                            vcDocument: {
                                geography: 'testGeography',
                                law: 'testLaw',
                                tags: 'testTags',
                                type: 'StandardRegistry',
                                '@context': []
                            }
                        },
                        timeout: TIMEOUTS.longOperation
                    })
                        .its('status')
                        .should('eq', 204);
                    cy.request({
                        method: METHOD.GET,
                        url: API.ApiServer + API.Profiles + username,
                        headers: { authorization }
                    }).then((response) => {
                        expect(response.body.confirmed).to.eq(true);
                        expect(response.body.failed).to.eq(false);
                        expect(response.body.hederaAccountId).to.eq(account.id);
                        expect(response.body.did).to.match(/^did:hedera:/);
                        expect(response.body.vcDocument).to.exist;
                    });
                });
            });
        });
    });
});
