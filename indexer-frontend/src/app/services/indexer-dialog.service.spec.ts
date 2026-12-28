import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogService, DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { IndexerDialogService } from './indexer-dialog.service';

@Component({ selector: 'dialog-content', template: '<p>Content</p>' })
class DialogContent { }

describe('IndexerDialogService', () => {
    let app: ApplicationRef;
    let dialogs: DialogService;
    let ref: DynamicDialogRef | null;
    let results: unknown[];

    const dialog = () => document.querySelector<HTMLElement>('.p-dialog');

    const open = async (config: DynamicDialogConfig) => {
        ref = dialogs.open(DialogContent, config);
        ref!.onClose.subscribe((result) => results.push(result));
        app.tick();
        await vi.waitFor(() => expect(dialog()!.style.zIndex).not.toBe(''));
    };

    const expectClosed = () => vi.waitFor(() => {
        app.tick();
        expect(dialog()).toBeNull();
    });

    const pressOutside = () => {
        dialog()!.parentElement!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        app.tick();
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [{ provide: DialogService, useClass: IndexerDialogService }]
        });
        app = TestBed.inject(ApplicationRef);
        dialogs = TestBed.inject(DialogService);
        ref = null;
        results = [];
    });

    afterEach(() => {
        ref?.destroy();
        document.querySelector('p-dynamicdialog')?.remove();
    });

    it('opens a dialog that can be closed but not moved or resized', () => {
        const libraryOpen = vi.spyOn(DialogService.prototype, 'open').mockReturnValue(null);

        dialogs.open(DialogContent, { header: 'Title' });

        expect(libraryOpen).toHaveBeenCalledExactlyOnceWith(DialogContent, {
            closable: true,
            draggable: false,
            resizable: false,
            header: 'Title'
        });
    });

    it('keeps the settings of the caller', () => {
        const libraryOpen = vi.spyOn(DialogService.prototype, 'open').mockReturnValue(null);

        dialogs.open(DialogContent, { closable: false, draggable: true, resizable: true });

        expect(libraryOpen).toHaveBeenCalledExactlyOnceWith(DialogContent, {
            closable: false,
            draggable: true,
            resizable: true
        });
    });

    it('closes with the cross in the header', async () => {
        await open({ header: 'Title' });
        expect(dialog()!.querySelector('.p-dialog-title')!.textContent).toBe('Title');
        expect(dialog()!.querySelector('dialog-content')!.textContent).toBe('Content');

        dialog()!.querySelector<HTMLElement>('.p-dialog-header button')!.click();

        await expectClosed();
        expect(results).toEqual([undefined]);
    });

    it('closes with the Escape key also without the header', async () => {
        await open({ showHeader: false });
        expect(dialog()!.querySelector('.p-dialog-header')).toBeNull();

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

        await expectClosed();
        expect(results).toEqual([undefined]);
    });

    it('stays open after a click next to it', async () => {
        await open({ showHeader: false });

        pressOutside();

        expect(results).toEqual([]);
        expect(dialog()).not.toBeNull();
    });

    it('closes after a click next to it when the caller allows it', async () => {
        await open({ showHeader: false, dismissableMask: true });

        pressOutside();

        await expectClosed();
        expect(results).toEqual([undefined]);
    });

    it('stays in its place and keeps its size', async () => {
        await open({ header: 'Title' });
        const before = dialog()!.getBoundingClientRect();

        dialog()!.querySelector('.p-dialog-header')!
            .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 10, clientY: 10 }));
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 60, clientY: 60 }));
        window.dispatchEvent(new MouseEvent('mouseup'));

        expect(dialog()!.style.left).toBe('');
        expect(dialog()!.getBoundingClientRect().width).toBe(before.width);
        expect(dialog()!.querySelector('.p-resizable-handle')).toBeNull();
    });

    it('gives the result of the dialog to its opener', async () => {
        await open({ showHeader: false });

        ref!.close('saved');

        await expectClosed();
        expect(results).toEqual(['saved']);
    });
});
