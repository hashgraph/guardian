import type { Request, Response } from 'express';
import { bases } from 'multiformats/basics';
import { CID } from 'multiformats/cid';

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function isCid(value: string): boolean {
    const base = Object.values(bases).find(({ prefix }) => value.startsWith(prefix));
    try {
        CID.parse(value, base);
        return true;
    } catch {
        return false;
    }
}

async function release(cancel: () => Promise<void> | undefined): Promise<void> {
    try {
        await cancel();
    } catch {
        return;
    }
}

async function readFile(response: globalThis.Response): Promise<Buffer | null> {
    if (Number(response.headers.get('content-length')) > MAX_FILE_SIZE) {
        await release(() => response.body?.cancel());
        return null;
    }
    if (!response.body) {
        return Buffer.alloc(0);
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) {
            return Buffer.concat(chunks);
        }
        size += value.length;
        if (size > MAX_FILE_SIZE) {
            await release(() => reader.cancel());
            return null;
        }
        chunks.push(value);
    }
}

export async function getIpfsFile(req: Request, res: Response): Promise<void> {
    if (!isCid(String(req.params.cid))) {
        res.sendStatus(400);
        return;
    }
    try {
        const cid = encodeURIComponent(String(req.params.cid));
        const gateway = process.env.IPFS_PUBLIC_GATEWAY || 'http://localhost:8080/ipfs/{cid}';
        const response = await fetch(gateway.replace('${cid}', cid).replace('{cid}', cid), {
            signal: AbortSignal.timeout(120000),
        });
        if (response.status !== 200) {
            res.sendStatus(response.status);
            return;
        }
        const file = await readFile(response);
        if (!file) {
            res.sendStatus(413);
            return;
        }
        res.type('application/octet-stream').send(file);
    } catch (error) {
        console.error(`IPFS read failed for ${req.params.cid}:`, error);
        res.sendStatus(502);
    }
}
