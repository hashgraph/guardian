import { Entity, Property, PrimaryKey, SerializedPrimaryKey } from '@mikro-orm/decorators/legacy';
import { ObjectId } from '@mikro-orm/mongodb';

@Entity()
export class SynchronizationTask {
    @PrimaryKey()
    _id: ObjectId;

    @SerializedPrimaryKey()
    id!: string;

    @Property({
        unique: true,
    })
    taskName: string;

    @Property()
    date: Date;
}
