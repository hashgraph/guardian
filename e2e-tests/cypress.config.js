const { defineConfig } = require('cypress');
const { verifyDownloadTasks } = require('cy-verify-downloads');
const { snapshotHbarBalances } = require('./cypress/tasks/hbarBalances');
const { createSuiteChangeStopper, policyServiceLogDir } = require('./cypress/tasks/policyProcesses');

const MIN_SR_USER_HBAR_BALANCE = 10;

// The fake registry (scripts/registry-stub.mjs, README "Fake registry") lives as long as the Cypress process.
// When something already listens on its port (`scripts/local-guardian.sh services-up` started one), that one is used.
async function startRegistryStub(config) {
    const { start } = await import('./scripts/registry-stub.mjs');
    try {
        const stub = await start(Number(config.expose.registryStubPort), { apiKey: config.expose.registryStubKey });
        console.log(`[registry stub] listening on ${stub.url}`);
        return stub;
    } catch (error) {
        if (error.code !== 'EADDRINUSE') {
            throw error;
        }
        console.log(`[registry stub] port ${config.expose.registryStubPort} is taken, assuming a stub is already running`);
        return null;
    }
}

// Balances read before the first spec, so `reportHbarSpend` can subtract from them afterwards.
let hbarBalancesAtStart = new Map();

// Warns if the registry cannot afford a run, and records the starting balances.
// Runs once per full test run (not per spec) since it is wired to the
// `before:run` node event rather than a cypress/support hook.
async function checkSrUserHbarBalance(config) {
    hbarBalancesAtStart = await snapshotHbarBalances(config);

    const username = config.expose.SRUser;
    const hbarBalance = hbarBalancesAtStart.get(username);

    if (hbarBalance === undefined) {
        console.warn(`[HBAR balance check] Skipped: could not read ${username}'s HBAR balance`);
        return;
    }

    console.log(`[HBAR balance check] ${username} balance: ${hbarBalance} Hbar`);
    if (hbarBalance < MIN_SR_USER_HBAR_BALANCE) {
        console.warn(
            `\n[HBAR balance check] WARNING: ${username}'s HBAR balance (${hbarBalance}) is below the ` +
            `recommended minimum of ${MIN_SR_USER_HBAR_BALANCE} Hbar. Tests that deploy contracts or ` +
            `perform other HBAR-costly operations may fail with INSUFFICIENT_PAYER_BALANCE.\n`
        );
    }
}

// Prints what the run cost, per account and in total.
// The figure is a balance delta rather than a sum of transaction fees, so it also captures HBAR
// moved between accounts; on accounts that only ever pay fees the two coincide.
async function reportHbarSpend(config) {
    if (!hbarBalancesAtStart.size) {
        return;
    }
    const balancesAtEnd = await snapshotHbarBalances(config);
    const rows = [];
    let total = 0;

    for (const [username, before] of hbarBalancesAtStart) {
        const after = balancesAtEnd.get(username);
        if (after === undefined) {
            rows.push({ username, spent: 'unread' });
            continue;
        }
        const spent = before - after;
        total += spent;
        rows.push({ username, before, after, spent: spent.toFixed(8) });
    }

    console.log('\n[HBAR spend] HBAR used by this run, per account:');
    for (const row of rows) {
        if (row.spent === 'unread') {
            console.log(`[HBAR spend]   ${row.username}: balance could not be read at the end of the run`);
        } else {
            console.log(`[HBAR spend]   ${row.username}: ${row.spent} Hbar (${row.before} -> ${row.after})`);
        }
    }
    console.log(`[HBAR spend] Total: ${total.toFixed(8)} Hbar\n`);
}

module.exports = defineConfig({
    expose: require('./cypress.expose.json'),
    video: false,
    watchForFileChanges: false,
    defaultCommandTimeout: 10000,
    e2e: {
        experimentalRunAllSpecs: true,
        specPattern: [
            'cypress/e2e/api-tests/000_accounts_creating/*.cy.js',
            'cypress/e2e/api-tests/000_accounts_tests/*.cy.js',
            'cypress/e2e/api-tests/001_demo/*.cy.js',
            'cypress/e2e/api-tests/002_external/*.cy.js',
            'cypress/e2e/api-tests/003_ipfs/*.cy.js',
            'cypress/e2e/api-tests/004_logs/*.cy.js',
            'cypress/e2e/api-tests/005_profiles/*.cy.js',
            'cypress/e2e/api-tests/006_settings/*.cy.js',
            'cypress/e2e/api-tests/007_modules/*.cy.js',
            'cypress/e2e/api-tests/008_artifacts/*.cy.js',
            'cypress/e2e/api-tests/009_policies/*.cy.js',
            'cypress/e2e/api-tests/010_tokens/*.cy.js',
            'cypress/e2e/api-tests/011_schemas/*.cy.js',
            'cypress/e2e/api-tests/012_analytics/*.cy.js',
            'cypress/e2e/api-tests/013_contracts/*.cy.js',
            'cypress/e2e/api-tests/014_tags/*.cy.js',
            'cypress/e2e/api-tests/015_trustchains/*.cy.js',
            'cypress/e2e/api-tests/016_policies_tests_and_flows/*.cy.js',
            'cypress/e2e/api-tests/017_indexer/*.cy.js',
            'cypress/e2e/api-tests/018_worker_tasks/*.cy.js',
            'cypress/e2e/api-tests/019_themes/*.cy.js',
            'cypress/e2e/api-tests/020_branding/*.cy.js',
            'cypress/e2e/api-tests/021_notifications/*.cy.js',
            'cypress/e2e/api-tests/022_wizard/*.cy.js',
            'cypress/e2e/api-tests/023_permissions/*.cy.js',
            'cypress/e2e/api-tests/024_formulas/*.cy.js',
            'cypress/e2e/api-tests/025_policy_labels/*.cy.js',
            'cypress/e2e/api-tests/026_remote_policy/*.cy.js',
            'cypress/e2e/api-tests/031_external_connections/*.cy.js',
            'cypress/e2e/api-tests/032_external_data_sources/*.cy.js',
            'cypress/e2e/dr-test/*.cy.js',
            'cypress/e2e/ui-tests/specs/00_account_creating/*.cy.js',
            'cypress/e2e/ui-tests/specs/00_account_registration/*.cy.js',
            'cypress/e2e/ui-tests/specs/01_administration/*.cy.js',
            'cypress/e2e/ui-tests/specs/02_policies/*.cy.js',
            'cypress/e2e/ui-tests/specs/03_artifacts/*.cy.js',
            'cypress/e2e/ui-tests/specs/04_contracts/*.cy.js',
            'cypress/e2e/ui-tests/specs/05_modules/*.cy.js',
            'cypress/e2e/ui-tests/specs/06_policy_schemas/*.cy.js',
            'cypress/e2e/ui-tests/specs/07_system_schemas/*.cy.js',
            'cypress/e2e/ui-tests/specs/08_tag_schemas/*.cy.js',
            'cypress/e2e/ui-tests/specs/09_tokens/*.cy.js',
            'cypress/e2e/ui-tests/specs/10_schema_validation/*.cy.js',
            '**/*.cy.js',
        ],
        reporter: 'cypress-multi-reporters',
        reporterOptions: {
            configFile: 'reporter-config.js',
        },
        async setupNodeEvents(on, config) {
            require('@cypress/grep/plugin').plugin(config);
            require('cypress-mochawesome-reporter/plugin')(on);
            const registryStub = await startRegistryStub(config);
            on('before:run', () => checkSrUserHbarBalance(config));
            on('after:run', async () => {
                await reportHbarSpend(config);
                await registryStub?.stop();
            });
            if (process.env.STOP_POLICIES_BETWEEN_SUITES === '1') {
                const natsServer = process.env.STOP_POLICIES_NATS;
                if (!natsServer) {
                    throw new Error('STOP_POLICIES_BETWEEN_SUITES=1 needs STOP_POLICIES_NATS (host:port), which scripts/local-guardian.sh sets');
                }
                const logDir = policyServiceLogDir(process.env);
                const beforeSpec = createSuiteChangeStopper(async () => {
                    const { stopPolicies } = await import('./scripts/stop-policies.mjs');
                    await stopPolicies(logDir, natsServer);
                });
                on('before:spec', (spec) => beforeSpec(spec.relative));
            }
            on('task', verifyDownloadTasks);
            on('task', {
                checkFile(partialName) {
                    const fs = require('fs');
                    const files = fs.readdirSync(config.expose.downloadFolder);
                    const matchingFiles = files.filter(file => file.includes(partialName));
                    return matchingFiles.length > 0;
                },
            });
            on('task', {
                forgetRegistry(did) {
                    return require('./cypress/tasks/forgetRegistry').forgetRegistry(config, did);
                },
            });
            on('task', {
                async createEcdsaAccount() {
                    const { AccountCreateTransaction, Client, Hbar, PrivateKey } = require('@hiero-ledger/sdk');
                    const network = config.expose.hederaNet;
                    let client;
                    let mirrorUrl;
                    if (network === 'testnet') {
                        client = Client.forTestnet();
                        mirrorUrl = 'https://testnet.mirrornode.hedera.com';
                    } else if (network === 'localnode') {
                        const solo = await import('./scripts/solo-network.mjs');
                        const endpoints = solo.soloClientEndpoints(process.env.INFRA_HOST);
                        client = Client.forNetwork(endpoints.network);
                        mirrorUrl = endpoints.mirrorUrl;
                    } else {
                        throw new Error(`createEcdsaAccount supports hederaNet testnet and localnode, got "${network}"`);
                    }
                    client.setOperator(config.expose.operatorId, PrivateKey.fromString(config.env.operatorKey));
                    try {
                        const key = PrivateKey.generateECDSA();
                        const response = await new AccountCreateTransaction()
                            .setKeyWithoutAlias(key.publicKey)
                            .setInitialBalance(new Hbar(50))
                            .execute(client);
                        const { accountId } = await response.getReceipt(client);
                        const id = accountId.toString();
                        const deadline = Date.now() + 60000;
                        while (!(await fetch(`${mirrorUrl}/api/v1/accounts/${id}`)).ok) {
                            if (Date.now() > deadline) {
                                throw new Error(`The mirror node did not list account ${id} within 60 s`);
                            }
                            await new Promise((resolve) => setTimeout(resolve, 1000));
                        }
                        return { id, key: key.toStringDer() };
                    } finally {
                        client.close();
                    }
                },
            });
            on('task', {
                log(message) {
                    console.log(message)
                    return null
                }
            })
            on('task', {
                fireAndForget({ url, method, data, headers }) {
                    fetch(url, {
                        method,
                        body: JSON.stringify(data),
                        headers,
                    });
                    return null;
                },
            });
            return config;
        },
    }
});
