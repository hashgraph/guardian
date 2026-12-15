import {
    authHeader, authMethod, buildAuth, canConfirmDelete, requestPreview, testSummary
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
});
