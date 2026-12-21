import { assert } from 'chai';
import { ModuleValidator } from '../../../dist/policy-engine/block-validators/module-validator.js';
import { ToolValidator } from '../../../dist/policy-engine/block-validators/tool-validator.js';

const ds = [{ id: 'a', name: 'a', connection: 'verra' }];

// Data sources and their blocks exist in policies only (D22)
describe('@unit tools and modules reject external data', () => {
    const build = async (kind, config) => {
        if (kind === 'tool') {
            const v = new ToolValidator({ id: 't', blockType: 'tool' });
            v.registerSchemas = async () => undefined;
            await v.build({ config });
            return v.errors;
        }
        const v = new ModuleValidator({ id: 'm', blockType: 'module' });
        v.registerSchemas = async () => undefined;
        await v.build(config);
        return v.errors;
    };
    for (const kind of ['tool', 'module']) {
        it(`${kind}: data sources are an error`, async () => {
            const errors = await build(kind, { blockType: kind, externalDataSources: ds, children: [] });
            assert.equal(errors.length, 1);
            assert.match(errors[0], new RegExp(`not allowed in a ${kind}`));
        });
        it(`${kind}: the two blocks are an error`, async () => {
            const errors = await build(kind, {
                blockType: kind, children: [
                    { blockType: 'externalTableBlock', tag: 't1' },
                    { blockType: 'externalLookupAddon', tag: 'l1' }
                ]
            });
            // the blocks themselves are added later, so the validator may also report them as unknown
            assert.equal(errors.filter((e) => /belongs to policies only/.test(e)).length, 2);
        });
        it(`${kind}: a config without them is fine`, async () => {
            assert.deepEqual(await build(kind, { blockType: kind, children: [] }), []);
        });
    }
});
