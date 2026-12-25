import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';

/**
 * Policy cache
 */
@Entity()
export class PolicyCache extends BaseEntity {

    /**
     * Policy
     */
    @Property({ nullable: true })
    policy?: any;

    /**
     * Blocks
     */
    @Property({ nullable: true })
    blocks?: any;

    /**
     * Users
     */
    @Property({ nullable: true })
    users?: any;

    /**
     * User topic
     */
    @Property({ nullable: true })
    userTopic?: any;

    /**
     * User DID
     */
    @Property()
    userId: string;
}
