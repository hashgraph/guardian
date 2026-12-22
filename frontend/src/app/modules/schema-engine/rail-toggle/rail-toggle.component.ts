import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/**
 * The sidebar icon that hides and shows a rail (the policy workflow or the document sections).
 * It lives in the header above the rail and never moves between the two states.
 */
@Component({
    selector: 'app-rail-toggle',
    templateUrl: './rail-toggle.component.html',
    styleUrls: ['./rail-toggle.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class RailToggleComponent {
    @Input() rail: 'workflow' | 'sections' = 'sections';
    @Input() expanded = true;
    @Input() size: 'toolbar' | 'dialog' = 'toolbar';
    // Not `toggle`: that is a native DOM event name
    @Output() toggled = new EventEmitter<void>();

    get label(): string {
        return `${this.expanded ? 'Hide' : 'Show'} ${this.rail}`;
    }
}
