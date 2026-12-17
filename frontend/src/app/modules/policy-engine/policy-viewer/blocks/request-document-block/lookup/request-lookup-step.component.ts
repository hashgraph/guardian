import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { errorTitle, updatedAgo } from '../../../../policy-configuration/data-sources/external-block-form';
import { ILookupTexts, lookupTexts } from './request-lookup';

/**
 * First step of the request form when the request block has an external lookup addon: the user either
 * finds the record in the external registry (and "Use" copies it into the form) or starts a new one.
 */
@Component({
    selector: 'app-request-lookup-step',
    templateUrl: './request-lookup-step.component.html',
    styleUrls: ['./request-lookup-step.component.scss'],
    standalone: false
})
export class RequestLookupStepComponent implements OnInit, OnDestroy {
    @Input() id!: string;
    @Input() policyId!: string;
    @Input() savepointIds?: string[] | null = null;
    /** The data the step has already loaded, when the user came back to it */
    @Input() loaded: any = null;
    /** The screen to open: the search when the user came back to change the record */
    @Input() startMode: 'ask' | 'search' = 'ask';
    @Output() use = new EventEmitter<{ item: any; data: any }>();
    @Output() createNew = new EventEmitter<void>();
    @Output() loadedChange = new EventEmitter<any>();
    /** The form shows the footer of the step: Back on the search, Cancel on the first screen */
    @Output() modeChange = new EventEmitter<'ask' | 'search'>();

    public mode: 'ask' | 'search' = 'ask';
    public loading = false;
    public data: any = null;
    public values: { [name: string]: string } = {};
    public page = 1;

    private request?: Subscription;
    private readonly typing = new Subject<void>();
    private typingSubscription?: Subscription;

    constructor(private policyEngineService: PolicyEngineService) {
    }

    ngOnInit(): void {
        this.mode = this.startMode;
        this.typingSubscription = this.typing.pipe(debounceTime(300)).subscribe(() => this.search());
        if (this.loaded) {
            this.data = this.loaded;
        } else {
            this.load();
        }
    }

    ngOnDestroy(): void {
        this.request?.unsubscribe();
        this.typingSubscription?.unsubscribe();
    }

    public get texts(): ILookupTexts {
        return lookupTexts(this.data || {});
    }

    public get filters(): any[] {
        return this.data?.filters || [];
    }

    public get columns(): any[] {
        return this.data?.columns || [];
    }

    public get items(): any[] {
        return this.data?.items || [];
    }

    public get error(): { code: string; message: string } | null {
        return this.data?.error || null;
    }

    public get errorTitle(): string {
        return errorTitle(this.error?.code);
    }

    /** Without a connection on this instance there is nothing to search */
    public get unavailable(): boolean {
        return this.error?.code === 'connection-missing';
    }

    public get allowNew(): boolean {
        return this.data?.allowNew !== false;
    }

    public get from(): number {
        return this.data?.total ? (this.page - 1) * this.data.pageSize + 1 : 0;
    }

    public get to(): number {
        return Math.min(this.data?.total || 0, this.page * (this.data?.pageSize || 0));
    }

    public get hasNext(): boolean {
        return this.to < (this.data?.total || 0);
    }

    public get updated(): string {
        return updatedAgo(this.data?.fetchedAt);
    }

    public startSearch(): void {
        if (!this.unavailable) {
            this.mode = 'search';
            this.modeChange.emit(this.mode);
        }
    }

    public back(): void {
        this.mode = 'ask';
        this.modeChange.emit(this.mode);
    }

    public refresh(): void {
        this.load(true);
    }

    public onFilterInput(): void {
        this.typing.next();
    }

    public onFilterChange(): void {
        this.search();
    }

    public search(): void {
        this.page = 1;
        this.load();
    }

    public previous(): void {
        if (this.page > 1) {
            this.page--;
            this.load();
        }
    }

    public next(): void {
        if (this.hasNext) {
            this.page++;
            this.load();
        }
    }

    public pick(item: any): void {
        this.use.emit({ item, data: this.data });
    }

    /**
     * The filled filters, long enough, as `filter.<name>`
     */
    public query(refresh = false): { [name: string]: string | number | boolean } {
        const query: { [name: string]: string | number | boolean } = { page: this.page };
        if (refresh) {
            query['refresh'] = true;
        }
        for (const filter of this.filters) {
            const value = this.values[filter.name];
            if (value === undefined || value === null || value === '') {
                continue;
            }
            if (filter.type === 'text' && filter.minLength && String(value).length < filter.minLength) {
                continue;
            }
            query[`filter.${filter.name}`] = value;
        }
        return query;
    }

    private load(refresh = false): void {
        this.loading = true;
        this.request?.unsubscribe();
        this.request = this.policyEngineService
            .getBlockData(this.id, this.policyId, this.savepointIds, this.query(refresh))
            .subscribe((data: any) => {
                this.data = data;
                this.loading = false;
                this.loadedChange.emit(data);
            }, () => {
                this.loading = false;
            });
    }
}
