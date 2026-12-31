import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { FormTakeoverService } from '../form-takeover/form-takeover.service';
import { PolicyViewerComponent } from './policy-viewer.component';

describe('Remote actions in the policy viewer', () => {
    it('links pending actions to In progress and keeps signing requests on the approval tab', () => {
        const none = {} as any;
        const navigate = vi.fn();
        const counts = { actionsCount: 1, requestsCount: 0, delayCount: 0 };
        const service = { getActionRequestsCount: () => of({ body: counts }) };
        TestBed.configureTestingModule({ providers: [{ provide: FormTakeoverService, useValue: none }] });
        const viewer = TestBed.runInInjectionContext(() => new PolicyViewerComponent(
            none, none, none, none, none, service as any, none, { navigate } as any, none, none, none, none
        ));
        viewer.policyId = 'test-policy';
        viewer['updateRemotePolicyRequests']();
        viewer.onPolicyRequests();
        expect(navigate).toHaveBeenCalledWith(['/policy-requests'], {
            queryParams: { policyId: 'test-policy', tab: 'progress' }
        });

        counts.requestsCount = 1;
        viewer['updateRemotePolicyRequests']();
        viewer.onPolicyRequests();
        expect(navigate).toHaveBeenLastCalledWith(['/policy-requests'], {
            queryParams: { policyId: 'test-policy' }
        });

        Object.assign(counts, { actionsCount: 0, requestsCount: 0, delayCount: 1 });
        viewer['updateRemotePolicyRequests']();
        expect(viewer.newActionsExist).toBe(false);
    });
});
