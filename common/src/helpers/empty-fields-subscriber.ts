import { EventArgs, EventSubscriber } from '@mikro-orm/core';

/**
 * Gives every entity the same fields: all stored ones, also when they are empty, and only filled ones of the rest
 */
export class EmptyFieldsSubscriber implements EventSubscriber {
    /**
     * Set fields of a created or loaded entity
     * @param args Event arguments
     */
    public onInit({ entity, meta }: EventArgs<any>): void {
        for (const { name, persist } of meta.props) {
            const exists = Object.hasOwn(entity, name);
            if (persist !== false && !exists) {
                entity[name] = undefined;
            }
            if (persist === false && exists && entity[name] === undefined) {
                delete entity[name];
            }
        }
    }
}
