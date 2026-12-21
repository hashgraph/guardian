import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { inspect } from 'node:util';
import axios from 'axios';
import { JwtServicesValidator } from '@guardian/common/security/jwt-services-validator';
import { loadController, makeLogger, makeUser } from './_controller-harness.mjs';

describe('LoggerApi log downloads', () => {
    const payloadId = '8f9b5213-85d1-4b91-9591-46b0de9c9e83';
    const directLink = `http://logger-host:51234/${payloadId}`;
    const logs = [{ id: 'log-1', message: 'Policy started' }];
    const totalCount = 5;
    const credential = 'signed-download-token';
    let api;
    let logger;
    let requests;
    let signedSubjects;
    let verification;
    let httpsAgent;
    let failDownload;

    before(async () => {
        const { LoggerApi } = await loadController('../../dist/api/service/logger.js', {
            '#auth': { Auth: () => () => undefined, AuthUser: () => () => undefined },
            '#middlewares': new Proxy({}, { get: () => class {} }),
            '#helpers': {
                UseCache: () => () => undefined,
                UsersService: class {},
                InternalException: async (error, requestLogger) => {
                    requestLogger.error(error);
                    throw error;
                }
            },
            '@guardian/common/helpers/pino-logger': { PinoLogger: class {} }
        });
        logger = makeLogger();
        api = new LoggerApi({ getLogs: async () => ({ directLink, totalCount }) }, logger, {});
    });

    beforeEach(() => {
        verification = process.env.QM_VERIFICATION;
        httpsAgent = axios.defaults.httpsAgent;
        process.env.QM_VERIFICATION = 'true';
        requests = [];
        signedSubjects = [];
        failDownload = false;
        logger.errors.length = 0;
        mock.method(JwtServicesValidator, 'sign', async (subject) => {
            signedSubjects.push(subject);
            return credential;
        });
        mock.method(axios, 'get', async (url, options) => {
            requests.push({ url, options });
            if (process.env.QM_VERIFICATION !== 'false' &&
                options?.headers?.Authorization !== `Bearer ${credential}`) {
                throw new Error('The logs listener rejected the download');
            }
            if (failDownload) {
                throw Object.assign(new Error('Download failed'), { config: options });
            }
            return { data: options?.responseType === 'arraybuffer' ? Buffer.from(JSON.stringify(logs)) : logs };
        });
    });

    afterEach(() => {
        mock.restoreAll();
        if (httpsAgent === undefined) {
            delete axios.defaults.httpsAgent;
        } else {
            axios.defaults.httpsAgent = httpsAgent;
        }
        if (verification === undefined) {
            delete process.env.QM_VERIFICATION;
        } else {
            process.env.QM_VERIFICATION = verification;
        }
    });

    it('signs the logs payload ID and returns the rows and total count', async () => {
        assert.deepEqual(await api.getLogs(makeUser(), {}), { logs, totalCount });
        assert.deepEqual(signedSubjects, [payloadId]);
        assert.equal(requests.length, 1);
        assert.equal(requests[0].url, directLink);
        assert.equal(requests[0].options.headers.Authorization, `Bearer ${credential}`);
        assert.equal(requests[0].options.maxRedirects, 0);
    });

    it('still returns logs without a download credential when verification is disabled', async () => {
        process.env.QM_VERIFICATION = 'false';
        assert.deepEqual(await api.getLogs(makeUser(), {}), { logs, totalCount });
        assert.deepEqual(signedSubjects, []);
        assert.equal(requests[0].options?.headers?.Authorization, undefined);
    });

    it('does not hand the download credential to the API error logger', async () => {
        failDownload = true;
        await assert.rejects(api.getLogs(makeUser(), {}), /Failed to download large payload/);
        assert.equal(logger.errors.length, 1);
        assert.ok(!inspect(logger.errors, { depth: null }).includes(credential));
    });
});
