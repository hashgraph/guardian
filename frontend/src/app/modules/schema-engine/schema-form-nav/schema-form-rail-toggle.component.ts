import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { SchemaFormRailState } from './schema-form-rail-state.service';

/**
 * The sidebar icon of the sections rail, placed in a host's header. It shows only while a nav under
 * the same host can show its rail.
 */
@Component({
    selector: 'app-schema-form-rail-toggle',
    template: `
        @if (state.railAvailable) {
            <app-rail-toggle
                rail="sections"
                [size]="size"
                [expanded]="!state.hidden"
                (toggled)="state.toggle()"
            ></app-rail-toggle>
        }
    `,
    // No box of its own: while the rail is unavailable the host must not take a gap slot in the header
    styles: [':host { display: contents; }'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class SchemaFormRailToggleComponent implements OnDestroy {
    @Input() size: 'toolbar' | 'dialog' = 'toolbar';

    private readonly subscription: Subscription;

    constructor(public state: SchemaFormRailState, changeDetector: ChangeDetectorRef) {
        this.subscription = this.state.changes$.subscribe(() => changeDetector.markForCheck());
    }

    ngOnDestroy(): void {
        this.subscription.unsubscribe();
    }
}
