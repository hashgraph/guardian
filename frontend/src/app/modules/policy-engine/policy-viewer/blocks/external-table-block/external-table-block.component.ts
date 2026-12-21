import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { WebSocketService } from 'src/app/services/web-socket.service';
import { errorTitle, updatedAgo } from '../../../policy-configuration/data-sources/external-block-form';

/**
 * Component for display block of 'externalTableBlock' type: a table of records read from an external API.
 */
@Component({
    selector: 'app-external-table-block',
    templateUrl: './external-table-block.component.html',
    styleUrls: ['./external-table-block.component.scss'],
    standalone: false
})
export class ExternalTableBlockComponent implements OnInit, OnDestroy {
    @Input('id') id!: string;
    @Input('policyId') policyId!: string;
    @Input('static') static!: any;
    @Input('savepointIds') savepointIds?: string[] | null = null;

    public isActive = false;
    public loading = true;
    public readonly = false;
    public data: any = null;
    public values: { [name: string]: string } = {};
    public page = 1;

    private socket: any;
    private request?: Subscription;
    private readonly typing = new Subject<void>();
    private typingSubscription?: Subscription;

    constructor(
        private policyEngineService: PolicyEngineService,
        private wsService: WebSocketService
    ) {
    }

    ngOnInit(): void {
        if (!this.static) {
            this.socket = this.wsService.blockSubscribe(this.onUpdate.bind(this));
        }
        this.typingSubscription = this.typing.pipe(debounceTime(300)).subscribe(() => this.search());
        this.load();
    }

    ngOnDestroy(): void {
        this.socket?.unsubscribe();
        this.request?.unsubscribe();
        this.typingSubscription?.unsubscribe();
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

    public get updated(): string {
        return updatedAgo(this.data?.fetchedAt);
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

    public onUpdate(blocks: string[]): void {
        if (Array.isArray(blocks) && blocks.includes(this.id)) {
            this.load();
        }
    }

    /**
     * A filter changed: text waits for the typing to stop, and a text shorter than the minimum is not sent
     */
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

    public refresh(): void {
        this.load(true);
    }

    /**
     * The values of the filters that are filled in and long enough, as `filter.<name>`
     */
    public query(refresh = false): { [name: string]: string | number | boolean } {
        const query: { [name: string]: string | number | boolean } = { page: this.page };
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
        if (refresh) {
            query['refresh'] = true;
        }
        return query;
    }

    private load(refresh = false): void {
        if (this.static) {
            this.setData(this.static);
            this.loading = false;
            return;
        }
        this.loading = true;
        this.request?.unsubscribe();
        this.request = this.policyEngineService
            .getBlockData(this.id, this.policyId, this.savepointIds, this.query(refresh))
            .subscribe((data: any) => {
                this.setData(data);
                this.loading = false;
            }, () => {
                this.loading = false;
            });
    }

    private setData(data: any): void {
        if (data) {
            this.readonly = !!data.readonly;
            this.data = data;
            this.isActive = true;
        } else {
            this.data = null;
            this.isActive = false;
        }
    }
}
