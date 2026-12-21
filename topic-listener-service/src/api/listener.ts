import { DatabaseServer } from '@guardian/common/database-modules/database-server';
import { Environment } from '@guardian/common/helpers/environment';
import { TopicListener as ListenerCollection } from '../entity/index.js';
import { TopicInfo, TopicMessage } from '../interface/index.js';
import { ListenerService } from './listener-service.js';
import { Message } from './message.js';
import { ListenerEvents } from '@guardian/interfaces';
import { Subscription } from 'nats';
import axios from 'axios';
import { envNumber } from '../helpers/env.js';

export class Listener {
    public readonly id: string;
    public readonly name: string;
    public readonly topicId: string;
    public latencySensitive: boolean;

    private readonly channel: ListenerService;

    public static readonly REST_API_MAX_LIMIT: number = 100;

    /**
     * The mirror node rate limit is per source IP and is shared with every other
     * process behind it, so a throttled listener has to yield instead of retrying
     * at full rate.
     */
    public static readonly REQUEST_TIMEOUT_MS: number =
        envNumber('LISTENER_REQUEST_TIMEOUT_MS', 15 * 1000);
    public static readonly ERROR_BACKOFF_MIN_MS: number =
        envNumber('LISTENER_ERROR_BACKOFF_MIN_MS', 5 * 1000);
    public static readonly ERROR_BACKOFF_MAX_MS: number =
        envNumber('LISTENER_ERROR_BACKOFF_MAX_MS', 5 * 60 * 1000);
    public static readonly IDLE_BACKOFF_STEP_MS: number =
        envNumber('LISTENER_IDLE_BACKOFF_STEP_MS', 10 * 1000);
    public static readonly IDLE_BACKOFF_MAX_MS: number =
        envNumber('LISTENER_IDLE_BACKOFF_MAX_MS', 60 * 1000);
    /**
     * Latency-sensitive listeners (e.g. a policy actions topic, where a person waits for
     * the answer) poll every FAST_POLL_MS for FAST_ACTIVE_WINDOW_MS after the last message,
     * then back off by doubling up to FAST_IDLE_BACKOFF_MAX_MS
     */
    public static readonly FAST_POLL_MS: number = 3 * 1000;
    public static readonly FAST_ACTIVE_WINDOW_MS: number =
        envNumber('LISTENER_FAST_ACTIVE_WINDOW_MS', 60 * 1000);
    public static readonly FAST_IDLE_BACKOFF_MAX_MS: number =
        envNumber('LISTENER_FAST_IDLE_BACKOFF_MAX_MS', 15 * 1000);

    private _messages: Message[];

    private _searchIndex: number;
    private _sendIndex: number;
    private _subscription: Subscription;

    private _errorCount: number;
    private _idleCount: number;
    private _nextPollAt: number;
    private _lastMessageAt: number;

    constructor(
        channel: ListenerService,
        listener: ListenerCollection
    ) {
        this.id = listener.id.toString();
        this.name = listener.name || this.id;
        this.topicId = listener.topicId;
        this.latencySensitive = !!listener.latencySensitive;

        const _index = Math.min(listener.searchIndex, listener.sendIndex);
        this._searchIndex = _index;
        this._sendIndex = _index;

        this.channel = channel;

        this._messages = [];

        this._errorCount = 0;
        this._idleCount = 0;
        this._nextPollAt = 0;
        this._lastMessageAt = 0;
    }

    /**
     * True when this listener is allowed to call the mirror node again
     */
    public isPollDue(now: number = Date.now()): boolean {
        return now >= this._nextPollAt;
    }

    /**
     * Spread retries so every listener does not wake up at the same moment.
     * Jitters downwards only, so the configured caps stay hard limits.
     */
    private static jitter(delay: number): number {
        return Math.round(delay * (Math.random() * 0.2 + 0.8));
    }

    /**
     * `Retry-After` in seconds or as an HTTP date, in ms; null when absent/unusable
     */
    private static parseRetryAfter(value: any): number | null {
        if (value === undefined || value === null) {
            return null;
        }
        const seconds = Number(value);
        if (Number.isFinite(seconds)) {
            return seconds > 0 ? seconds * 1000 : null;
        }
        const date = Date.parse(String(value));
        if (isFinite(date)) {
            const delay = date - Date.now();
            return delay > 0 ? delay : null;
        }
        return null;
    }

    /**
     * Clear the backoff so the next cycle polls immediately
     */
    private resetBackoff(): void {
        this._errorCount = 0;
        this._idleCount = 0;
        this._nextPollAt = 0;
    }

    /**
     * Back off harder the longer a topic stays silent, capped so a topic that
     * does become active is still picked up promptly.
     */
    private onPollSuccess(hasMessages: boolean): void {
        this._errorCount = 0;
        const now = Date.now();
        if (hasMessages) {
            this._idleCount = 0;
            this._nextPollAt = 0;
            this._lastMessageAt = now;
            return;
        }
        this._nextPollAt = now + Listener.jitter(this.latencySensitive
            ? this.fastIdleDelay(now)
            : this.idleDelay());
    }

    private idleDelay(): number {
        this._idleCount++;
        return Math.min(
            Listener.IDLE_BACKOFF_MAX_MS,
            Listener.IDLE_BACKOFF_STEP_MS * Math.pow(2, Math.min(this._idleCount - 1, 30))
        );
    }

    /**
     * Polls on the short interval while the topic is active (its own messages count too,
     * so a sender hears the reply quickly), then doubles up to the fast idle cap
     */
    private fastIdleDelay(now: number): number {
        if (now - this._lastMessageAt < Listener.FAST_ACTIVE_WINDOW_MS) {
            return Listener.FAST_POLL_MS;
        }
        this._idleCount++;
        return Math.min(
            Listener.FAST_IDLE_BACKOFF_MAX_MS,
            Listener.FAST_POLL_MS * Math.pow(2, Math.min(this._idleCount, 30))
        );
    }

    /**
     * Honour `Retry-After` on 429, exponential backoff otherwise; returns the applied delay
     */
    private onPollError(error: any): number {
        this._errorCount++;
        const retryAfter = Listener.parseRetryAfter(error?.response?.headers?.['retry-after']);
        const delay = retryAfter === null
            ? Listener.jitter(Math.min(
                Listener.ERROR_BACKOFF_MAX_MS,
                Listener.ERROR_BACKOFF_MIN_MS * Math.pow(2, Math.min(this._errorCount - 1, 30))
            ))
            : Math.min(Listener.ERROR_BACKOFF_MAX_MS, retryAfter);
        this._nextPollAt = Date.now() + delay;
        return delay;
    }

    public init() {
        this._subscription = this.channel
            .subscribe(`${ListenerEvents.CONFIRM_LISTENER_MESSAGE}.${this.name}`, async (index: number) => {
                await this.confirmData(index);
            });
    }

    public close() {
        if (this._subscription) {
            this._subscription.unsubscribe();
            this._subscription = null;
        }
    }

    public async setLatencySensitive(value: boolean): Promise<void> {
        if (this.latencySensitive === value) {
            return;
        }
        this.latencySensitive = value;
        if (value) {
            //drop a long idle wait the listener picked up as a regular one
            this._nextPollAt = Math.min(this._nextPollAt, Date.now() + Listener.FAST_POLL_MS);
        }
        await (new DatabaseServer()).update(
            ListenerCollection,
            { id: this.id },
            { latencySensitive: value }
        );
    }

    public async restart(index: number): Promise<boolean> {
        this._searchIndex = index;
        this._sendIndex = index;
        this.resetBackoff();
        await (new DatabaseServer()).update(
            ListenerCollection,
            { id: this.id },
            {
                searchIndex: this._searchIndex,
                sendIndex: this._sendIndex
            }
        );
        return true;
    }

    /**
     * Returns true when the mirror node was actually called, so the scheduler only
     * spends its rate limit budget on listeners that are due.
     */
    public async search(): Promise<boolean> {
        if (!this.isPollDue()) {
            this.push();
            return false;
        }
        try {
            const data = await this.getMessages(this.topicId, this._searchIndex);
            const hasMessages = !!(data && data.messages.length);
            this.onPollSuccess(hasMessages);
            if (hasMessages) {
                await this.saveMessages(data.messages);
            }
            this.push();
        } catch (error) {
            const delay = this.onPollError(error);
            //one line per failure instead of a full stack: a throttling window can
            //otherwise bury every other log line
            console.error(
                `[Listener] ${this.name} (${this.topicId}) ${error?.message}; ` +
                `attempt ${this._errorCount}, retry in ${Math.round(delay / 1000)}s`
            );
        }
        return true;
    }

    public async saveMessages(messages: TopicMessage[]): Promise<void> {
        for (const message of messages) {
            this.addMessages(message);
        }
        await (new DatabaseServer()).update(
            ListenerCollection,
            { id: this.id },
            {
                searchIndex: this._searchIndex
            }
        );
    }

    public addMessages(message: TopicMessage): void {
        const chunkId = Message.getChunkId(message);
        if (chunkId) {
            for (const m of this._messages) {
                if (m.chunkId === chunkId) {
                    m.addChunk(message);
                    //continuation chunks must advance the index too, otherwise the next poll
                    //re-fetches them forever and the group never completes.
                    this._searchIndex = message.sequence_number;
                    return;
                }
            }
            //A continuation chunk with no in-progress group is the tail of a message that was
            //already sent: searchIndex is persisted at the last chunk's sequence while sendIndex
            //is confirmed at the first one, so the resume point - min(searchIndex, sendIndex) -
            //lands mid-group and `gt:` skips the head. Starting a new group here would leave it
            //COMPRESSING at _messages[0], where next() returns null and blocks the topic forever.
            //Forward paging always delivers chunk 1 first, so only that orphan tail is dropped.
            if (message.chunk_info.number > 1) {
                this._searchIndex = message.sequence_number;
                return;
            }
        }
        const item = new Message();
        item.addChunk(message);
        this._messages.push(item);
        this._searchIndex = message.sequence_number;
    }

    public async getMessages(topicId: string, lastNumber: number): Promise<TopicInfo | null> {
        const url = `${Environment.HEDERA_TOPIC_API}/${topicId}/messages`;
        const option: any = {
            params: {
                limit: Listener.REST_API_MAX_LIMIT
            },
            responseType: 'json',
            //a hung request holds one scheduler slot until it times out
            timeout: Listener.REQUEST_TIMEOUT_MS,
        };
        if (lastNumber > 0) {
            option.params.sequencenumber = `gt:${lastNumber}`;
        }
        const response = await axios.get(url, option);
        const topicInfo = response?.data as TopicInfo;
        if (topicInfo && Array.isArray(topicInfo.messages)) {
            if (!topicInfo.links) {
                topicInfo.links = { next: null };
            }
            return topicInfo;
        } else {
            return null;
        }
    }

    public async push() {
        try {
            const message = this.next();
            if (message) {
                await this.channel
                    .publish(`${ListenerEvents.GET_LISTENER_MESSAGE}.${this.name}`, message.toJson());
            }
        } catch (error) {
            console.log('push', error);
        }
    }

    public async confirmData(index: number): Promise<void> {
        try {
            if (typeof index !== 'number') {
                return;
            }
            this._sendIndex = index;
            await (new DatabaseServer()).update(
                ListenerCollection,
                { id: this.id },
                {
                    sendIndex: this._sendIndex
                }
            );
            this._messages = this._messages.filter((m) => m.index > index);
            this.push();
        } catch (error) {
            console.log('confirm', error);
        }
    }

    private next(): Message | null {
        const first = this._messages[0];
        if (first && first.status === 'COMPRESSED') {
            return first;
        } else {
            return null;
        }
    }
}