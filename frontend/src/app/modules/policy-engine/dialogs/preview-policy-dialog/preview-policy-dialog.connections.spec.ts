import { of } from 'rxjs';
import { Subject } from 'rxjs';
import { PreviewPolicyDialog } from './preview-policy-dialog.component';

describe('PreviewPolicyDialog connections', () => {
    const rows = [
        { name: 'found', dataSources: 1, blocks: 1, exists: true },
        { name: 'missing', dataSources: 1, blocks: 1, exists: false }
    ];

    function create(list: any[]) {
        const connectionsService = { list: vi.fn(() => of(list)) };
        const dialog: any = Object.create(PreviewPolicyDialog.prototype);
        Object.assign(dialog, { connectionsService, availableConnections: [], _destroy$: new Subject<void>() });
        return { dialog, connectionsService };
    }

    it('loads the connections of this instance when every name is found', () => {
        const { dialog, connectionsService } = create([{ name: 'found', baseUrl: 'https://a.example' }]);
        dialog.initConnections([rows[0]]);
        expect(connectionsService.list).toHaveBeenCalledTimes(1);
        expect(dialog.availableConnections.length).toBe(1);
    });

    it('does not load them for a policy without connections', () => {
        const { dialog, connectionsService } = create([]);
        dialog.initConnections([]);
        expect(connectionsService.list).not.toHaveBeenCalled();
    });

    it('preselects the same-name connection of a found row and leaves a missing one unbound', () => {
        const { dialog } = create([{ name: 'found', baseUrl: 'https://a.example' }]);
        dialog.initConnections(rows);
        expect(dialog.connectionChoices).toEqual({ found: 'found', missing: '' });
        expect(dialog.connectionOptions(rows[0]).map((o: any) => o.value)).toEqual(['found']);
        expect(dialog.connectionOptions(rows[1]).map((o: any) => o.value)).toEqual(['', 'found']);
    });
});
