import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthInterceptor } from './auth.service';
import { PolicyEngineService } from './policy-engine.service';

// sendData posts a policy-defined payload to a policy-defined URL. The Guardian token goes along
// only when that URL is the Guardian API itself.
describe('PolicyEngineService.sendData', () => {
    let service: PolicyEngineService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        localStorage.setItem('accessToken', 'guardian-token');
        TestBed.configureTestingModule({
            providers: [
                PolicyEngineService,
                provideHttpClient(withInterceptorsFromDi()),
                provideHttpClientTesting(),
                { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
            ],
        });
        service = TestBed.inject(PolicyEngineService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
        localStorage.removeItem('accessToken');
    });

    it('does not send the Guardian token to an external URL', () => {
        service.sendData('https://external.example/hook', { a: 1 }).subscribe();

        const req = httpMock.expectOne('https://external.example/hook');
        expect(req.request.headers.has('Authorization')).toBe(false);
        expect(req.request.body).toEqual({ a: 1 });
        req.flush({});
    });

    it('sends the Guardian token to a Guardian API URL', () => {
        service.sendData('/api/v1/some/endpoint', { a: 1 }).subscribe();

        const req = httpMock.expectOne('/api/v1/some/endpoint');
        expect(req.request.headers.get('Authorization')).toBe('Bearer guardian-token');
        req.flush({});
    });
});
