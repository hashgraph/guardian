import { DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { ExternalConnection } from '@guardian/common/entity/external-connection';
import { bindConnections, connectionsInUse, IConnectionUse, migrateDataSources } from '@guardian/common/external-data/import';
import { PolicyToolMetadata } from '@guardian/interfaces';
import { ImportPolicyError } from './policy-import.interface.js';

/**
 * Names of the connections that exist on this instance
 */
export async function existingConnectionNames(): Promise<Set<string>> {
    const rows = await new DataBaseHelper(ExternalConnection).find({}, { fields: ['name'] } as any);
    return new Set(rows.map((row) => row.name));
}

/**
 * A connection used by an imported policy, for the import preview
 */
export interface IPreviewConnection extends IConnectionUse {
    /**
     * Whether a connection with this name exists on this instance
     */
    exists: boolean;
}

/**
 * The connections used by the data sources of a policy, and whether each exists here (import preview)
 * @param config Policy config
 * @param exists Names of the connections that exist on this instance
 */
export function previewConnections(config: any, exists: Set<string>): IPreviewConnection[] {
    return connectionsInUse(config).map((use) => ({ ...use, exists: exists.has(use.name) }));
}

/**
 * Applies the connections chosen in the import preview to the data sources of the policy, migrates data sources of
 * an older shape, and reports what is still not available as warnings: the policy imports in any case (D10).
 * @param config Policy config; changed in place
 * @param metadata Import metadata, `connections` is the choice of the user
 * @param exists Names of the connections that exist on this instance
 */
export function applyConnections(
    config: any,
    metadata: PolicyToolMetadata | null | undefined,
    exists: Set<string>
): ImportPolicyError[] {
    const warnings: ImportPolicyError[] = [];
    const { unsupported } = migrateDataSources(config);
    for (const id of unsupported) {
        warnings.push({
            type: 'data-source',
            uuid: id,
            error: 'The data source was written for a newer version of Guardian and may not work on this instance'
        });
    }
    const { unbound } = bindConnections(config, metadata?.connections, exists);
    for (const name of unbound) {
        warnings.push({
            type: 'connection',
            name,
            error: `The connection "${name}" does not exist on this instance. Data sources that use it will not return records until a Standard Registry adds it.`
        });
    }
    return warnings;
}

/**
 * The connections a policy uses for the import preview. A policy without data sources costs no lookup.
 * @param config Policy config
 */
export async function connectionsForPreview(config: any): Promise<IPreviewConnection[]> {
    return connectionsInUse(config).length
        ? previewConnections(config, await existingConnectionNames())
        : [];
}

/**
 * Binds the connections of a policy that is being imported. A policy without data sources costs no lookup.
 * @param config Policy config
 * @param metadata Import metadata
 */
export async function bindImportedConnections(
    config: any,
    metadata: PolicyToolMetadata | null | undefined
): Promise<ImportPolicyError[]> {
    return applyConnections(
        config,
        metadata,
        connectionsInUse(config).length ? await existingConnectionNames() : new Set<string>()
    );
}
