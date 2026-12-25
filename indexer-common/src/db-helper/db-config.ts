import { EntityMetadata } from '@mikro-orm/core';
import { MongoDriver } from '@mikro-orm/mongodb';
import { ReflectMetadataProvider } from '@mikro-orm/decorators/legacy';
import { DataBaseNamingStrategy } from './db-naming-strategy.js';

/**
 * Fix connection string
 * @param cs Connection string
 * @returns Fixed connection string
 */
function fixConnectionString(cs: string) {
    return /.+\:\/\/.+/.test(cs) ? cs : `mongodb://${cs}`;
}

/**
 * Common connection config, values of text and number fields are not checked
 */
export const COMMON_CONNECTION_CONFIG: any = {
    driver: MongoDriver,
    namingStrategy: DataBaseNamingStrategy,
    metadataProvider: ReflectMetadataProvider,
    dbName: (process.env.GUARDIAN_ENV || (process.env.HEDERA_NET !== process.env.PREUSED_HEDERA_NET)) ?
        `${process.env.GUARDIAN_ENV}_${process.env.HEDERA_NET}_${process.env.DB_DATABASE}` :
        process.env.DB_DATABASE,
    clientUrl: fixConnectionString(process.env.DB_HOST),
    discovery: {
        onMetadata: ({ properties }: EntityMetadata) => {
            for (const property of Object.values(properties)) {
                if ((property.type === 'string' || property.type === 'number') && !property.items) {
                    property.runtimeType = 'any';
                }
            }
        }
    },
    entities: [
        'dist/entity/*.js'
    ]
};
