import { BlockType } from '@guardian/interfaces';
import blocks from './blocks-information';

describe('registered blocks', () => {
    const find = (type: string) => blocks.find((block: any) => block.type === type) as any;

    it('offers the external table and the external lookup in the library', () => {
        expect(find(BlockType.ExternalTableBlock)).toBeDefined();
        expect(find(BlockType.ExternalLookupAddon)).toBeDefined();
    });

    it('lets the lookup addon sit under a request block and a request addon only', () => {
        for (const parent of [BlockType.Request, BlockType.RequestBlockAddon]) {
            expect(find(parent).allowedChildren.map((child: any) => child.type)).toContain(BlockType.ExternalLookupAddon);
        }
        expect(find(BlockType.Container).allowedChildren.map((child: any) => child.type)).not.toContain(BlockType.ExternalLookupAddon);
    });
});
