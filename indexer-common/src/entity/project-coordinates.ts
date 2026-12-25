import { Entity, Property, PrimaryKey, SerializedPrimaryKey, Unique } from '@mikro-orm/decorators/legacy';
import { ObjectId } from '@mikro-orm/mongodb';

@Entity()
@Unique({ name: 'project_coordinates_per_document', properties: ['coordinates', 'projectId'] })
export class ProjectCoordinates {
    @PrimaryKey()
    _id: ObjectId;

    @SerializedPrimaryKey()
    id!: string;

    @Property()
    coordinates: string;

    @Property({
        index: true,
    })
    projectId: string;
}
