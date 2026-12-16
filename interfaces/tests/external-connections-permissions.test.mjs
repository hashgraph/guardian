import assert from 'node:assert/strict';
import { Permissions, SRDefaultPermission, PermissionEntities, PermissionCategories, PermissionsArray } from '../dist/type/permissions.type.js';
import { UserPermissions } from '../dist/helpers/permissions-helper.js';
import { BlockType } from '../dist/type/block.type.js';

const names = ['READ', 'CREATE', 'UPDATE', 'DELETE'].map(a => `SETTINGS_CONNECTIONS_${a}`);

describe('external connections permissions', () => {
    it('are defined in the Permissions enum', () => {
        for (const n of names) {
            assert.equal(Permissions[n], n);
        }
    });
    it('are granted to every Standard Registry by default', () => {
        for (const n of names) {
            assert.ok(SRDefaultPermission.includes(Permissions[n]), n);
        }
    });
    it('are listed under Settings > Connections', () => {
        for (const n of names) {
            const def = PermissionsArray.find(p => p.name === n);
            assert.ok(def, n);
            assert.equal(def.category, PermissionCategories.SETTINGS);
            assert.equal(def.entity, PermissionEntities.CONNECTIONS);
        }
    });
    it('can be granted to any role, and writing needs reading', () => {
        for (const n of names) {
            const def = PermissionsArray.find(p => p.name === n);
            assert.equal(def.disabled, false, n);
            if (n !== 'SETTINGS_CONNECTIONS_READ') {
                assert.deepEqual(def.dependOn, [Permissions.SETTINGS_CONNECTIONS_READ], n);
            }
        }
    });
    it('are readable from UserPermissions', () => {
        const user = new UserPermissions({ role: 'STANDARD_REGISTRY', permissions: [Permissions.SETTINGS_CONNECTIONS_READ] });
        assert.equal(user.SETTINGS_CONNECTIONS_READ, true);
        assert.equal(user.SETTINGS_CONNECTIONS_CREATE, false);
        assert.equal(user.SETTINGS_CONNECTIONS_UPDATE, false);
        assert.equal(user.SETTINGS_CONNECTIONS_DELETE, false);
    });
    it('block types for the external blocks exist', () => {
        assert.equal(BlockType.ExternalTableBlock, 'externalTableBlock');
        assert.equal(BlockType.ExternalLookupAddon, 'externalLookupAddon');
    });
});
