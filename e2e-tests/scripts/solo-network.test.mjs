import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { PrivateKey } from '@hiero-ledger/sdk';

import { extraCaCertPath, removeSoloState, renderSoloEnv, selectGenesisAccount, soloClientEndpoints } from './solo-network.mjs';

const genesisKey = PrivateKey.generateED25519().toStringDer();

const accountsFixture = {
    systemAccounts: [{ name: 'Operator', accountId: '0.0.2', privateKey: genesisKey }],
    createdAccounts: [{ accountId: '0.0.1002', privateKey: '0xaa', group: 'ecdsa-alias' }],
};

describe('selectGenesisAccount', () => {
    it('returns the genesis account and its key', () => {
        assert.deepEqual(selectGenesisAccount(accountsFixture), { accountId: '0.0.2', privateKey: genesisKey });
    });

    it('fails loudly when the genesis account carries no private key', () => {
        const withoutKey = { systemAccounts: [{ name: 'Operator', accountId: '0.0.2' }] };
        assert.throws(() => selectGenesisAccount(withoutKey), /no genesis account with a private key/);
    });

    it('fails loudly when systemAccounts is missing', () => {
        assert.throws(() => selectGenesisAccount({}), /no genesis account with a private key/);
    });
});

describe('soloClientEndpoints', () => {
    for (const [override, inContainer, host] of [
        [undefined, false, '127.0.0.1'],
        ['', true, 'host.docker.internal'],
        ['solo.example', false, 'solo.example'],
        ['127.0.0.1', true, '127.0.0.1'],
    ]) {
        it(`routes consensus and mirror traffic to ${host} ${inContainer ? 'inside' : 'outside'} a container`, () => {
            assert.deepEqual(soloClientEndpoints(override, inContainer), {
                network: { [`${host}:35211`]: '0.0.3' },
                mirrorUrl: `http://${host}:38081`,
            });
        });
    }
});

describe('renderSoloEnv', () => {
    const rendered = renderSoloEnv({ operatorId: '0.0.1012', operatorKey: 'der-key' });
    const lines = rendered.trimEnd().split('\n');

    it('points Guardian at the localnode network through the override variables', () => {
        assert.ok(lines.includes("HEDERA_NET='localnode'"));
        assert.ok(lines.includes("OVERRIDE_NETWORK_CONFIGURATION='true'"));
        assert.ok(lines.includes(`OVERRIDE_HEDERA_CONSENSUS_NODES='{"127.0.0.1:35211":"0.0.3"}'`));
        assert.ok(lines.includes(`OVERRIDE_HEDERA_MIRROR_NODES='["http://127.0.0.1:38081"]'`));
    });

    it('carries the operator and an empty initialization topic', () => {
        assert.ok(lines.includes("OPERATOR_ID='0.0.1012'"));
        assert.ok(lines.includes("OPERATOR_KEY='der-key'"));
        assert.ok(lines.includes("INITIALIZATION_TOPIC_ID=''"));
    });

    it('survives being sourced by a shell unchanged', () => {
        const script = `set -a\n${rendered}printf '%s' "$OVERRIDE_HEDERA_CONSENSUS_NODES"`;
        const sourced = spawnSync('sh', ['-c', script], { encoding: 'utf8' });
        assert.equal(sourced.stdout, '{"127.0.0.1:35211":"0.0.3"}');
    });

    it('ends with a newline so the upload script can append its lines', () => {
        assert.ok(rendered.endsWith('\n'));
    });
});

describe('extraCaCertPath', () => {
    it('is undefined when no CA is configured', () => {
        assert.equal(extraCaCertPath({}), undefined);
    });

    it('resolves an existing file to an absolute path', () => {
        assert.equal(extraCaCertPath({ SOLO_EXTRA_CA_CERT: 'package.json' }), path.resolve('package.json'));
    });

    it('fails loudly when the file does not exist', () => {
        assert.throws(() => extraCaCertPath({ SOLO_EXTRA_CA_CERT: '/nonexistent/ca.pem' }), /does not exist/);
    });
});

describe('removeSoloState', () => {
    let stateDir;

    function writeState(relativePath, contents = 'contents') {
        const target = path.join(stateDir, relativePath);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, contents);
    }

    beforeEach(() => {
        stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'solo-state-'));
        writeState('solo.env', "OPERATOR_ID='0.0.1002'");
        writeState(path.join('home', 'local-config.yaml'), 'clusterRefs: {}');
        writeState(path.join('home', 'image-cache-warm-up.json'), '{"outcome":"pulled"}');
        writeState(path.join('home', 'cache', 'images', 'consensus-node.tar'), 'image-bytes');
        writeState(path.join('home', 'logs', 'solo-log.txt'), 'log line');
    });

    afterEach(() => {
        fs.rmSync(stateDir, { recursive: true, force: true });
    });

    it('keeps the kept paths and their parents and removes the rest', () => {
        removeSoloState(stateDir, [
            path.join(stateDir, 'home', 'cache'),
            path.join(stateDir, 'home', 'image-cache-warm-up.json'),
        ]);

        assert.equal(fs.readFileSync(path.join(stateDir, 'home', 'cache', 'images', 'consensus-node.tar'), 'utf8'), 'image-bytes');
        assert.ok(fs.existsSync(path.join(stateDir, 'home', 'image-cache-warm-up.json')));
        assert.ok(!fs.existsSync(path.join(stateDir, 'solo.env')));
        assert.ok(!fs.existsSync(path.join(stateDir, 'home', 'local-config.yaml')));
        assert.ok(!fs.existsSync(path.join(stateDir, 'home', 'logs')));
    });

    it('removes the whole directory when nothing is kept', () => {
        removeSoloState(stateDir);

        assert.ok(!fs.existsSync(stateDir));
    });

    it('removes the whole directory when the kept paths do not exist', () => {
        removeSoloState(stateDir, [path.join(stateDir, 'home', 'cache-gone')]);

        assert.ok(!fs.existsSync(stateDir));
    });

    it('does nothing when the state directory is missing', () => {
        const missing = path.join(stateDir, 'never-created');

        removeSoloState(missing);

        assert.ok(!fs.existsSync(missing));
    });
});
