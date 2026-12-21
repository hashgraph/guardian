import { TestBed } from '@angular/core/testing';
import { NEVER, Subscription } from 'rxjs';
import { PolicyViewerComponent } from './policy-viewer.component';
import { FormTakeoverService } from '../form-takeover/form-takeover.service';

// The "Role" chip of a published policy showed the roles read at page load and kept them after
// the user chose a role: it must follow the `update-user-info` event.
describe('PolicyViewerComponent role from update-user-info', () => {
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
        component.policyId = 'policy-1';
        component.userRole = 'No role';
        component.ngOnInit();
    });

    afterEach(() => component.ngOnDestroy());

    it('takes the role from the update-user-info event', () => {
        userInfoHandler({ policyId: 'policy-1', userRole: 'Requester', userGroup: { uuid: 'g-1' }, userGroups: [] });

        expect(component.userRole).toBe('Requester');
    });

    it('ignores the event of another policy', () => {
        userInfoHandler({ policyId: 'policy-2', userRole: 'Requester', userGroup: { uuid: 'g-1' }, userGroups: [] });

        expect(component.userRole).toBe('No role');
    });
});
