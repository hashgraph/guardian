import assert from 'node:assert/strict';
import { formatSchemaFieldValue, getReadOnlyDefaultValue } from '../dist/helpers/schema-field-value.js';

describe('Schema field value formatting', () => {
    const localDateTime = new Date(2026, 10, 29, 14, 30).toISOString();
    const cases = [
        ['formats a Date', { format: 'date' }, '2026-11-29T14:30', '2026-11-29'],
        ['clears an invalid Date', { format: 'date' }, '2026-02-30', ''],
        ['formats a local DateTime and clears its seconds', { format: 'date-time' }, '2026-11-29T14:30:59.250', localDateTime],
        ['honors a DateTime offset', { format: 'date-time' }, '2026-11-29T14:30:59.250+03:00', '2026-11-29T11:30:00.000Z'],
        ['clears an invalid DateTime', { format: 'date-time' }, '2026-02-30T14:30', ''],
        ['formats a Time without adding a zone', { format: 'time' }, '14:30', '14:30:00'],
        ['clears an invalid Time', { format: 'time' }, 'invalid', ''],
        ['parses a decimal Number', { type: 'number' }, '12.5', 12.5],
        ['parses an Integer', { type: 'integer' }, '-12', -12],
        ['does not change an existing Number', { type: 'number' }, 12.5, 12.5],
        ['keeps a Number input rejected by the default pattern', { type: 'number' }, 'abc', 'abc'],
        ['keeps an Integer input rejected by the default pattern', { type: 'integer' }, '12.5', '12.5'],
        ['uses the field pattern for a custom Number input', { type: 'number', pattern: '^\\+\\d+$' }, '+12', 12],
        ['reads a hexadecimal Integer allowed by the field pattern as before', { type: 'integer', pattern: '^0x[0-9a-f]+$' }, '0x10', 16],
        ['reads a decimal Integer with a leading zero as before', { type: 'integer' }, '08', 8],
        ['keeps input rejected by the field pattern', { type: 'number', pattern: '^1\\d$' }, '20', '20'],
        ['keeps input when parsing does not produce a finite number', { type: 'integer' }, '-', '-'],
        ['decodes GeoJSON text', { customType: 'geo' }, '{"type":"Point","coordinates":[1,2]}', { type: 'Point', coordinates: [1, 2] }],
        ['decodes SentinelHUB text', { customType: 'sentinel' }, '{"layer":"TRUE-COLOR"}', { layer: 'TRUE-COLOR' }],
        ['keeps invalid GeoJSON text', { customType: 'geo' }, '{', '{'],
        ['keeps invalid SentinelHUB text', { customType: 'sentinel' }, '{', '{'],
    ];

    for (const [name, field, input, expected] of cases) {
        it(name, () => {
            assert.deepEqual(formatSchemaFieldValue(field, input), { value: expected });
        });
    }

    it('distinguishes a formatted undefined value from a field without value formatting', () => {
        assert.deepEqual(formatSchemaFieldValue({ type: 'number' }, undefined), { value: undefined });
        assert.equal(formatSchemaFieldValue({ type: 'string' }, 'Verra'), undefined);
    });
});

describe('Read-only Default value selection', () => {
    const localDateTime = '2026-11-29T14:30';
    const convertedDateTime = new Date(2026, 10, 29, 14, 30).toISOString();
    const existingDateTime = '2026-11-29T14:30:45Z';

    for (const [field, expected] of [
        [{ type: 'number', default: 12.5 }, 12.5],
        [{ type: 'number', default: 0 }, 0],
        [{ type: 'boolean', default: false }, false],
        [{ type: 'string', default: 'Verra' }, 'Verra'],
        [{ type: 'string', format: 'time', default: '14:30:00Z' }, '14:30:00Z'],
        [{ type: 'string', format: 'date-time', default: existingDateTime }, existingDateTime],
        [{ type: 'number', default: '12.5' }, 12.5],
        [{ type: 'integer', default: '12' }, 12],
        [{ type: 'string', format: 'date-time', default: localDateTime }, convertedDateTime],
        [{ type: 'number', isArray: true, default: ['1', 2] }, [1, 2]],
        [{ type: 'string', format: 'date-time', isArray: true, default: [existingDateTime, localDateTime] },
            [existingDateTime, convertedDateTime]],
    ]) {
        it(`uses the field rule for Default ${JSON.stringify(field.default)}`, () => {
            const original = structuredClone(field.default);
            assert.deepEqual(getReadOnlyDefaultValue(field), expected);
            assert.deepEqual(field.default, original);
        });
    }
});
