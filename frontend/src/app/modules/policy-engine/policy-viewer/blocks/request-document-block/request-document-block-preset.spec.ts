import { describe, expect, it } from 'vitest';
import { RequestDocumentBlockComponent } from './request-document-block.component';

const field = (name: string, over: any = {}) => ({ name, isRef: false, isArray: false, fields: null, ...over });

// Builds the component without Angular: getJson only reads `user` and `schema`
function create() {
    const component: any = Object.create(RequestDocumentBlockComponent.prototype);
    component.user = { username: 'alice', hederaAccountId: '0.0.7' };
    component.schema = {
        fields: [
            field('title'),
            field('applicant', { isRef: true, fields: [field('name'), field('account')] }),
            field('locs', { isRef: true, isArray: true, fields: [field('name')] })
        ]
    };
    return component;
}
const row = (subject: any) => ({ document: { credentialSubject: [subject] } });

describe('RequestDocumentBlockComponent.getJson', () => {
    it('keeps plain mappings as they were', () => {
        const json = create().getJson(row({ a: 'x' }), [
            { name: 'title', value: 'a' },
            { name: 'owner', value: 'username' },
            { name: 'acc', value: 'hederaAccountId' }
        ]);
        expect(json).toEqual({ title: 'x', owner: 'alice', acc: '0.0.7' });
    });

    it('fills nested array targets from the preset document', () => {
        const json = create().getJson(row({ places: [{ t: 'A' }, { t: 'B' }] }), [
            { name: 'locs.name', value: 'places.t', nameLevel: 1, valueLevel: 1 }
        ]);
        expect(json).toEqual({ locs: [{ name: 'A' }, { name: 'B' }] });
    });

    it('does not fill an incompatible mapping', () => {
        const json = create().getJson(row({ places: [{ t: 'A' }] }), [
            { name: 'applicant.name', value: 'places.t', nameLevel: 0, valueLevel: 1 }
        ]);
        expect(json).toEqual({});
    });

    it('fills user mappings from the user sent by the server, not the logged-in profile', () => {
        const component = create();
        component.presetUser = { username: 'Virtual User 1', hederaAccountId: '0.0.99' };
        const json = component.getJson(row({}), [
            { name: 'owner', value: 'username' },
            { name: 'acc', value: 'hederaAccountId' }
        ]);
        expect(json).toEqual({ owner: 'Virtual User 1', acc: '0.0.99' });
    });
});

describe('RequestDocumentBlockComponent.setData preset source', () => {
    const make = () => {
        const component: any = Object.create(RequestDocumentBlockComponent.prototype);
        component.user = { username: 'alice', hederaAccountId: '0.0.7', location: 'LOCAL' };
        component.dryRun = false;
        component.openPageFormOnce = () => { };
        component.preset = () => { };
        return component;
    };
    const data = (over: any = {}): any => ({
        uiMetaData: { type: 'page' },
        schema: { iri: '#S', document: { $id: '#S', type: 'object', properties: {} } },
        presetSchema: '#P',
        presetFields: [],
        presetConditions: [{ source: 'q.flag', target: 'rows.fy', value: 'true' }],
        ...over
    });

    it('takes the source from the preset row and drops it when there is no row', () => {
        const component = make();
        component.setData(data({ data: row({ q: { flag: true } }) }));
        expect(component.presetSource).toEqual({ q: { flag: true } });
        component.setData(data({ data: null }));
        expect(component.presetSource).toBeNull();
        expect(component.presetConditions).toHaveLength(1);
    });

    it('keeps presetting by the preset schema alone, whatever the Preset toggle says', () => {
        const component = make();
        component.setData(data({ preset: false, data: row({ a: 1 }) }));
        expect(component.needPreset).toBe(true);
        expect(component.presetConditions).toHaveLength(1);
    });

    it('ignores the conditions in edit mode', () => {
        const component = make();
        component.setData(data({ editType: 'edit', data: row({ q: { flag: true } }) }));
        expect(component.presetConditions).toBeNull();
    });
});
