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
            a === 10 ||
            (a === 172 && b >= 16 && b <= 31) ||
            (a === 192 && b === 168) ||
            a === 127 ||
            (a === 169 && b === 254)
        );
    }

    if (family === 6) {
        const normalized = ip.toLowerCase();

        return (
            normalized === '::1' ||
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
        const { address, family } = await dns.lookup(hostname);
        if (isPrivateIP(address, family)) {
            throw new Error(`Blocked request to private IP address: ${address}`);
        }
    } catch (error) {
        throw new Error(`Failed to resolve host "${hostname}": ${error.message}`);
    }
}
