// Prints, one INFO line per default account of the suite, its role, password and whether it can sign in on the gateway.
// Informational only: an account that does not exist yet is normal before `guardian:accounts:init` or the first test run.
//
//   node scripts/accounts-status.mjs <gateway url>
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

import { canSignIn, loadDefaultAccounts } from './accounts-init.mjs';

export async function describeAccount(gatewayUrl, account) {
    const prefix = `INFO  accounts  ${account.username} (${account.role}) password: ${account.password} - `;
    try {
        return prefix + (await canSignIn(gatewayUrl, account)
            ? 'can sign in'
            : 'cannot sign in: not registered, or another password (npm run guardian:accounts:init)');
    } catch (error) {
        return `${prefix}unknown: ${error.message}`;
    }
}

async function main([gatewayUrl]) {
    if (!gatewayUrl) throw new Error('usage: accounts-status.mjs <gateway url>');
    for (const account of loadDefaultAccounts()) console.log(await describeAccount(gatewayUrl, account));
}

if (import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
    await main(process.argv.slice(2)).catch((error) => {
        console.error(`error: ${error.message}`);
        process.exitCode = 1;
    });
}
