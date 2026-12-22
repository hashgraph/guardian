import http from 'node:http'
import https from 'node:https'
import { hostname } from 'node:os';
import { GenerateUUIDv4 } from '@guardian/interfaces';
import jwt from 'jsonwebtoken';
import { Singleton } from '../decorators/singleton.js';
import { JwtServicesValidator } from '../security/jwt-services-validator.js';

const UNFETCHED_PAYLOAD_TTL = 5 * 60 * 1000;
const FETCHED_PAYLOAD_TTL = 60 * 1000;

interface StoredPayload {
    body: Buffer | Uint8Array;
    unfetchedTimer?: NodeJS.Timeout;
}

/**
 * Large objects container
 */
@Singleton
export class LargePayloadContainer {

    /**
     * Is port random generated
     * @private
     */
    private readonly _portGenerated: boolean = false;

    /**
     * Server was started
     * @private
     */
    private _started: boolean;

    /**
     * Server was started
     */
    public get started(): boolean {
        return this._started;
    }

    /**
     * Objects map
     * @private
     */
    private readonly objectsMap: Map<string, StoredPayload>;

    /**
     * Protocol
     * @private
     */
    private readonly PROTOCOL: 'http' | 'https';

    /**
     * Server port
     * @private
     */
    private PORT: number;

    /**
     * Domain
     */
    private readonly DOMAIN: string;

    /**
     * Enable TLS
     * @private
     */
    public enableTLS: boolean;

    /**
     * TLS cert
     * @private
     */
    private readonly tlsCert: string;

    /**
     * TLS key
     */
    private readonly tlsKey: string;

    /**
     * TLS CA
     * @private
     */
    private readonly tlsCA: string;

    constructor() {
        this.enableTLS = false;

        if (process.env.TLS_SERVER_CERT && process.env.TLS_SERVER_KEY) {
            this.enableTLS = true;
            this.tlsCert = process.env.TLS_SERVER_CERT;
            this.tlsKey = process.env.TLS_SERVER_KEY;
            this.tlsCA = process.env.TLS_SERVER_CA
        }

        if (process.env.DIRECT_MESSAGE_PORT) {
            this.PORT = parseInt(process.env.DIRECT_MESSAGE_PORT, 10);
            this._portGenerated = false;
        } else {
            this._portGenerated = true;
            this.PORT = this.generateRandom(50000, 59999);
        }
        this.DOMAIN = (process.env.DIRECT_MESSAGE_HOST) ? process.env.DIRECT_MESSAGE_HOST : hostname();
        const defaultProtocol = this.enableTLS ? 'https' : 'http';
        this.PROTOCOL = (process.env.DIRECT_MESSAGE_PROTOCOL) ? process.env.DIRECT_MESSAGE_PROTOCOL as any : defaultProtocol;

        this.objectsMap = new Map();
        this._started = false;
    }

    /**
     * Run server
     */
    public runServer() {
        if (this.started) {
            return;
        }
        const requestListener: http.RequestListener = async (req, res) => {
            const objectID = this.parseObjectId(req);
            if (objectID && this.objectsMap.has(objectID) && !await this.authorizeDownload(req, objectID)) {
                res.writeHead(401, { 'Content-Type': 'text/plain' });
                res.end('Unauthorized');
                return;
            }
            const payload = objectID && this.objectsMap.get(objectID);
            if (!payload) {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('Not Found');
                return;
            }
            if (payload.unfetchedTimer) {
                clearTimeout(payload.unfetchedTimer);
                payload.unfetchedTimer = undefined;
                this.expireObject(objectID, FETCHED_PAYLOAD_TTL);
            }
            res.writeHead(200, {
                'Content-Type': 'application/octet-stream',
                'Content-Length': String(payload.body.byteLength)
            });
            res.end(payload.body);
        };

        let s: http.Server | https.Server;

        if (this.enableTLS) {
            s = https.createServer({
                key: this.tlsKey,
                cert: this.tlsCert,
                ca: this.tlsCA
            }, requestListener);
        } else {
            s = http.createServer(requestListener);
        }

        const server = s.listen(this.PORT, () => {
            this._started = true;
            try {
                // this.logger.info(`Large objects server starts on ${this.PORT} port`, [process.env.SERVICE_CHANNEL?.toUpperCase()]);
                console.info(`Large objects server starts on ${this.PORT} port`);
            } catch (e) {
                console.warn(e.message)
            }
        });
        server.on('error', (error) => {
            if (!this._portGenerated) {
                throw error;
            } else {
                console.error(`Port ${this.PORT} already in use, regenerating...`);
                this.PORT = this.generateRandom(50000, 59999);
                this.runServer();
            }
        });
    }

    /**
     * Add object to share
     * @param o
     */
    public addObject(o: Buffer | Uint8Array): URL {
        const objectID = GenerateUUIDv4();
        const unfetchedTimer = this.expireObject(objectID, UNFETCHED_PAYLOAD_TTL);
        this.objectsMap.set(objectID, { body: o, unfetchedTimer });
        return new URL(`/${objectID}`, `${this.PROTOCOL}://${this.DOMAIN}:${this.PORT}`);
    }

    private expireObject(objectID: string, ttl: number): NodeJS.Timeout {
        return setTimeout(() => this.objectsMap.delete(objectID), ttl).unref();
    }

    private async authorizeDownload(req: http.IncomingMessage, objectID: string): Promise<boolean> {
        if (process.env.QM_VERIFICATION === 'false') {
            return true;
        }
        const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
        if (!token) {
            return false;
        }
        try {
            await JwtServicesValidator.verify(token);
            const payload = jwt.decode(token);
            return typeof payload === 'object' && payload?.payloadId === objectID;
        } catch {
            return false;
        }
    }

    /**
     * Extract the object id from a single-segment GET request path
     * @param req
     * @private
     */
    private parseObjectId(req: http.IncomingMessage): string | null {
        if (req.method !== 'GET') {
            return null;
        }
        const pathname = new URL(req.url, `${this.PROTOCOL}://${this.DOMAIN}`).pathname;
        const segments = pathname.split('/').filter((segment) => segment.length > 0);
        if (segments.length !== 1) {
            return null;
        }
        try {
            return decodeURIComponent(segments[0]);
        } catch {
            return null;
        }
    }

    /**
     * Generate random
     * @param min
     * @param max
     * @private
     */
    private generateRandom(min: number, max: number) {
        const difference = max - min;
        let rand = Math.random();
        rand = Math.floor(rand * difference);
        rand = rand + min;
        return rand;
    }

    /**
     * Lookup ip address
     * @param domain
     * @private
     */
    // private async lookupAddress(domain: string): Promise<string> {
    //     const {address} = await util.promisify(lookup)(domain);
    //     return address
    // }
}
