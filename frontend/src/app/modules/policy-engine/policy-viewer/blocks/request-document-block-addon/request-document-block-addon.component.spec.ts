import { EventEmitter, ViewContainerRef } from '@angular/core';
import { FormTakeoverService } from '../../form-takeover/form-takeover.service';
import { RequestDocumentBlockAddonComponent } from './request-document-block-addon.component';

describe('RequestDocumentBlockAddonComponent reloaded under its open form', () => {
    // The block has a dozen dependencies opening the form does not touch: build it without them.
    const createBlock = () => {
        const form = {
            instance: { closed: new EventEmitter<void>() },
            setInput: vi.fn(),
            changeDetectorRef: { detectChanges: vi.fn() },
            destroy: vi.fn(),
        };
        const formTakeover = new FormTakeoverService();
        formTakeover.setHost({ createComponent: () => form } as unknown as ViewContainerRef);
        const block: any = Object.create(RequestDocumentBlockAddonComponent.prototype);
        block.formTakeover = formTakeover;
        block.dataForm = { reset: vi.fn() };
        return { block, form, formTakeover };
    };

    it('keeps the form open when a pushed update destroys the block that opened it', () => {
        const { block, form, formTakeover } = createBlock();
        block.onDialog();
        expect(formTakeover.active$.value).toBe(true);

        block.ngOnDestroy();

        expect(form.destroy).not.toHaveBeenCalled();
        expect(formTakeover.active$.value).toBe(true);
    });
});

describe('RequestDocumentBlockAddonComponent.getJson user mappings', () => {
    const create = (presetUser?: any) => {
        const block: any = Object.create(RequestDocumentBlockAddonComponent.prototype);
        block.user = { username: 'registry', hederaAccountId: '0.0.1' };
        block.presetUser = presetUser;
        block.schema = { fields: [] };
        return block;
    };
    const row = { document: { credentialSubject: [{}] } };
    const fields = [{ name: 'owner', value: 'username' }, { name: 'acc', value: 'hederaAccountId' }];

    it('fills from the user sent by the server', () => {
        const json = create({ username: 'Virtual User 1', hederaAccountId: '0.0.99' }).getJson(row, fields);
        expect(json).toEqual({ owner: 'Virtual User 1', acc: '0.0.99' });
    });

    it('falls back to the logged-in profile when the server sends no user', () => {
        const json = create().getJson(row, fields);
        expect(json).toEqual({ owner: 'registry', acc: '0.0.1' });
    });
});

describe('RequestDocumentBlockAddonComponent preset conditions', () => {
    const make = () => {
        const component: any = Object.create(RequestDocumentBlockAddonComponent.prototype);
        component.user = { username: 'alice', hederaAccountId: '0.0.7', location: 'LOCAL' };
        component.dryRun = false;
        component.preset = () => { };
        return component;
    };
    const data = (over: any = {}): any => ({
        schema: { iri: '#S', document: { $id: '#S', type: 'object', properties: {} } },
        presetSchema: '#P',
        presetFields: [],
        presetConditions: [{ source: 'q.flag', target: 'rows.fy', value: 'true' }],
        ...over
    });
    const row = (subject: any) => ({ document: { credentialSubject: [subject] } });

    it('takes the conditions and the source from the preset row, and drops the source without a row', () => {
        const component = make();
        component.setData(data({ data: row({ q: { flag: true } }) }));
        expect(component.presetConditions).toHaveLength(1);
        expect(component.presetSource).toEqual({ q: { flag: true } });
        component.setData(data({ data: null }));
        expect(component.presetSource).toBeNull();
    });

    it('presets by the preset schema alone, with no Preset toggle', () => {
        const component = make();
        const readonlyMapping = [{ name: 'a', value: 'a', readonly: true }];
        component.setData(data({ presetFields: readonlyMapping, data: row({ a: 1 }) }));
        expect(component.needPreset).toBe(true);
        expect(component.presetReadonlyFields).toHaveLength(1);
        component.setData(data({ presetSchema: undefined, presetFields: readonlyMapping, data: row({ a: 1 }) }));
        expect(component.needPreset).toBe(false);
        expect(component.presetConditions).toBeNull();
    });
});
