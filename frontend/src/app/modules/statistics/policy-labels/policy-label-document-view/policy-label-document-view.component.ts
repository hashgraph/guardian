import { restoreSchemaDefs } from '../../../common/models/schema-defs';
import { Component, ElementRef, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { GenerateUUIDv4, IValidatorStep, LabelValidators, Schema, UserPermissions } from '@guardian/interfaces';
import { forkJoin, Subscription } from 'rxjs';
import { ProfileService } from 'src/app/services/profile.service';
import { DialogService } from 'primeng/dynamicdialog';
import { IFormula, IOption, IScore, IVariable } from '../../../common/models/assessment';
import { TreeSource } from '../../../common/tree-graph/tree-source';
import { TreeGraphComponent } from '../../../common/tree-graph/tree-graph.component';
import { DocumentNode, SchemaData } from '../../../common/models/schema-node';
import { TreeNode } from '../../../common/tree-graph/tree-node';
import { VCViewerDialog } from '../../../schema-engine/vc-dialog/vc-dialog.component';
import { PolicyLabelsService } from 'src/app/services/policy-labels.service';
import { IRailCard } from '../../../schema-engine/schema-form-rail/schema-form-rail.component';
import { IOverviewCard, IOverviewTile } from '../../../schema-engine/schema-form-nav/schema-form-overview.component';
import { buildLabelChecks, buildLabelGroups, checkStatus, ILabelCheck, ILabelGroup } from './policy-label-document-checks';
import { SchemaFormRailState } from '../../../schema-engine/schema-form-nav/schema-form-rail-state.service';

@Component({
    selector: 'app-policy-label-document-view',
    templateUrl: './policy-label-document-view.component.html',
    styleUrls: [
        '../../../policy-engine/styles/top-toolbar.scss',
        '../../styles/top-bar-extras.scss',
        './policy-label-document-view.component.scss'
    ],
    providers: [SchemaFormRailState],
    standalone: false
})
export class PolicyLabelDocumentViewComponent implements OnInit {
    public readonly title: string = 'Document';

    public loading: boolean = true;
    public navLoading: boolean = false;
    public nodeLoading: boolean = true;
    public isConfirmed: boolean = false;
    public user: UserPermissions = new UserPermissions();
    public owner: string;
    public definitionId: string;
    public documentId: string;
    public definition: any;
    public policy: any;
    public policySchemas: any[];
    public documentsSchemas: any[];
    public document: any;
    public target: any;
    public relationships: any;
    public schemasMap: Map<string, Schema>;
    public view: 'document' | 'relationships' = 'document';

    public token: any;

    public preview: IVariable[];
    public scores: IScore[];
    public formulas: IFormula[];

    public tree: TreeGraphComponent;
    public nodes: DocumentNode[];
    public source: TreeSource<DocumentNode>;
    public selectedNode: DocumentNode;

    public steps: IValidatorStep[];

    /** The rule and statistic validators of the label, one page each. */
    public checks: ILabelCheck[] = [];
    /** The groups of the label and the result of the label itself. */
    public groups: ILabelGroup[] = [];
    public labelStatus: 'ok' | 'bad' | 'none' = 'none';
    public screen: 'overview' | 'section' = 'overview';
    public activeIndex = 0;
    public overviewTiles: IOverviewTile[] = [];
    public overviewCards: IOverviewCard[] = [];
    public railCards: IRailCard[] = [];

    private subscription = new Subscription();

    public get zoom(): number {
        if (this.tree) {
            return Math.round(this.tree.zoom * 100);
        } else {
            return 100;
        }
    }

    private validator: LabelValidators;

    constructor(
        private profileService: ProfileService,
        private policyLabelsService: PolicyLabelsService,
        private dialogService: DialogService,
        private router: Router,
        private route: ActivatedRoute,
        private host: ElementRef<HTMLElement>
    ) {

    }

    ngOnInit() {
        this.subscription.add(
            this.route.queryParams.subscribe((queryParams) => {
                this.loadProfile();
            })
        );
    }

    ngOnDestroy(): void {
        this.subscription.unsubscribe();
    }

    private loadProfile() {
        this.isConfirmed = false;
        this.loading = true;
        this.profileService
            .getProfile()
            .subscribe((profile) => {
                this.isConfirmed = !!(profile && profile.confirmed);
                this.user = new UserPermissions(profile);
                this.owner = this.user.did;

                if (this.isConfirmed) {
                    this.loadData();
                } else {
                    setTimeout(() => {
                        this.loading = false;
                    }, 500);
                }
            }, (e) => {
                this.loading = false;
            });
    }

    private loadData() {
        this.definitionId = this.route.snapshot.params['definitionId'];
        this.documentId = this.route.snapshot.params['documentId'];
        this.loading = true;
        forkJoin([
            this.policyLabelsService.getLabel(this.definitionId),
            this.policyLabelsService.getRelationships(this.definitionId),
            this.policyLabelsService.getLabelDocument(this.definitionId, this.documentId),
            this.policyLabelsService.getLabelDocumentRelationships(this.definitionId, this.documentId)
        ]).subscribe(([
            definition,
            definitionRelationships,
            document,
            documentRelationships
        ]) => {
            this.definition = definition;
            this.policy = definitionRelationships?.policy || {};
            this.policySchemas = restoreSchemaDefs(definitionRelationships?.policySchemas || []);
            this.documentsSchemas = definitionRelationships?.documentsSchemas || [];
            this.document = document || {};
            this.target = documentRelationships?.target || {};
            this.relationships = documentRelationships?.relationships || [];
            this.updateMetadata();
            setTimeout(() => {
                this.loading = false;
            }, 500);
        }, (e) => {
            this.loading = false;
        });
    }

    public onDocuments() {
        this.router.navigate([
            '/policy-labels',
            this.definitionId,
            'documents'
        ]);
    }

    public onLabels() {
        this.router.navigate(['/policy-labels']);
    }

    private updateMetadata() {
        this.token = this.getMintVc();

        this.validator = new LabelValidators(this.definition);
        this.steps = this.validator.getDocument();
        this.validator.setData(this.relationships);
        this.validator.setVp(this.document);
        this.updateChecks();

        //
        this.schemasMap = new Map<string, Schema>();
        for (const schema of this.policySchemas) {
            try {
                const item = new Schema(schema);
                this.schemasMap.set(item.iri || item.id, item)
            } catch (error) {
                console.log(error);
            }
        }
        for (const schema of this.documentsSchemas) {
            try {
                const item = new Schema(schema);
                this.schemasMap.set(item.iri || item.id, item)
            } catch (error) {
                console.log(error);
            }
        }

        //
        let root: DocumentNode | null = null;
        let target: DocumentNode | null = null;
        this.nodes = [];

        if (this.document) {
            this.document.schemaName = 'Label';
            this.document.document.issuer = this.document.document?.proof?.verificationMethod?.split('#')?.[0];
            root = DocumentNode.from(this.document, 'root');
            root.entity = 'vp';
            this.nodes.push(root);
        }
        if (root && this.target) {
            this.target.schemaName = 'Token'
            this.target.document.issuer = this.target.document?.proof?.verificationMethod?.split('#')?.[0];
            target = DocumentNode.from(this.target, 'sub');
            target.entity = 'vp';
            this.nodes.push(target);
            root.addId(target.id);
        }
        if (target && this.relationships) {
            for (const item of this.relationships) {
                item.schemaName = this.schemasMap.get(item.schema)?.name || item.schema;
                const node = DocumentNode.from(item, 'sub');
                if (node.id !== target.id) {
                    this.nodes.push(node);
                    target.addId(node.id);
                }
            }
        }
        this.source = new TreeSource(this.nodes);
        if (this.tree) {
            this.tree.setData(this.source);
            this.tree.move(18, 46);
        }
    }

    private updateChecks() {
        this.checks = buildLabelChecks(this.steps);
        this.groups = buildLabelGroups(this.steps);
        this.labelStatus = checkStatus(this.validator.status);
        const count = (status: string) => this.checks.filter((check) => check.status === status).length;
        this.overviewTiles = [
            { value: String(count('ok')), label: 'Passed', tone: 'ok' },
            { value: String(count('bad')), label: 'Failed', tone: 'bad' },
            { value: String(count('none')), label: 'Not evaluated' }
        ];
        this.overviewCards = this.checks.map((check) => ({
            id: check.id,
            title: check.title,
            prefix: check.prefix,
            meta: check.parts.map((part) => part.name).join(' · '),
            status: check.status,
            pill: { text: this.statusText(check.status) },
            action: 'Open'
        }));
        this.screen = 'overview';
        this.activeIndex = 0;
        this.railCards = [];
    }

    public statusText(status: 'ok' | 'bad' | 'none'): string {
        return status === 'ok' ? 'Passed' : status === 'bad' ? 'Failed' : 'Not evaluated';
    }

    public get check(): ILabelCheck | undefined {
        return this.screen === 'section' ? this.checks[this.activeIndex] : undefined;
    }

    public get barLabel(): string {
        return this.screen === 'section' ? `Check ${this.activeIndex + 1} of ${this.checks.length}` : 'Label document';
    }

    public get firstCheckLink(): string | null {
        const first = this.checks[0];
        return first ? [first.prefix, first.title].filter(Boolean).join(' ') : null;
    }

    public partId(check: ILabelCheck, part: IValidatorStep): string {
        return `${check.id}:${part.name}`;
    }

    public openOverview() {
        this.screen = 'overview';
        this.railCards = [];
        this.scrollToTop();
    }

    public openCheck(index: number) {
        const check = this.checks[index];
        if (!check) {
            return;
        }
        this.screen = 'section';
        this.activeIndex = index;
        this.railCards = check.parts.map((part) => ({ id: this.partId(check, part), title: part.name }));
        this.scrollToTop();
    }

    /** A new page starts at its head, not where the previous one was scrolled to. */
    private scrollToTop() {
        this.host.nativeElement.querySelector('.nav-body-container')?.scrollTo({ top: 0 });
    }

    public onNavSelect(target: number | 'overview') {
        if (target === 'overview') {
            this.openOverview();
        } else {
            this.openCheck(target);
        }
    }

    public onNavCard(card: IRailCard) {
        this.host.nativeElement
            .querySelector(`[data-part="${card.id}"]`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    public getVariableValue(value: any): any {
        if (value === undefined) {
            return 'N/A';
        } else {
            return value;
        }
    }

    private getMintVc() {
        let data: any = this.target?.document?.verifiableCredential;
        if (Array.isArray(data)) {
            data = data[data.length - 1];
        }
        data = data?.credentialSubject;
        if (Array.isArray(data)) {
            data = data[0];
        }
        return data
    }

    public onView(view: 'document' | 'relationships') {
        if (this.view === view) {
            return;
        }
        this.navLoading = true;
        this.view = view;
        setTimeout(() => {
            this.tree?.move(18, 46);
            setTimeout(() => {
                this.navLoading = false;
            }, 200);
        }, 200);
    }

    public initTree($event: TreeGraphComponent) {
        this.tree = $event;
        if (this.nodes) {
            this.tree.setData(this.source);
            this.tree.move(18, 46);
        }
    }

    public createNodes($event: any) {
        this.tree.move(18, 46);
    }

    public onSelectNode(node: TreeNode<SchemaData> | null) {
        this.nodeLoading = true;
        this.selectedNode = node as DocumentNode;
        setTimeout(() => {
            this.nodeLoading = false;
        }, 350);
    }

    public onZoom(d: number) {
        if (this.tree) {
            this.tree.onZoom(d);
            if (d === 0) {
                this.tree.move(18, 46);
            }
        }
    }

    public onClearNode() {
        this.tree?.onSelectNode(null);
    }

    public openVCDocument(document: any) {
        const dialogRef = this.dialogService.open(VCViewerDialog, {
            showHeader: false,
            width: '90%',
            styleClass: 'guardian-dialog',
            data: {
                id: document.id,
                row: document,
                dryRun: false,
                document: document.document,
                title: document.schemaName || 'VC Document',
                type: 'VC',
                viewDocument: true,
                // schema: this.schema
            }
        })!;
        dialogRef.onClose.subscribe(async (result) => { });
    }

    public openVPDocument(document: any) {
        const dialogRef = this.dialogService.open(VCViewerDialog, {
            showHeader: false,
            width: '90%',
            styleClass: 'guardian-dialog',
            data: {
                id: document.id,
                row: document,
                dryRun: false,
                document: document.document,
                title: 'VP Document',
                type: 'VP',
                viewDocument: true,
                // schema: this.schema
            }
        })!;
        dialogRef.onClose.subscribe(async (result) => { });
    }
}
