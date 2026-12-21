import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { IExternalConnection } from '@guardian/interfaces';
import { API_BASE_URL } from './api';
import { SILENT_HTTP_ERRORS } from '../constants';

/**
 * External connections (instance level). The key is write-only: it is sent on create and replace, never read back.
 */
@Injectable()
export class ExternalConnectionsService {
    private readonly url: string = `${API_BASE_URL}/settings/connections`;

    /**
     * The page shows every error in its own line, so the global error toast is off
     */
    private readonly options = { context: new HttpContext().set(SILENT_HTTP_ERRORS, true) };

    constructor(private http: HttpClient) {
    }

    public list(): Observable<IExternalConnection[]> {
        return this.http.get<IExternalConnection[]>(this.url, this.options);
    }

    public create(connection: any, key?: string): Observable<IExternalConnection> {
        return this.http.post<IExternalConnection>(this.url, { ...connection, key }, this.options);
    }

    public update(name: string, connection: any, key?: string): Observable<IExternalConnection> {
        return this.http.put<IExternalConnection>(`${this.url}/${encodeURIComponent(name)}`, { ...connection, key }, this.options);
    }

    public delete(name: string): Observable<{ usedBy: any[] }> {
        return this.http.delete<{ usedBy: any[] }>(`${this.url}/${encodeURIComponent(name)}`, this.options);
    }

    public test(name: string, path: string): Observable<{ ok: boolean, status: number | null, latencyMs: number, error?: string }> {
        return this.http.post<any>(`${this.url}/${encodeURIComponent(name)}/test`, { path }, this.options);
    }
}
