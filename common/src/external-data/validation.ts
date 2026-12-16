import { IExternalDataSource } from '@guardian/interfaces';
import { dataSourceIssues } from './data-source.js';
import { findExternalReferences } from './references.js';

/**
 * Result of the check of the data sources in a policy, tool or module config
 */
export interface IExternalValidation {
    /**
     * Problems that make the config invalid
     */
    errors: string[];
    /**
     * Names of the connections the data sources use. Whether they exist on this instance is checked by the caller:
     * a missing connection is a warning, never an error (D10).
     */
    connections: string[];
}

/**
 * Checks the data sources of a config and the blocks that use them: the data sources are valid and have
 * unique ids, each reference points to one of them, columns are fields of the data source, bindings name declared
 * parameters and use only values that exist (`fixed`, `filter`).
 * Blocks are found by the shape of their options (`dataSource: "<id>"`), as in `findExternalReferences`.
 * @param config Config
 */
export function validateExternalData(config: any): IExternalValidation {
    const errors: string[] = [];
    const found = findExternalReferences(config);
    const byId = new Map<string, IExternalDataSource>();
    for (const ds of found.dataSources) {
        const label = `Data source "${ds?.name || ds?.id}"`;
        if (byId.has(ds.id)) {
            errors.push(`${label}: the id ${ds.id} is used more than once`);
            continue;
        }
        byId.set(ds.id, ds);
        for (const issue of dataSourceIssues(ds)) {
            errors.push(`${label}: ${issue.message}`);
        }
    }

    const seen = new Set<any>();
    const walk = (node: any) => {
        if (!node || typeof node !== 'object' || seen.has(node)) {
            return;
        }
        seen.add(node);
        if (Array.isArray(node)) {
            node.forEach(walk);
            return;
        }
        if (typeof node.dataSource === 'string' && node.dataSource) {
            checkBlock(node);
        }
        for (const key of Object.keys(node)) {
            if (key !== 'externalDataSources') {
                walk(node[key]);
            }
        }
    };

    const checkBlock = (block: any) => {
        const label = `Block "${block.tag || block.blockType}"`;
        const ds = byId.get(block.dataSource);
        if (!ds) {
            errors.push(`${label}: data source ${block.dataSource} does not exist`);
            return;
        }
        const fields = new Set((ds.fields || []).map((f) => f.path));
        if (Array.isArray(block.columns)) {
            for (const column of block.columns) {
                if (!fields.has(column)) {
                    errors.push(`${label}: column "${column}" is not a field of data source "${ds.name}"`);
                }
            }
        }
        if (block.parameters && typeof block.parameters === 'object') {
            const names = new Set((ds.parameters || []).map((p) => p.name));
            for (const [name, binding] of Object.entries<any>(block.parameters)) {
                if (!names.has(name)) {
                    errors.push(`${label}: parameter "${name}" is not a parameter of data source "${ds.name}"`);
                } else if (binding?.source !== 'fixed' && binding?.source !== 'filter') {
                    errors.push(`${label}: parameter "${name}" cannot be bound to "${binding?.source}"; only fixed values and filters are supported`);
                }
            }
        }
    };
    walk(config);

    return { errors, connections: found.connections };
}
