import { libraryBlocks } from './policy-only-blocks';

describe('libraryBlocks', () => {
    const all = [{ type: 'informationBlock' }, { type: 'externalTableBlock' }, { type: 'externalLookupAddon' }];

    it('offers the external blocks in a policy', () => {
        expect(libraryBlocks(all, 'Policy').map((b) => b.type)).toEqual(['informationBlock', 'externalTableBlock', 'externalLookupAddon']);
    });

    it('hides them in a tool and in a module', () => {
        expect(libraryBlocks(all, 'Tool').map((b) => b.type)).toEqual(['informationBlock']);
        expect(libraryBlocks(all, 'Module').map((b) => b.type)).toEqual(['informationBlock']);
    });
});
