import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';

/**
 * Wiper request
 */
@Entity()
export class WiperRequest extends BaseEntity {
    /**
     * Hedera Contract Id
     */
    @Property()
    contractId: string;

    /**
     * User
     */
    @Property()
    user: string;

    /**
     * Token
     */
    @Property({ nullable: true })
    token?: string
}
