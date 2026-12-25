import { Entity, Property, PrimaryKey, SerializedPrimaryKey } from '@mikro-orm/decorators/legacy';
import { ObjectId } from '@mikro-orm/mongodb';

@Entity()
export class Analytics {
    @PrimaryKey()
    _id: ObjectId;

    @SerializedPrimaryKey()
    id!: string;

    @Property()
    date: Date;

    @Property()
    registries: number;

    @Property()
    methodologies: number;

    @Property()
    projects: number;

    @Property()
    totalIssuance: number;

    @Property()
    totalSerialized: number;

    @Property()
    totalFungible: number;
}
