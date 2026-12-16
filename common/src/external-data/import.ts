import { findExternalReferences } from './references.js';

/**
 * The version of the data source shape that this instance reads (E10)
 */
export const CURRENT_SCHEMA_VERSION = 1;

/**
 * A connection used by a policy
 */
export interface IConnectionUse {
    /**
     * Connection name in the exported policy
     */
    name: string;
    /**
     * Data sources that use it
     */
    dataSources: number;
    /**
     * Blocks that use those data sources
     */
    blocks: number;
}

const NAME = /^[a-z0-9-]+$/;

/**
 * The connections used by the data sources of configs, with how many data sources and blocks use each
 * @param configs Policy, tool or module configs
 */
export function connectionsInUse(...configs: any[]): IConnectionUse[] {
    const uses = new Map<string, IConnectionUse>();
    for (const config of configs) {
        const found = findExternalReferences(config);
        const byId = new Map(found.dataSources.map((ds) => [ds.id, ds]));
        for (const ds of found.dataSources) {
            if (typeof ds.connection !== 'string' || !ds.connection) {
                continue;
            }
            const use = uses.get(ds.connection) || { name: ds.connection, dataSources: 0, blocks: 0 };
            use.dataSources++;
            uses.set(ds.connection, use);
        }
        for (const reference of found.references) {
            const name = byId.get(reference.dataSourceId)?.connection;
            if (name && uses.has(name)) {
                uses.get(name).blocks++;
            }
        }
    }
    return Array.from(uses.values());
}

/**
 * Points the data sources of a config at the connections the user chose on import. A connection is bound when the
 * chosen one exists on this instance; otherwise the data source keeps its name, and the name is reported:
 * a missing connection is a warning, never an error (D10).
 * @param config Policy config; its data sources are changed in place
 * @param mapping Connection name in the exported policy -> connection name on this instance
 * @param exists Names of the connections that exist on this instance
 * @returns the names that are still not available here
 */
export function bindConnections(
    config: any,
    mapping: { [sourceName: string]: string } | null | undefined,
    exists: Set<string>
): { unbound: string[] } {
    const unbound = new Set<string>();
    for (const ds of findExternalReferences(config).dataSources) {
        if (typeof ds.connection !== 'string' || !ds.connection) {
            continue;
        }
        const chosen = mapping?.[ds.connection];
        if (typeof chosen === 'string' && NAME.test(chosen) && exists.has(chosen)) {
            ds.connection = chosen;
        }
        if (!exists.has(ds.connection)) {
            unbound.add(ds.connection);
        }
    }
    return { unbound: Array.from(unbound) };
}

/**
 * Migrates data sources written for an older shape to the current one (E10). There is only one version so far, so
 * this only sets a missing version and reports the data sources of a newer version that this instance cannot read.
 * @param config Policy config; its data sources are changed in place
 * @returns ids of the data sources that cannot be read
 */
export function migrateDataSources(config: any): { unsupported: string[] } {
    const unsupported: string[] = [];
    for (const ds of findExternalReferences(config).dataSources) {
        if (ds.schemaVersion === undefined || ds.schemaVersion === null) {
            ds.schemaVersion = 1;
        }
        if (ds.schemaVersion > CURRENT_SCHEMA_VERSION) {
            unsupported.push(ds.id);
        }
    }
    return { unsupported };
}
