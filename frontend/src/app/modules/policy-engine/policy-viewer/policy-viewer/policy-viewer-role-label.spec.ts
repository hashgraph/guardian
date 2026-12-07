import { TestBed } from '@angular/core/testing';
import { NEVER, Subscription } from 'rxjs';
import { PolicyViewerComponent } from './policy-viewer.component';
import { FormTakeoverService } from '../form-takeover/form-takeover.service';

// The "Role" chip of a published policy showed the roles read at page load and kept them after
// the user chose a role: it must follow the `update-user-info` event.
describe('PolicyViewerComponent role label', () => {
    let userInfoHandler: (message: any) => void;
    let component: PolicyViewerComponent;

    beforeEach(() => {
        const none = {} as any;
        const wsService = new Proxy({} as any, {
            get: (_target, name) => name === 'subscribeUserInfo'
                ? (handler: any) => { userInfoHandler = handler; return new Subscription(); }
                : () => new Subscription()
        });
        const route = {
            queryParams: { subscribe: () => new Subscription() },
            snapshot: { params: {} }
        };
        const progress = { navigationInvalidated$: NEVER, setRole: () => undefined, clearPolicy: () => undefined };
        const takeover = { close: () => undefined, setHost: () => undefined };
        TestBed.configureTestingModule({ providers: [{ provide: FormTakeoverService, useValue: takeover }] });
        component = TestBed.runInInjectionContext(() => new PolicyViewerComponent(
            none, wsService, route as any, none, progress as any, none, none, none, none, none, none, none
        ));
        component.policyInfo = { userRoles: ['No role'] } as any;
        component.ngOnInit();
    });

    afterEach(() => component.ngOnDestroy());

    it('shows the roles read at page load before any event arrives', () => {
        expect(component.roleLabel).toBe('No role');
    });

    it('shows the role from the update-user-info event', () => {
        userInfoHandler({ userRole: 'Requester', userGroup: { uuid: 'g-1' }, userGroups: [] });

        expect(component.roleLabel).toBe('Requester');
    });
});
