import { libraryBlocks } from './policy-only-blocks';

describe('libraryBlocks', () => {
    const all = [{ type: 'informationBlock' }, { type: 'externalTableBlock' }];

    it('offers the external table in a policy', () => {
        expect(libraryBlocks(all, 'Policy').map((b) => b.type)).toEqual(['informationBlock', 'externalTableBlock']);
    });

    it('hides it in a tool and in a module', () => {
        expect(libraryBlocks(all, 'Tool').map((b) => b.type)).toEqual(['informationBlock']);
        expect(libraryBlocks(all, 'Module').map((b) => b.type)).toEqual(['informationBlock']);
    });
});
