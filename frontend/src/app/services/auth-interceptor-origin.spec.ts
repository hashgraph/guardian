import { HttpErrorResponse, HttpHandler, HttpRequest, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { AuthInterceptor } from './auth.service';

// The Guardian token belongs to the Guardian API. A request to any other origin (an add-on calling
// an external site) must not carry it, must not make the interceptor refresh it, and must not be
// retried with it.
describe('AuthInterceptor request origin', () => {
    const unauthorized = new HttpErrorResponse({ status: 401, statusText: 'Unauthorized' });
    let sent: HttpRequest<any>[];
    let refreshCalls: number;
    let interceptor: AuthInterceptor;
    let respond: (req: HttpRequest<any>) => any;

    const handler = (): HttpHandler => ({
        handle: (req: HttpRequest<any>) => {
            sent.push(req);
            return respond(req);
        }
    });

    const send = (url: string, headers: Record<string, string> = {}) => {
        const outcome: { value?: any; error?: any } = {};
        interceptor.intercept(new HttpRequest('GET', url, { headers: undefined } as any).clone({ setHeaders: headers }), handler())
            .subscribe({
                next: (event) => { outcome.value = event; },
                error: (error) => { outcome.error = error; }
            });
        return outcome;
    };

    beforeEach(() => {
        sent = [];
        refreshCalls = 0;
        respond = () => of(new HttpResponse({ status: 200 }));
        localStorage.setItem('accessToken', 'guardian-token');
        localStorage.setItem('refreshToken', 'refresh-token');
        const auth = { updateAccessToken: () => { refreshCalls++; return of('new-guardian-token'); } };
        interceptor = new AuthInterceptor({ get: () => auth } as any);
    });

    afterEach(() => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
    });

    it('adds the token to a relative Guardian API request', () => {
        send('/api/v1/policies');

        expect(sent[0].headers.get('Authorization')).toBe('Bearer guardian-token');
    });

    it('adds the token to an absolute same-origin request', () => {
        send(`${window.location.origin}/api/v1/policies`);

        expect(sent[0].headers.get('Authorization')).toBe('Bearer guardian-token');
    });

    it('does not add the token to an external site', () => {
        send('https://external.example/data');

        expect(sent[0].headers.has('Authorization')).toBe(false);
    });

    it('does not add the token to a protocol-relative URL that looks like the API', () => {
        send('//evil.example/api/v1/x');

        expect(sent[0].headers.has('Authorization')).toBe(false);
    });

    it('does not add the token to the same host on another port', () => {
        const url = new URL(window.location.origin);
        url.port = url.port === '65000' ? '65001' : '65000';

        send(`${url.origin}/api/v1/x`);

        expect(sent[0].headers.has('Authorization')).toBe(false);
    });

    it('leaves an explicit Authorization header of an external request untouched', () => {
        send('https://external.example/data', { Authorization: 'Bearer b2c-token' });

        expect(sent[0].headers.get('Authorization')).toBe('Bearer b2c-token');
    });

    it('neither refreshes nor retries an external request that answers 401', () => {
        respond = () => throwError(() => unauthorized);

        const outcome = send('https://external.example/data', { Authorization: 'Bearer b2c-token' });

        expect(outcome.error).toBe(unauthorized);
        expect(refreshCalls).toBe(0);
        expect(sent.length).toBe(1);
        expect(sent[0].headers.get('Authorization')).toBe('Bearer b2c-token');
    });

    it('still refreshes and retries a Guardian API request that answers 401', () => {
        respond = (req) => req.headers.get('Authorization') === 'Bearer new-guardian-token'
            ? of(new HttpResponse({ status: 200 }))
            : throwError(() => unauthorized);

        const outcome = send('/api/v1/policies');

        expect(outcome.value).toBeInstanceOf(HttpResponse);
        expect(refreshCalls).toBe(1);
    });
});
