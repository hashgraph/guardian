import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';
import { PolicyCategoryType } from '@guardian/interfaces';

/**
 * PolicyCategory collection
 */
@Entity()
export class PolicyCategory extends BaseEntity {
    /**
     * Policy Category Name
     */
    @Property({ nullable: false })
    name: string;

    /**
     * Policy Category Name
     */
    @Property({ nullable: false })
    type: PolicyCategoryType;
}
