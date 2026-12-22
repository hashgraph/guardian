import { PolicyEngineService } from 'src/app/services/policy-engine.service';
import { DynamicMsalAuthService } from '../../services/dynamic-msal-auth.service';
import { ToastService } from 'src/app/services/toast.service';
import { environment } from 'src/environments/environment';

export class HttpRequestUIAddonCode {
    private readonly url: string;
    private readonly type: string;
    private readonly headers: any;
    private readonly authentication: any;
    private readonly authenticationURL: any;
    private readonly authenticationClientId: any;
    private readonly authenticationScopes: any;
    private readonly policyEngineService: PolicyEngineService;
    private readonly dynamicMsalAuthService: DynamicMsalAuthService;
    private readonly toastService: ToastService;
    private readonly mockId: string | null;
    constructor(
        config: any,
        policyEngineService: PolicyEngineService,
        dynamicMsalAuthService: DynamicMsalAuthService,
        toastService: ToastService
    ) {
        this.url = config.url;
        this.type = config.method;
        this.headers = config.headers;
        this.authentication = config.authentication;
        this.authenticationClientId = config.authenticationClientId;
        this.authenticationURL = config.authenticationURL;
        this.authenticationScopes = config.authenticationScopes;
        this.policyEngineService = policyEngineService;
        this.dynamicMsalAuthService = dynamicMsalAuthService;
        this.toastService = toastService;
        this.mockId = config.mockId;
    }

    public async run(
        data: {
            document: any,
            params: any,
            history: any[]
        }
    ) {
        const url = this.createUrl({ ...data.document, ...data.params });
        const headers = await this.createHeaders();
        if (this.mockId) {
            return this.mockRequest(this.mockId, this.type, url, data, headers);
        } else {
            return this.customRequest(this.type, url, data, headers);
        }
    }

    private customRequest(type: string, url: string, data: any, headers: any): Promise<any> {
        return new Promise<any>((resolve, reject) => {
            this.policyEngineService
                .customRequest(type, url, data.document, headers)
                .subscribe((response: any) => {
                    data.document = response;
                    this.toastService.success('Document was submitted successfully.', '');
                    resolve(data);
                }, (e) => {
                    reject(e);
                });
        });
    }

    private mockRequest(mockId: string, type: string, url: string, data: any, headers: any): Promise<any> {
        return new Promise<any>((resolve, reject) => {
            this.policyEngineService
                .mockApiRequest(mockId, {
                    type,
                    url,
                    body: data.document,
                    headers
                })
                .subscribe((response: any) => {
                    data.document = response;
                    this.toastService.success('Document was submitted successfully.', '');
                    resolve(data);
                }, (e) => {
                    reject(e);
                });
        });
    }

    private createUrl(data: any): string {
        let url = `${this.url}`;
        if (data) {
            for (const key of Object.keys(data)) {
                const value = String(data[key]);
                url = this.replaceAll(url, '${' + key + '}', value);
            }
        }
        return url;
    }

    private escapeRegExp(find: string) {
        return find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    private replaceAll(str: string, find: string, replace: string) {
        return str.replace(new RegExp(this.escapeRegExp(find), 'g'), replace);
    }

    private async createHeaders() {
        let headers: any = null;
        if (this.authentication) {
            if (!headers) {
                headers = {};
            }
            // The add-on calls a site the policy author chose: only the remote token goes there,
            // never the Guardian one.
            if (
                environment.requireAuthorizationPopup &&
                this.authenticationURL &&
                this.authenticationClientId
            ) {
                headers.Authorization = `Bearer ${await this.getRemoteAuthToken()}`;
            }
        }
        if (Array.isArray(this.headers) && this.headers.length) {
            if (!headers) {
                headers = {};
            }
            for (const item of this.headers) {
                headers[item.name] = item.value
            }
        }
        return headers;
    }

    private async getRemoteAuthToken(): Promise<string> {
        const config: any = {
            clientId: this.authenticationClientId,
            authority: this.authenticationURL,
            knownAuthorities: [new URL(this.authenticationURL).hostname],
            scopes: this.authenticationScopes.split(','),
        };

        const token = await this.dynamicMsalAuthService.getRemoteAuthToken(config);
        return token;
    }
}
