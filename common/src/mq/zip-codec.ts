import { ErrorCode, JSONCodec, MsgHdrs, NatsError } from 'nats';
import { LargePayloadContainer } from './large-payload-container.js';
import axios, { AxiosRequestConfig } from 'axios';
import https from 'node:https';
import { JwtServicesValidator } from '../security/jwt-services-validator.js';

export const LARGE_PAYLOAD_HEADER = 'largePayload';
const largePayloadEnvelopes = new WeakSet<Uint8Array>();
const PAYLOAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function downloadLargePayload<T>(directLink: string, verifyDownload?: () => Promise<unknown>): Promise<T> {
    const options: AxiosRequestConfig = { responseType: 'arraybuffer' };
    if (process.env.QM_VERIFICATION !== 'false') {
        if (verifyDownload) {
            await verifyDownload();
        }
        const url = new URL(directLink);
        const objectID = url.pathname.slice(1);
        if ((url.protocol !== 'http:' && url.protocol !== 'https:') ||
            url.username || url.password || !PAYLOAD_ID.test(objectID)) {
            throw new Error('Invalid large payload URL');
        }
        const token = await JwtServicesValidator.sign(objectID, { payloadId: objectID });
        options.headers = { Authorization: `Bearer ${token}` };
        options.maxRedirects = 0;
    }
    try {
        const response = await axios.get<Buffer>(directLink, options);
        return JSON.parse(response.data.toString());
    } catch {
        throw new Error('Failed to download large payload');
    }
}

export function withLargePayloadHeader(data: Uint8Array, head: MsgHdrs): Uint8Array {
    if (largePayloadEnvelopes.has(data)) {
        head.set(LARGE_PAYLOAD_HEADER, 'true');
    } else {
        head.delete(LARGE_PAYLOAD_HEADER);
    }
    return data;
}

/**
 * Zip Codec
 * @constructor
 */
export function ZipCodec() {
    return {
        async encode(d) {
            try {
                if (d === undefined) {
                    d = null;
                }

                const zipped =  JSONCodec().encode(d);
                const maxPayload = parseInt(process.env.MQ_MAX_PAYLOAD, 10);

                //Add some space reserved for headers
                const headerReserved = 32 * 1024;

                if (Number.isInteger(maxPayload) && maxPayload <= (zipped.length + headerReserved)) {
                    const directLink = new LargePayloadContainer().addObject(Buffer.from(zipped));
                    const envelope = JSONCodec().encode({
                        directLink
                    });
                    largePayloadEnvelopes.add(envelope);
                    return envelope;
                } else {
                    return zipped;
                }

            } catch (error) {
                throw NatsError.errorForCode(ErrorCode.BadJson, error);
            }
        },
        async decode(a, msgHeaders?: MsgHdrs, verifyDownload?: () => Promise<unknown>) {
            try {
                const parsed = JSONCodec().decode(a) as any;
                if (msgHeaders?.get(LARGE_PAYLOAD_HEADER) === 'true' && parsed?.hasOwnProperty('directLink')) {
                    if (process.env.TLS_CERT && process.env.TLS_KEY) {
                        const httpsAgent = new https.Agent({
                            cert: process.env.TLS_CERT,
                            key: process.env.TLS_KEY,
                            ca: process.env.TLS_CA
                        });
                        axios.defaults.httpsAgent = httpsAgent;
                    }
                    return await downloadLargePayload(parsed.directLink, verifyDownload);
                }
                return parsed;
            } catch (error) {
                throw NatsError.errorForCode(ErrorCode.BadJson, error);
            }
        }
    }
}
