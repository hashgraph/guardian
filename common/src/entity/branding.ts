import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';

/**
 * Branding
 */
@Entity()
export class Branding extends BaseEntity {
    /**
     * Branding JSON
     */
    @Property({ nullable: true })
    config?: string;
}
