import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SILENT_HTTP_ERRORS } from '../constants';
import { SchemaService } from './schema.service';
import { AuthService } from './auth.service';
import { API_BASE_URL } from './api';
import { HandleErrorsService } from './handle-errors.service';
import { MessageTranslationService } from './message-translation-service/message-translation-service';
import { ToastService } from './toast.service';

const SINGLE_URL = `${API_BASE_URL}/schema`;

describe('SchemaService single-schema resolution', () => {
    let service: SchemaService;
    let httpMock: HttpTestingController;
    let toast: { warn: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

    beforeEach(() => {
        toast = { warn: vi.fn(), error: vi.fn() };
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [
                SchemaService,
                { provide: AuthService, useValue: {} },
                { provide: ToastService, useValue: toast },
                { provide: Router, useValue: {} },
                {
                    provide: MessageTranslationService,
                    useValue: { translateMessage: (text: string) => ({ text, wasTranslated: false }) }
                },
                { provide: HTTP_INTERCEPTORS, useClass: HandleErrorsService, multi: true },
            ],
        });
        service = TestBed.inject(SchemaService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('posts the validation input and shows warnings before passing on the result', () => {
        const request = { policyId: 'policy' };
        const warnings = [{ message: 'A child field is now optional.' }];
        const complete = vi.fn(() => expect(toast.warn).toHaveBeenCalledOnce());
        service.checkReferences(request, 'Dry Run policy').subscribe(complete);

        const check = httpMock.expectOne(`${API_BASE_URL}/schemas/validate-references`);
        expect(check.request.method).toBe('POST');
        expect(check.request.body).toEqual(request);
        check.flush({ warnings });

        expect(complete).toHaveBeenCalledWith({ warnings });
    });

    it('shows one blocking error and keeps it on the error channel', async () => {
        const next = vi.fn();
        const error = vi.fn();
        const message = 'A required field is missing at child → area.';
        service.checkReferences({ toolId: 'tool' }, 'Publish tool').subscribe({ next, error });

        const check = httpMock.expectOne(`${API_BASE_URL}/schemas/validate-references`);
        expect(check.request.context.get(SILENT_HTTP_ERRORS)).toBe(true);
        check.flush({ message, statusCode: 422 }, { status: 422, statusText: 'Unprocessable Entity' });
        await Promise.resolve();

        expect(toast.error).toHaveBeenCalledOnce();
        expect(toast.error).toHaveBeenCalledWith(message, 'Publish tool', { sticky: true });
        expect(next).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledOnce();
    });

    it('includes warnings and errors from a blocking response in one notification', () => {
        service.checkReferences({ schemaId: 'child' }, 'Validate schema').subscribe({ error: () => {} });
        const check = httpMock.expectOne(`${API_BASE_URL}/schemas/validate-references`);
        check.flush({
            message: 'Missing target',
            findings: [{ level: 'error', message: 'Missing target' }, { level: 'warning', message: 'Missing predicate' }]
        }, { status: 422, statusText: 'Unprocessable Entity' });

        expect(toast.error).toHaveBeenCalledOnce();
        expect(toast.error).toHaveBeenCalledWith('Error: Missing target\nWarning: Missing predicate', 'Validate schema', { sticky: true });
    });

    it('leaves the level out when a blocking response holds only errors', () => {
        service.checkReferences({ schemaId: 'child' }, 'Validate schema').subscribe({ error: () => {} });
        const check = httpMock.expectOne(`${API_BASE_URL}/schemas/validate-references`);
        check.flush({
            message: 'Missing target',
            findings: [{ level: 'error', message: 'Missing target' }, { level: 'error', message: 'Missing copy target' }]
        }, { status: 422, statusText: 'Unprocessable Entity' });

        expect(toast.error).toHaveBeenCalledWith('Missing target\nMissing copy target', 'Validate schema', { sticky: true });
    });

    it('lets the policy panel handle validation errors without a global toast', async () => {
        const error = vi.fn();
        service.validateReferences({ policyId: 'policy' }).subscribe({ error });

        const check = httpMock.expectOne(`${API_BASE_URL}/schemas/validate-references`);
        expect(check.request.context.get(SILENT_HTTP_ERRORS)).toBe(true);
        check.flush({ message: 'A required child field is missing.', findings: [] },
            { status: 422, statusText: 'Unprocessable Entity' });
        await Promise.resolve();

        expect(toast.error).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledOnce();
    });

    it('getSchemaById GETs /schema/:id', () => {
        service.getSchemaById('s1').subscribe();
        const req = httpMock.expectOne(`${SINGLE_URL}/s1`);
        expect(req.request.method).toBe('GET');
        req.flush({ id: 's1' });
    });

    it('resolveSchemaById de-duplicates concurrent subscribers into a single request', () => {
        const results: any[] = [];
        service.resolveSchemaById('s1').subscribe((v) => results.push(v));
        service.resolveSchemaById('s1').subscribe((v) => results.push(v));
        const req = httpMock.expectOne(`${SINGLE_URL}/s1`);
        req.flush({ id: 's1', document: { x: 1 } });
        expect(results.length).toBe(2);
        expect(results[0]).toEqual(results[1]);
    });

    it('serves a cached result without a second request', () => {
        service.resolveSchemaById('s1').subscribe();
        httpMock.expectOne(`${SINGLE_URL}/s1`).flush({ id: 's1' });
        let got: any;
        service.resolveSchemaById('s1').subscribe((v) => (got = v));
        httpMock.expectNone(`${SINGLE_URL}/s1`);
        expect(got).toEqual({ id: 's1' } as any);
    });

    it('evicts a failed fetch so a later call retries', () => {
        let err: any;
        service.resolveSchemaById('s1').subscribe({ error: (e) => (err = e) });
        httpMock.expectOne(`${SINGLE_URL}/s1`).flush('boom', { status: 500, statusText: 'Server Error' });
        expect(err).toBeTruthy();
        service.resolveSchemaById('s1').subscribe();
        const retry = httpMock.expectOne(`${SINGLE_URL}/s1`);
        expect(retry.request.method).toBe('GET');
        retry.flush({ id: 's1' });
    });
});
