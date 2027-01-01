import { HttpResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, ViewContainerRef, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IUser, PolicyStatus, UserPermissions } from '@guardian/interfaces';
import { DialogService } from 'primeng/dynamicdialog';
import { EMPTY, forkJoin, Subject, Subscription, of } from 'rxjs';
import { takeUntil, map, catchError, switchMap, tap, finalize, debounceTime } from 'rxjs/operators';
import { VCViewerDialog } from 'src/app/modules/schema-engine/vc-dialog/vc-dialog.component';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { WebSocketService } from 'src/app/services/web-socket.service';
import { RecordControllerComponent } from '../../record/record-controller/record-controller.component';
import { ActiveStep, PolicyProgressService } from '../../services/policy-progress.service';
import { BooleanProperty } from '../../structures/storage/boolean-prop';
import { IStep } from '../../structures';
import { ExternalPoliciesService } from 'src/app/services/external-policy.service';
import { RestoreSavepointDialog, IRestoreSavepointAction } from 'src/app/modules/policy-engine/policy-viewer/dialogs/restore-savepoint-dialog/restore-savepoint-dialog.component';
import { AddSavepointDialog, AddSavepointResult } from 'src/app/modules/policy-engine/policy-viewer/dialogs/add-savepoint-dialog/add-savepoint-dialog.component';
import { DynamicDialogConfig } from 'primeng/dynamicdialog'
import { OnLoadSavepointDialog } from "../dialogs/on-load-savepoint-dialog/on-load-savepoint-dialog.component";
import { SavepointFlowService } from 'src/app/services/savepoint-flow.service';
import { IndexedDbRegistryService } from 'src/app/services/indexed-db-registry.service';
import { DB_NAME, STORES_NAME } from 'src/app/constants';
import { PolicyParametersDialog } from '../../dialogs/policy-parameters-dialog/policy-parameters-dialog.component';
import { CustomConfirmDialogComponent } from 'src/app/modules/common/custom-confirm-dialog/custom-confirm-dialog.component';
import { IImportEntityResult, ImportEntityDialog, ImportEntityType } from 'src/app/modules/common/import-entity-dialog/import-entity-dialog.component';
import { MockDialog } from '../../dialogs/mock-dialog/mock-dialog.component';
import { PolicyTestAutomationService } from '../policy-test-automation/policy-test-automation.service';
import { shortDid } from 'src/app/utils/short-did';
import { ViewerProfileService } from '../viewer-profile.service';
import { FormTakeoverService } from '../form-takeover/form-takeover.service';

type MockItemType = 'IPFS' | 'MESSAGE' | 'TOKEN' | 'ACCOUNT' | 'API';
const MockTabs = ['API', 'IPFS', 'Topics'];

/**
 * Component for choosing a policy and
 * display blocks of the selected policy
 */
@Component({
    selector: 'app-policy-viewer',
    templateUrl: './policy-viewer.component.html',
    styleUrls: [
        '../../styles/top-toolbar.scss',
        './policy-viewer.component.scss'
    ],
    providers: [ViewerProfileService, FormTakeoverService],
    standalone: false
})
export class PolicyViewerComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();
    public savePointState: boolean = false;
    public policyId!: string;
    public policy: any | null;
    public policyInfo: any | null;
    public role!: any;
    public loading: boolean = true;
    public isStarting: boolean = false;
    public isConfirmed: boolean = false;
    public virtualUsers: any[] = [];
    private prefetchedVirtualUsers: any[] | null = null;
    public view: string = 'policy';
    public documents: any[] = [];
    public columns: string[] = [];
    public columnsMap: any = {
        transactions: ['createDate', 'type', 'owner', 'document'],
        artifacts: ['createDate', 'type', 'owner', 'document'],
        ipfs: ['createDate', 'size', 'url', 'document'],
    };
    public viewLabels: any = {
        policy: 'Policy',
        transactions: 'Transactions',
        artifacts: 'Artifacts',
        ipfs: 'IPFS',
        mock_config: 'Mock config',
        mock_data: 'Mock data',
    };
    public viewIcons: any = {
        policy: 'list',
        transactions: 'arrow-right-arrow-left',
        artifacts: 'paperclip',
        ipfs: 'cloud',
        mock_config: 'cog',
        mock_data: 'database',
    };
    public viewHints: any = {
        policy: 'Run the policy and fill in forms',
        transactions: 'Messages sent to Hedera',
        artifacts: 'Documents produced by blocks',
        ipfs: 'Files stored off-chain',
        mock_config: 'Choose which Hedera and IPFS calls are simulated',
        mock_data: 'Simulated messages, files and tokens',
    };
    public viewMenuGroups: { title: string, items: string[] }[] = [
        { title: '', items: ['policy'] },
        { title: 'Technical views', items: ['transactions', 'artifacts', 'ipfs'] },
        { title: 'Developer tools', items: ['mock_config', 'mock_data'] },
    ];
    public tabLabels: string[] = ['General', 'Export Documents', 'Mint Requests'];
    public copiedField: string = '';
    public pageIndex: number;
    public pageSize: number;
    public documentCount: any;
    public groups: any[] = [];
    public isMultipleGroups: boolean = false;
    public userRole!: string;
    public userGroup!: string;
    public recordingActive: boolean = false;
    public steps: IStep[] = [];
    private navHiddenProp = new BooleanProperty('POLICY_VIEWER_NAV_HIDDEN');
    public navHidden: boolean = this.navHiddenProp.load();
    public activeStep: ActiveStep | null = null;
    // The template reads it from the first change detection, before the viewer profile arrives.
    public permissions: UserPermissions = new UserPermissions();
    public newRequestsExist: boolean = false;
    public newActionsExist: boolean = false;
    public recentlyCompleted = false;
    public timer: any;
    private destroy$: Subject<boolean> = new Subject<boolean>();
    public activeTabIndex = 0;
    public disconnected: boolean = false;
    public editableParameters: any[] = [];

    public currentSavepoint: any = null;
    private restoreDialogOpened: boolean = false;
    private openedOnLoad = false;
    private forceAdminAfterReload = false;

    public mockTab: string = 'API';
    public mockTabIndex: number = 0;
    public mockConfig: any = {
        enabled: false,
        blocks: []
    };
    public mockIpfs: any[] = [];
    public mockTopics: any[] = [];
    public mockTokens: any[] = [];
    public mockApi: any[] = [];
    public expandGrid: any = {};


    constructor(
        private policyEngineService: PolicyEngineService,
        private wsService: WebSocketService,
        private route: ActivatedRoute,
        private dialogService: DialogService,
        private policyProgressService: PolicyProgressService,
        private externalPoliciesService: ExternalPoliciesService,
        private changeDetector: ChangeDetectorRef,
        private router: Router,
        private savepointFlow: SavepointFlowService,
        private indexedDb: IndexedDbRegistryService,
        private policyTest: PolicyTestAutomationService,
        private viewerProfile: ViewerProfileService
    ) {
        this.policy = null;
        this.pageIndex = 0;
        this.pageSize = 10;
        this.documentCount = 0;
    }

    public get isDryRun(): boolean {
        return (
            this.policyInfo &&
            (
                this.policyInfo.status === PolicyStatus.DRY_RUN ||
                this.policyInfo.status === PolicyStatus.DEMO
            )
        );
    }

    private formTakeover = inject(FormTakeoverService);
    private ngZone = inject(NgZone);

    @ViewChild('takeoverHost', { read: ViewContainerRef })
    public set takeoverHost(vcr: ViewContainerRef | undefined) {
        this.formTakeover.setHost(vcr ?? null);
    }

    public takeoverActive$ = this.formTakeover.active$;

    public policyBodyWide = false;
    private policyBodyObserver: ResizeObserver | null = null;

    @ViewChild('policyBody')
    public set policyBody(ref: ElementRef<HTMLElement> | undefined) {
        this.policyBodyObserver?.disconnect();
        this.policyBodyObserver = null;
        const element = ref?.nativeElement;
        if (!element) {
            return;
        }
        // Matches `@container pv-content (max-width: 1000px)`: the rail only shows above it
        this.policyBodyObserver = new ResizeObserver(([entry]) => {
            const wide = entry.contentRect.width > 1000;
            if (wide !== this.policyBodyWide) {
                // Inside the zone: the icon is created by this pass, and its listeners must belong to it
                this.ngZone.run(() => {
                    this.policyBodyWide = wide;
                    this.changeDetector.detectChanges();
                });
            }
        });
        this.policyBodyObserver.observe(element);
    }

    /** The workflow rail can show, so its toggle in the header is meaningful. */
    public get showNavToggle(): boolean {
        return this.view === 'policy'
            && !!this.steps?.length
            && (this.isDryRun || this.activeTabIndex === 0)
            && this.policyBodyWide
            && !this.formTakeover.active$.value;
    }

    private _recordController!: RecordControllerComponent | undefined;

    @ViewChild('recordController')
    public set recordController(value: RecordControllerComponent | undefined) {
        this._recordController = value;
    }

    public get savepointId(): string | null {
        return this.currentSavepoint?.id;
    }
    public get savepointIds(): string[] | null {
        return this.currentSavepoint?.savepointPath;
    }

    readonly MAX_SAVEPOINTS = 5;

    savepointsCount = 0;
    get canCreateSavepoint(): boolean {
        return this.savepointsCount < this.MAX_SAVEPOINTS;
    }

    get canRestoreSavepoint(): boolean {
        return this.savepointsCount > 0;
    }

    get savepointLimitTooltip(): string {
        return this.canCreateSavepoint
            ? 'Create a new savepoint'
            : `You can have up to ${this.MAX_SAVEPOINTS} savepoints. Delete one to create a new savepoint.`;
    }

    private refreshSavepointsCount(): void {
        if (!this.isDryRun || !this.policyId) return;
        this.policyEngineService.getSavepointsCount(this.policyId)
            .subscribe(({ count }) => this.savepointsCount = count);
    }

    private setType(document: any) {
        if (this.view === 'artifacts') {
            if (document.dryRunClass === 'VcDocumentCollection') {
                document.__type = 'VC';
            } else if (document.dryRunClass === 'VpDocumentCollection') {
                document.__type = 'VP';
            } else if (document.dryRunClass === 'DidDocumentCollection') {
                document.__type = 'DID';
                document.owner = document.did;
            } else if (document.dryRunClass === 'ApprovalDocumentCollection') {
                document.__type = 'VC';
            }
        } else if (this.view === 'transactions') {
            document.__type = document.type;
            document.owner = document.hederaAccountId;
        } else if (this.view === 'ipfs') {
            document.__type = '';
        }
        return document;
    }

    ngOnInit() {
        this.loading = true;
        this.subscription.add(
            this.route.queryParams.subscribe((queryParams) => {
                if (queryParams.tab) {
                    this.activeTabIndex = Number(queryParams.tab);
                }

                this.loadPolicy();
            })
        );

        this.subscription.add(
            this.wsService.subscribeUserInfo((message) => {
                // the gateway sends the event to every tab of the user, whatever policy it shows
                if (message?.policyId !== this.policyId) {
                    return;
                }
                const { userRole, userGroup, userGroups } = message;
                const group = userGroup?.groupLabel || userGroup?.uuid;
                const changed = this.userRole !== userRole || this.userGroup !== group;
                this.userRole = userRole;
                this.userGroup = group;
                this.groups = userGroups;
                this.policyProgressService.setRole(userRole);
                if (changed && this.policyId && this.isConfirmed) {
                    this.reloadNavigation();
                }
            })
        );
        this.subscription.add(
            this.wsService.requestSubscribe((message) => {
                if (message?.data?.policyId === this.policyId && this.isConfirmed) {
                    this.updateRemotePolicyRequests();
                }
            })
        );

        this.subscription.add(
            this.wsService.restoreSubscribe((message) => {
                if (message?.data?.policyId === this.policyId && this.isConfirmed) {
                    this.loadPolicy();
                }
            })
        );

        this.subscription.add(
            this.policyProgressService.navigationInvalidated$
                .pipe(
                    debounceTime(50),
                    switchMap(() => this.policyEngineService.getPolicyNavigation(this.policyId, this.savepointIds).pipe(
                        // a failed reload keeps the current menu and must not end the subscription
                        catchError(() => EMPTY)
                    ))
                )
                .subscribe((data: any) => this.applyNavigation(data))
        );

        this.timer = setInterval(() => {
            this.updateRemotePolicyRequests();
        }, 30 * 1000);
    }

    ngOnDestroy() {
        this.policyBodyObserver?.disconnect();
        this.policyBodyObserver = null;
        this.formTakeover.close();
        this.policyProgressService.clearPolicy();
        this.subscription.unsubscribe();
        clearInterval(this.timer);
        this.destroy$.next(true);
        this.destroy$.unsubscribe();
    }

    loadPolicy() {
        const policyId = this.route.snapshot.params['id'];
        if (policyId && this.policyId == policyId) {
            return;
        }
        if (!policyId) {
            this.policyId = policyId;
            this.policy = null;
            this.isMultipleGroups = false;
            this.policyInfo = null;
            this.loading = false;
            return;
        }

        this.policyId = policyId;
        this.policyTest.loadForPolicy(policyId);

        this.policy = null;
        this.isMultipleGroups = false;
        this.policyInfo = null;
        this.isConfirmed = false;
        this.loading = true;
        this.recordingActive = false;
        this.viewerProfile.profile$.subscribe(
            (profile: IUser | null) => {
                this.permissions = new UserPermissions(profile);
                this.isConfirmed = !!(profile && profile.confirmed);
                this.role = profile ? profile.role : null;
                if (this.isConfirmed) {
                    this.checkPolicyStatus(this.policyId);
                } else {
                    setTimeout(() => {
                        this.loading = false;
                    }, 500);
                }
            }, (e) => {
                this.loading = false;
            });
    }

    async checkPolicyStatus(policyId: string) {
        this.policyEngineService.getDisconnectedPolicy(policyId)
            .subscribe((policy: any) => {
                this.disconnected = !!policy;
                if (this.disconnected) {
                    this.policyInfo = policy;
                    setTimeout(() => {
                        this.loading = false;
                    }, 500);
                } else {
                    this.loadPolicyById(this.policyId);
                }
            }, (e: any) => {
                this.loading = false;
            });
    }

    async loadPolicyById(policyId: string) {
        this.formTakeover.close();
        this.loading = true;

        this.isStarting = false;
        this.prefetchedVirtualUsers = null;
        this.ensureAdminIfNeeded(policyId).pipe(
            switchMap(() => forkJoin([
                // A discontinued policy that is stopped starts on demand by the requests below,
                // which can take a while. policy() does not start it and answers first, so the
                // flag is set while the other requests are still pending.
                this.policyEngineService.policy(policyId).pipe(
                    tap((policyInfo: any) => {
                        // isRunning is only set for discontinued policies
                        this.isStarting = policyInfo?.isRunning === false;
                    })
                ),
                this.policyEngineService.policyBlock(policyId, null),
                this.policyEngineService.getGroups(policyId, this.savepointIds),
                this.externalPoliciesService.getActionRequestsCount({ policyId }),
                this.policyEngineService.getParametersConfig(policyId),
                // navigation is optional: a failure must not stop the policy from loading
                this.policyEngineService.getPolicyNavigation(policyId, this.savepointIds).pipe(
                    catchError(() => of(null))
                ),
            ])),
            finalize(() => {
                this.isStarting = false;
            })
        ).subscribe(
            (value) => {
                this.policyInfo = value[0];
                this.policy = value[1];
                this.groups = value[2] || [];
                const count: any = value[3]?.body || {};
                this.editableParameters = value[4];
                const navigation = value[5];

                this.virtualUsers = [];
                this.isMultipleGroups = !!(this.policyInfo?.policyGroups && this.groups?.length);

                this.userRole = this.policyInfo.userRole;
                this.userGroup = this.policyInfo.userGroup?.groupLabel || this.policyInfo.userGroup?.uuid;

                if (this.policyInfo?.status === PolicyStatus.DRY_RUN
                    || this.policyInfo?.status === PolicyStatus.DEMO
                ) {
                    this.loadDryRunOptions();
                } else {
                    setTimeout(() => {
                        this.loading = false;
                    }, 500);
                }

                this.policyProgressService.updateData({ role: this.policyInfo.userRole });
                this.policyProgressService.setPolicy(policyId, this.policyInfo.name);

                this.refreshSavepointsCount();

                this.applyNavigation(navigation);

                setTimeout(() => this.openOnLoadRestoreSavepointDialog(), 500);

                this.setRemoteCounts(count);

                if (this.editableParameters?.length && this.editableParameters.some((p: any) => p.required && !p.value)) {
                    this.openParametersSettings();
                }
            }, (e) => {
                this.loading = false;
            });
    }

    loadDryRunOptions() {
        const users$ = this.prefetchedVirtualUsers
            ? of(this.prefetchedVirtualUsers)
            : this.policyEngineService.getVirtualUsers(this.policyInfo.id, this.savepointIds);
        this.prefetchedVirtualUsers = null;
        users$.subscribe((value) => {
            this.virtualUsers = value;
            setTimeout(() => {
                this.loading = false;
            }, 500);
        }, (e) => {
            this.loading = false;
        });
    }

    updatePolicyProgress(navigation: any) {
        if (navigation && navigation.length > 0) {
            this.steps = navigation.map((step: any, index: number) => {
                return {
                    index,
                    level: step.level,
                    label: step.name,
                    blockTag: step.block,
                    blockId: step.uuid,
                    hasAction: false,
                };
            })
        } else {
            this.steps = [];
        }
    }

    setGroup(item: any, group: any) {
        group?.toggle(false);
        this.loading = true;
        this.viewerProfile.reset();
        this.policyEngineService
            .setGroup(this.policyInfo.id, item ? item.uuid : null)
            .subscribe(
                () => {
                    this.policy = null;
                    this.policyInfo = null;
                    this.loadPolicyById(this.policyId);
                }, (e) => {
                    this.loading = false;
                });
    }

    createVirtualUser() {
        this.loading = true;
        this.policyEngineService
            .createVirtualUser(this.policyInfo.id, this.savepointIds)
            .subscribe(
                (user) => {
                    this.virtualUsers.push(user);
                    setTimeout(() => {
                        this.loading = false;
                    }, 500);
                }, (e) => {
                    this.loading = false;
                });
    }

    setVirtualUser(item: any, menu: any) {
        menu?.toggle(false)
        this.loading = true;
        this.viewerProfile.reset();
        this.policyEngineService
            .loginVirtualUser(this.policyInfo.id, item.did)
            .subscribe(
                (users) => {
                    this.virtualUsers = users;
                    this.policy = null;
                    this.policyInfo = null;
                    this.isMultipleGroups = false;
                    this.loadPolicyById(this.policyId);
                }, (e) => {
                    this.loading = false;
                });
    }

    restartDryRun() {
        this.loading = true;
        this.viewerProfile.reset();

        this.policyEngineService.restartDryRun(this.policyInfo.id).subscribe(
            (users) => {
                this.policy = null;
                this.policyInfo = null;
                this.isMultipleGroups = false;
                this.currentSavepoint = null;
                this.policy = null;
                this.groups = [];
                this.changeDetector.detectChanges();
                this.loadPolicyById(this.policyId);
            }, (e) => {
                this.loading = false;
            });

        const databaseName = DB_NAME.TABLES;
        const storeNames = [
            STORES_NAME.FILES_STORE,
            STORES_NAME.DRAFT_STORE
        ];
        const keyPrefix = `${this.policyId}__`;

        this.indexedDb.clearByKeyPrefixAcrossStores(
            databaseName,
            storeNames,
            keyPrefix
        );
        this.policyTest.reset();
    }

    onView(view: string, menu?: any) {
        if (menu) { menu.hide(); }
        if (view !== 'policy') {
            this.formTakeover.close();
        }
        this.view = view;
        this.columns = this.columnsMap[this.view];
        if (this.view === 'mock_config' || this.view === 'mock_data') {
            this.loading = true;

            forkJoin([
                this.policyEngineService.loadMockConfig(this.policyInfo.id),
                this.policyEngineService.loadMockData(this.policyInfo.id)
            ]).subscribe(([config, data]) => {

                this.mockConfig = config || {};
                this.mockIpfs = data?.ipfs || [];
                this.mockTopics = data?.topics || [];
                this.mockTokens = data?.tokens || [];
                this.mockApi = data?.api || [];

                this.updateMockGrid();

                setTimeout(() => {
                    this.loading = false;
                }, 500);
            }, (e) => {
                this.loading = false;
            });
        } else if (this.view === 'policy') {
            return;
        } else {
            this.loading = true;
            this.pageIndex = 0;
            this.pageSize = 10;
            this.policyEngineService
                .loadDocuments(
                    this.policyInfo.id,
                    this.view,
                    this.pageIndex,
                    this.pageSize
                ).subscribe(
                    (documents: HttpResponse<any[]>) => {
                        this.documents = documents.body || [];
                        this.documents = this.documents.map((d) => this.setType(d));
                        this.documentCount =
                            documents.headers.get('X-Total-Count') ||
                            this.documents.length;

                        setTimeout(() => {
                            this.loading = false;
                        }, 500);
                    }, (e) => {
                        this.loading = false;
                    });
        }
    }

    public openDocument(element: any) {
        const dialogRef = this.dialogService.open(VCViewerDialog, {
            showHeader: false,
            width: '90%',
            styleClass: 'guardian-dialog',
            data: {
                document: element,
                title: 'Document',
                type: 'JSON',
            }
        })!;
        dialogRef.onClose.subscribe(async (result) => { });
    }

    public openParametersSettings() {
        const dialogRef = this.dialogService.open(PolicyParametersDialog, {
            showHeader: false,
            width: '90%',
            styleClass: 'guardian-dialog',
            data: {
                policyId: this.policyId
            },
        })!;

        dialogRef.onClose.subscribe(async (result) => { });
    }

    public onPage(event: any): void {
        if (this.pageSize != event.pageSize) {
            this.pageIndex = 0;
            this.pageSize = event.pageSize;
        } else {
            this.pageIndex = event.pageIndex;
            this.pageSize = event.pageSize;
        }

        this.loading = true;
        this.policyEngineService
            .loadDocuments(
                this.policyInfo.id,
                this.view,
                this.pageIndex,
                this.pageSize
            )
            .subscribe(
                (documents: HttpResponse<any[]>) => {
                    this.documents = documents.body || [];
                    this.documents = this.documents.map((d) => this.setType(d));
                    this.documentCount =
                        documents.headers.get('X-Total-Count') ||
                        this.documents.length;
                    setTimeout(() => {
                        this.loading = false;
                    }, 500);
                },
                (e) => {
                    this.loading = false;
                }
            );
    }

    private applyNavigation(navigation: any) {
        this.updatePolicyProgress(navigation);
        this.policyProgressService.setHasNavigation(!!navigation?.length);
    }

    reloadNavigation() {
        this.policyProgressService.invalidateNavigation();
    }

    onNavHiddenChange(hidden: boolean) {
        this.navHidden = hidden;
        this.navHiddenProp.value = hidden;
        this.navHiddenProp.save();
    }

    public updatePolicy() {
        forkJoin([
            this.policyEngineService.getVirtualUsers(this.policyId, this.savepointIds),
            this.policyEngineService.policyBlock(this.policyId, null),
            this.policyEngineService.policy(this.policyId),
        ]).subscribe((value) => {
            this.policy = null;
            this.changeDetector.detectChanges();
            this.virtualUsers = value[0];
            this.policy = value[1];
            this.policyInfo = value[2];
            this.isMultipleGroups = !!(this.policyInfo?.policyGroups && this.groups?.length);
            this.userRole = this.policyInfo.userRole;
            this.userGroup = this.policyInfo.userGroup?.groupLabel || this.policyInfo.userGroup?.uuid;
            this.changeDetector.detectChanges();
            this.reloadNavigation();
        }, (e) => {
            this.loading = false;
        });
    }

    public startRecord() {
        this.recordingActive = true;
        this._recordController?.startRecording();
    }

    public runRecord() {
        this.recordingActive = true;
        this._recordController?.runRecord();
    }

    public onBack() {
        this.router.navigate(['/policy-viewer']);
    }

    public onPolicyRequests() {
        const queryParams = this.newActionsExist && !this.newRequestsExist
            ? { policyId: this.policyId, tab: 'progress' }
            : { policyId: this.policyId };
        this.router.navigate(['/policy-requests'], { queryParams });
    }

    private setRemoteCounts(count: { requestsCount: number, actionsCount: number, delayCount: number }) {
        this.newRequestsExist = count.requestsCount > 0;
        this.newActionsExist = count.actionsCount > 0;
        this.recentlyCompleted = count.delayCount > 0;
    }

    private updateRemotePolicyRequests() {
        this.externalPoliciesService
            .getActionRequestsCount({ policyId: this.policyId })
            .subscribe((response) => {
                if (response?.body) {
                    this.setRemoteCounts(response.body);
                }
            })
    }

    public onSelectTab(index: number) {
        this.activeTabIndex = index;
        this.onTabChange(index);
    }

    public get isMockView(): boolean {
        return this.view === 'mock_config' || this.view === 'mock_data';
    }

    public get hasRoleMenu(): boolean {
        return this.isMultipleGroups || !!this.editableParameters?.length;
    }

    public get isPublicPolicy(): boolean {
        return this.policyInfo?.availability === 'public' && !!this.policyInfo?.messageId;
    }

    public get messageTimestampDate(): Date | null {
        const seconds = Number(String(this.policyInfo?.messageId || '').split('.')[0]);
        return seconds > 0 ? new Date(seconds * 1000) : null;
    }

    public get actingAsLabel(): string {
        const role = this.userRole || this.policyInfo?.userRoles?.[0];
        if (role && role !== 'No role') {
            return role;
        }
        return this.virtualUsers.find((user) => user.active)?.username || 'No role';
    }

    public virtualUserLabel(user: any): string {
        const role = user?.role;
        if (role && role !== 'No role' && role !== user.username) {
            return `${user.username} – ${role}`;
        }
        return user?.username;
    }

    public shortDid = shortDid;

    public openVirtualUsersMenu(event: Event, menu: any) {
        menu.toggle(event);
        this.policyEngineService
            .getVirtualUsers(this.policyId, this.savepointIds)
            .subscribe((users) => this.virtualUsers = users);
    }

    public copyIdentity(field: string, value: string | undefined, event?: Event): void {
        event?.stopPropagation();
        if (!value) {
            return;
        }
        navigator.clipboard.writeText(value).then(() => {
            this.copiedField = field;
            setTimeout(() => {
                if (this.copiedField === field) {
                    this.copiedField = '';
                }
            }, 1500);
        }).catch(() => {
            this.copiedField = '';
        });
    }

    public onTabChange(index: string | number | undefined) {
        this.formTakeover.close();
        const tabIndex = typeof index === 'number' ? index : 0;
        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { tab: tabIndex },
            queryParamsHandling: 'merge',
        });
    }

    public openAddSavepointDialog(): void {
        const ref = this.dialogService.open(AddSavepointDialog, {
            showHeader: false,
            closable: false,
            width: '560px',
            styleClass: 'guardian-dialog add-savepoint-dialog'
        })!;

        ref.onClose.subscribe((result?: AddSavepointResult) => {
            if (!result || result.type !== 'add') return;

            const name = result.name?.trim();
            if (!name) return;

            this.loading = true;

            const base: string[] = [...(this.savepointIds ?? [])];

            if (this.savepointId) {
                const last = base[base.length - 1];
                if (last !== this.savepointId) {
                    const idx = base.lastIndexOf(this.savepointId);
                    if (idx >= 0) {
                        base.splice(idx + 1);
                    } else {
                        base.push(this.savepointId);
                    }
                }
            }

            this.policyEngineService
                .createSavepoint(this.policyId, { name, savepointPath: base })
                .subscribe({
                    next: ({ savepoint }) => {
                        this.currentSavepoint = savepoint

                        this.policy = null;
                        this.groups = [];
                        this.changeDetector.detectChanges();
                        this.loadPolicyById(this.policyId);
                    },
                    error: () => { this.loading = false; }
                });
        });
    }

    private openRestoreSavepointDialog(
        data?: Record<string, any>,
        config?: Partial<DynamicDialogConfig>
    ): void {
        if (this.restoreDialogOpened || !this.isDryRun || !this.policyId) {
            return;
        }

        this.restoreDialogOpened = true;

        this.policyEngineService.getSavepoints(this.policyId).subscribe({
            next: (resp) => {
                const items = resp?.items ?? [];

                if (!items.length) {
                    this.restoreDialogOpened = false;
                    return;
                }

                const ref = this.dialogService.open(RestoreSavepointDialog, {
                    showHeader: false,
                    closable: false,
                    width: '90%',
                    styleClass: 'guardian-dialog restore-savepoint-dialog',
                    data: { policyId: this.policyId, items, currentSavepointId: this.savepointId, ...(data || {}) },
                    ...(config || {})
                });

                if (!ref) {
                    this.restoreDialogOpened = false;
                    return;
                }

                ref.onClose.subscribe((result?: IRestoreSavepointAction) => {
                    this.restoreDialogOpened = false;
                    if (!result) return;

                    if (result.savepoint) {
                        this.currentSavepoint = result.savepoint;

                        this.forceAdminAfterReload = true;
                        this.policy = null;
                        this.groups = [];
                        this.changeDetector.detectChanges();

                        this.loadPolicyById(this.policyId);
                    } else if (result.type === 'deleteAll') {
                        this.restartDryRun()
                    }
                });
            },
            error: () => { this.restoreDialogOpened = false; }
        });
    }

    private openOnLoadRestoreSavepointDialog(): void {
        if (this.restoreDialogOpened || this.openedOnLoad || !this.isDryRun || !this.policyId) {
            return;
        }

        this.restoreDialogOpened = true;

        this.savepointFlow.waitReadyOnce().subscribe(() => {
            if (this.savepointFlow.consumeSkipOnce()) {
                this.restoreDialogOpened = false;
                this.openedOnLoad = true;
                return;
            }

            this.policyEngineService.getSavepoints(this.policyId).subscribe({
                next: (resp) => {
                    const items = (resp?.items ?? []) as Array<{
                        id: string;
                        name?: string;
                        createDate?: string | Date;
                        isCurrent?: boolean;
                        isSelected?: boolean;
                    }>;

                    if (items.length === 1) {
                        this.restoreDialogOpened = false;
                        this.openedOnLoad = true;

                        this.currentSavepoint = items[0];
                        this.forceAdminAfterReload = true;
                        this.policy = null;
                        this.groups = [];
                        this.changeDetector.detectChanges();
                        this.loadPolicyById(this.policyId);
                        return;
                    }

                    if (items.length === 0) {
                        this.restoreDialogOpened = false;
                        this.openedOnLoad = true;
                        return;
                    }

                    const currentId =
                        this.savepointId ??
                        items.find((i) => i.isCurrent || i.isSelected)?.id ??
                        null;

                    const ref = this.dialogService.open(OnLoadSavepointDialog, {
                        showHeader: false,
                        closable: false,
                        width: '90%',
                        styleClass: 'guardian-dialog restore-onload-dialog',
                        data: { policyId: this.policyId, items, currentSavepointId: currentId }
                    })!;

                    ref.onClose.subscribe((res?: { type: 'apply' | 'close'; savepoint?: any }) => {
                        this.restoreDialogOpened = false;
                        this.openedOnLoad = true;

                        if (res?.savepoint) {
                            this.currentSavepoint = res.savepoint;

                            this.forceAdminAfterReload = true;
                            this.policy = null;
                            this.groups = [];
                            this.changeDetector.detectChanges();
                            this.loadPolicyById(this.policyId);
                            return;
                        }

                        if (currentId) {
                            const current =
                                items.find(i => i.id === currentId) ||
                                items.find(i => i.isCurrent || i.isSelected);

                            if (current) {
                                this.currentSavepoint = current;
                                this.forceAdminAfterReload = true;
                                this.policy = null;
                                this.groups = [];
                                this.changeDetector.detectChanges();
                                this.loadPolicyById(this.policyId);
                            }
                        }
                    });
                },
                error: () => {
                    this.restoreDialogOpened = false;
                    this.openedOnLoad = true;
                }
            });
        });
    }

    public openClickRestoreSavepointDialog(extraData?: Record<string, any>): void {
        this.openRestoreSavepointDialog(extraData);
    }

    private findAdminUser(users: any[]): any | null {
        return users?.find(u =>
            /admin/i.test(u?.username || '') ||
            /admin/i.test(u?.role || '') ||
            u?.isAdmin
        ) ?? null;
    }

    private ensureAdminIfNeeded(policyId: string) {
        if (!this.forceAdminAfterReload) {
            return of(null);
        }

        return this.policyEngineService.getVirtualUsers(policyId, this.savepointIds).pipe(
            switchMap((users) => {
                const admin = this.findAdminUser(users);
                if (!admin?.did) {
                    this.prefetchedVirtualUsers = users;
                    return of(null);
                }
                return this.policyEngineService.loginVirtualUser(policyId, admin.did);
            }),
            catchError(() => of(null)),
            tap(() => {
                this.forceAdminAfterReload = false;
                this.viewerProfile.reset();
            })
        );
    }

    public reconnect() {
        const dialogRef = this.dialogService.open(CustomConfirmDialogComponent, {
            showHeader: false,
            width: '640px',
            styleClass: 'guardian-dialog',
            data: {
                header: 'Reconnect',
                text: 'Are you sure want to reconnect this policy?',
                buttons: [{
                    name: 'Close',
                    class: 'secondary'
                }, {
                    name: 'Reconnect',
                    class: 'primary'
                }]
            },
        })!;
        dialogRef.onClose.subscribe((result: string) => {
            if (result === 'Reconnect') {
                this.loading = true;
                this.policyEngineService
                    .reconnect(this.policyId)
                    .subscribe((result: any) => {
                        this.checkPolicyStatus(this.policyId);
                    }, (e: any) => {
                        this.loading = false;
                    });
            }
        });
    }

    public onMockTab(index: string | number | undefined) {
        const tabIndex = typeof index === 'number' ? index : 0;
        this.mockTab = MockTabs[tabIndex] || 'IPFS';
    }

    private serializeMockData(type: MockItemType, item: any) {
        if (type === 'IPFS') {
            return {
                cid: item.cid,
                content: item.content
            }
        } else if (type === 'MESSAGE') {
            return {
                topicId: item.topic_id,
                consensusTimestamp: item.consensus_timestamp,
                payerAccountId: item.payer_account_id,
                message: atob(item.message)
            }
        } else if (type === 'TOKEN') {
            return {
                tokenId: item.token_id,
                treasuryId: item.treasury_account_id,
                name: item.name,
                symbol: item.symbol,
                type: item.type,
                decimals: item.decimals,
                adminKey: item.admin_key,
                supplyKey: item.supply_key,
                freezeKey: item.freeze_key,
                kycKey: item.kyc_key,
                wipeKey: item.wipe_key
            }
        } else if (type === 'ACCOUNT') {
            return;
        } else if (type === 'API') {
            return {
                method: item.request?.method,
                url: item.request?.url,
                responseType: item.request?.responseType,
                response: item.response
            };
        } else {
            return;
        }
    }

    private deserializeMockData(type: MockItemType, item: any) {
        if (type === 'IPFS') {
            return {
                cid: item.cid,
                content: item.content
            }
        } else if (type === 'MESSAGE') {
            return {
                id: item.consensusTimestamp,
                consensus_timestamp: item.consensusTimestamp,
                topicId: item.topicId,
                topic_id: item.topicId,
                payer_account_id: item.payerAccountId,
                sequence_number: 0,
                message: btoa(item.message)
            }
        } else if (type === 'TOKEN') {
            return {
                id: item.tokenId,
                token_id: item.tokenId,
                treasury_account_id: item.treasuryId,
                name: item.name,
                symbol: item.symbol,
                type: item.type,
                decimals: item.decimals,
                admin_key: item.adminKey,
                supply_key: item.supplyKey,
                freeze_key: item.freezeKey,
                kyc_key: item.kycKey,
                wipe_key: item.wipeKey,
            }
        } else if (type === 'ACCOUNT') {
            return;
        } else if (type === 'API') {
            return {
                request: {
                    method: item.method,
                    url: item.url,
                    responseType: item.responseType
                },
                response: item.response
            };
        } else {
            return;
        }
    }

    public editMockData(type: MockItemType, item: any) {
        const dialogRef = this.dialogService.open(MockDialog, {
            showHeader: false,
            width: '80%',
            styleClass: 'guardian-dialog',
            data: {
                title: 'Edit mock data',
                action: 'Save',
                type,
                item: this.serializeMockData(type, item)
            }
        })!;
        dialogRef.onClose.subscribe((result: any | null) => {
            if (result) {
                const newItem: any = this.deserializeMockData(type, result);
                if (type === 'IPFS') {
                    const index = this.mockIpfs.indexOf(item);
                    if (index !== -1) {
                        this.mockIpfs[index] = newItem;
                    }
                } else if (type === 'MESSAGE') {
                    const oldTopic = this.mockTopics.find((t) => t.topicId === item.topicId);
                    if (oldTopic) {
                        if (item.topicId === newItem.topicId) {
                            const index = oldTopic.messages.indexOf(item);
                            oldTopic.messages[index] = newItem;
                        } else {
                            oldTopic.messages = oldTopic.messages.filter((e: any) => e !== item);
                            let newTopic = this.mockTopics.find((t) => t.topicId === newItem.topicId);
                            if (!newTopic) {
                                newTopic = {
                                    topicId: newItem.topicId,
                                    topic: {
                                        topic_id: newItem.topicId
                                    },
                                    messages: []
                                }
                                this.mockTopics.push(newTopic);
                            }
                            newTopic.messages.push(newItem);
                        }
                    }
                } else if (type === 'TOKEN') {
                    const index = this.mockTokens.indexOf(item);
                    if (index !== -1) {
                        this.mockTokens[index] = newItem;
                    }
                } else if (type === 'ACCOUNT') {
                } else if (type === 'API') {
                    const index = this.mockApi.indexOf(item);
                    if (index !== -1) {
                        this.mockApi[index] = newItem;
                    }
                }
                this.updateMockData();
            }
        });
    }

    public deleteMockData(type: MockItemType, item: any) {
        const dialogRef = this.dialogService.open(CustomConfirmDialogComponent, {
            showHeader: false,
            width: '640px',
            styleClass: 'guardian-dialog',
            data: {
                header: 'Reconnect',
                text: 'Are you sure want to delete mock item?',
                buttons: [{
                    name: 'Close',
                    class: 'secondary'
                }, {
                    name: 'Delete',
                    class: 'delete'
                }]
            },
        })!;
        dialogRef.onClose.subscribe((result: any | null) => {
            if (result === 'Delete') {
                if (type === 'IPFS') {
                    this.mockIpfs = this.mockIpfs.filter((e) => e !== item);
                } else if (type === 'MESSAGE') {
                    const topic = this.mockTopics.find((t) => t.topicId === item.topicId);
                    if (topic) {
                        topic.messages = topic.messages.filter((e: any) => e !== item);
                    }
                } else if (type === 'TOKEN') {
                    this.mockTokens = this.mockTokens.filter((e) => e !== item);
                } else if (type === 'ACCOUNT') {
                } else if (type === 'API') {
                    this.mockApi = this.mockApi.filter((e) => e !== item);
                }
                this.updateMockData();
            }
        });
    }

    public addMockData(type: MockItemType) {
        const titles = {
            'IPFS': 'Add IPFS File Mock',
            'MESSAGE': 'Add Topic / Message Mock',
            'TOKEN': '',
            'ACCOUNT': '',
            'API': 'Add API Mock',
        };

        const dialogRef = this.dialogService.open(MockDialog, {
            showHeader: false,
            width: '80%',
            styleClass: 'guardian-dialog',
            data: {
                title: titles[type],
                action: 'Add',
                type
            }
        })!;
        dialogRef.onClose.subscribe((result: any | null) => {
            if (result) {
                const newItem: any = this.deserializeMockData(type, result);
                if (type === 'IPFS') {
                    this.mockIpfs.push(newItem);
                } else if (type === 'MESSAGE') {
                    let topic = this.mockTopics.find((t) => t.topicId === newItem.topicId);
                    if (!topic) {
                        topic = {
                            topicId: newItem.topicId,
                            topic: {
                                topic_id: newItem.topicId
                            },
                            messages: []
                        }
                        this.mockTopics.push(topic);
                    }
                    topic.messages.push(newItem);
                } else if (type === 'TOKEN') {
                    this.mockTokens.push(newItem);
                } else if (type === 'ACCOUNT') {
                } else if (type === 'API') {
                    this.mockApi.push(newItem);
                }
                this.updateMockData();
            }
        });
    }

    private updateMockData() {
        const data = {
            ipfs: this.mockIpfs,
            topics: this.mockTopics,
            tokens: this.mockTokens,
            api: this.mockApi,
        }
        this.loading = true;
        this.policyEngineService
            .updateMockData(this.policyInfo.id, data)
            .subscribe((data: any) => {
                this.mockIpfs = data?.ipfs || [];
                this.mockTopics = data?.topics || [];
                this.mockTokens = data?.tokens || [];
                this.mockApi = data?.api || [];
                this.updateMockGrid();
                setTimeout(() => {
                    this.loading = false;
                }, 500);
            }, (e) => {
                this.loading = false;
            });
    }

    public onImportMock() {
        const dialogRef = this.dialogService.open(ImportEntityDialog, {
            showHeader: false,
            width: '80%',
            styleClass: 'guardian-dialog',
            data: {
                type: ImportEntityType.Mock,
                policyId: this.policyInfo.id
            }
        })!;
        dialogRef.onClose.subscribe(async (result: IImportEntityResult | null) => {
            if (result) {
                this.loading = true;
                this.policyEngineService
                    .importMockData(this.policyInfo.id, result.data)
                    .subscribe((data: any) => {
                        this.mockIpfs = data?.ipfs || [];
                        this.mockTopics = data?.topics || [];
                        this.mockTokens = data?.tokens || [];
                        this.mockApi = data?.api || [];
                        this.updateMockGrid();
                        setTimeout(() => {
                            this.loading = false;
                        }, 500);
                    }, (e) => {
                        this.loading = false;
                    });
            }
        });
    }

    public onExportMock() {
        this.loading = true;
        this.policyEngineService
            .exportMockData(this.policyInfo.id)
            .subscribe((fileBuffer: any) => {
                const downloadLink = document.createElement('a');
                downloadLink.href = window.URL.createObjectURL(
                    new Blob([new Uint8Array(fileBuffer)], {
                        type: 'application/guardian-mock'
                    })
                );
                downloadLink.setAttribute('download', `mock_${Date.now()}.mock`);
                document.body.appendChild(downloadLink);
                downloadLink.click();
                downloadLink.remove();
                setTimeout(() => {
                    this.loading = false;
                }, 500);
                setTimeout(() => {
                    this.loading = false;
                }, 500);
            }, (e) => {
                this.loading = false;
            });
    }

    public enableMock() {
        this.mockConfig.enabled = !this.mockConfig.enabled;
        for (const block of this.mockConfig.blocks) {
            block.enabled = this.mockConfig.enabled
        }
    }

    public enableBlockMock(block: any) {
        block.enabled = !block.enabled;
        if (block.enabled) {
            this.mockConfig.enabled = true;
        }
    }

    public onSaveMockConfig() {
        this.loading = true;
        this.policyEngineService
            .saveMockConfig(this.policyInfo.id, this.mockConfig)
            .subscribe((config: any) => {
                this.mockConfig = config || {};
                setTimeout(() => {
                    this.loading = false;
                }, 500);
            }, (e) => {
                this.loading = false;
            });
    }

    private updateMockGrid() {
        for (const topic of this.mockTopics) {
            if (topic.messages?.length) {
                for (const message of topic.messages) {
                    message.__message = atob(message.message);
                }
            }
        }
    }
}
