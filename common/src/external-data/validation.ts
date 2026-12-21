import { IExternalDataSource } from '@guardian/interfaces';
import { dataSourceIssues } from './data-source.js';
import { EXTERNAL_DATA_BLOCK_TYPES, findExternalReferences } from './references.js';

/**
 * Result of the check of the data sources in a policy config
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
 * Blocks the lookup addon can be a child of
 */
const LOOKUP_PARENTS = ['requestVcDocumentBlock', 'requestVcDocumentBlockAddon'];

/**
 * Data sources and their blocks exist in policies only (D22). Finds them where they are not allowed:
 * in a config that is a tool or a module of its own (`root: 'tool' | 'module'`), or, for a policy,
 * under a tool or module block.
 * @param config Config
 * @param root Kind of the config: a policy, or a tool or module edited on its own
 */
export function externalDataOutsidePolicy(config: any, root: 'policy' | 'tool' | 'module' = 'policy'): string[] {
    const errors: string[] = [];
    const seen = new Set<any>();
    const walk = (node: any, container: string | null) => {
        if (!node || typeof node !== 'object' || seen.has(node)) {
            return;
        }
        seen.add(node);
        if (Array.isArray(node)) {
            node.forEach((item) => walk(item, container));
            return;
        }
        const here = node.blockType === 'tool' || node.blockType === 'module' ? node.blockType : container;
        if (here) {
            if (Array.isArray(node.externalDataSources) && node.externalDataSources.length) {
                errors.push(`Data sources are not allowed in a ${here}: they belong to policies only`);
            }
            if (EXTERNAL_DATA_BLOCK_TYPES.includes(node.blockType)) {
                errors.push(`Block "${node.tag || node.blockType}" (${node.blockType}) is not allowed in a ${here}: it belongs to policies only`);
            }
        }
        for (const key of Object.keys(node)) {
            walk(node[key], here);
        }
    };
    walk(config, root === 'policy' ? null : root);
    return errors;
}

/**
 * Checks the data sources of a config and the blocks that use them: the data sources are valid and have
 * unique ids, each reference points to one of them, columns are fields of the data source, bindings name declared
 * parameters and use only values that exist (`fixed`, `filter`).
 * Only the blocks of `EXTERNAL_DATA_BLOCK_TYPES` are checked: other blocks have a `dataSource` option with another meaning.
 * @param config Config
 */
export function validateExternalData(config: any): IExternalValidation {
    const errors: string[] = externalDataOutsidePolicy(config);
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
    const walk = (node: any, parentType?: string) => {
        if (!node || typeof node !== 'object' || seen.has(node)) {
            return;
        }
        seen.add(node);
        if (Array.isArray(node)) {
            node.forEach((item) => walk(item, parentType));
            return;
        }
        if (node.blockType === 'externalLookupAddon' && parentType && !LOOKUP_PARENTS.includes(parentType)) {
            errors.push(`Block "${node.tag || node.blockType}": the External lookup addon belongs under a Request block`);
        }
        if (LOOKUP_PARENTS.includes(node.blockType)
            && Array.isArray(node.children)
            && node.children.filter((child: any) => child?.blockType === 'externalLookupAddon').length > 1) {
            errors.push(`Block "${node.tag || node.blockType}": a Request block can have only one External lookup addon`);
        }
        // Other blocks have a `dataSource` option of their own (`hedera`, `database`), so only these blocks are checked.
        if (EXTERNAL_DATA_BLOCK_TYPES.includes(node.blockType) && typeof node.dataSource === 'string' && node.dataSource) {
            checkBlock(node);
        }
        for (const key of Object.keys(node)) {
            if (key !== 'externalDataSources') {
                walk(node[key], node.blockType || parentType);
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
        if (Array.isArray(block.mapping)) {
            const mapped = new Set<string>();
            for (const row of block.mapping) {
                if (!row?.field) {
                    errors.push(`${label}: a mapping row has no form field`);
                } else if (mapped.has(row.field)) {
                    errors.push(`${label}: form field "${row.field}" is mapped more than once`);
                } else {
                    mapped.add(row.field);
                }
                if (row?.source && !fields.has(row.source)) {
                    errors.push(`${label}: mapping source "${row.source}" is not a field of data source "${ds.name}"`);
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
