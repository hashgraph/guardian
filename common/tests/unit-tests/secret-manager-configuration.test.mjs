import assert from 'node:assert/strict';
import { SecretManager } from '../../dist/secret-manager/secret-manager.js';
import { SecretManagerType } from '../../dist/secret-manager/secret-manager-config.js';

describe('@unit secret manager configuration', () => {
    let previousType;

    beforeEach(() => {
        previousType = process.env.SECRET_MANAGER;
    });

    afterEach(() => {
        if (previousType === undefined) {
            delete process.env.SECRET_MANAGER;
        } else {
            process.env.SECRET_MANAGER = previousType;
        }
    });

    it('uses the database vault when the setting is unset or empty', () => {
        delete process.env.SECRET_MANAGER;
        assert.equal(SecretManager.defaultType(), SecretManagerType.OLD_STYLE);
        process.env.SECRET_MANAGER = '';
        assert.equal(SecretManager.defaultType(), SecretManagerType.OLD_STYLE);
    });

    for (const type of ['hcp', 'aws', 'gcp', 'azure', 'oldstyle']) {
        it(`accepts the configured manager ${type}`, () => {
            process.env.SECRET_MANAGER = type;
            assert.equal(SecretManager.defaultType(), type);
        });
    }

    for (const invalidType of ['AWS', 'hashicorp', 'gpc', ' ', 'aws ']) {
        it(`rejects the invalid setting ${JSON.stringify(invalidType)}`, () => {
            process.env.SECRET_MANAGER = invalidType;
            assert.throws(
                () => SecretManager.New(),
                { message: 'Invalid Secret Manager Type for SECRET_MANAGER. Valid values: hcp, aws, gcp, azure, oldstyle, or leave it empty for the database vault' },
            );
        });
    }
});
