import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';
import { SuggestionsOrderPriority } from '@guardian/interfaces';

/**
 * Suggestions config
 */
@Entity()
export class SuggestionsConfig extends BaseEntity {
    /**
     * User DID
     */
    @Property({ nullable: true, unique: true })
    user?: string;

    /**
     * Policies
     */
    @Property({ nullable: true, type: 'unknown' })
    items?: SuggestionsOrderPriority[];
}
