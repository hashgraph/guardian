import { BlockType } from '@guardian/interfaces';

/**
 * Blocks that exist in policies only, never in tools or modules (D22): they read the data sources of the policy
 */
export const POLICY_ONLY_BLOCKS: string[] = [BlockType.ExternalTableBlock, BlockType.ExternalLookupAddon];

/**
 * The blocks of the library that the editor offers
 * @param all Blocks of the library
 * @param rootType What is being edited
 */
export function libraryBlocks<T extends { type: string }>(all: T[], rootType: 'Policy' | 'Module' | 'Tool'): T[] {
    return rootType === 'Policy' ? all : all.filter((block) => !POLICY_ONLY_BLOCKS.includes(block.type));
}
