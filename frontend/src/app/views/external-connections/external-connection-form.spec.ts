import {
    authHeader, authMethod, buildAuth, canConfirmDelete, friendlyError, requestPreview, testSummary
} from './external-connection-form';

describe('external connection form helpers', () => {
    describe('requestPreview', () => {
        it('masks the key of an API key header', () => {
            expect(requestPreview('apiKey', 'x-api-key')).toBe('x-api-key: ••••••••••••');
            expect(requestPreview('apiKey', '  X-Token ')).toBe('X-Token: ••••••••••••');
        });
        it('falls back to the default header name while it is empty', () => {
            expect(requestPreview('apiKey', '')).toBe('x-api-key: ••••••••••••');
        });
        it('shows the bearer header and nothing for none', () => {
            expect(requestPreview('bearer', 'ignored')).toBe('Authorization: Bearer ••••••••••••');
            expect(requestPreview('none', 'x')).toBe('');
        });
    });

    describe('auth object', () => {
        it('builds a single header placement for an API key and a bare type otherwise', () => {
            expect(buildAuth('apiKey', ' x-api-key ')).toEqual({ type: 'apiKey', placements: [{ in: 'header', name: 'x-api-key' }] });
            expect(buildAuth('bearer', 'x')).toEqual({ type: 'bearer' });
            expect(buildAuth('none', 'x')).toEqual({ type: 'none' });
        });
        it('reads the method and header back from a stored connection', () => {
            const auth: any = { type: 'apiKey', placements: [{ in: 'header', name: 'x-key' }] };
            expect(authMethod(auth)).toBe('apiKey');
            expect(authHeader(auth)).toBe('x-key');
            expect(authMethod({ type: 'bearer' })).toBe('bearer');
            expect(authMethod(undefined)).toBe('apiKey');
            expect(authHeader({ type: 'bearer' })).toBe('x-api-key');
        });
    });

    describe('canConfirmDelete', () => {
        it('needs no typing for a connection nobody uses', () => {
            expect(canConfirmDelete('verra', 0, '')).toBe(true);
        });
        it('enables only on the exact name for a connection in use', () => {
            expect(canConfirmDelete('verra', 2, '')).toBe(false);
            expect(canConfirmDelete('verra', 2, 'verr')).toBe(false);
            expect(canConfirmDelete('verra', 2, 'Verra')).toBe(false);
            expect(canConfirmDelete('verra', 2, 'verra')).toBe(true);
            expect(canConfirmDelete('verra', 2, ' verra ')).toBe(true);
        });
    });

    describe('testSummary', () => {
        it('is empty before a test', () => {
            expect(testSummary(null)).toBe('');
        });
        it('shows status and latency, with a hint for key problems and rate limits', () => {
            expect(testSummary({ ok: true, status: 200, latencyMs: 312 })).toBe('200 · 312 ms');
            expect(testSummary({ ok: false, status: 401, latencyMs: 40 })).toBe('401 · 40 ms – check the key');
            expect(testSummary({ ok: false, status: 429, latencyMs: 10 })).toBe('429 · 10 ms – rate limited');
        });
        it('shows the message when no response came back', () => {
            expect(testSummary({ ok: false, status: null, error: 'unavailable: the request timed out' })).toBe('unavailable: the request timed out');
            expect(testSummary({ ok: false, status: null })).toBe('The request failed');
        });
    });

    describe('friendlyError', () => {
        it('explains an unknown host and a private address', () => {
            expect(friendlyError('Failed to resolve host "sandbox.projecthub.example.org": getaddrinfo ENOTFOUND sandbox.projecthub.example.org'))
                .toBe('The host "sandbox.projecthub.example.org" could not be found. Check the Base URL.');
            expect(friendlyError('Blocked request to private IP address: 10.0.0.1'))
                .toBe('The Base URL points to a private or local address, which is not allowed.');
        });
        it('explains worker errors and drops their code prefix', () => {
            expect(friendlyError('unavailable: the request timed out')).toBe('The server did not answer in time. Try again or raise the timeout.');
            expect(friendlyError('credential-missing: the key of the connection is not set')).toBe('The key of this connection is not set.');
            expect(friendlyError('bad-response: invalid json')).toBe('invalid json');
        });
        it('keeps other messages and fills an empty one', () => {
            expect(friendlyError('A connection named "a" already exists')).toBe('A connection named "a" already exists');
            expect(friendlyError(undefined)).toBe('The request failed');
        });
    });
});
