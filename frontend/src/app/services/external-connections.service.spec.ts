import { HttpContext } from '@angular/common/http';
import { of } from 'rxjs';
import { ExternalConnectionsService } from './external-connections.service';
import { SILENT_HTTP_ERRORS } from '../constants';

describe('ExternalConnectionsService', () => {
    const silent = (options: any): boolean =>
        options?.context instanceof HttpContext && options.context.get(SILENT_HTTP_ERRORS) === true;

    it('turns the global error toast off for every call, because the page shows the error itself', () => {
        const http: any = {
            get: vi.fn(() => of([])),
            post: vi.fn(() => of({})),
            put: vi.fn(() => of({})),
            delete: vi.fn(() => of({})),
        };
        const service = new ExternalConnectionsService(http);
        service.list();
        service.create({ name: 'a' }, 'K');
        service.update('a', { title: 'A' }, 'K');
        service.delete('a');
        service.test('a', '/x');
        for (const call of [http.get, http.post, http.put, http.delete]) {
            for (const args of call.mock.calls) {
                expect(silent(args[args.length - 1])).toBe(true);
            }
        }
        expect(http.get).toHaveBeenCalledTimes(1);
        expect(http.post).toHaveBeenCalledTimes(2);
    });
});
