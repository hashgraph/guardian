import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';

/**
 * External connection collection (instance level). The key is never stored here, only in the Secret Manager.
 */
@Entity()
export class ExternalConnection extends BaseEntity {
    /**
     * Stable unique name
     */
    @Property()
    name?: string;

    /**
     * Display name
     */
    @Property({ nullable: true })
    title?: string;

    /**
     * Base URL
     */
    @Property({ nullable: true })
    baseUrl?: string;

    /**
     * Authentication
     */
    @Property({ nullable: true, type: 'unknown' })
    auth?: any;

    /**
     * Key scope
     */
    @Property({ nullable: true })
    keyScope?: string;

    /**
     * Timeout, ms
     */
    @Property({ nullable: true })
    timeoutMs?: number;

    /**
     * Schema version
     */
    @Property({ nullable: true })
    schemaVersion?: number;

    /**
     * Preset (reserved)
     */
    @Property({ nullable: true })
    preset?: string;

    /**
     * Whether the key is stored in the Secret Manager
     */
    @Property({ nullable: true })
    keySet?: boolean;

    /**
     * Created by
     */
    @Property({ nullable: true })
    createdBy?: string;

    /**
     * Updated by
     */
    @Property({ nullable: true })
    updatedBy?: string;
}
