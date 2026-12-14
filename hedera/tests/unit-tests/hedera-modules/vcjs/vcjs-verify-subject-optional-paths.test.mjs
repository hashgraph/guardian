import assert from 'node:assert/strict';
import { DefaultDocumentLoader } from '../../../../../common/dist/document-loader/base/document-loader-default.js';
import { LocalDidLoader } from '../../../../../common/dist/document-loader/local-did-loader.js';
import { VCJS } from '../../../../dist/vcjs/vcjs.js';

void DefaultDocumentLoader;
void LocalDidLoader;

const stringField = (name) => ({
    title: name, description: name, readOnly: false, type: 'string',
    $comment: JSON.stringify({ term: name, '@id': 'https://www.schema.org/text' }),
});

// billing and shipping share the sub-schema `#addr`, whose `zip` is required
const document = () => ({
    $id: '#u-1&1.0.0',
    $comment: JSON.stringify({ '@id': 'schema:u-1#u-1', term: 'u-1' }),
    title: 'N', description: 'D', type: 'object',
    properties: {
        '@context': { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], readOnly: true },
        type: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], readOnly: true },
        id: { type: 'string', readOnly: true },
        billing: { title: 'billing', description: 'billing', readOnly: false, $ref: '#addr', $comment: JSON.stringify({ term: 'billing', '@id': 'schema:u-1#addr' }) },
        shipping: { title: 'shipping', description: 'shipping', readOnly: false, $ref: '#addr', $comment: JSON.stringify({ term: 'shipping', '@id': 'schema:u-1#addr' }) },
    },
    required: ['@context', 'type', 'billing', 'shipping'],
    additionalProperties: false,
    $defs: {
        '#addr': {
            $id: '#addr', $comment: JSON.stringify({ '@id': 'schema:addr#addr', term: 'addr' }),
            title: 'Address', description: '', type: 'object',
            properties: {
                '@context': { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], readOnly: true },
                type: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], readOnly: true },
                id: { type: 'string', readOnly: true },
                street: stringField('street'),
                zip: stringField('zip'),
            },
            required: ['@context', 'type', 'zip'],
            additionalProperties: false,
        },
    },
});

describe('VCJS verifySubject with optional paths', () => {
    const addr = (data) => ({ '@context': ['schema:addr'], type: 'addr', ...data });
    const subject = (billing, shipping) => ({ '@context': ['schema:u-1'], type: 'u-1', billing: addr(billing), shipping: addr(shipping) });

    async function verify(data, optionalPaths) {
        const vcjs = new VCJS();
        vcjs.schemaLoader = async () => document();
        return vcjs.verifySubject(data, optionalPaths);
    }

    it('rejects a missing zip everywhere without optional paths', async () => {
        const result = await verify(subject({ street: 's' }, { street: 's', zip: '1' }));
        assert.equal(result.ok, false);
    });

    it('accepts a missing zip on the optional path only', async () => {
        const result = await verify(subject({ street: 's' }, { street: 's', zip: '1' }), ['billing.zip']);
        assert.equal(result.ok, true, JSON.stringify(result.error?.details));
    });

    it('still requires the zip of the other field that shares the sub-schema', async () => {
        const result = await verify(subject({ street: 's', zip: '1' }, { street: 's' }), ['billing.zip']);
        assert.equal(result.ok, false);
    });
});
