// Deletes the policies of the local stack whose name starts with one of the given prefixes, with their formulas.
// A failed docs spec stops the run before its `after` hook, so its copy of the demo policy stays on the stack:
// run this to remove it.
// Usage: node scripts/docs-demo-cleanup.mjs "Docs 3.8 demo"
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const E2E_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = process.env.GUARDIAN_API ?? 'http://127.0.0.1:3002';
const POLL_INTERVAL_MS = 500;

// A published policy cannot be deleted, so the copies the Schema Rules specs publish stay behind.
export const policiesToDelete = (policies, prefixes) => policies.filter((policy) => policy.status !== 'PUBLISH' && prefixes.some((prefix) => policy.name.startsWith(prefix)));

async function call(token, method, route, body) {
    const response = await fetch(api + route, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) {
        throw new Error(`${method} ${route}: ${response.status} ${text.slice(0, 500)}`);
    }
    return text ? JSON.parse(text) : null;
}

async function deletePolicy(token, policy) {
    for (const formula of await call(token, 'GET', `/formulas?policyId=${policy.id}`)) {
        await call(token, 'DELETE', `/formulas/${formula.id}`);
    }
    if (policy.status === 'DRY-RUN') {
        await call(token, 'PUT', `/policies/${policy.id}/draft`);
    }
    const { taskId } = await call(token, 'DELETE', `/policies/push/${policy.id}`);
    for (let task = await call(token, 'GET', `/tasks/${taskId}`); !task.info?.completed; task = await call(token, 'GET', `/tasks/${taskId}`)) {
        if (task.info?.failed || task.error) {
            throw new Error(`Deleting ${policy.name}: ${JSON.stringify(task.error ?? task.info)}`);
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
}

async function main(prefixes) {
    if (!prefixes.length) {
        throw new Error('Give at least one policy name prefix');
    }
    const { Password } = JSON.parse(fs.readFileSync(path.join(E2E_DIR, 'cypress.env.json'), 'utf8'));
    const { refreshToken } = await call(null, 'POST', '/accounts/login', { username: 'StandardRegistry', password: Password });
    const { accessToken } = await call(null, 'POST', '/accounts/access-token', { refreshToken });
    for (const policy of policiesToDelete(await call(accessToken, 'GET', '/policies?pageIndex=0&pageSize=1000'), prefixes)) {
        await deletePolicy(accessToken, policy);
        console.log(`deleted ${policy.name} (${policy.id})`);
    }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    await main(process.argv.slice(2));
}
