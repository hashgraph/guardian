import { IPolicyDiff, PolicyBackup, PolicyRestore } from './db-restore/index.js';
import { FileHelper } from './db-restore/file-helper.js';
import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { ITopicMessage, TopicListener } from '@guardian/common/topic-listener/topic-listener';
import { Policy } from '@guardian/common/entity/policy';
import { Users } from '@guardian/common/helpers/users';
import { MessageAction } from '@guardian/hedera/message/message-action';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { MessageType } from '@guardian/hedera/message/message-type';
import { PolicyDiffMessage } from '@guardian/hedera/message/policy-diff-message';
import { TopicConfig } from '@guardian/hedera/topic';
import { PolicyComponentsUtils } from './policy-components-utils.js';

class Timer {
    private readonly min: number;
    private readonly max: number;
    private callback: () => Promise<void>;

    private _actions: number;
    private _minTimer: any;
    private _maxTimer: any;
    private _lock: boolean;
    private readonly _tickStart: any;
    private readonly _tickEnd: any;

    constructor(min: number, max: number) {
        this.min = min;
        this.max = max;
        this._actions = 0;
        this._minTimer = null;
        this._maxTimer = null;
        this._lock = false;

        this._tickStart = this.tickStart.bind(this);
        this._tickEnd = this.tickEnd.bind(this);
    }

    public destroy(): void {
        this._lock = true;
        clearTimeout(this._minTimer);
        clearTimeout(this._maxTimer);
    }

    public subscribe(callback: () => Promise<void>): Timer {
        this.callback = callback;
        return this;
    }

    public push(): Timer {
        this._actions++;
        if (this._lock) {
            return this;
        }
        if (this._minTimer) {
            clearTimeout(this._minTimer);
            this._minTimer = setTimeout(this._tickStart, this.min);
        } else {
            this._minTimer = setTimeout(this._tickStart, this.min);
        }
        if (!this._maxTimer) {
            this._maxTimer = setTimeout(this._tickStart, this.max);
        }
        return this;
    }

    private tickStart() {
        this._lock = true;
        clearTimeout(this._minTimer);
        clearTimeout(this._maxTimer);
        this._actions = 0;
        this.callback()
            .then(this._tickEnd)
            .catch(this._tickEnd);
    }

    private tickEnd() {
        this._lock = false;
        this._minTimer = null;
        this._maxTimer = null;
        if (this._actions) {
            this.push();
        }
    }
}

export class PolicyBackupService {
    private readonly topicId: string;
    private readonly owner: string;
    private readonly controller: PolicyBackup;
    private readonly timer: Timer;

    private messageServer: MessageServer;
    private userId: string;
    private readonly policyTopicId: string;
    private readonly instanceTopicId: string;
    private readonly policyOwnerId: string;
    private readonly messageId: string;
    private readonly policyId: string;

    constructor(
        policyId: string,
        policy: Policy,
        policyOwnerId: string | null
    ) {
        this.topicId = policy.restoreTopicId;
        this.owner = policy.owner;
        this.policyTopicId = policy.topicId;
        this.instanceTopicId = policy.instanceTopicId;
        this.policyOwnerId = policyOwnerId;
        this.messageId = policy.messageId;
        this.policyId = policyId;
        this.controller = new PolicyBackup(this.policyId, this.owner, this.messageId);
        this.timer = new Timer(30 * 1000, 120 * 1000);
        this.timer.subscribe(this.task.bind(this));
    }

    public async init(): Promise<void> {
        await this.controller.init();

        const root = await (new Users()).getHederaAccount(this.owner, this.policyOwnerId);
        if (!root) {
            throw new Error('Invalid user');
        }

        const topicConfig = await DatabaseServer.getTopicById(this.topicId);
        const topic = await TopicConfig.fromObjectV2(topicConfig, this.policyOwnerId);
        if (!topic) {
            throw new Error('Invalid restore topic');
        }
        this.userId = root.id;

        this.messageServer = new MessageServer({
            operatorId: root.hederaAccountId,
            operatorKey: root.hederaAccountKey,
            signOptions: root.signOptions
        }).setTopicObject(topic);

        this.backup();
    }

    public async destroy(): Promise<void> {
        this.timer.destroy();
    }

    public backup(): void {
        this.timer.push();
    }

    private async task() {
        try {
            const { backup, diff } = await this.controller.create(false);
            if (PolicyBackup.isEmptyDiff(diff)) {
                //Nothing changed since the last backup. Publishing would spend an
                //IPFS upload and a Hedera transaction to record that nothing
                //happened, and the stored backup is still current, so skip both.
                return;
            }
            await this.sendDiff(diff);
            await this.controller.save(backup);
        } catch (error) {
            console.error(error);
        }
    }

    private async sendDiff(diff: IPolicyDiff) {
        const file = FileHelper.encryptFile(diff);
        const buffer = await FileHelper.zipFile(file);

        let type: MessageAction;
        if (diff.type === 'backup') {
            type = MessageAction.PublishPolicyBackup;
        } else if (diff.type === 'diff') {
            type = MessageAction.PublishPolicyDiff;
        } else {
            type = MessageAction.PublishPolicyKeys;
        }
        const message = new PolicyDiffMessage(MessageType.PolicyDiff, type);
        message.setDocument({
            uuid: diff.uuid,
            owner: this.owner,
            diffType: diff.type,
            diffIndex: diff.index,
            policyTopicId: this.policyTopicId,
            instanceTopicId: this.instanceTopicId,
        }, buffer);
        const result = await this.messageServer
            .sendMessage(message, {
                sendToIPFS: true,
                memo: null,
                userId: this.userId,
                interception: null,
                dryRun: null,
                mockId: null
            });

        diff.messageId = result.getId();
    }

    public async backupKeys(options: {
        comments: {
            discussion?: string,
            user?: string,
        }
    }): Promise<void> {
        const diff = await this.controller.keys(options);
        await this.sendDiff(diff);
    }
}

export class PolicyRestoreService {
    private readonly topicId: string;
    private readonly owner: string;
    private readonly controller: PolicyRestore;
    private readonly messageId: string;
    private readonly policyId: string;
    // private messageServer: MessageServer;
    // private readonly policyOwnerId: string;
    private topicListener: TopicListener;

    constructor(
        policyId: string,
        policy: Policy,
        policyOwnerId: string | null
    ) {
        this.messageId = policy.messageId;
        this.policyId = policyId;
        this.topicId = policy.restoreTopicId;
        this.owner = policy.owner;
        // this.policyOwnerId = policy.policyOwnerId;
        this.controller = new PolicyRestore(this.policyId, this.owner, this.messageId);
    }

    public async init(): Promise<void> {
        await this.controller.init();

        this.topicListener = new TopicListener(this.topicId);
        this.topicListener.setListenerName(`policy_restore_${this.policyId}`);
        await this.topicListener.subscribe(this.task.bind(this));
    }

    public async destroy(): Promise<void> {
        if (this.topicListener) {
            await this.topicListener.close();
        }
    }

    private async task(data: ITopicMessage): Promise<boolean> {
        try {
            const message = PolicyDiffMessage.fromMessage(data.message);
            await MessageServer.loadDocument(message, null, { dryRun: null, mockId: null });
            const buffer = message.document;
            const arrayBuffer = buffer?.buffer?.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
            const file = await FileHelper.unZipFile(arrayBuffer);
            await this.controller.restore(file);
            await PolicyComponentsUtils.restoreState(this.policyId);
            PolicyComponentsUtils.sentRestoreNotification(this.policyId).then();
        } catch (error) {
            console.log(error);
        }
        return true;
    }
}
