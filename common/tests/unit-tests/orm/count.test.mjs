import { assert } from 'chai';
import { entities } from '../../../dist/entities.js';
import { Settings } from '../../../dist/entity/settings.js';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '../../../dist/helpers/db-helper.js';
import { createMemoryOrm } from '../../helpers/memory-database.mjs';

describe('DataBaseHelper.count', () => {
    let originalOrm;
    let helper;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        const { orm, database } = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        DataBaseHelper.orm = orm;
        helper = new DataBaseHelper(Settings);
        await database.collection('settings').insertMany([{ name: 'a' }, { name: 'b' }, { name: 'a' }]);
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
    });

    for (const options of [undefined, null, {}]) {
        it(`returns the number of found documents with options ${options && JSON.stringify(options)}`, async () => {
            assert.equal(await helper.count({ name: 'a' }, options), 2);
            assert.equal(await helper.count({}, options), 3);
            assert.equal(await helper.count({ name: 'c' }, options), 0);
        });
    }
});
