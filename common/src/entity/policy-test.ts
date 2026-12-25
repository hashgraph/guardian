import { AfterDelete, Entity, Index, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '../models/base-entity.js';
import { ObjectId } from '@mikro-orm/mongodb';
import { DataBaseHelper } from '../helpers/db-helper.js';
import { PolicyTestStatus } from '@guardian/interfaces';

/**
 * PolicyRoles collection
 */
@Entity()
@Index({
    properties: ['id', 'policyId'],
    name: 'id_index',
})
@Index({
    properties: ['resultId'],
    name: 'result_id_index',
})
@Index({
    properties: ['policyId'],
    name: 'policy_id_index',
})
@Index({
    properties: ['status', 'policyId'],
    name: 'status_index',
})
export class PolicyTest extends BaseEntity {
    /**
     * Test UUID
     */
    @Property({ nullable: true })
    uuid?: string;

    /**
     * Test Name
     */
    @Property({ nullable: true })
    name?: string;

    /**
     * Test Description
     */
    @Property({ nullable: true })
    description?: string;

    /**
     * Policy Id
     */
    @Property({ nullable: true })
    policyId?: string;

    /**
     * Owner
     */
    @Property({ nullable: true })
    owner?: string;

    /**
     * Status
     */
    @Property({ nullable: true })
    status?: PolicyTestStatus;

    /**
     * Start date
     */
    @Property({ nullable: true })
    date?: string;

    /**
     * Test result
     */
    @Property({ nullable: true })
    result?: any;

    /**
     * Test result id
     */
    @Property({ nullable: true })
    resultId?: string;

    /**
     * Progress
     */
    @Property({ nullable: true })
    progress?: number;

    /**
     * Error
     */
    @Property({ nullable: true })
    error?: any;

    /**
     * Duration
     */
    @Property({ nullable: true })
    duration?: number;

    /**
     * File
     */
    @Property({ nullable: true })
    file?: ObjectId;

    /**
     * Delete File
     */
    @AfterDelete()
    deleteConfig() {
        if (this.file) {
            DataBaseHelper.gridFS
                .delete(this.file)
                .catch((reason) => {
                    console.error(`AfterDelete: PolicyTest, ${this._id}, documentFileId`)
                    console.error(reason)
                });
        }
    }
}
