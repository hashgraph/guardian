import assert from 'node:assert/strict';
import { validateExternalDataSources } from '../../../dist/policy-engine/block-validators/external-data-validation.js';

const ds = (connection = 'verra') => ({
    id: 'ds1', name: 'Projects', schemaVersion: 1, connection, method: 'GET', path: '/projects',
    parameters: [], response: { format: 'json', itemsPath: 'items' }, fields: []
});
const config = (sources) => ({ blockType: 'interfaceContainerBlock', externalDataSources: sources, children: [] });

describe('validateExternalDataSources', () => {
    it('warns, and does not fail, when the connection does not exist', async () => {
        const r = await validateExternalDataSources(config([ds()]), async () => new Set());
        assert.deepEqual(r.errors, []);
        assert.equal(r.warnings.length, 1);
        assert.match(r.warnings[0], /"verra"/);
    });

    it('is silent when the connection exists', async () => {
        const r = await validateExternalDataSources(config([ds()]), async () => new Set(['verra']));
        assert.deepEqual(r, { errors: [], warnings: [] });
    });

    it('does not look anything up for a policy without data sources', async () => {
        let asked = false;
        const r = await validateExternalDataSources(config([]), async () => { asked = true; return new Set(); });
        assert.deepEqual(r, { errors: [], warnings: [] });
        assert.equal(asked, false);
    });

    it('reports an invalid data source as an error', async () => {
        const r = await validateExternalDataSources(config([{ ...ds(), method: 'POST' }]), async () => new Set(['verra']));
        assert.equal(r.errors.length, 1);
    });
});
