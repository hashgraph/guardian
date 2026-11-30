import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Component, ElementRef, HostListener, Input, NgZone, OnDestroy, OnInit } from '@angular/core';
import { UntypedFormBuilder, Validators } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import moment from 'moment';
import { DialogService } from 'primeng/dynamicdialog';
import { VCViewerDialog } from 'src/app/modules/schema-engine/vc-dialog/vc-dialog.component';
import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { PolicyHelper } from 'src/app/services/policy-helper.service';
import { WebSocketService } from 'src/app/services/web-socket.service';
import { ContractType } from '@guardian/interfaces';
import { forkJoin, Observable } from 'rxjs';
import { AnalyticsService } from 'src/app/services/analytics.service';
import { ContractService } from 'src/app/services/contract.service';

/**
 * Dashboard Type
 */
enum DashboardType {
    Advanced = 'Advanced',
    Simplified = 'Simplified'
}

interface StatusTag {
    label: string;
    severity: 'error' | 'grey' | 'green';
}

/**
 * Event card width (px), keep in sync with the stylesheet
 */
const CARD_WIDTH = 200;
/**
 * Event card height (px), keep in sync with the stylesheet
 */
const CARD_HEIGHT = 100;
/**
 * Row height of the board (px), keep in sync with the stylesheet
 */
const ROW_HEIGHT = 124;
/**
 * Offset of a catalog card inside its row (px), keep in sync with the stylesheet
 */
const TOPIC_TOP = 14;
/**
 * Height of a catalog card (px), keep in sync with the stylesheet
 */
const TOPIC_HEIGHT = 76;
/**
 * Width of a column of the board (px), keep in sync with the stylesheet
 */
const COLUMN_WIDTH = 232;
/**
 * Consensus times before this date are not real (dry-run ids created by an old build, mocks)
 */
const MIN_CONSENSUS_TIME = Date.UTC(2000, 0, 1);
/**
 * Fallbacks of the line colours, the stylesheet defines them from the theme
 */
const DEFAULT_LINE_COLOR = 'rgba(170, 183, 196, 0.9)';
const DEFAULT_LINE_SELECTED_COLOR = 'rgba(65, 105, 226, 0.9)';

class LineContainer {
    private container1: HTMLElement | null;
    private container2: HTMLElement | null;
    public readonly elementId1: string;
    public readonly elementId2: string;

    constructor(
        elementId1: string,
        elementId2: string,
    ) {
        this.elementId1 = elementId1;
        this.elementId2 = elementId2;
        this.container1 = null;
        this.container2 = null;
    }

    public append(element: Element) {
        if (this.container1) {
            this.container1.appendChild(element);
        }
    }

    public render(): LineContainer | null {
        this.container1 = document.getElementById(this.elementId1);
        this.container2 = document.getElementById(this.elementId2);
        if (!this.container1 || !this.container2) {
            return null;
        }
        const parent = this.container1.parentElement;
        if (!parent) {
            return null;
        }
        const box = parent.getBoundingClientRect();
        const boxOffsetX = parent.scrollLeft - box.x;
        const boxOffsetY = parent.scrollTop - box.y;
        this.container1.style.transform = `translate(${boxOffsetX}px, ${boxOffsetY}px)`;
        this.container2.style.transform = `translate(${boxOffsetX}px, ${boxOffsetY}px)`;
        return this;
    }

    public up(element: Element) {
        if (this.container2) {
            this.container2.appendChild(element);
        }
    }

    public down(element: Element) {
        if (this.container1) {
            this.container1.appendChild(element);
        }
    }
}

class Line {
    private readonly offset: number;
    private _parent: HTMLElement | null;
    private _container: LineContainer | null;
    private readonly color1: string;
    private readonly color2: string;
    public readonly elementId1: string;
    public readonly elementId2: string;
    public line: any;
    public anchor1: any;
    public anchor2: any;
    public leaderLine: Element | null;
    public leaderAnchor1: Element | null;
    public leaderAnchor2: Element | null;

    constructor(
        elementId1: string,
        elementId2: string,
        offset: number,
        color1: string,
        color2: string
    ) {
        this.elementId1 = elementId1;
        this.elementId2 = elementId2;
        this.offset = offset;
        this.color1 = color1;
        this.color2 = color2;
        this.leaderLine = null;
        this.leaderAnchor1 = null;
        this.leaderAnchor2 = null;
        this._parent = null;
        this._container = null;
    }

    public render(container: LineContainer): Line {
        try {
            this._container = container;
            const options1 = {
                x: CARD_WIDTH - 3,
                y: this.offset,
                width: 3,
                height: 1,
                color: 'transparent'
            };
            const options2 = {
                x: 0,
                y: this.offset,
                width: 3,
                height: 1,
                color: 'transparent'
            };
            this.anchor1 = LeaderLine.areaAnchor(document.getElementById(this.elementId1), options1);
            const element1 = document.getElementById(this.elementId1);
            const element2 = document.getElementById(this.elementId2);
            this.anchor2 = LeaderLine.areaAnchor(element2, options2);
            // Cards of one lane are linked by a straight line, cards of different lanes by a curve
            const sameLane = !!element1 && element1.closest('.tc-lane') === element2?.closest('.tc-lane');
            this.line = new LeaderLine(
                this.anchor1,
                this.anchor2,
                {
                    color: this.color1,
                    size: 1.5,
                    startPlug: 'disc',
                    startPlugSize: 1.2,
                    endPlug: 'arrow3',
                    endPlugSize: 1.4,
                    path: sameLane ? 'straight' : 'fluid',
                    startSocket: 'right',
                    endSocket: 'left'
                }
            );
            const line = document.querySelectorAll('.leader-line');
            const anchors = document.querySelectorAll('.leader-line-areaAnchor');
            this.leaderLine = line[line.length - 1];
            this.leaderAnchor1 = anchors[anchors.length - 2];
            this.leaderAnchor2 = anchors[anchors.length - 1];
            if (this.leaderLine) {
                this._parent = this.leaderLine.parentElement;
                container.append(this.leaderLine);
                container.append(this.leaderAnchor1);
                container.append(this.leaderAnchor2);
            }
        } catch (error) {
            console.error(error);
        }
        return this;
    }

    public remove(): void {
        try {
            if (this._parent && this.leaderLine && this.leaderAnchor1 && this.leaderAnchor2) {
                this._parent.appendChild(this.leaderLine);
                this._parent.appendChild(this.leaderAnchor1);
                this._parent.appendChild(this.leaderAnchor2);
                this.anchor1.remove();
                this.anchor2.remove()
                this.line.remove();
            }
        } catch (error) {
            console.error(error);
        }
    }

    public select(flag: boolean): void {
        try {
            if (this._container && this.leaderLine) {
                if (flag) {
                    this.line.color = this.color2;
                    this._container.up(this.leaderLine);
                } else {
                    this.line.color = this.color1;
                    this._container.down(this.leaderLine);
                }
                this.line.position();
            }
        } catch (error) {
            console.error(error);
        }
    }
}

/**
 * Component for display block of 'messagesReportBlock' types.
 */
@Component({
    selector: 'app-messages-report-block',
    templateUrl: './messages-report-block.component.html',
    styleUrls: ['./messages-report-block.component.scss'],
    standalone: false
})
export class MessagesReportBlockComponent implements OnInit, OnDestroy {
    private _topics1!: any[];
    private _topics2!: any[];
    private _messages1!: any[];
    private _messages2!: any[];
    private _gridTemplateColumns1!: string;
    private _gridTemplateColumns2!: string;
    private lineContainer = new LineContainer(
        'leader-line-container-1', 'leader-line-container-2'
    );
    private lines!: Line[] | null;
    private resizeObserver?: ResizeObserver;
    @Input('id') id!: string;
    @Input('policyId') policyId!: string;
    @Input('static') static!: any;

    public isActive = false;
    public loading: boolean = true;
    public socket: any;
    public content: string | null = null;
    public report!: any;
    public target!: any;
    public dashboardType = DashboardType.Simplified;
    public status!: any;
    public schemas!: any[];
    public tokens!: any[];
    public roles!: any[];
    public selected: any;
    public relatedIds = new Set<string>();
    public readonly viewOptions = [
        { label: 'Simplified', value: DashboardType.Simplified },
        { label: 'Advanced', value: DashboardType.Advanced }
    ];
    public searchForm = this.fb.group({
        value: ['', Validators.required]
    });
    public readonly: boolean = false;

    gridSize: number = 0;
    mintTokenId: string;
    mintTokenSerials: string[] = [];
    groupedByContractRetirements: any = [];
    indexerAvailable: boolean = false;
    retirementMessages: any[] = [];

    constructor(
        private element: ElementRef,
        private zone: NgZone,
        private fb: UntypedFormBuilder,
        private policyEngineService: PolicyEngineService,
        private wsService: WebSocketService,
        private policyHelper: PolicyHelper,
        private dialogService: DialogService,
        private sanitizer: DomSanitizer,
        private contractService: ContractService,
        private analyticsService: AnalyticsService
    ) {
    }

    public get topics(): any[] {
        if (this.dashboardType === DashboardType.Advanced) {
            return this._topics1;
        } else {
            return this._topics2;
        }
    }

    public get messages(): any[] {
        if (this.dashboardType === DashboardType.Advanced) {
            return this._messages1;
        } else {
            return this._messages2;
        }
    }

    /**
     * The report was calculated, but nothing references the document
     */
    public get noEvents(): boolean {
        return this.status === 'FINISHED' && !this._messages1?.length;
    }

    public get gridTemplateColumns(): string {
        if (this.dashboardType === DashboardType.Advanced) {
            return this._gridTemplateColumns1;
        } else {
            return this._gridTemplateColumns2;
        }
    }

    private loadData() {
        this.loading = true;
        if (this.static) {
            this.setData(this.static);
            setTimeout(() => {
                this.loading = false;
            }, 500);
        } else {
            this.loading = true;
            this.policyEngineService
                .getBlockData(this.id, this.policyId)
                .subscribe(this._onSuccess.bind(this), this._onError.bind(this));
        }
    }

    private _onSuccess(data: any) {
        this.setData(data);
        setTimeout(() => {
            this.loading = false;
        }, 500);
    }

    private _onError(e: HttpErrorResponse) {
        console.error(e.error);
        if (e.status === 503) {
            this._onSuccess(null);
        } else {
            this.loading = false;
        }
    }

    private setData(data: any) {
        this.status = null;
        this.report = null;
        this.target = null;

        this._topics1 = [];
        this._topics2 = [];

        this._messages1 = [];
        this._messages2 = [];

        this.schemas = [];
        this.tokens = [];
        this.roles = [];

        this._gridTemplateColumns1 = '';
        this._gridTemplateColumns2 = '';

        if (data) {
            this.readonly = !!data.readonly;
            this.status = data.status;
            this.report = data.report;
            this.target = data.target;
            if (this.report) {
                this.createReport(this.report);
                this.createSmallReport();
                this.loadRetirementMessages();
            }
        }
        this.updateRelated();
        this.removeLines();
        setTimeout(() => {
            this.onResize();
            this.renderLines(this.messages);
        }, 100);
    }

    private createSmallReport() {
        for (const topic of this._topics1) {
            if (topic.message?.messageType === 'INSTANCE_POLICY_TOPIC') {
                const t = { ...topic };
                t.__parent = null;
                t.__depth = 0;
                t.__order = this._topics2.length + 1;
                t.messages = this.getAllMessages(topic, []);
                this._topics2.push(t);
            }
        }
        for (const topic of this._topics2) {
            for (const message of topic.messages) {
                this._messages2.push(message);
            }
        }

        this.gridSize = 0;
        this._messages2.sort((a, b) => a.__order > b.__order ? 1 : -1);
        for (let index = 0; index < this._messages2.length; index++) {
            const message = this._messages2[index];
            message.__order = index + 1;
            this.gridSize = Math.max(this.gridSize, message.__order);
        }
        this._gridTemplateColumns2 = 'repeat(' + this.gridSize + ', ' + COLUMN_WIDTH + 'px)';
    }

    private getAllMessages(topic: any, messages: any[]): any[] {
        if (topic.messages) {
            for (const message of topic.messages) {
                messages.push({ ...message });
            }
        }
        if (topic.children) {
            for (const child of topic.children) {
                this.getAllMessages(child, messages);
            }
        }
        return messages;
    }

    private createReport(report: any) {
        this.schemas = report.schemas || [];
        this.tokens = report.tokens || [];
        this.roles = report.roles || [];
        this.parseTopics(report.topics, null, 1);
        this.parseMessages();
        this.parseRoles();
    }

    private parseTopics(topics: any[], parent: any, offset: number) {
        topics.sort((a, b) => a.topicId < b.topicId ? -1 : 1);
        for (const topic of topics) {
            if (topic.message && topic.message.messageType === 'INSTANCE_POLICY_TOPIC') {
                topic.__policy = topic.topicId;
            } else if (parent) {
                topic.__policy = parent.__policy;
            }
            topic.__parent = parent;
            topic.__depth = offset - 1;
            topic.__order = this._topics1.length + 1;
            this._topics1.push(topic);
            if (topic.children) {
                this.parseTopics(topic.children, topic, offset + 1);
            }
        }
    }

    private parseMessages() {
        this.gridSize = 0;
        for (const topic of this._topics1) {
            if (topic.message) {
                this.parseMessage(topic, topic.message);
            }
            for (const message of topic.messages) {
                this.parseMessage(topic, message);
                this._messages1.push(message);
                this.gridSize = Math.max(this.gridSize, message.__order);
            }
            if (topic.__parent) {
                // From the bottom of the parent card to the middle of this one
                topic.__start = (topic.__parent.__order - 1) * ROW_HEIGHT + TOPIC_TOP + TOPIC_HEIGHT;
                topic.__end = (topic.__order - 1) * ROW_HEIGHT + TOPIC_TOP + TOPIC_HEIGHT / 2;
                topic.__height = topic.__end - topic.__start;
            }
        }
        for (const message of this._messages1) {
            if (message.relationships) {
                message.__relationships = [];
                for (const relationship of message.relationships) {
                    message.__relationships.push(this.createRelationship(relationship));
                }
                message.__relationships.sort((a: any, b: any) => a.id < b.id ? -1 : 1);
            }
        }
        for (const topic of this._topics1) {
            if (topic.message && topic.message.rationale) {
                topic.__rationale = this.getRelationship(this._messages1, topic.message.rationale);
                topic.message.__rationale = topic.__rationale;
            }
        }
        this._gridTemplateColumns1 = 'repeat(' + this.gridSize + ', ' + COLUMN_WIDTH + 'px)';
    }

    private parseMessage(topic: any, message: any): any {
        message.__policy = topic.__policy;
        message.__order = message.order + 1;
        message.__status = this.getStatusLabel(message);
        message.__statusTag = this.getStatusTag(message);
        Object.assign(message, this.getMessageTimestamp(message));
        if (message.type === 'DID-Document') {
            message.__role = message.payer === topic.message?.payer ? 'Standard Registry' : 'User';
        }
        if (message.type === 'VP-Document') {
            message.__issuer = this.getIssuer(message);
            message.__documents = this.getVPDocuments(message);
        }
        if (message.type === 'VC-Document' ||
            (message.type === 'EVC-Document' && message.documentUnavailable === true)) {
            message.__schema = this.searchSchema(message);
            message.__issuer = this.getIssuer(message);
        }
        if (message.type === 'Role-Document') {
            message.__schema = this.searchSchema(message);
            message.__issuer = this.getIssuer(message);
        }
        if (message.__schema) {
            message.__schemaName = message.__schema.name;
            message.__schemaDocument = message.__schema.document;
            message.__schemaLabel = this.getSchemaLabel(message.__schema);
        }
        if (message.__documents) {
            for (const item of message.__documents) {
                if (this.ifMint(item)) {
                    message.__amount = item.document.credentialSubject[0].amount;
                    message.__tokenId = item.document.credentialSubject[0].tokenId;
                    message.__token = this.searchToken(message);
                }
            }
        }
        if (this.ifMint(message)) {
            message.__amount = message.document.credentialSubject[0].amount;
            message.__tokenId = message.document.credentialSubject[0].tokenId;
            message.__token = this.searchToken(message);
        }
        if (message.__token) {
            message.__tokenName = message.__token.name;
        }
        message.__ifTopicMessage = this.ifTopicMessage(message);
        message.__ifPolicyMessage = this.ifPolicyMessage(message);
        message.__ifInstanceMessage = this.ifInstanceMessage(message);
        message.__ifDIDMessage = this.ifDIDMessage(message);
        message.__ifVCMessage = this.ifVCMessage(message);
        message.__ifMintMessage = this.ifMintMessage(message);
        message.__ifVPMessage = this.ifVPMessage(message);
        message.__ifRoleMessage = this.ifRoleMessage(message);
        return message;
    }

    private parseRoles() {
        const roles = new Map<string, any>();
        for (const message of this._messages1) {
            if (message.__ifRoleMessage) {
                roles.set(message.id, {
                    group: message.group,
                    role: message.role,
                    did: message.issuer,
                    payer: message.payer,
                    topicId: message.__policy,
                });
            }
        }
        for (const topic of this._topics1) {
            if (topic.message && topic.message.messageType === 'INSTANCE_POLICY_TOPIC') {
                roles.set(`${topic.topicId}:${topic.message.owner}`, {
                    group: null,
                    role: 'Standard Registry',
                    did: topic.message.owner,
                    payer: topic.message.payer,
                    topicId: topic.topicId
                });
            }
        }
        for (const message of this._messages1) {
            if (message.relationships) {
                for (const relationship of message.relationships) {
                    if (roles.has(relationship)) {
                        message.__user = roles.get(relationship);
                    }
                }
            }
            if (!message.__user) {
                message.__user = roles.get(`${message.__policy}:${message.__issuer}`);
            }
            if (!message.__user) {
                message.__user = {
                    group: null,
                    role: null,
                    did: message.__issuer,
                    payer: message.payer,
                    topicId: message.topicId
                }
            }
            message.__userName = message.__user.role || message.__user.group || message.__user.did;
        }
    }

    private createRelationship(messageId: string) {
        const message = this._messages1.find((role: any) => role.id === messageId);
        if (message) {
            if (message.__ifRoleMessage) {
                return {
                    id: messageId,
                    visible: false,
                    name: 'Roles & Groups'
                }
            } else {
                return {
                    id: messageId,
                    visible: true,
                    name: message.__schemaLabel || 'Document'
                }
            }
        } else {
            return {
                id: messageId,
                visible: false,
                name: 'Document'
            }
        }
    }

    private getSchemaLabel(schema: any): string {
        switch (schema.name) {
            case 'MintToken': {
                return 'Mint Token';
            }
            case 'UserRole': {
                return 'Role';
            }
            default: {
                return schema.name;
            }
        }
    }

    private getStatusLabel(message: any) {
        switch (message.documentStatus) {
            case 'NEW':
                return 'Create document';
            case 'ISSUE':
                return 'Create document';
            case 'REVOKE':
                return 'Revoke document';
            case 'SUSPEND':
                return 'Suspend document';
            case 'RESUME':
                return 'Resume document';
            case 'FAILED':
                return 'Failed';
            default:
                return message.documentStatus || 'Create document';
        }
    }

    private ifMint(message: any): boolean {
        return !!(
            message.__schemaName === 'MintToken' &&
            message.document &&
            message.document.credentialSubject &&
            message.document.credentialSubject[0]
        );
    }

    private searchSchema(message: any) {
        if (message.document && Array.isArray(message.document['@context'])) {
            for (const context of message.document['@context']) {
                for (const schema of this.schemas) {
                    if (schema.contextUrl === context) {
                        return schema;
                    }
                }
            }
        }
        return null;
    }

    private getIssuer(message: any): any {
        if (message.documentUnavailable === true) {
            return message.issuer || null;
        }
        if (message.document && message.document.issuer) {
            return message.issuer;
        }
        if (message.document && message.document.issuer) {
            return message.document.issuer;
        }
        if (message.document && message.document.proof && message.document.proof.verificationMethod) {
            return message.document.proof.verificationMethod.split('#')[0];
        }
        return null;
    }

    private searchToken(message: any) {
        if (!message.__tokenId) {
            return null;
        }
        for (const token of this.tokens) {
            if (message.__tokenId === token.tokenId) {
                return token;
            }
        }
        return null;
    }

    /**
     * Tone of the status chip (the chip of the document grids), it follows the severity of the status tag of the card
     */
    public getStatusTone(message: any): 'ok' | 'bad' | 'neutral' {
        switch (message?.__statusTag?.severity) {
            case 'error':
                return 'bad';
            case 'green':
                return 'ok';
            default:
                return 'neutral';
        }
    }

    private getStatusTag(message: any): StatusTag | null {
        switch (message.documentStatus) {
            case 'REVOKE':
                return { label: 'Revoked', severity: 'error' };
            case 'FAILED':
                return { label: 'Failed', severity: 'error' };
            case 'SUSPEND':
                return { label: 'Suspended', severity: 'grey' };
            case 'RESUME':
                return { label: 'Resumed', severity: 'green' };
            case 'NEW':
            case 'ISSUE':
            case '':
            case null:
            case undefined:
                return null;
            default:
                return { label: message.documentStatus, severity: 'grey' };
        }
    }

    /**
     * Time and date of the time axis. The same format for every kind of message
     * @param date
     * @private
     */
    private formatTimestamp(date: Date): { __time: string, __date: string } {
        const momentDate = moment(date);
        if (!momentDate.isValid() || momentDate.valueOf() < MIN_CONSENSUS_TIME) {
            return { __time: '–', __date: '' };
        }
        return {
            __time: momentDate.format('HH:mm:ss'),
            __date: momentDate.format('YYYY-MM-DD')
        };
    }

    private getMessageTimestamp(message: any): { __time: string, __date: string } {
        if (typeof message.id === 'string') {
            const [seconds, nanos] = message.id.split('.');
            return this.formatTimestamp(new Date(
                parseInt(seconds, 10) * 1000 +
                Math.floor(parseInt(nanos, 10) / 1000000)
            ));
        }
        return this.formatTimestamp(new Date(NaN));
    }

    private getVPDocuments(message: any): any[] {
        const documents: any[] = [];
        if (message.document && message.document.verifiableCredential) {
            for (const vc of message.document.verifiableCredential) {
                const item: any = { document: vc };
                item.__schema = this.searchSchema(item);
                item.__issuer = this.getIssuer(item);
                if (item.__schema) {
                    item.__schemaName = item.__schema.name;
                    item.__schemaDocument = item.__schema.document;
                    item.__schemaLabel = this.getSchemaLabel(item.__schema);
                }
                item.__name = item.__schemaLabel || 'Document';
                documents.push(item);
            }
        }
        return documents;
    }

    private getRelationship(messages: any[], id: string): any {
        for (const message of messages) {
            if (message.id === id) {
                return message;
            }
        }
        return null;
    }

    private ifTopicMessage(message: any): boolean {
        return message.type === 'Topic';
    }

    private ifPolicyMessage(message: any): boolean {
        return message.type === 'Policy';
    }

    private ifInstanceMessage(message: any): boolean {
        return message.type === 'Instance-Policy';
    }

    private ifDIDMessage(message: any): boolean {
        return message.type === 'DID-Document';
    }

    private ifVCMessage(message: any): boolean {
        return (message.type === 'VC-Document' && message.__schemaName !== 'MintToken') ||
            (message.type === 'EVC-Document' && message.documentUnavailable === true);
    }

    private ifMintMessage(message: any): boolean {
        return message.type === 'VC-Document' && message.__schemaName === 'MintToken';
    }

    private ifVPMessage(message: any): boolean {
        return message.type === 'VP-Document';
    }

    private ifRoleMessage(message: any): boolean {
        return message.type === 'Role-Document';
    }

    private removeLines() {
        if (this.lines) {
            for (const item of this.lines) {
                item.remove();
            }
            this.lines = null;
        }
    }

    private renderLines(messages: any[]) {
        LeaderLine.positionByWindowResize = false;
        const container = this.lineContainer.render();
        if (!container) {
            return;
        }
        this.lines = [];
        const color1 = this.getLineColor('--tc-line-color', DEFAULT_LINE_COLOR);
        const color2 = this.getLineColor('--tc-line-selected-color', DEFAULT_LINE_SELECTED_COLOR);
        for (const message of messages) {
            if (message.__relationships) {
                const relationships = message.__relationships.filter((r: any) => r.visible);
                const offset = CARD_HEIGHT / (relationships.length + 1);
                for (let index = 0; index < relationships.length; index++) {
                    const relationship = relationships[index];
                    const line = new Line(relationship.id, message.id, (offset * (index + 1)), color1, color2);
                    line.render(container);
                    this.lines.push(line);
                }
            }
        }
        for (const item of this.lines) {
            item.select(this.selected && (
                this.selected.id === item.elementId1 ||
                this.selected.id === item.elementId2
            ));
        }
    }

    /**
     * The colour comes from the theme, the stylesheet defines it on the host element.
     * Lines are recoloured on the next render.
     */
    private getLineColor(name: string, fallback: string): string {
        const element = this.element?.nativeElement;
        if (element) {
            const value = getComputedStyle(element).getPropertyValue(name).trim();
            if (value) {
                return value;
            }
        }
        return fallback;
    }

    /**
     * The selected message, the messages it refers to and the messages that refer to it
     */
    private updateRelated() {
        this.relatedIds = new Set<string>();
        const selected = this.selected;
        if (!selected || selected.__ifTopicMessage) {
            return;
        }
        this.relatedIds.add(selected.id);
        for (const id of selected.relationships || []) {
            this.relatedIds.add(id);
        }
        for (const message of this.messages || []) {
            if (message.relationships && message.relationships.includes(selected.id)) {
                this.relatedIds.add(message.id);
            }
        }
    }

    private update() {
        this.updateRelated();
        const container = this.lineContainer.render();
        if (!container) {
            return;
        }
        if (!this.lines) {
            return;
        }
        for (const item of this.lines) {
            item.select(this.selected && (
                this.selected.id === item.elementId1 ||
                this.selected.id === item.elementId2
            ));
        }
    }

    public ngOnInit(): void {
        if (!this.static) {
            this.socket = this.wsService.blockSubscribe(this.onUpdate.bind(this));
        }
        this.onResize();
        this.observeLayout();
        this.loadData();
    }

    public ngOnDestroy(): void {
        if (this.socket) {
            this.socket.unsubscribe();
        }
        this.resizeObserver?.disconnect();
        this.removeLines();
    }

    public onUpdate(blocks: string[]): void {
        if (Array.isArray(blocks) && blocks.includes(this.id)) {
            this.loadData();
        }
    }

    public isDimmed(message: any): boolean {
        return !!this.selected && !this.selected.__ifTopicMessage && !this.relatedIds.has(message.id);
    }

    public getTopicIcon(topic: any): string {
        switch (topic?.message?.messageType) {
            case 'USER_TOPIC':
                return 'pi-building';
            case 'POLICY_TOPIC':
                return 'pi-sitemap';
            case 'INSTANCE_POLICY_TOPIC':
                return 'pi-box';
            case 'DYNAMIC_TOPIC':
                return 'pi-folder';
            default:
                return 'pi-globe';
        }
    }

    /**
     * Icon, tint and title of the detail panel
     */
    public getMessageKind(message: any): { icon: string, kind: string, title: string } {
        if (message.__ifPolicyMessage) {
            return { icon: 'pi-sitemap', kind: 'policy', title: 'Policy' };
        }
        if (message.__ifInstanceMessage) {
            return { icon: 'pi-box', kind: 'policy', title: 'Instance policy' };
        }
        if (message.__ifDIDMessage) {
            return { icon: 'pi-key', kind: 'reg', title: 'User registration' };
        }
        if (message.__ifRoleMessage) {
            return { icon: 'pi-user', kind: 'role', title: 'Roles & Groups' };
        }
        if (message.__ifVCMessage) {
            return { icon: 'pi-file', kind: 'doc', title: message.__schemaLabel || 'Document' };
        }
        if (message.__ifMintMessage) {
            return { icon: 'pi-receipt', kind: 'token', title: 'Mint token' };
        }
        if (message.__ifVPMessage) {
            return { icon: 'pi-check-circle', kind: 'token', title: 'Mint confirmation' };
        }
        if (message.__ifRetireMessage) {
            return { icon: 'pi-replay', kind: 'retire', title: 'Retirement' };
        }
        return { icon: this.getTopicIcon({ message }), kind: 'policy', title: this.getTopicHeader(message) + ' catalog' };
    }

    public onSelect(message: any) {
        this.selected = message;
        this.update();
    }

    public onSelectById(relationship: any) {
        for (const message of this.messages) {
            if (message.id === relationship.id) {
                this.selected = message;
            }
        }
        this.update();
    }

    public getTopicHeader(message: any): string {
        if (message) {
            switch (message.messageType) {
                case 'USER_TOPIC':
                    return 'Standard Registry';
                case 'POLICY_TOPIC':
                    return 'Policy';
                case 'INSTANCE_POLICY_TOPIC':
                    return this.dashboardType === DashboardType.Advanced ? 'Policy instance' : message.name;
                case 'DYNAMIC_TOPIC':
                    return 'User defined';
            }
        }
        return 'Global';
    }

    public getTopicName(topic: any): string {
        if (topic.message) {
            switch (topic.message.messageType) {
                case 'USER_TOPIC':
                    return '';
                case 'POLICY_TOPIC':
                    return topic.message.name;
                case 'INSTANCE_POLICY_TOPIC':
                    return 'Version: ' + (topic.__rationale?.version || 'N/A');
                case 'DYNAMIC_TOPIC':
                    return topic.message.name;
            }
        }
        return '';
    }

    public onClear() {
        this.setData(null);
        // this.loading = true;
        // this.policyEngineService.setBlockData(this.id, this.policyId, {
        //     filterValue: null
        // }).subscribe(() => {
        //     this.loadData();
        // }, (e) => {
        //     console.error(e.error);
        //     this.loading = false;
        // });
    }

    public onSearch() {
        this.loading = true;
        let filterValue = this.searchForm.value.value || '';
        filterValue = filterValue.trim();
        this.policyEngineService.setBlockData(this.id, this.policyId, { filterValue }).subscribe(() => {
            this.loadData();
        }, (e) => {
            console.error(e.error);
            this.loading = false;
        });
    }

    public onDashboardType(value: DashboardType) {
        this.dashboardType = value;
        this.updateRelated();
        this.removeLines();
        setTimeout(() => {
            this.onResize();
            this.renderLines(this.messages);
        }, 0);
    }

    public onOpenDocument(message: any) {
        if (message.type === 'DID-Document') {
            const dialogRef = this.dialogService.open(VCViewerDialog, {
                showHeader: false,
                width: '90%',
                styleClass: 'guardian-dialog',
                data: {
                    row: null,
                    document: message.document,
                    title: 'DID Document',
                    type: 'JSON',
                    viewDocument: false
                }
            })!;
            dialogRef.onClose.subscribe(async (result) => {
            });
        } else {

            const dialogRef = this.dialogService.open(VCViewerDialog, {
                showHeader: false,
                width: '90%',
                styleClass: 'guardian-dialog',
                data: {
                    row: null,
                    document: message.document,
                    title: 'VC Document',
                    type: 'VC',
                    viewDocument: true,
                    schema: message.__schema,
                }
            })!;
            dialogRef.onClose.subscribe(async (result) => {
            });
        }
    }

    /**
     * The block is as tall as the free space under its top edge. The edge moves and the width changes when the
     * page around the block changes (the menu is shown or hidden), not only when the window is resized.
     */
    private observeLayout() {
        const container = this.element?.nativeElement?.children[0];
        if (!container || typeof ResizeObserver === 'undefined') {
            return;
        }
        // The callback only touches the DOM, it needs no change detection
        this.zone.runOutsideAngular(() => {
            this.resizeObserver = new ResizeObserver(() => {
                // Resizing the observed block in the callback itself makes the browser report a loop error
                window.requestAnimationFrame(() => {
                    if (this.onResize()) {
                        this.alignLines();
                    }
                });
            });
            this.resizeObserver.observe(container);
            this.resizeObserver.observe(document.body);
        });
    }

    /**
     * The arrows follow the cards, when the board moves on the page
     */
    private alignLines() {
        if (!this.lines || !this.lineContainer.render()) {
            return;
        }
        for (const item of this.lines) {
            try {
                item.line?.position();
            } catch (error) {
                console.error(error);
            }
        }
    }

    @HostListener('window:resize')
    onResize(): boolean {
        const container = this.element?.nativeElement?.children[0];
        if (!container) {
            return false;
        }
        const box = container.getBoundingClientRect();
        const height = window.innerHeight - box.top - 5 + 'px';
        // The block is observed, a write of the same height would only trigger the observer again
        if (container.style.height === height) {
            return false;
        }
        container.style.height = height;
        return true;
    }

    private loadRetirementMessages() {
        this._messages2.forEach(message => {
            if (message.__ifMintMessage) {
                this.mintTokenId = message.__tokenId;
            }
        });

        this.contractService
            .getContracts({
                type: ContractType.RETIRE
            })
            .subscribe(
                (policiesResponse) => {
                    const contracts = policiesResponse.body || [];
                    const tokenContractTopicIds: string[] = [];

                    if (contracts && contracts.length > 0) {
                        contracts.forEach(contract => {
                            if (contract.wipeTokenIds && contract.wipeTokenIds.length > 0 &&
                                contract.wipeTokenIds.some((tokenId: string) => tokenId == this.mintTokenId)) {
                                tokenContractTopicIds.push(contract.topicId);
                            }
                        });
                    }

                    this.analyticsService.checkIndexer().subscribe(indexerAvailable => {
                        this.indexerAvailable = indexerAvailable;
                        if (indexerAvailable && tokenContractTopicIds.length > 0) {
                            const indexerCalls: Observable<HttpResponse<any>>[] = [];
                            tokenContractTopicIds.forEach(id => {
                                indexerCalls.push(this.contractService.getRetireVCsFromIndexer(id))
                            })

                            this.loading = true;
                            forkJoin(indexerCalls).subscribe((results: any) => {
                                this.loading = false;
                                const retires = results.map((item: any) => item.body)

                                let allRetireMessages: any = [];
                                retires.forEach((retirements: any[]) => {
                                    retirements.forEach((item: any) => {
                                        if (item.documents[0].credentialSubject[0].tokens.some((token: any) => token.tokenId === this.mintTokenId)) {
                                            item.id = item.consensusTimestamp;
                                            item.__ifRetireMessage = true;
                                            Object.assign(item, this.formatTimestamp(new Date(item.documents[0].issuanceDate)));
                                            allRetireMessages.push(item);
                                        }
                                    });
                                });

                                allRetireMessages.sort((a: any, b: any) => new Date(a.documents[0].issuanceDate).getTime() - new Date(b.documents[0].issuanceDate).getTime());

                                // For different topics different ordering
                                let lastOrderMessageTopic1 = this._topics1?.[this._topics1.length - 1]?.messages.reduce((acc: number, item: any) => item.__order > acc ? item.__order : acc, 0) + 1;
                                allRetireMessages.forEach((element: any) => {
                                    var newElement = { ...element, __order: lastOrderMessageTopic1 }
                                    this._messages1.push(newElement);
                                    this._topics1[this._topics1.length - 1].messages.push(newElement);

                                    lastOrderMessageTopic1++;
                                });
                                let lastOrderMessageTopic2 = this._topics2?.[0]?.messages.reduce((acc: number, item: any) => item.__order > acc ? item.__order : acc, 0) + 1;
                                allRetireMessages.forEach((element: any) => {
                                    var newElement = { ...element, __order: lastOrderMessageTopic2 }
                                    this._messages2.push(newElement);
                                    this._topics2[0].messages.push(newElement);
                                    lastOrderMessageTopic2++;
                                });

                                // Todo: Need filtration by serials and token user
                                this.retirementMessages = [...allRetireMessages];

                                this._gridTemplateColumns1 = 'repeat(' + (this.gridSize + this.retirementMessages.length + 1) + ', ' + COLUMN_WIDTH + 'px)';
                                this._gridTemplateColumns2 = 'repeat(' + (this.gridSize + this.retirementMessages.length) + ', ' + COLUMN_WIDTH + 'px)';
                            })
                        }
                    })
                },
                (e) => {
                    this.loading = false;
                }
            );
    }
}
