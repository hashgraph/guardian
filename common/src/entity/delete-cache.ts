import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';

/**
 * Block state
 */
@Entity()
export class DeleteCache extends BaseEntity {
    /**
     * PolicyID
     */
    @Property({ nullable: true })
    policyId: string;

    /**
     * File ID
     */
    @Property({ nullable: true })
    rowId?: string;

    /**
     * Collection Name
     */
    @Property({ nullable: true })
    collection?: string;
}