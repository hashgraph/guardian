import { LocationType, Permissions, PolicyActionStatus, PolicyActionType } from '@guardian/interfaces';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { PolicyRequestsComponent } from './requests.component';

describe('Personal remote policy requests', () => {
    it.each([
        [LocationType.LOCAL, Permissions.POLICIES_POLICY_READ, false],
        [LocationType.LOCAL, Permissions.POLICIES_POLICY_EXECUTE, true],
        [LocationType.LOCAL, Permissions.POLICIES_POLICY_MANAGE, true],
        [LocationType.REMOTE, Permissions.POLICIES_POLICY_MANAGE, false]
    ] as const)('checks %s and %s for individual and bulk decisions', (location, permission, canDecide) => {
        const row = { loaded: true, type: PolicyActionType.REQUEST, status: PolicyActionStatus.NEW };
        const component = new PolicyRequestsComponent(
            { getProfile: () => of({ confirmed: true, location, permissions: [permission] }) } as any,
            {
                getActionRequestsCount: () => of({}),
                getActionRequests: () => of({}),
                parsePage: () => ({ page: [row], count: 1 })
            } as any,
            { all: () => of([]) } as any,
            null!, null!, null!,
            { queryParams: of({}) } as any,
            { requestSubscribe: () => undefined } as any,
            null!
        );
        component.ngOnInit();
        expect(component.page).toEqual([row]);
        expect(component.canDecide(row)).toBe(canDecide);
        component.onSelectAll(true);
        expect(component.selectedRows).toHaveLength(canDecide ? 1 : 0);
        component.ngOnDestroy();
    });
});
