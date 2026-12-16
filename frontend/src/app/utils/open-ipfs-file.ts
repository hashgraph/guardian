import { bases } from 'multiformats/basics';
import { CID } from 'multiformats/cid';
import { API_IPFS_GATEWAY_URL, IPFS_SCHEMA } from '../services/api';
import type { IPFSService } from '../services/ipfs.service';
import type { ToastService } from '../services/toast.service';

const LEGACY_GATEWAY = new URL(API_IPFS_GATEWAY_URL);

function parseCid(value: string): string {
    const base = Object.values(bases).find(({ prefix }) => value.startsWith(prefix));
    return CID.parse(value, base).toString();
}

function gatewayCidSegment(url: URL): string | undefined {
    const [, prefix, cid] = url.pathname.split('/', 3);
    return cid !== undefined && decodeURIComponent(prefix).toLowerCase() === 'ipfs' ? cid : undefined;
}

function addressCid(value: string): string {
    try {
        if (value.slice(0, IPFS_SCHEMA.length).toLowerCase() === IPFS_SCHEMA) {
            const cid = value.substring(IPFS_SCHEMA.length).split(/[/?#]/, 1)[0];
            return parseCid(decodeURIComponent(cid));
        }
        if (/^https?:\/\//i.test(value)) {
            const cid = gatewayCidSegment(new URL(value));
            return cid ? parseCid(decodeURIComponent(cid)) : '';
        }
        return parseCid(value);
    } catch {
        return '';
    }
}

function isPlainLink(value: string): boolean {
    if (!/^https?:\/\//i.test(value)) {
        return false;
    }
    try {
        const url = new URL(value);
        return url.hostname.replace(/\.$/, '') !== LEGACY_GATEWAY.hostname
            || gatewayCidSegment(url) === undefined;
    } catch {
        return false;
    }
}

export function openIpfsFile(ipfs: IPFSService, toast: ToastService, value: string, dryRun = false): void {
    const cid = addressCid(value);
    if (!cid && !dryRun && isPlainLink(value)) {
        window.open(value, '_blank', 'noopener,noreferrer');
        return;
    }
    const tab = window.open('', '_blank');
    if (!tab) {
        toast.warn('Allow pop-ups for this site to open the file.');
        return;
    }
    tab.opener = null;
    tab.document.body.textContent = 'Loading file…';
    const file = dryRun && !cid ? ipfs.getDryRunFile(value) : ipfs.getFileBlob(cid);
    file.subscribe({
        next: (blob) => {
            if (tab.closed) {
                return;
            }
            const objectUrl = URL.createObjectURL(blob);
            tab.location.href = objectUrl;
            setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
        },
        error: () => {
            tab.close();
            toast.error('File not found');
        },
    });
}
