import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Optional, Output, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { IFormCompletion } from '../schema-form/schema-form-completion';
import { IRailCard, IRailSection } from '../schema-form-rail/schema-form-rail.component';
import { SchemaFormRailState } from './schema-form-rail-state.service';

export { SCHEMA_FORM_RAIL_HIDDEN } from './schema-form-rail-state.service';

/** The nearest ancestor that scrolls vertically, which is what the rail has to fit. */
export function getScrollParent(element: HTMLElement): HTMLElement | null {
    let node: HTMLElement | null = element.parentElement;
    while (node) {
        const overflowY = getComputedStyle(node).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') {
            return node;
        }
        node = node.parentElement;
    }
    return null;
}

/**
 * The section navigation shared by every host (edit form, read-only document, label document):
 * the rail column on wide containers, the section bar and the drawer on narrow ones (<= 1000px of
 * the shell's own width). The host's header icon (`SchemaFormRailState`) hides the rail column. The
 * page is projected into it.
 */
@Component({
    selector: 'app-schema-form-nav',
    templateUrl: './schema-form-nav.component.html',
    styleUrls: ['./schema-form-nav.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class SchemaFormNavComponent implements OnChanges, OnDestroy {
    @Input() sections: IRailSection[] = [];
    @Input() completion: IFormCompletion | null = null;
    @Input() screen: 'overview' | 'section' = 'overview';
    @Input() activeIndex = 0;
    @Input() cards: IRailCard[] = [];
    @Input() errorsRevealed = false;
    @Input() mode: 'edit' | 'view' = 'edit';
    @Input() title = 'Sections';
    @Input() overviewLabel: string | null = 'Overview';
    /** The small line of the section bar, for example "Section 2 of 8". */
    @Input() barLabel = '';
    /** The host is busy (Preview): the rail and the bar don't react. */
    @Input() locked = false;
    @Input() progressPending = false;

    @Output() sectionSelect = new EventEmitter<number | 'overview'>();
    @Output() selectCard = new EventEmitter<IRailCard>();

    public drawerOpen = false;
    private wide = false;
    private destroyed = false;
    private reported: boolean | null = null;
    private widthObserver: ResizeObserver | null = null;
    private stateSubscription: Subscription | null = null;

    private railElement: HTMLElement | null = null;
    private railScrollParent: HTMLElement | null = null;
    private railResizeObserver: ResizeObserver | null = null;

    // The rail is sticky inside the host's scroll container, whose height depends on the dialog
    // size and the banners shown above the form. Sync the rail height to that container.
    @ViewChild('railContainer') set railContainer(ref: ElementRef<HTMLElement> | undefined) {
        const element = ref?.nativeElement ?? null;
        if (element === this.railElement) {
            return;
        }
        this.railElement = element;
        this.setupRailHeightSync();
    }

    constructor(
        private changeDetectorRef: ChangeDetectorRef,
        private elementRef: ElementRef<HTMLElement>,
        private zone: NgZone,
        @Optional() private railState: SchemaFormRailState | null
    ) {
        this.stateSubscription = this.railState?.changes$.subscribe(() => {
            this.drawerOpen = false;
            this.changeDetectorRef.markForCheck();
        }) ?? null;
        // Matches `@container sf-nav (max-width: 1000px)`: the rail column only shows above it
        this.widthObserver = new ResizeObserver(([entry]) => {
            const wide = entry.contentRect.width > 1000;
            if (wide !== this.wide) {
                this.wide = wide;
                this.reportAvailability();
            }
        });
        this.widthObserver.observe(this.elementRef.nativeElement);
    }

    /** Without a host that provides the state there is no icon to bring the rail back: never hidden. */
    public get railHidden(): boolean {
        return !!this.railState?.hidden;
    }

    public get hasSections(): boolean {
        return this.sections.length > 0;
    }

    public get barTitle(): string {
        return this.screen === 'section'
            ? this.sections[this.activeIndex]?.title ?? ''
            : this.overviewLabel ?? this.sections[this.activeIndex]?.title ?? '';
    }

    public onSelect(target: number | 'overview'): void {
        this.sectionSelect.emit(target);
        this.closeDrawer();
    }

    public onSelectCard(card: IRailCard): void {
        this.selectCard.emit(card);
        this.closeDrawer();
    }

    public setDrawer(open: boolean): void {
        this.drawerOpen = open;
        this.changeDetectorRef.markForCheck();
    }

    public closeDrawer(): void {
        if (this.drawerOpen) {
            this.setDrawer(false);
        }
    }

    public ngOnChanges(): void {
        this.reportAvailability();
    }

    // Deferred and inside the zone: the host's icon sits before this nav in the tree and was already
    // checked in this pass, and a ResizeObserver callback does not start a change detection by itself.
    private reportAvailability(): void {
        const state = this.railState;
        const available = this.hasSections && this.wide;
        if (!state || available === this.reported) {
            return;
        }
        this.reported = available;
        this.zone.run(() => Promise.resolve().then(() => {
            if (!this.destroyed) {
                state.setAvailable(this, available);
            }
        }));
    }

    private setupRailHeightSync(): void {
        this.railResizeObserver?.disconnect();
        this.railResizeObserver = null;
        this.railScrollParent = null;
        if (!this.railElement) {
            return;
        }
        this.railScrollParent = getScrollParent(this.railElement);
        if (!this.railScrollParent) {
            return;
        }
        this.railResizeObserver = new ResizeObserver(() => this.updateRailHeight());
        this.railResizeObserver.observe(this.railScrollParent);
        this.updateRailHeight();
    }

    private updateRailHeight(): void {
        if (!this.railElement || !this.railScrollParent) {
            return;
        }
        // The rail fills the visible height of the scroll area, however short the page is
        const style = getComputedStyle(this.railScrollParent);
        const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
        // A frame drawn around the nav takes room too; without it the nav would outgrow a scroll
        // parent that has no height of its own, and grow on every pass
        // The nav's own element: the rail column sits in its `.sf-nav` shell
        const host = this.railElement.parentElement?.parentElement;
        const hostStyle = host ? getComputedStyle(host) : null;
        const frame = (parseFloat(hostStyle?.borderTopWidth ?? '') || 0) + (parseFloat(hostStyle?.borderBottomWidth ?? '') || 0);
        const height = `${Math.max(0, this.railScrollParent.clientHeight - padding - frame)}px`;
        this.railElement.style.maxHeight = height;
        this.railElement.style.minHeight = height;
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        this.widthObserver?.disconnect();
        this.widthObserver = null;
        this.stateSubscription?.unsubscribe();
        this.railState?.setAvailable(this, false);
        this.railResizeObserver?.disconnect();
        this.railResizeObserver = null;
    }
}
