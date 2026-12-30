/** Loads the compiled code of a Guardian checkout, given by GUARDIAN_HOME. */
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const home = process.env.GUARDIAN_HOME && path.resolve(process.env.GUARDIAN_HOME);
if (!home) { throw new Error('set GUARDIAN_HOME to a checkout of Guardian with compiled services, see the README'); }
Object.assign(process.env, { DB_HOST: 'memory', DB_DATABASE: 'memory', HEDERA_NET: 'testnet' });
process.chdir(path.join(home, 'policy-service')); // the services read their package.json
export const load = (file) => import(pathToFileURL(path.join(home, file)).href);
