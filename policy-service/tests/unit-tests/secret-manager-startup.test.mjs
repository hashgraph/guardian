import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempDisposableSync, openSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const serviceRoot = fileURLToPath(new URL('../../', import.meta.url));
const connectionAttemptMessage = 'Unexpected connection attempt during startup';
const connectionGuard = `data:text/javascript,${encodeURIComponent(`
    import { writeSync } from 'node:fs';
    import { Socket } from 'node:net';

    Socket.prototype.connect = function () {
        writeSync(2, ${JSON.stringify(`${connectionAttemptMessage}\n`)});
        process.exit(97);
    };
`)}`;

describe('@unit secret manager setting at startup', function () {
    this.timeout(30000);

    it('stops before connecting to anything when SECRET_MANAGER is not a known name', () => {
        using logDirectory = mkdtempDisposableSync(join(tmpdir(), 'guardian-secret-manager-'));
        const logPath = join(logDirectory.path, 'startup.log');
        const logFd = openSync(logPath, 'w');
        try {
            const result = spawnSync(process.execPath, ['--import', connectionGuard, 'dist/index.js'], {
                cwd: serviceRoot,
                env: {
                    ...process.env,
                    OVERRIDE: 'false',
                    SECRET_MANAGER: 'AWS',
                    DB_HOST: 'mongodb://127.0.0.1:1',
                    DB_LOGGER_HOST: 'mongodb://127.0.0.1:1',
                    MQ_ADDRESS: '192.0.2.1',
                    GUARDIAN_ENV: '',
                    PYTHON_SANDBOX_TIMEOUT_MS: '120000',
                    DRY_RUN_BLOCK_TIMEOUT_MS: '180000',
                },
                stdio: ['ignore', logFd, logFd],
                timeout: 20000,
                killSignal: 'SIGKILL',
            });
            assert.equal(result.error, undefined);
            assert.equal(result.signal, null, 'The service kept starting instead of stopping');
            const output = readFileSync(logPath, 'utf8');
            assert.ok(!output.includes(connectionAttemptMessage), output);
            assert.notEqual(result.status, 0);
            assert.match(output, /Invalid Secret Manager Type for SECRET_MANAGER\. Valid values: hcp, aws, gcp, azure, oldstyle, or leave it empty for the database vault/);
        } finally {
            closeSync(logFd);
        }
    });
});
