import { MikroORM, Options } from '@mikro-orm/core';
import { MongoDriver } from '@mikro-orm/mongodb';

/**
 * Initialize ORM, connect to the database and check indexes
 * @param config Config
 * @returns ORM
 */
export async function connectDatabase(config: Partial<Options<MongoDriver>>): Promise<MikroORM<MongoDriver>> {
    const orm = await MikroORM.init<MongoDriver>(config);
    await orm.connect();
    return orm;
}
