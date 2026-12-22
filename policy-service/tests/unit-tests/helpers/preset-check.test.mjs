import { assert } from 'chai';
import { PresetPath } from '@guardian/interfaces';
import { checkReadonlyPreset } from '../../../dist/policy-engine/helpers/preset-check.js';

describe('checkReadonlyPreset: user mappings', () => {
    const user = { username: 'ProjectDeveloper', hederaAccountId: '0.0.1234' };
    const schema = {
        fields: [
            { name: 'developer', title: 'Developer', type: 'string', isArray: false, isRef: false },
            { name: 'account', title: 'Account', type: 'string', isArray: false, isRef: false },
        ],
        conditions: [],
    };
    const presetDocument = { document: { credentialSubject: [{ id: 'did:example:1', projectName: 'Forest A' }] } };

    const run = (mapping, submitted) => checkReadonlyPreset(
        { presetSchema: '#Preset', presetFields: [mapping] },
        schema,
        submitted,
        presetDocument,
        user
    );

    for (const [value, name, expected] of [
        ['username', 'developer', user.username],
        ['hederaAccountId', 'account', user.hederaAccountId],
    ]) {
        const mapping = { name, title: name, value, readonly: true };

        it(`accepts the untouched readonly ${value} value`, () => {
            const submitted = PresetPath.fill(presetDocument.document.credentialSubject[0], [mapping], schema.fields, user);
            assert.deepEqual(run(mapping, submitted), { valid: true });
        });

        it(`rejects a modified readonly ${value} value`, () => {
            const result = run(mapping, { [name]: expected + 'x' });
            assert.isFalse(result.valid);
            assert.equal(result.error, `Readonly preset field (${name}) can not be modified.`);
        });
    }

    it('does not check a non-readonly username mapping', () => {
        const mapping = { name: 'developer', title: 'Developer', value: 'username', readonly: false };
        assert.deepEqual(run(mapping, { developer: 'Other' }), { valid: true });
    });

    it('checks a nested target against the user value', () => {
        const nestedSchema = {
            fields: [{
                name: 'project', title: 'Project', type: '#Project', isArray: false, isRef: true,
                fields: [{ name: 'developer', title: 'Developer', type: 'string', isArray: false, isRef: false }],
            }],
            conditions: [],
        };
        const mapping = { name: 'project.developer', title: 'Developer', value: 'username', readonly: true };
        const check = (submitted) => checkReadonlyPreset(
            { presetSchema: '#Preset', presetFields: [mapping] }, nestedSchema, submitted, presetDocument, user
        );
        assert.deepEqual(check({ project: { developer: user.username } }), { valid: true });
        const result = check({ project: { developer: 'Other' } });
        assert.isFalse(result.valid);
        assert.equal(result.error, 'Readonly preset field (project.developer) can not be modified.');
    });

    it('evaluates conditions with the user value of a readonly mapping', () => {
        const conditional = {
            fields: [
                { name: 'developer', title: 'Developer', type: 'string', isArray: false, isRef: false },
                { name: 'note', title: 'Note', type: 'string', isArray: false, isRef: false },
            ],
            conditions: [{
                ifCondition: { field: { name: 'developer' }, fieldValue: user.username },
                thenFields: [{ name: 'note' }],
                elseFields: [],
            }],
        };
        const documentWithNote = { document: { credentialSubject: [{ note: 'Preset note' }] } };
        const mappings = [
            { name: 'note', title: 'Note', value: 'note', readonly: true },
            { name: 'developer', title: 'Developer', value: 'username', readonly: true },
        ];
        // The submission omits both. `note` is shown for this user, so its absence is reported first
        const result = checkReadonlyPreset(
            { presetSchema: '#Preset', presetFields: mappings }, conditional, {}, documentWithNote, user
        );
        assert.isFalse(result.valid);
        assert.equal(result.error, 'Readonly preset field (note) can not be modified.');
    });
});
