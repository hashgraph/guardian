import { DataSourceDeleteDialogComponent } from './data-source-delete-dialog.component';

describe('DataSourceDeleteDialogComponent', () => {
    function create(data: any) {
        const closed: string[] = [];
        const ref: any = { close: (value: string) => closed.push(value) };
        const component = new DataSourceDeleteDialogComponent(ref, { data } as any);
        return { component, closed };
    }

    it('reads the header, text and blocks from the dialog data', () => {
        const { component } = create({ header: 'Delete “X”?', text: 'Nothing uses it.', blocks: ['table1'] });
        expect(component.header).toBe('Delete “X”?');
        expect(component.text).toBe('Nothing uses it.');
        expect(component.blocks).toEqual(['table1']);
    });

    it('defaults to no blocks when none are given', () => {
        const { component } = create({ header: 'h' });
        expect(component.blocks).toEqual([]);
    });

    it('closes with Delete or Cancel', () => {
        const { component, closed } = create({ header: 'h' });
        component.onDelete();
        component.onCancel();
        expect(closed).toEqual(['Delete', 'Cancel']);
    });
});
