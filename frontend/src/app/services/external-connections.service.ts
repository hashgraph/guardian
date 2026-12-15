import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { IExternalConnection } from '@guardian/interfaces';
import { API_BASE_URL } from './api';

/**
 * External connections (instance level). The key is write-only: it is sent on create and replace, never read back.
 */
@Injectable()
export class ExternalConnectionsService {
    private readonly url: string = `${API_BASE_URL}/settings/connections`;

    constructor(private http: HttpClient) {
    }

    public list(): Observable<IExternalConnection[]> {
        return this.http.get<IExternalConnection[]>(this.url);
    }

    public create(connection: any, key?: string): Observable<IExternalConnection> {
        return this.http.post<IExternalConnection>(this.url, { ...connection, key });
    }

    public update(name: string, connection: any, key?: string): Observable<IExternalConnection> {
        return this.http.put<IExternalConnection>(`${this.url}/${encodeURIComponent(name)}`, { ...connection, key });
    }

    public delete(name: string): Observable<{ usedBy: any[] }> {
        return this.http.delete<{ usedBy: any[] }>(`${this.url}/${encodeURIComponent(name)}`);
    }

    public test(name: string, path: string): Observable<{ ok: boolean, status: number | null, latencyMs: number, error?: string }> {
        return this.http.post<any>(`${this.url}/${encodeURIComponent(name)}/test`, { path });
    }
}
