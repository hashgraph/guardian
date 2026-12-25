import { Entity, Property, PrimaryKey, SerializedPrimaryKey } from '@mikro-orm/decorators/legacy';
import { ObjectId } from '@mikro-orm/mongodb';

@Entity()
export class Logs {
    @PrimaryKey()
    _id: ObjectId;

    @SerializedPrimaryKey()
    id!: string;

    @Property({ nullable: true })
    error: string;

    @Property({ nullable: true })
    tag: string;
}
