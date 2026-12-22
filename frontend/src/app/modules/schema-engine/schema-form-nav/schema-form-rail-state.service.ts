import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { BooleanProperty } from '../../policy-engine/structures/storage/boolean-prop';

export const SCHEMA_FORM_RAIL_HIDDEN = 'SCHEMA_FORM_RAIL_HIDDEN';

/**
 * The collapsed state of the sections rail, shared by a host's header icon and the navs under it.
 * Every host lists it in its own `providers`, so each host has its own instance.
 */
@Injectable()
export class SchemaFormRailState {
    private readonly hiddenProp = new BooleanProperty(SCHEMA_FORM_RAIL_HIDDEN, false);
    /** Navs under this host that currently show their rail column (sections and wider than 1000px). */
    private readonly available = new Set<object>();
    public readonly changes$ = new Subject<void>();

    constructor() {
        this.hiddenProp.load();
    }

    get hidden(): boolean {
        return this.hiddenProp.value;
    }

    get railAvailable(): boolean {
        return this.available.size > 0;
    }

    toggle(): void {
        this.hiddenProp.value = !this.hiddenProp.value;
        this.hiddenProp.save();
        this.changes$.next();
    }

    setAvailable(nav: object, available: boolean): void {
        const had = this.available.has(nav);
        if (available === had) {
            return;
        }
        if (available) {
            this.available.add(nav);
        } else {
            this.available.delete(nav);
        }
        this.changes$.next();
    }
}
