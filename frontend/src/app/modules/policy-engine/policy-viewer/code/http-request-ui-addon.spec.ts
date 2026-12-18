import { of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { HttpRequestUIAddonCode } from './http-request-ui-addon';

// The add-on calls a site the policy author chose. The Guardian token must never be sent there; the
// only Authorization it may carry is the one the remote (B2C) sign-in produced.
describe('HttpRequestUIAddonCode headers', () => {
    let sentHeaders: any;
    let remoteToken: ReturnType<typeof vi.fn>;
    const popupSetting = environment.requireAuthorizationPopup;

    function createAddon(config: any): HttpRequestUIAddonCode {
        const policyEngine: any = {
            customRequest: (_type: string, _url: string, _body: any, headers: any) => {
                sentHeaders = headers;
                return of({});
            }
        };
        const msal: any = { getRemoteAuthToken: remoteToken };
        const toast: any = { success: vi.fn() };
        return new HttpRequestUIAddonCode({ url: 'https://external.example/x', method: 'get', ...config }, policyEngine, msal, toast);
    }

    const run = (addon: HttpRequestUIAddonCode) => addon.run({ document: {}, params: {}, history: [] });

    beforeEach(() => {
        sentHeaders = 'unset';
        remoteToken = vi.fn().mockResolvedValue('remote-token');
        localStorage.setItem('accessToken', 'guardian-token');
        environment.requireAuthorizationPopup = true;
    });

    afterEach(() => {
        localStorage.removeItem('accessToken');
        environment.requireAuthorizationPopup = popupSetting;
    });

    it('sends no Authorization header when authentication is off', async () => {
        await run(createAddon({ authentication: '' }));

        expect(sentHeaders).toBeNull();
    });

    it('sends the remote token when the remote sign-in is configured', async () => {
        await run(createAddon({
            authentication: 'bearerToken',
            authenticationURL: 'https://login.example/tenant',
            authenticationClientId: 'client',
            authenticationScopes: 'scope.read'
        }));

        expect(sentHeaders.Authorization).toBe('Bearer remote-token');
    });

    it('does not fall back to the Guardian token when no remote sign-in is configured', async () => {
        await run(createAddon({ authentication: 'bearerToken' }));

        expect(JSON.stringify(sentHeaders)).not.toContain('guardian-token');
        expect(sentHeaders?.Authorization).toBeUndefined();
    });

    it('does not fall back to the Guardian token when the authorization popup is disabled', async () => {
        environment.requireAuthorizationPopup = false;

        await run(createAddon({
            authentication: 'bearerToken',
            authenticationURL: 'https://login.example/tenant',
            authenticationClientId: 'client',
            authenticationScopes: 'scope.read'
        }));

        expect(JSON.stringify(sentHeaders)).not.toContain('guardian-token');
    });

    it('keeps the headers configured on the add-on', async () => {
        await run(createAddon({ authentication: 'bearerToken', headers: [{ name: 'X-Key', value: 'k' }] }));

        expect(sentHeaders['X-Key']).toBe('k');
        expect(sentHeaders.Authorization).toBeUndefined();
    });
});
