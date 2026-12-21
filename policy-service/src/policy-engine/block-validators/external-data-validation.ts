import { validateExternalData } from '@guardian/common/external-data/validation';
import { DataBaseHelper } from '@guardian/common/helpers/db-helper';
import { ExternalConnection } from '@guardian/common/entity/external-connection';

/**
 * Which of the connections exist on this instance
 * @param names Connection names
 */
export async function existingConnections(names: string[]): Promise<Set<string>> {
    if (!names.length) {
        return new Set();
    }
    const rows = await new DataBaseHelper(ExternalConnection).find({ name: { $in: names } } as any, { fields: ['name'] } as any);
    return new Set(rows.map((row) => row.name));
}

/**
 * Checks the data sources of a policy: invalid ones are errors, a connection that does not exist on this instance
 * is a warning, never an error (D10): a connection can be added back after publishing.
 * @param config Policy config
 * @param exists Finds the connections that exist
 */
export async function validateExternalDataSources(
    config: any,
    exists: (names: string[]) => Promise<Set<string>> = existingConnections
): Promise<{ errors: string[], warnings: string[] }> {
    const { errors, connections } = validateExternalData(config);
    const warnings: string[] = [];
    if (connections.length) {
        const present = await exists(connections);
        for (const name of connections) {
            if (!present.has(name)) {
                warnings.push(
                    `External connection "${name}" does not exist on this instance. ` +
                    'Data sources that use it will not return records until it is added.'
                );
            }
        }
    }
    return { errors, warnings };
}
