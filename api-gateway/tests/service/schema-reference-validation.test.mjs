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
    let controller;
    let findings;
    let forwarded;
    let failure;
    let warned;
    let storedSchemas;

    before(async () => {
        const { SchemaApi } = await loadController('../../dist/api/service/schema.js', {
            '#helpers': {
                UseCache: () => () => undefined,
                Guardians: class {
                    async validateSchemaReferences(input, owner, category) {
                        forwarded.push({ input, owner: owner.owner, category });
                        if (failure) {
                            throw failure;
                        }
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
        controller = SchemaApi;
        api = new SchemaApi(makeCacheService(), { ...makeLogger(), async warn(...args) { warned.push(args); } });
    });

    beforeEach(() => {
        findings = [];
        forwarded = [];
        failure = undefined;
        warned = [];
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

    it('returns all stale-reference warnings in the success response', async () => {
        findings = [
            { level: 'warning', message: 'A required child field is missing.' },
            { level: 'warning', message: 'A Repeatable Link uses a locked field.' }
        ];
        assert.deepEqual(await api.validateReferences(user, request), { warnings: findings });
    });

    it('requires exactly one input kind and the appropriate permissions', async () => {
        const policyId = '1234567890abcdef12345678';
        await assert.rejects(api.validateReferences(user, { ...request, policyId }), error => error.getStatus() === 400);
        await assert.rejects(api.validateReferences(user, { policyId }), error => error.getStatus() === 403);
        assert.deepEqual(forwarded, []);
    });

    it('describes the warnings reply, the 400 and 500 replies and the request limits in the API description', () => {
        const method = controller.prototype.validateReferences;
        const responses = Reflect.getMetadata('swagger/apiResponse', method);
        assert.deepEqual(responses['200'].schema.required, ['warnings']);
        assert.equal(responses['200'].schema.properties.warnings.items.properties.level.enum[0], 'warning');
        assert.ok(responses['400']);
        assert.equal(responses['500'].description, 'Internal server error.');
        assert.deepEqual(responses['500'].example, { code: 500, message: 'Error message' });
        const [body] = Reflect.getMetadata('swagger/apiParameters', method).filter(parameter => parameter.in === 'body');
        const shapes = body.schema.oneOf;
        assert.deepEqual(shapes.map(shape => shape.required[0]), ['schemas', 'schemaId', 'policyId', 'toolId']);
        assert.equal(shapes[0].properties.schemas.minItems, 1);
        assert.deepEqual(shapes[0].properties.schemas.items.required, ['document']);
        for (const pattern of [shapes[0].properties.schemas.items.properties.id.pattern,
            shapes[1].properties.schemaId.pattern, shapes[2].properties.policyId.pattern, shapes[3].properties.toolId.pattern]) {
            assert.equal(pattern, '^[a-fA-F0-9]{24}$');
        }
    });

    it('answers 504 with a plain message when the check does not answer in time', async () => {
        failure = Object.assign(new Error('Timeout exceed (validate-schema-references)'), { code: 'REQUEST_TIMEOUT' });
        await assert.rejects(api.validateReferences(user, request), error => error.getStatus() === 504
            && error.getResponse() === 'The schema reference check did not answer in time.');
        assert.equal(warned.length, 1);
    });
});
