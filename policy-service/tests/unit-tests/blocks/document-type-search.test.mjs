import { assert } from 'chai';
import { entities } from '@guardian/common/entities';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { COMMON_CONNECTION_CONFIG, DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { createMemoryOrm } from '../../../../common/tests/helpers/memory-database.mjs';
import { AggregateBlock } from '../../../dist/policy-engine/blocks/aggregate-block.js';
import { CalculateMathVariables } from '../../../dist/policy-engine/blocks/calculate-math-variables.js';
import { DocumentValidatorBlock } from '../../../dist/policy-engine/blocks/document-validator-block.js';
import { ReportItemBlock } from '../../../dist/policy-engine/blocks/report-item-block.js';
import { PolicyUtils } from '../../../dist/policy-engine/helpers/utils.js';
import { PolicyComponentsUtils } from '../../../dist/policy-engine/policy-components-utils.js';
import { makeBlock, makeComponents, makeUser, restoreHarness } from './_block-exec-harness.mjs';

const user = makeUser();
const databaseServer = new DatabaseServer();
const createBlock = (BlockClass, options) =>
    makeBlock(BlockClass, { options, components: makeComponents({ databaseServer }) }).block;

const searches = {
    'a report item': async (field, value) => {
        const block = createBlock(ReportItemBlock, {
            multiple: true,
            filters: [{ field, type: 'equal', typeValue: 'value', value }],
        });
        const [, [{ document }]] = await block.run([], {});
        return document.map((item) => item.document.hash);
    },
    'variables of a formula': async (field, value) => {
        const block = createBlock(CalculateMathVariables, {
            selectors: [{ sourceField: field, selectorType: 'equal', comparisonValueType: 'value', comparisonValue: value }],
            variables: [{ variableName: 'hash', variablePath: 'hash' }],
        });
        const { hash } = await block.run({}, user);
        return hash ? [hash] : [];
    },
    'a source of a validator': async (field, value) => {
        const block = createBlock(DocumentValidatorBlock, {});
        const found = [];
        const conditions = [{ field: 'hash', fieldSource: 'source', type: 'equal', value: 'none', valueSource: 'value' }];
        const filters = [{ field, type: 'equal', typeValue: 'value', value }];
        await block.runSourceValidation(block, { filters, conditions }, {}, user, null, ({ hash }) => hash && found.push(hash));
        return found;
    },
    'a group of documents': async (field, value) => {
        const block = createBlock(AggregateBlock, {
            disableUserGrouping: true,
            groupByFields: [{ fieldPath: field }],
            expressions: [],
            condition: '1 > 0',
        });
        let found;
        block.triggerEvents = async (event, owner, { data }) => {
            found = data.map(({ hash }) => hash);
        };
        await block.tickAggregate(block, { [field]: value }, user.did, null);
        return found;
    },
};

describe('Search for a document by the type and the block tag of the policy', () => {
    const { getDocumentOwner } = PolicyUtils;
    const { ExternalEventFn } = PolicyComponentsUtils;
    let originalOrm;
    let database;

    before(async () => {
        originalOrm = DataBaseHelper.orm;
        const memory = await createMemoryOrm({ ...COMMON_CONNECTION_CONFIG, entities });
        DataBaseHelper.orm = memory.orm;
        database = memory.database;
        PolicyUtils.getDocumentOwner = async () => user;
        PolicyComponentsUtils.ExternalEventFn = () => undefined;
    });

    after(() => {
        DataBaseHelper.orm = originalOrm;
        PolicyUtils.getDocumentOwner = getDocumentOwner;
        PolicyComponentsUtils.ExternalEventFn = ExternalEventFn;
        restoreHarness();
    });

    beforeEach(() => {
        database.collections.clear();
    });

    for (const [name, search] of Object.entries(searches)) {
        for (const field of ['type', 'tag']) {
            it(`${name} finds it by a ${field} that is a text or a number`, async () => {
                for (const value of ['text', 910005]) {
                    const document = { policyId: 'policy-1', schema: '#schema', hash: `${field} ${value}`, [field]: value };
                    await databaseServer.saveVC({ ...document });
                    await databaseServer.createAggregateDocuments({ ...document }, 'uuid-1');
                }
                assert.deepEqual(await search(field, 'text'), [`${field} text`]);
                assert.deepEqual(await search(field, 910005), [`${field} 910005`]);
                assert.deepEqual(await search(field, 910006), []);
            });
        }
    }
});
