import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';
import { Binary } from 'bson';

/**
 * Artifact collection
 */
@Entity()
export class ArtifactChunk extends BaseEntity {
    /**
     * Artifact UUID
     */
    @Property({ nullable: true })
    uuid?: string;

    /**
     * Chunk number
     */
    @Property({ nullable: true })
    number?: number;

    /**
     * Chunk data
     */
    @Property({ nullable: true })
    data?: Binary;
}
