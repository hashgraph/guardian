/**
 * The Guardian token belongs to the Guardian API, which the app reaches on its own origin. A request
 * to any other origin (an add-on calling an external site) is not a Guardian request: it must not
 * carry the token, and its 401 says nothing about the Guardian session.
 */
export function isGuardianRequest(url: string): boolean {
    try {
        return new URL(url, window.location.origin).origin === window.location.origin;
    } catch {
        return false;
    }
}
