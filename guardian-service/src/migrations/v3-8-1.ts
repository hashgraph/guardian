import { pipeline } from 'node:stream/promises';
import { HashComparator, PolicyLoader } from '../analytics/index.js';
import { ImportExportUtils } from '@guardian/common/import-export/utils';
import { GenerateUUIDv4 } from '@guardian/interfaces';
import { Migration } from '@mikro-orm/migrations-mongodb';
import { GridFSBucket, ObjectId } from 'mongodb';

export class ReleaseMigration extends Migration {
    async up(): Promise<void> {
        await this.recomputePoliciesHash();
    }

    createGridFS(): GridFSBucket {
        return new GridFSBucket(this.driver.getConnection().getDb());
    }

    async readFile(gridFS: GridFSBucket, fileId: ObjectId): Promise<any> {
        const bufferArray = [];
        for await (const data of gridFS.openDownloadStream(fileId)) {
            bufferArray.push(data);
        }
        return JSON.parse(Buffer.concat(bufferArray).toString());
    }

    async writeFile(gridFS: GridFSBucket, data: any): Promise<ObjectId> {
        const bytes = Buffer.from(JSON.stringify(data));
        const stream = gridFS.openUploadStream(GenerateUUIDv4());
        await pipeline([bytes], stream);
        return stream.id;
    }

    async loadPolicyData(policy: any, gridFS: GridFSBucket): Promise<any> {
        if (policy.configFileId && !policy.config) {
            policy.config = await this.readFile(gridFS, policy.configFileId);
        }
        if (!policy.config) {
            return null;
        }
        policy.id = policy._id.toString();

        const schemas = [];
        const schemaCursor = this.getCollection('Schema').find(
            { topicId: policy.topicId },
            { session: this.ctx }
        );
        while (await schemaCursor.hasNext()) {
            const schema = await schemaCursor.next() as any;
            if (schema.documentFileId) {
                schema.document = await this.readFile(gridFS, schema.documentFileId);
            }
            schema.id = schema._id.toString();
            schemas.push(schema);
        }

        const tokens = [];
        const tokenIds = ImportExportUtils.findAllTokens(policy.config);
        const tokenCursor = this.getCollection('Token').find(
            { tokenId: { $in: tokenIds } },
            { session: this.ctx }
        );
        while (await tokenCursor.hasNext()) {
            tokens.push(await tokenCursor.next());
        }

        const artifacts = [];
        const artifactCursor = this.getCollection('Artifact').find(
            { policyId: policy.id },
            { session: this.ctx }
        );
        while (await artifactCursor.hasNext()) {
            const artifact = await artifactCursor.next() as any;
            const buffers: Uint8Array[] = [];
            const chunkCursor = this.getCollection('ArtifactChunk').find(
                { uuid: artifact.uuid },
                { session: this.ctx }
            ).sort({ number: 1 });
            while (await chunkCursor.hasNext()) {
                const chunk = await chunkCursor.next() as any;
                buffers.push(chunk.data.buffer);
            }
            artifacts.push({
                uuid: artifact.uuid,
                name: artifact.name,
                extention: artifact.extention,
                data: buffers.length > 0 ? Buffer.concat(buffers) : Buffer.from('')
            });
        }

        return { policy, schemas, tokens, artifacts, type: 'id' };
    }

    async recomputePoliciesHash(): Promise<void> {
        const policyCollection = this.getCollection('Policy');
        const gridFS = this.createGridFS();
        const policies = policyCollection.find({}, { session: this.ctx });
        while (await policies.hasNext()) {
            const policy = await policies.next() as any;
            const oldHashMapFileId = policy.hashMapFileId;
            let hashMapFileId: ObjectId;
            try {
                const data = await this.loadPolicyData(policy, gridFS);
                if (!data) {
                    continue;
                }
                const compareModel = await PolicyLoader.create(data, HashComparator.options);
                const { hash, hashMap } = await HashComparator.createHashMap(compareModel);
                if (!hash || !hashMap) {
                    throw new Error('Missing policy hash or hash map');
                }
                hashMapFileId = await this.writeFile(gridFS, hashMap);
                const result = await policyCollection.updateOne(
                    { _id: policy._id },
                    { $set: { hash, hashMapFileId } },
                    { session: this.ctx, upsert: false }
                );
                if (!result.acknowledged || result.matchedCount !== 1) {
                    throw new Error('Policy hash update was not confirmed');
                }
            } catch (error) {
                console.error(`Migration v3-8-1: policy ${policy._id}`, error, { oldHashMapFileId, hashMapFileId });
                continue;
            }
            if (oldHashMapFileId) {
                try {
                    await gridFS.delete(oldHashMapFileId);
                } catch (error) {
                    console.error(`Migration v3-8-1: cleanup for policy ${policy._id}, file ${oldHashMapFileId}`,
                        error, { hashMapFileId });
                }
            }
        }
    }
}
