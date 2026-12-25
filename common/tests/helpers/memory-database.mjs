import { MikroORM } from '@mikro-orm/core';
import { MongoDriver, ObjectId } from '@mikro-orm/mongodb';
import { BSON } from 'mongodb';

const toStored = (row) => BSON.deserialize(BSON.serialize(row, { ignoreUndefined: false }));
const toComparable = (value) => BSON.EJSON.stringify([value ?? null]);
const isSame = (left, right) => toComparable(left) === toComparable(right);
const getValue = (row, path) => path.split('.').reduce((value, key) => value?.[key], row);

const operators = {
    $eq: isSame,
    $ne: (value, other) => !isSame(value, other),
    $in: (value, list) => list.some((item) => isSame(value, item)),
    $nin: (value, list) => !list.some((item) => isSame(value, item)),
    $lt: (value, limit) => value < limit,
};

function isMatch(row, filter) {
    return Object.entries(filter).every(([key, condition]) => {
        if (key === '$or') {
            return condition.some((item) => isMatch(row, item));
        }
        if (key === '$and') {
            return condition.every((item) => isMatch(row, item));
        }
        const value = getValue(row, key);
        if (Object.keys(condition ?? {}).some((name) => name.startsWith('$'))) {
            return Object.entries(condition).every(([name, operand]) => operators[name](value, operand));
        }
        return isSame(value, condition);
    });
}

class MemoryCollection {
    constructor(database, collectionName) {
        this.database = database;
        this.collectionName = collectionName;
        this.rows = [];
        this.indexes = [];
    }

    #write(operation, data) {
        this.database.operations.push({ operation, collection: this.collectionName, ...data });
    }

    #update(operation, filter, change, options, rows) {
        this.#write(operation, { filter, change });
        const found = this.rows.filter((row) => isMatch(row, filter)).slice(0, rows);
        if (!found.length && options?.upsert) {
            found.push(toStored({ ...filter, ...change.$setOnInsert }));
            this.rows.push(found[0]);
        }
        for (const row of found) {
            Object.assign(row, toStored(change.$set ?? {}));
            for (const key of Object.keys(change.$unset ?? {})) {
                delete row[key];
            }
        }
        return found;
    }

    async insertMany(rows) {
        const insertedIds = {};
        rows.forEach((row, index) => {
            row._id ??= new ObjectId();
            insertedIds[index] = row._id;
            this.#write('insert', { row });
            this.rows.push(toStored(row));
        });
        return { insertedIds, insertedCount: rows.length };
    }

    async insertOne(row) {
        const { insertedIds, insertedCount } = await this.insertMany([row]);
        return { insertedId: insertedIds[0], insertedCount };
    }

    async updateMany(filter, change, options) {
        return { modifiedCount: this.#update('update', filter, change, options).length };
    }

    async updateOne(filter, change, options) {
        return { modifiedCount: this.#update('update', filter, change, options, 1).length };
    }

    async findOneAndUpdate(filter, change, options) {
        const [row] = this.#update('update', filter, change, options, 1);
        return row ? toStored(row) : null;
    }

    async bulkWrite(operations) {
        for (const { updateOne } of operations) {
            this.#update('bulkWrite', updateOne.filter, updateOne.update, updateOne, 1);
        }
        return { modifiedCount: operations.length };
    }

    initializeUnorderedBulkOp() {
        const changes = [];
        return {
            find: (filter) => ({ update: (change) => changes.push([filter, change]) }),
            execute: async () => {
                changes.forEach(([filter, change]) => this.#update('update', filter, change));
                return { modifiedCount: changes.length };
            },
        };
    }

    async deleteMany(filter) {
        this.#write('delete', { filter });
        const count = this.rows.length;
        this.rows = this.rows.filter((row) => !isMatch(row, filter));
        return { deletedCount: count - this.rows.length };
    }

    async countDocuments(filter = {}) {
        return this.rows.filter((row) => isMatch(row, filter)).length;
    }

    find(filter = {}) {
        let rows = this.rows.filter((row) => isMatch(row, filter)).map(toStored);
        const cursor = {
            sort: (order) => {
                const fields = Array.isArray(order) ? order : Object.entries(order);
                rows.sort((left, right) => fields.reduce((result, [name, direction]) => result ||
                    (left[name] > right[name] ? direction : left[name] < right[name] ? -direction : 0), 0));
                return cursor;
            },
            skip: (count) => {
                rows = rows.slice(count);
                return cursor;
            },
            limit: (count) => {
                rows = rows.slice(0, count || undefined);
                return cursor;
            },
            toArray: async () => rows,
            hasNext: async () => rows.length > 0,
            next: async () => rows.shift() ?? null,
        };
        return cursor;
    }

    async createIndex(spec, options = {}) {
        await this.database.beforeCreateIndex?.(this.collectionName, spec);
        const name = options.name ?? Object.entries(spec).flat().join('_');
        this.#write('createIndex', { spec, options });
        this.indexes.push({ key: spec, name });
        return name;
    }

    listIndexes() {
        return { toArray: async () => this.indexes };
    }

    async dropIndex(name) {
        this.#write('dropIndex', { name });
        this.indexes = this.indexes.filter((index) => index.name !== name);
    }
}

/**
 * Database for tests: keeps documents in memory in the form the server stores them
 */
export class MemoryDatabase {
    collections = new Map();
    operations = [];
    beforeCreateIndex;

    collection(name) {
        if (!this.collections.has(name)) {
            this.collections.set(name, new MemoryCollection(this, name));
        }
        return this.collections.get(name);
    }

    async createCollection(name) {
        return this.collection(name);
    }

    listCollections() {
        return { toArray: async () => [...this.collections.keys()].map((name) => ({ name })) };
    }
}

/**
 * MikroORM driver that works with the database in memory
 * @param database Database
 */
export function createMemoryDriver(database) {
    return class extends MongoDriver {
        constructor(config) {
            super(config);
            this.connection.getClient = () => ({ db: () => database });
            this.connection.getDb = () => database;
        }
    };
}

/**
 * Initialize MikroORM on the database in memory
 * @param config Config
 * @param database Database
 */
export async function createMemoryOrm(config, database = new MemoryDatabase()) {
    const orm = await MikroORM.init({
        ...config,
        driver: createMemoryDriver(database),
        dbName: 'test',
        clientUrl: 'mongodb://127.0.0.1:1',
    });
    return { orm, database };
}
