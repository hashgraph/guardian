import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { afterEach, describe, it } from 'node:test';

import { createSandbox } from './script-sandbox.mjs';

describe('local-guardian.sh build', () => {
    let sandbox;
    afterEach(() => { sandbox.remove(); });

    it('installs the workspace with the vendored Yarn release, then builds every package of the stack', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr, commands } = sandbox.run(['build']);
        assert.equal(status, 0, stderr);
        const yarn = `node ${path.join(sandbox.root, '.yarn/releases/yarn-9.9.9.cjs')}`;
        assert.equal(commands[0], `${yarn} install --immutable`);
        assert.ok(commands[1].startsWith(`${yarn} workspaces foreach -A --topological-dev `) && commands[1].endsWith(' run build'), commands[1]);
        for (const workspace of ['@guardian/interfaces', '@guardian/common', '@guardian/hedera', 'worker-service', 'api-gateway']) {
            assert.ok(commands[1].includes(`--include ${workspace}`), commands[1]);
        }
    });

    it('builds only the packages named', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr, commands } = sandbox.run(['build', '@guardian/interfaces']);
        assert.equal(status, 0, stderr);
        assert.equal(commands[1].match(/--include /g).length, 1, commands[1]);
        assert.ok(commands[1].includes('--include @guardian/interfaces'), commands[1]);
    });

    it('does not build when the workspace install fails', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, commands } = sandbox.run(['build'], { failingCommand: 'install --immutable' });
        assert.notEqual(status, 0);
        assert.equal(commands.length, 1, commands.join('\n'));
    });

    it('fails loudly when .yarnrc.yml names no Yarn release', () => {
        sandbox = createSandbox('local-guardian.sh', { yarnrc: 'nodeLinker: node-modules\n' });
        const { status, stderr, commands } = sandbox.run(['build']);
        assert.notEqual(status, 0);
        assert.match(stderr, /no yarnPath/);
        assert.deepEqual(commands, []);
    });
});

describe('local-guardian.sh build of the frontend', () => {
    let sandbox;
    afterEach(() => { sandbox.remove(); });

    it('installs and builds the frontend after the Guardian packages when no package is named', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr, commands } = sandbox.run(['build']);
        assert.equal(status, 0, stderr);
        assert.deepEqual(commands.slice(-2), ['npm ci', 'npx ng build --configuration production']);
        assert.ok(commands.some((command) => command.includes('workspaces foreach')), commands.join('\n'));
    });

    it('builds only the frontend when it is the only package named', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr, commands } = sandbox.run(['build', 'frontend']);
        assert.equal(status, 0, stderr);
        assert.deepEqual(commands, ['npm ci', 'npx ng build --configuration production']);
    });

    it('builds the named packages and the frontend when both are named', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr, commands } = sandbox.run(['build', '@guardian/interfaces', 'frontend']);
        assert.equal(status, 0, stderr);
        assert.equal(commands[1].match(/--include /g).length, 1, commands[1]);
        assert.deepEqual(commands.slice(-2), ['npm ci', 'npx ng build --configuration production']);
    });

    it('does not build the frontend when the Guardian build fails', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, commands } = sandbox.run(['build'], { failingCommand: 'run build' });
        assert.notEqual(status, 0);
        assert.ok(!commands.includes('npm ci'), commands.join('\n'));
    });
});

describe('local-guardian.sh status', () => {
    let sandbox;
    afterEach(() => { sandbox.remove(); });

    it('fails and says what to run when the network was never created', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stdout, stderr } = sandbox.run(['status']);
        assert.notEqual(status, 0);
        assert.match(stdout, /^FAIL {2}solo +network settings in \.solo\/solo\.env \(npm run solo:up\)$/m);
        assert.match(stderr, /some checks failed/);
    });

    it('names a recorded service that is no longer running, with its log', () => {
        sandbox = createSandbox('local-guardian.sh');
        const logDir = path.join(sandbox.root, 'e2e-tests', '.local', 'logs');
        fs.mkdirSync(logDir, { recursive: true });
        fs.writeFileSync(path.join(logDir, 'pids'), `${process.pid} logger-service#1\n999999 queue-service#1\n`);
        const { status, stdout } = sandbox.run(['status']);
        assert.notEqual(status, 0);
        assert.match(stdout, new RegExp(`^OK {4}services +logger-service#1 \\(pid ${process.pid}\\) running`, 'm'));
        assert.match(stdout, /^FAIL {2}services +queue-service#1 \(pid 999999\) running; log \.local\/logs\/queue-service-1\.log$/m);
    });
});

describe('local-guardian.sh accounts-init', () => {
    let sandbox;
    afterEach(() => { sandbox.remove(); });

    it('does not create accounts when the stack is not ready', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr, commands } = sandbox.run(['accounts-init']);
        assert.notEqual(status, 0);
        assert.match(stderr, /the stack is not ready/);
        assert.ok(!commands.some((command) => command.includes('accounts-init.mjs')), commands.join('\n'));
    });
});

describe('local-guardian.sh stop-policies', () => {
    let sandbox;
    afterEach(() => {
        sandbox.remove();
        delete process.env.INFRA_HOST;
    });

    it('stops the policy processes of the services in .local/logs through the NATS of the infra', () => {
        sandbox = createSandbox('local-guardian.sh');
        process.env.INFRA_HOST = '10.1.2.3';
        const { status, stderr, commands } = sandbox.run(['stop-policies']);
        assert.equal(status, 0, stderr);
        const e2eDir = path.join(sandbox.root, 'e2e-tests');
        assert.deepEqual(commands, [`node ${e2eDir}/scripts/stop-policies.mjs ${e2eDir}/.local/logs 10.1.2.3:4222`]);
    });

    it('fails when a policy process could not be stopped', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status } = sandbox.run(['stop-policies'], { failingCommand: 'stop-policies.mjs' });
        assert.notEqual(status, 0);
    });
});

describe('local-guardian.sh infra-down', () => {
    let sandbox;
    afterEach(() => { sandbox.remove(); });

    it('says which infra containers it removes and which were not there', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr, stdout } = sandbox.run(['infra-down'], { failingCommand: 'container inspect guardian-e2e-ipfs' });
        assert.equal(status, 0, stderr);
        assert.deepEqual(stdout.trimEnd().split('\n'), [
            'removing guardian-e2e-cache',
            'removing guardian-e2e-nats',
            'removing guardian-e2e-mongo',
            'guardian-e2e-ipfs is not there',
        ]);
    });

    it('fails when docker does not answer', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr } = sandbox.run(['infra-down'], { failingCommand: 'docker info' });
        assert.notEqual(status, 0);
        assert.match(stderr, /docker is not reachable/);
    });
});

describe('local-guardian.sh frontend', () => {
    let sandbox;
    afterEach(() => { sandbox.remove(); });

    const addFrontendBuild = () => {
        const distDir = path.join(sandbox.root, 'frontend', 'dist', 'guardian', 'browser');
        fs.mkdirSync(distDir, { recursive: true });
        fs.writeFileSync(path.join(distDir, 'index.html'), '<html></html>');
    };

    it('up builds the frontend before starting anything when it was never built', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { commands } = sandbox.run(['up'], { failingCommand: 'docker' });
        assert.deepEqual(commands.slice(0, 2), ['npm ci', 'npx ng build --configuration production']);
        assert.ok(!commands.some((command) => command.startsWith('docker run')), commands.join('\n'));
    });

    it('up does not rebuild a frontend that is already built', () => {
        sandbox = createSandbox('local-guardian.sh');
        addFrontendBuild();
        const { commands } = sandbox.run(['up'], { failingCommand: 'docker' });
        assert.ok(!commands.includes('npm ci'), commands.join('\n'));
    });

    it('frontend-up refuses to start without a frontend build', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stderr, commands } = sandbox.run(['frontend-up']);
        assert.notEqual(status, 0);
        assert.match(stderr, /no frontend build/);
        assert.deepEqual(commands, []);
    });

    // The script serves on the fixed port 4200, so a frontend left running there changes the outcome.
    const isFrontendPortFree = () => new Promise((resolve) => {
        const probe = net.connect(4200, '127.0.0.1');
        probe.on('connect', () => { probe.destroy(); resolve(false); });
        probe.on('error', () => resolve(true));
    });

    it('frontend-up reports the web server that exits at startup, with its log', async (context) => {
        sandbox = createSandbox('local-guardian.sh');
        if (!await isFrontendPortFree()) return context.skip('port 4200 is in use');
        addFrontendBuild();
        const { status, stderr, commands } = sandbox.run(['frontend-up']);
        assert.notEqual(status, 0);
        assert.match(stderr, /exited at startup, see \.local\/logs\/frontend\.log/);
        assert.deepEqual(commands, [`node ${path.join(sandbox.root, 'e2e-tests/scripts/serve-frontend.mjs')}`]);
    });

    it('frontend-down does nothing when no web server was started', () => {
        sandbox = createSandbox('local-guardian.sh');
        const { status, stdout } = sandbox.run(['frontend-down']);
        assert.equal(status, 0);
        assert.equal(stdout, '');
    });
});
