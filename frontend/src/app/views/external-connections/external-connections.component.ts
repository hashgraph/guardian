import { Component, OnInit } from '@angular/core';
import { DialogService } from 'primeng/dynamicdialog';
import { IExternalConnection, UserPermissions } from '@guardian/interfaces';
import { ProfileService } from '../../services/profile.service';
import { ExternalConnectionsService } from '../../services/external-connections.service';
import {
    AUTH_LABELS,
    AuthMethod,
    NAME_PATTERN,
    authHeader,
    friendlyError,
    authMethod,
    buildAuth,
    requestPreview,
    testSummary
} from './external-connection-form';
import { ExternalConnectionDeleteDialogComponent } from './external-connection-delete-dialog.component';

type Section = 'details' | 'auth' | 'test';

@Component({
    selector: 'app-external-connections',
    templateUrl: './external-connections.component.html',
    styleUrls: [
        '../../modules/policy-engine/styles/top-toolbar.scss',
        './external-connections.component.scss'
    ],
    standalone: false
})
export class ExternalConnectionsComponent implements OnInit {
    public loading: boolean = true;
    public user: UserPermissions = new UserPermissions();
    public connections: IExternalConnection[] = [];
    public search: string = '';
    public pageIndex: number = 0;
    public pageSize: number = 25;
    public showKey: boolean = false;
    public error: string = '';

    // editor
    public editing: boolean = false;
    public isNew: boolean = false;
    public section: Section = 'details';
    public original: IExternalConnection | null = null;
    public title: string = '';
    public name: string = '';
    public baseUrl: string = 'https://';
    public timeoutSec: number = 10;
    public method: AuthMethod = 'apiKey';
    public header: string = 'x-api-key';
    public key: string = '';
    public keyEdit: boolean = false;
    public saving: boolean = false;
    public testPath: string = '/';
    public testRunning: boolean = false;
    public testResult: { ok: boolean, status: number | null, latencyMs?: number, error?: string } | null = null;

    public readonly authLabels = AUTH_LABELS;
    public readonly authMethods: { value: AuthMethod, title: string, description: string }[] = [
        { value: 'apiKey', title: AUTH_LABELS['apiKey'], description: 'For example x-api-key' },
        { value: 'bearer', title: AUTH_LABELS['bearer'], description: 'Authorization: Bearer …' },
        { value: 'none', title: AUTH_LABELS['none'], description: 'Public API, no key' },
    ];

    constructor(
        private profileService: ProfileService,
        private connectionsService: ExternalConnectionsService,
        private dialog: DialogService,
    ) {
    }

    ngOnInit(): void {
        this.profileService.getProfile().subscribe((profile) => {
            this.user = new UserPermissions(profile);
            this.loadData();
        }, (e) => this.loadError(e));
    }

    private loadData(): void {
        this.loading = true;
        this.connectionsService.list().subscribe((connections) => {
            this.connections = connections || [];
            this.loading = false;
        }, (e) => this.loadError(e));
    }

    private loadError(error: any): void {
        this.loading = false;
        this.saving = false;
        this.error = friendlyError(error?.error?.message || error?.message);
        console.error(error);
    }

    // list

    public get filtered(): IExternalConnection[] {
        const q = (this.search || '').trim().toLowerCase();
        return this.connections.filter((c) => !q || `${c.title} ${c.name}`.toLowerCase().includes(q));
    }

    public get page(): IExternalConnection[] {
        const start = this.pageIndex * this.pageSize;
        return this.filtered.slice(start, start + this.pageSize);
    }

    public onSearch(): void {
        this.pageIndex = 0;
    }

    public onPage(event: any): void {
        if (this.pageSize !== event.pageSize) {
            this.pageIndex = 0;
            this.pageSize = event.pageSize;
        } else {
            this.pageIndex = event.pageIndex;
        }
    }

    public get keysSet(): number {
        return this.connections.filter((c) => this.hasKey(c)).length;
    }

    public get usedByTotal(): number {
        return this.connections.reduce((sum, c) => sum + (c.usedBy?.length || 0), 0);
    }

    public hasKey(connection: IExternalConnection): boolean {
        return connection.auth?.type === 'none' || !!connection.keySet;
    }

    public authLabel(connection: IExternalConnection): string {
        return AUTH_LABELS[authMethod(connection.auth)];
    }

    public authDetail(connection: IExternalConnection): string {
        return authMethod(connection.auth) === 'apiKey' ? authHeader(connection.auth) : '';
    }

    // editor

    public onCreate(): void {
        this.original = null;
        this.isNew = true;
        this.title = '';
        this.name = '';
        this.baseUrl = 'https://';
        this.timeoutSec = 10;
        this.method = 'apiKey';
        this.header = 'x-api-key';
        this.key = '';
        this.keyEdit = false;
        this.showKey = false;
        this.testResult = null;
        this.testPath = '/';
        this.error = '';
        this.section = 'details';
        this.editing = true;
    }

    public onEdit(connection: IExternalConnection): void {
        if (!this.user.SETTINGS_CONNECTIONS_UPDATE) {
            return;
        }
        this.original = connection;
        this.isNew = false;
        this.title = connection.title;
        this.name = connection.name;
        this.baseUrl = connection.baseUrl;
        this.timeoutSec = Math.round((connection.timeoutMs || 10000) / 1000);
        this.method = authMethod(connection.auth);
        this.header = authHeader(connection.auth);
        this.key = '';
        this.keyEdit = false;
        this.showKey = false;
        this.testResult = null;
        this.testPath = '/';
        this.error = '';
        this.section = 'details';
        this.editing = true;
    }

    public onBack(): void {
        this.editing = false;
        this.key = '';
        this.showKey = false;
        this.error = '';
    }

    public onSelectSection(section: Section): void {
        this.section = section;
    }

    public onSelectMethod(method: AuthMethod): void {
        this.method = method;
        this.testResult = null;
    }

    public onReplaceKey(): void {
        this.keyEdit = true;
        this.key = '';
    }

    /**
     * An existing key is only shown as "Set"; the input appears for a new key or after Replace
     */
    public get showKeyInput(): boolean {
        return this.method !== 'none' && (this.isNew || !this.original?.keySet || this.keyEdit || this.targetChanged);
    }

    /**
     * The stored key is only sent to the place it was entered for: with another URL or
     * authentication it has to be entered again
     */
    public get targetChanged(): boolean {
        if (this.isNew || !this.original) {
            return false;
        }
        return this.baseUrl.trim() !== this.original.baseUrl
            || this.method !== authMethod(this.original.auth)
            || (this.method === 'apiKey' && this.header.trim() !== authHeader(this.original.auth));
    }

    public get preview(): string {
        return requestPreview(this.method, this.header);
    }

    public get keyLabel(): string {
        return this.method === 'bearer' ? 'Token' : 'API key';
    }

    public get status(): 'ready' | 'no-key' {
        if (this.method === 'none') {
            return 'ready';
        }
        return (!this.isNew && this.original?.keySet && !this.targetChanged) || this.key ? 'ready' : 'no-key';
    }

    public get usedBy() {
        return this.original?.usedBy || [];
    }

    public get urlValid(): boolean {
        try {
            const url = new URL(this.baseUrl);
            return url.protocol === 'https:' || url.protocol === 'http:';
        } catch {
            return false;
        }
    }

    public get canSave(): boolean {
        if (this.saving || !this.title.trim()) {
            return false;
        }
        if (this.isNew && !NAME_PATTERN.test(this.name)) {
            return false;
        }
        if (!this.urlValid) {
            return false;
        }
        if (!Number.isFinite(this.timeoutSec) || this.timeoutSec < 1 || this.timeoutSec > 60) {
            return false;
        }
        if (this.method === 'apiKey' && !this.header.trim()) {
            return false;
        }
        if (this.showKeyInput && !this.key) {
            return false;
        }
        return true;
    }

    public onSave(): void {
        if (!this.canSave) {
            return;
        }
        const connection = {
            name: this.name,
            title: this.title.trim(),
            baseUrl: this.baseUrl.trim(),
            auth: buildAuth(this.method, this.header),
            timeoutMs: Math.round(this.timeoutSec * 1000)
        };
        const key = this.method !== 'none' && this.showKeyInput ? this.key : undefined;
        this.saving = true;
        this.error = '';
        const request = this.isNew
            ? this.connectionsService.create(connection, key)
            : this.connectionsService.update(this.name, connection, key);
        request.subscribe(() => {
            this.saving = false;
            this.editing = false;
            this.key = '';
            this.loadData();
        }, (e) => this.loadError(e));
    }

    public get testSummary(): string {
        if (this.testResult && !this.testResult.ok && (this.testResult.status === null || this.testResult.status === undefined)) {
            return friendlyError(this.testResult.error);
        }
        return testSummary(this.testResult);
    }

    public get canTest(): boolean {
        return !this.isNew && !this.testRunning && !!this.testPath.startsWith('/') && !!this.user.SETTINGS_CONNECTIONS_UPDATE;
    }

    public onTest(): void {
        if (!this.canTest) {
            return;
        }
        this.testRunning = true;
        this.testResult = null;
        this.connectionsService.test(this.name, this.testPath).subscribe((result) => {
            this.testRunning = false;
            this.testResult = result;
        }, (e) => {
            this.testRunning = false;
            this.testResult = { ok: false, status: null, error: e?.error?.message || e?.message };
        });
    }

    // delete

    public onDelete(connection: IExternalConnection): void {
        const dialogRef = this.dialog.open(ExternalConnectionDeleteDialogComponent, {
            showHeader: false,
            width: '560px',
            styleClass: 'guardian-dialog',
            data: { connection },
        })!;
        dialogRef.onClose.subscribe((result: string) => {
            if (result === 'Delete') {
                this.loading = true;
                this.connectionsService.delete(connection.name).subscribe(() => {
                    this.editing = false;
                    this.loadData();
                }, (e) => this.loadError(e));
            }
        });
    }
}
