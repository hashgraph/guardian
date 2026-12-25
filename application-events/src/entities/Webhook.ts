import { DateType } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property, SerializedPrimaryKey } from '@mikro-orm/decorators/legacy';
import { ObjectId } from '@mikro-orm/mongodb';

@Entity()
export class Webhook {
  @PrimaryKey({ type: ObjectId })
  _id!: ObjectId;

  @SerializedPrimaryKey({ type: 'string' })
  id!: string;

  @Property({ type: 'url' })
  url!: string;

  @Property({ type: DateType})
  createdAt = new Date();

  @Property({ type: 'array' })
  events!: string[];
}
