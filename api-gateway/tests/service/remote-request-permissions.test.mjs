import assert from 'node:assert/strict';
import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { LocationType, Permissions } from '@guardian/interfaces';
import { RolesAndLocationGuard } from '../../dist/auth/roles-guard.js';
import { ExternalPoliciesApi } from '../../dist/api/service/external-policy.js';

describe('Personal remote policy requests', () => {
    const guard = new RolesAndLocationGuard(new Reflector());

    function allowed(method, permission, location = LocationType.LOCAL) {
        const user = { permissions: [permission], location };
        return guard.canActivate({
            switchToHttp: () => ({ getRequest: () => ({ user }) }),
            getHandler: () => ExternalPoliciesApi.prototype[method]
        });
    }

    it('keeps requests, counts and documents available to readers', () => {
        for (const method of ['getRemoteRequests', 'getRemoteRequestsCount', 'getRequestDocument']) {
            assert.equal(allowed(method, Permissions.POLICIES_POLICY_READ), true);
        }
    });

    for (const method of ['approveRemoteRequest', 'rejectRemoteRequest']) {
        it(`restricts ${method} to local users with execute or manage permission`, () => {
            assert.equal(allowed(method, Permissions.POLICIES_POLICY_READ), false);
            assert.equal(allowed(method, Permissions.POLICIES_POLICY_EXECUTE), true);
            assert.equal(allowed(method, Permissions.POLICIES_POLICY_MANAGE), true);
            assert.equal(allowed(method, Permissions.POLICIES_POLICY_MANAGE, LocationType.REMOTE), false);
        });
    }
});
