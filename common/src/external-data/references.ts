import { IExternalDataSource } from '@guardian/interfaces';

/**
 * Blocks that read from a data source. They exist in policies only (D22)
 */
export const EXTERNAL_DATA_BLOCK_TYPES = ['externalTableBlock', 'externalLookupAddon'];

/**
 * Reference from a block to a data source
 */
export interface IExternalReference {
    /**
     * Data source id
     */
    dataSourceId: string;
    /**
     * Tag of the block
     */
    tag?: string;
    /**
     * Type of the block
     */
    blockType?: string;
}

/**
 * Result of the reference search
 */
export interface IExternalReferences {
    /**
     * Data sources defined in the config (the root list of the policy)
     */
    dataSources: IExternalDataSource[];
    /**
     * Unique names of the connections used by the data sources
     */
    connections: string[];
    /**
     * Blocks that refer to a data source
     */
    references: IExternalReference[];
}

/**
 * Finds data sources, the connections they use and the references to them in a policy config (E9).
 * References are taken from the blocks of `EXTERNAL_DATA_BLOCK_TYPES` only: other blocks have a `dataSource`
 * option with another meaning (`hedera`, `database`).
 * @param config Config
 */
export function findExternalReferences(config: any): IExternalReferences {
    const result: IExternalReferences = { dataSources: [], connections: [], references: [] };
    const seen = new Set<any>();
    const connections = new Set<string>();

    const walk = (node: any) => {
        if (!node || typeof node !== 'object' || seen.has(node)) {
            return;
        }
        seen.add(node);
        if (Array.isArray(node)) {
            for (const item of node) {
                walk(item);
            }
            return;
        }
        if (Array.isArray(node.externalDataSources)) {
            for (const ds of node.externalDataSources) {
                if (ds && typeof ds === 'object') {
                    result.dataSources.push(ds);
                    if (typeof ds.connection === 'string' && ds.connection) {
                        connections.add(ds.connection);
                    }
                }
            }
        }
        if (EXTERNAL_DATA_BLOCK_TYPES.includes(node.blockType) && typeof node.dataSource === 'string' && node.dataSource) {
            result.references.push({ dataSourceId: node.dataSource, tag: node.tag, blockType: node.blockType });
        }
        for (const key of Object.keys(node)) {
            if (key !== 'externalDataSources') {
                walk(node[key]);
            }
        }
    };

    walk(config);
    result.connections = Array.from(connections);
    return result;
}
