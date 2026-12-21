import { ExternalConnectionDeleteDialogComponent } from './external-connection-delete-dialog.component';

describe('ExternalConnectionDeleteDialogComponent', () => {
    function create(connection: any) {
        const closed: any[] = [];
        const ref: any = { close: (v: any) => closed.push(v) };
        const component = new ExternalConnectionDeleteDialogComponent(ref, { data: { connection } } as any);
        return { component, closed };
    }
    const used = [{ id: 'p1', name: 'Published', status: 'PUBLISH' }, { id: 'p2', name: 'Draft', status: 'DRAFT' }];

    it('deletes straight away when nothing uses the connection', () => {
        const { component, closed } = create({ name: 'verra', usedBy: [] });
        expect(component.canDelete).toBe(true);
        component.onDelete();
        expect(closed).toEqual(['Delete']);
    });

    it('enables Delete only after the exact name is typed when policies use it', () => {
        const { component, closed } = create({ name: 'verra', usedBy: used });
        expect(component.canDelete).toBe(false);
        component.onDelete();
        expect(closed).toEqual([]);
        component.typed = 'verr';
        expect(component.canDelete).toBe(false);
        component.typed = 'verra';
        expect(component.canDelete).toBe(true);
        component.onDelete();
        expect(closed).toEqual(['Delete']);
    });

    it('labels the policy states and closes with nothing on cancel', () => {
        const { component, closed } = create({ name: 'verra', usedBy: used });
        expect(component.statusLabel(used[0])).toBe('published');
        expect(component.statusLabel(used[1])).toBe('draft');
        component.onClose();
        expect(closed).toEqual([null]);
    });
});
