import { Entity, Index, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '@guardian/common/models/base-entity';

/**
 * Listener collection
 */
@Entity()
@Index({ name: 'topic_idx', properties: 'topicId' })
@Index({ name: 'name_idx', properties: 'name' })
@Index({ name: 'id_idx', properties: ['topicId', 'name'] })
export class TopicListener extends BaseEntity {
    /**
     * Topic ID
     */
    @Property()
    topicId: string;

    /**
     * Name
     */
    @Property({ nullable: true })
    name?: string;

    /**
     * Index
     */
    @Property()
    searchIndex: number;

    /**
     * Index
     */
    @Property()
    sendIndex: number;

    /**
     * Poll on the short idle cap
     */
    @Property({ nullable: true })
    latencySensitive?: boolean;
}
