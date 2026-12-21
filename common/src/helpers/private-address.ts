import net from 'node:net';
import dns from 'node:dns/promises';

/**
 * Checks whether the given IP address belongs to a private or sensitive range.
 *
 * @param ip - IP address to check
 * @param family - IP family (4 or 6)
 * @returns true if the IP is private, false otherwise
 */
export function isPrivateIP(ip: string, family: number): boolean {
    if (family === 4) {
        const octets = ip.split('.').map(Number);
        if (octets.length !== 4 || octets.some(o => isNaN(o))) {
            return false;
        }

        const [a, b] = octets;
        return (
            a === 0 ||
            a === 10 ||
            (a === 100 && b >= 64 && b <= 127) ||
            (a === 172 && b >= 16 && b <= 31) ||
            (a === 192 && b === 168) ||
            a === 127 ||
            (a === 169 && b === 254) ||
            a >= 224
        );
    }

    if (family === 6) {
        const normalized = ip.toLowerCase().split('%')[0];

        // IPv4-mapped (::ffff:127.0.0.1, or its hex form ::ffff:7f00:1) and NAT64 (64:ff9b::a.b.c.d)
        // addresses are checked as the IPv4 address they carry
        const mapped = /^(?:(?:::|0:0:0:0:0:)ffff:|64:ff9b::|64:ff9b:0:0:0:0:)(.+)$/.exec(normalized);
        if (mapped) {
            const tail = mapped[1];
            if (tail.includes('.')) {
                return isPrivateIP(tail, 4);
            }
            const parts = tail.split(':');
            if (parts.length === 2 && parts.every((p) => /^[0-9a-f]{1,4}$/.test(p))) {
                const hi = Number.parseInt(parts[0], 16);
                const lo = Number.parseInt(parts[1], 16);
                return isPrivateIP(`${Math.floor(hi / 256)}.${hi % 256}.${Math.floor(lo / 256)}.${lo % 256}`, 4);
            }
            return true;
        }

        return (
            normalized === '::1' ||
            normalized === '::' ||
            normalized.startsWith('fc') ||
            normalized.startsWith('fd') ||
            normalized.startsWith('fe80')
        );
    }

    return false;
}

/**
 * Validates that the URL does not resolve to a private IP address.
 * Performs direct IP checks and DNS resolution.
 * Throws an error if the resolved IP is private or the host cannot be resolved.
 *
 * @param url - The URL to validate
 */
export async function assertPublicHost(url: string): Promise<void> {
    const parsedUrl = new URL(url);
    const rawHostname = parsedUrl.hostname;
    const hostname = rawHostname.startsWith('[') && rawHostname.endsWith(']')
        ? rawHostname.slice(1, -1)
        : rawHostname;

    const directFamily = net.isIP(hostname);
    if (directFamily) {
        if (isPrivateIP(hostname, directFamily)) {
            throw new Error(`Blocked request to private IP address: ${hostname}`);
        }
        return;
    }

    try {
        await resolvePublic(hostname);
    } catch (error) {
        if (error instanceof BlockedAddressError) {
            throw error;
        }
        throw new Error(`Failed to resolve host "${hostname}": ${error.message}`);
    }
}

class BlockedAddressError extends Error {
}

/**
 * Resolves the host and returns all its addresses. Throws if any of them is private.
 *
 * @param hostname - Host to resolve
 * @param options - Options of dns.lookup
 */
async function resolvePublic(hostname: string, options: any = {}): Promise<{ address: string, family: number }[]> {
    const addresses = await dns.lookup(hostname, { ...options, all: true } as any) as any as { address: string, family: number }[];
    const blocked = addresses.find((a) => isPrivateIP(a.address, a.family));
    if (blocked) {
        throw new BlockedAddressError(`Blocked request to private IP address: ${blocked.address}`);
    }
    return addresses;
}

/**
 * `lookup` function for an http(s) agent: resolves the host and refuses private addresses.
 * The connection is made to the address that was checked, so a host cannot answer
 * differently to the check and to the request (DNS rebinding).
 *
 * @param hostname - Host to resolve
 * @param options - Options of dns.lookup
 * @param callback - Node-style callback
 */
export function publicLookup(hostname: string, options: any, callback: (...args: any[]) => void): void {
    const opts = typeof options === 'object' && options ? options : {};
    resolvePublic(hostname, opts).then((addresses) => {
        if (opts.all) {
            callback(null, addresses);
        } else {
            callback(null, addresses[0].address, addresses[0].family);
        }
    }, (error) => callback(error));
}
