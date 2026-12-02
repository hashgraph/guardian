import assert from 'node:assert/strict';
import { canReadSchema, Permissions, SchemaCategory } from '@guardian/interfaces';
import {
    FakeEntityOwner, internalExceptionRethrow, loadController, makeCacheService, makeLogger, makeUser
} from './_controller-harness.mjs';

describe('Schema reference validation endpoint', function () {
    this.timeout(60000);
    const user = makeUser({ permissions: [Permissions.SCHEMAS_SCHEMA_UPDATE] });
    const request = { schemas: [{ document: { $id: '#child', properties: {} } }] };
    let api;
    let findings;
    let forwarded;
    let storedSchemas;

    before(async () => {
        const { SchemaApi } = await loadController('../../dist/api/service/schema.js', {
            '#helpers': {
                UseCache: () => () => undefined,
                Guardians: class {
                    async validateSchemaReferences(input, owner, category) {
                        forwarded.push({ input, owner: owner.owner, category });
                        if (input.schemaId) {
                            const schema = storedSchemas.find(row => row.id === input.schemaId
                                && (!category || (row.category === SchemaCategory.SYSTEM) === (category === 'system')));
                            if (!schema || !canReadSchema(schema, owner)) {
                                throw new Error('Schema not found.');
                            }
                        }
                        return findings;
                    }
                },
                CacheService: class {},
                InternalException: internalExceptionRethrow,
                ONLY_SR: '',
                EntityOwner: FakeEntityOwner
            },
            '#auth': { Auth: () => () => undefined, AuthUser: () => () => undefined },
            '#middlewares': new Proxy({}, { get: () => class {} }),
            '@guardian/common/helpers/pino-logger': { PinoLogger: class {} }
        });
        api = new SchemaApi(makeCacheService(), makeLogger());
    });

    beforeEach(() => {
        findings = [];
        forwarded = [];
        storedSchemas = [];
    });

    it('returns an empty list and forwards the caller and the batch', async () => {
        assert.deepEqual(await api.validateReferences(user, request), { warnings: [] });
        assert.deepEqual(forwarded, [{ input: request, owner: user.did, category: 'regular' }]);
    });

    it('returns warnings without treating the request as an error', async () => {
        findings = [{ level: 'warning', message: 'A condition uses a missing child field.' }];
        assert.deepEqual(await api.validateReferences(user, request), { warnings: findings });
    });

    it('looks up an active system schema for saved Validate with regular schema permissions', async () => {
        const reader = makeUser({ permissions: [Permissions.SCHEMAS_SCHEMA_READ] });
        const schemaId = '1234567890abcdef12345678';
        storedSchemas.push({ id: schemaId, category: SchemaCategory.SYSTEM, system: true, active: true });
        assert.deepEqual(await api.validateReferences(reader, { schemaId }), { warnings: [] });
        assert.deepEqual(forwarded, [{ input: { schemaId }, owner: reader.did, category: undefined }]);
    });

    it('keeps the category restriction for schema publication', async () => {
        const schemaId = '1234567890abcdef12345678';
        const publish = { schemaId, action: 'publish' };
        storedSchemas.push({ id: schemaId, category: SchemaCategory.SYSTEM, system: true, active: true });
        await assert.rejects(api.validateReferences(user, publish), /Schema not found/);
        assert.deepEqual(forwarded, [{ input: publish, owner: user.did, category: 'regular' }]);
    });

    it('returns the error text and all findings when any reference blocks the action', async () => {
        findings = [{ level: 'error', message: 'A required child field is missing.' },
            { level: 'warning', message: 'A condition uses a missing child field.' }];
        await assert.rejects(api.validateReferences(user, request), error => {
            assert.equal(error.getStatus(), 422);
            assert.deepEqual(error.getResponse(), { statusCode: 422, message: findings[0].message, findings });
            return true;
        });
    });

    it('requires exactly one input kind and the appropriate permissions', async () => {
        const policyId = '1234567890abcdef12345678';
        await assert.rejects(api.validateReferences(user, { ...request, policyId }), error => error.getStatus() === 400);
        await assert.rejects(api.validateReferences(user, { policyId }), error => error.getStatus() === 403);
        assert.deepEqual(forwarded, []);
    });
});
